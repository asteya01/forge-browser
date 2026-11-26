#!/usr/bin/env python3
"""Regenerates every icon size from assets/icon.svg (needs rsvg-convert and ImageMagick)."""
import os, struct, subprocess
A = os.path.join(os.path.dirname(__file__), '..', 'assets')
os.makedirs(f'{A}/icons', exist_ok=True)
for s in (16, 24, 32, 48, 64, 128, 256, 512, 1024):
    subprocess.run(['rsvg-convert', '-w', str(s), '-h', str(s), f'{A}/icon.svg', '-o', f'{A}/icons/{s}.png'], check=True)
subprocess.run(['cp', f'{A}/icons/512.png', f'{A}/icon.png'], check=True)
subprocess.run(['convert'] + [f'{A}/icons/{s}.png' for s in (16, 24, 32, 48, 64, 128, 256)] + [f'{A}/forge.ico'], check=True)
chunks = b''
for t, s in (('icp4', 16), ('icp5', 32), ('icp6', 64), ('ic07', 128), ('ic08', 256), ('ic09', 512), ('ic10', 1024)):
    d = open(f'{A}/icons/{s}.png', 'rb').read()
    chunks += t.encode() + struct.pack('>I', len(d) + 8) + d
open(f'{A}/forge.icns', 'wb').write(b'icns' + struct.pack('>I', len(chunks) + 8) + chunks)
print('ok')
