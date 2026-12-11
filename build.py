#!/usr/bin/env python3
"""Inline the physics, levels and game scripts into one self-contained page."""
from pathlib import Path

root = Path(__file__).parent
tpl = (root / 'src/template.html').read_text()
scripts = []
for name in ('physics.js', 'levels.js', 'game.js'):
    code = (root / 'src' / name).read_text()
    assert '</script' not in code.lower(), name
    scripts.append(f'<script>\n{code}</script>')
out = tpl.replace('<!--SCRIPTS-->', '\n'.join(scripts))
(root / 'index.html').write_text(out)
print('wrote index.html', len(out), 'bytes')
