#!/usr/bin/env python3
"""Lets a ready-made Android library load on phones with 16 KB memory pages, without rebuilding it.

python3 align16k.py in.so out.so

Android maps each loadable part of a library page by page, so a part's place in the file and its place in memory
must agree to the page. Libraries linked for 4 KB pages only agree to 4 KB. This copies every loadable part to
the file position equal to its memory address, which agrees for any page size, and marks the parts 16 KB aligned.
Nothing the code sees changes: addresses, symbols and relocations stay as they were.
One thing is given up: the read-only-after-start region (RELRO) is trimmed where 16 KB rounding would make the
start of the writable data read-only too.
--check compares what Android would map into memory before and after, at 4 KB and 16 KB pages."""
import struct, sys

PT_LOAD, PT_PHDR, PT_GNU_RELRO, SHT_NOBITS, SHF_ALLOC = 1, 6, 0x6474e552, 8, 2
P16 = 0x4000


def parse(b):
    assert b[:4] == b'\x7fELF' and b[4] == 2 and b[5] == 1, 'only 64-bit little-endian libraries'
    h = list(struct.unpack_from('<16sHHIQQQIHHHHHH', b, 0))
    phoff, shoff, phentsize, phnum, shentsize, shnum = h[5], h[6], h[9], h[10], h[11], h[12]
    ph = [list(struct.unpack_from('<IIQQQQQQ', b, phoff + i * phentsize)) for i in range(phnum)]
    sh = [list(struct.unpack_from('<IIQQQQIIQQ', b, shoff + i * shentsize)) for i in range(shnum)] if shoff else []
    return h, ph, sh


def realign(b):
    h, ph, sh = parse(b)
    loads = [p for p in ph if p[0] == PT_LOAD]
    assert loads and loads[0][2] == 0 and loads[0][3] == 0, 'the first loadable part must start the file'
    assert all(loads[i][3] < loads[i + 1][3] for i in range(len(loads) - 1))
    end = max(p[3] + p[5] for p in loads)
    out = bytearray(end)
    moved = []  # (old offset, old end, new offset) for each loadable part
    for p in loads:
        typ, flags, off, va, pa, filesz, memsz, align = p
        out[va:va + filesz] = b[off:off + filesz]
        moved.append((off, off + filesz, va))
    def new_off(o, size=0):
        for a, z, n in moved:
            if a <= o and o + size <= z: return n + (o - a)
        return None
    for p in ph:
        if p[0] == PT_LOAD:
            p[2] = p[3]; p[7] = max(p[7], P16)
        elif p[5] or p[0] == PT_PHDR:
            n = new_off(p[2], p[5]); assert n is not None, f'segment type {p[0]:#x} is outside the loadable parts'
            p[2] = n
        elif p[0] != PT_GNU_RELRO:
            p[2] = 0 if p[2] == 0 else (new_off(p[2]) or p[2])
    # RELRO: Android makes [page start, page end) of it read-only. Never let 16 KB rounding reach a later writable part.
    for r in [p for p in ph if p[0] == PT_GNU_RELRO]:
        top = r[3] + r[6]
        later = [q for q in loads if q[3] >= top and q[1] & 2]
        if later and -(-top // P16) * P16 > later[0][3]:
            top = max(r[3], later[0][3] // P16 * P16)
            r[6] = top - r[3]; r[5] = min(r[5], r[6])
    # sections: the ones in memory follow their part; the rest go after, then the section table
    tail = bytearray()
    for s in sh:
        name, typ, flags, addr, off, size, link, info, align, entsize = s
        if typ == SHT_NOBITS or size == 0:
            if flags & SHF_ALLOC and addr: s[4] = addr
            continue
        n = new_off(off, size)
        if n is not None and flags & SHF_ALLOC:
            s[4] = n
        else:
            a = max(align, 1); pos = len(out) + len(tail); pad = (-pos) % a; tail += b'\0' * pad
            s[4] = len(out) + len(tail); tail += b[off:off + size]
    out += tail
    out += b'\0' * ((-len(out)) % 8)
    if sh:
        h[6] = len(out)
        for s in sh: out += struct.pack('<IIQQQQIIQQ', *s)
    struct.pack_into('<16sHHIQQQIHHHHHH', out, 0, *h)
    for i, p in enumerate(ph): struct.pack_into('<IIQQQQQQ', out, h[5] + i * h[9], *p)
    return bytes(out)


def image(b, page):
    """What Android's loader would put in memory, page size `page` (as bionic's LoadSegments does)."""
    h, ph, sh = parse(b)
    loads = [p for p in ph if p[0] == PT_LOAD]
    top = max(p[3] + p[6] for p in loads); top = -(-top // page) * page
    mem = bytearray(top)
    ps = lambda x: x // page * page; pe = lambda x: -(-x // page) * page
    for typ, flags, off, va, pa, filesz, memsz, align in loads:
        if (off - va) % page: return None  # cannot be mapped at this page size
        s, fs = ps(va), ps(off); length = va + filesz - s
        mem[s:s + pe(length)] = b[fs:fs + pe(length)].ljust(pe(length), b'\0')
        fe = va + filesz
        if flags & 2 and fe % page: mem[fe:pe(fe)] = b'\0' * (pe(fe) - fe)
        if memsz > filesz: mem[pe(fe):pe(va + memsz)] = b'\0' * (pe(va + memsz) - pe(fe))
    return mem, loads


def check(a, b):
    old = image(a, 0x1000)[0]
    h = parse(a)[0]; head = h[5] + h[9] * h[10]  # the ELF header and part table, which are meant to change
    for page in (0x1000, 0x4000):
        r = image(b, page); assert r, f'the new file cannot be mapped with {page // 1024} KB pages'
        new, loads = r
        for typ, flags, off, va, pa, filesz, memsz, align in loads:
            lo = max(va, head)
            assert new[lo:va + memsz] == old[lo:va + memsz], f'part at {va:#x} differs with {page // 1024} KB pages'
    h, ph, sh = parse(b)
    for r in [p for p in ph if p[0] == PT_GNU_RELRO]:
        lo, hi = r[3] // 0x4000 * 0x4000, -(-(r[3] + r[6]) // 0x4000) * 0x4000
        for q in [p for p in ph if p[0] == PT_LOAD and p[1] & 2]:
            inside = q[3] <= r[3] < q[3] + q[6]
            if not inside: assert hi <= q[3] or lo >= q[3] + q[6], f'read-only region would cover writable data at {q[3]:#x}'
    # a 16 KB page shared by two parts gets the rights of the part mapped last; every part on it must still work
    loads = [p for p in ph if p[0] == PT_LOAD]
    for i, q in enumerate(loads[1:], 1):
        lo = q[3] // 0x4000 * 0x4000
        for e in loads[:i]:
            if e[3] + e[6] > lo and (e[1] & ~q[1] & 7):
                raise AssertionError(f'parts at {e[3]:#x} and {q[3]:#x} share a 16 KB page but need different rights; this library has to be rebuilt')
    print(f'ok: same memory with 4 KB and 16 KB pages; the original {"could not" if image(a, 0x4000) is None else "could"} be mapped with 16 KB pages')


if __name__ == '__main__':
    src, dst = sys.argv[1], sys.argv[2]
    a = open(src, 'rb').read(); b = realign(a); open(dst, 'wb').write(b)
    if '--check' in sys.argv: check(a, b)
