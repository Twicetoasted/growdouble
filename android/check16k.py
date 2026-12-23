#!/usr/bin/env python3
"""Fails if any library in the given folders would not load on a phone with 16 KB memory pages."""
import os, struct, sys
bad = []
for d in sys.argv[1:]:
    for f in sorted(os.listdir(d)):
        p = os.path.join(d, f); b = open(p, 'rb').read(64)
        if b[:4] != b'\x7fELF': continue
        b = open(p, 'rb').read(); phoff, phentsize, phnum = struct.unpack_from('<Q', b, 32)[0], *struct.unpack_from('<HH', b, 54)
        for i in range(phnum):
            t, fl, off, va, pa, fs, ms, al = struct.unpack_from('<IIQQQQQQ', b, phoff + i * phentsize)
            if t == 1 and (al < 0x4000 or (off - va) % 0x4000): bad.append(f'{f}: part at {va:#x} is aligned to {al:#x}'); break
if bad: sys.exit('These libraries would not load with 16 KB pages:\n  ' + '\n  '.join(bad))
print('All libraries load with 16 KB pages')
