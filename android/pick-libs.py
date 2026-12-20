"""Copies only the shared libraries that ffmpeg really needs, following each one's own needs in turn."""
import os, re, shutil, subprocess, sys

exe, out, *roots = sys.argv[1:]
read = lambda p: subprocess.run(['readelf', '-d', p], capture_output=True, text=True, check=True).stdout
needs = lambda t: re.findall(r'NEEDED.*\[(.*?)\]', t)

found = {}
for root in roots:
    for folder, _, files in os.walk(root):
        for f in files:
            p = os.path.join(folder, f)
            if os.path.islink(p) or '.so' not in f:
                continue
            with open(p, 'rb') as h:
                if h.read(4) != b'\x7fELF':
                    continue
            t = read(p)
            name = re.search(r'SONAME.*\[(.*?)\]', t)
            found.setdefault(name.group(1) if name else f, (p, needs(t)))

shutil.rmtree(out, ignore_errors=True)
os.makedirs(out)
todo, seen, android = needs(read(exe)), set(), set()
while todo:
    n = todo.pop()
    if n in seen:
        continue
    seen.add(n)
    if n in found:
        shutil.copy(found[n][0], os.path.join(out, n))
        todo += found[n][1]
    else:
        android.add(n)

missing = android - {'libc.so', 'libm.so', 'libdl.so', 'liblog.so'}
if missing:
    sys.exit('These libraries are missing: ' + ', '.join(sorted(missing)))
print(len(os.listdir(out)), 'libraries for ffmpeg')
