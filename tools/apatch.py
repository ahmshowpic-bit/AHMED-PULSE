#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""APD1 — باتش فرقي بين نسختين APK.

الفكرة: الـAPK ملف zip. أي entry ما اتغيرش بين النسختين موجود بالبايت نفسه،
فالباتش بيقول «انقل المدى ده من الملف القديم» أو «حط البايتات دي». مفيش إعادة بناء zip
ومفيش إعادة توقيع: الناتج لازم يطلع نفس الملف الجديد بايت ببايت (بنقارن sha256).
"""
import argparse, hashlib, json, struct, sys, zipfile, zlib

MAGIC = b'APD1'
VER = 1

def read_ranges(path):
    """يرجّع (بايتات الملف، [(offset, length)] لكل entry شامل الهيدر والبيانات)."""
    data = open(path, 'rb').read()
    out = []
    with zipfile.ZipFile(path) as z:
        for zi in z.infolist():
            off = zi.header_offset
            nl, el = struct.unpack('<HH', data[off + 26:off + 30])
            out.append((off, 30 + nl + el + zi.compress_size))
    return data, out

def sha256(b):
    return hashlib.sha256(b).hexdigest()

def build_ops(old, obl, new, nbl):
    idx = {}
    for off, ln in obl:
        if ln <= 0 or off + ln > len(old):
            continue
        idx.setdefault(hashlib.blake2b(old[off:off + ln], digest_size=16).digest(), []).append(off)
    copies = []
    for off, ln in nbl:
        if ln <= 0 or off + ln > len(new):
            continue
        blk = new[off:off + ln]
        for cand in idx.get(hashlib.blake2b(blk, digest_size=16).digest(), []):
            if old[cand:cand + ln] == blk:
                copies.append((off, cand, ln))
                break
    copies.sort()
    ops, pos = [], 0
    for noff, ooff, ln in copies:
        if noff < pos:
            continue
        if noff > pos:
            ops.append(('lit', new[pos:noff]))
        ops.append(('copy', ooff, ln))
        pos = noff + ln
    if pos < len(new):
        ops.append(('lit', new[pos:]))
    return ops

def make(oldp, newp, outp):
    old, obl = read_ranges(oldp)
    new, nbl = read_ranges(newp)
    ops = build_ops(old, obl, new, nbl)
    body = bytearray()
    copy_bytes = lit_bytes = 0
    for op in ops:
        if op[0] == 'copy':
            body += b'\x00' + struct.pack('<QQ', op[1], op[2])
            copy_bytes += op[2]
        else:
            raw = op[1]
            c = zlib.compressobj(9, zlib.DEFLATED, -15)
            packed = c.compress(raw) + c.flush()
            body += b'\x01' + struct.pack('<QQ', len(raw), len(packed)) + packed
            lit_bytes += len(raw)
    head = MAGIC + struct.pack('<IIQQI', VER, 0, len(old), len(new), len(ops))
    blob = head + bytes(body) + bytes.fromhex(sha256(new))
    with open(outp, 'wb') as f:
        f.write(blob)
    return {
        'old': oldp, 'new': newp, 'patch': outp,
        'oldSize': len(old), 'newSize': len(new), 'patchSize': len(blob),
        'ops': len(ops), 'copyBytes': copy_bytes, 'literalBytes': lit_bytes,
        'savedPercent': round(100.0 * (1 - len(blob) / float(len(new))), 2),
        'sha256': sha256(new),
    }

def apply(oldp, patchp, outp):
    old = open(oldp, 'rb').read()
    p = open(patchp, 'rb').read()
    if p[:4] != MAGIC:
        raise SystemExit('not an APD1 patch')
    ver, _, old_size, new_size, nops = struct.unpack('<IIQQI', p[4:32])
    if ver != VER:
        raise SystemExit('unsupported patch version %d' % ver)
    if old_size != len(old):
        raise SystemExit('old apk size mismatch: patch %d, file %d' % (old_size, len(old)))
    pos, out = 32, bytearray()
    for _ in range(nops):
        t = p[pos]; pos += 1
        if t == 0:
            off, ln = struct.unpack('<QQ', p[pos:pos + 16]); pos += 16
            out += old[off:off + ln]
        elif t == 1:
            ln, plen = struct.unpack('<QQ', p[pos:pos + 16]); pos += 16
            out += zlib.decompress(p[pos:pos + plen], -15); pos += plen
        else:
            raise SystemExit('bad op %d' % t)
    want = p[pos:pos + 32].hex()
    if len(out) != new_size:
        raise SystemExit('size mismatch %d != %d' % (len(out), new_size))
    got = sha256(bytes(out))
    if got != want:
        raise SystemExit('sha256 mismatch %s != %s' % (got, want))
    with open(outp, 'wb') as f:
        f.write(out)
    return {'out': outp, 'size': len(out), 'sha256': got, 'ok': True}

def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest='cmd', required=True)
    m = sub.add_parser('make'); m.add_argument('--old', required=True); m.add_argument('--new', required=True); m.add_argument('--out', required=True)
    a = sub.add_parser('apply'); a.add_argument('--old', required=True); a.add_argument('--patch', required=True); a.add_argument('--out', required=True)
    ns = ap.parse_args()
    if ns.cmd == 'make':
        print(json.dumps(make(ns.old, ns.new, ns.out), ensure_ascii=False, indent=1))
    else:
        print(json.dumps(apply(ns.old, ns.patch, ns.out), ensure_ascii=False, indent=1))

if __name__ == '__main__':
    main()
