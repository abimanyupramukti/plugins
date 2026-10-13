"""Check that Before and After differ only where the changed value is drawn.

usage: pixdiff.py <before.png> <after.png>
Prints differing pixel count, max channel delta and the bounding box of the
difference. Use the per-row PNGs from `--render` (<name>-row0.png / -row1.png).
A box far larger than the element using the value means something else leaked
(a dynamic/system colour, a different font, a stale render).
"""
import sys
try:
    from PIL import Image, ImageChops
except ImportError:
    sys.exit('needs Pillow: python3 -m pip install pillow')
if len(sys.argv) != 3:
    sys.exit(__doc__)
a = Image.open(sys.argv[1]).convert('RGB')
b = Image.open(sys.argv[2]).convert('RGB')
if a.size != b.size:
    sys.exit(f'size differs: {a.size} vs {b.size} — the mock layout is not identical between rows')
diff = ImageChops.difference(a, b)
box = diff.getbbox()
px = sum(1 for p in diff.getdata() if p != (0, 0, 0))
print(f'differing pixels {px} of {a.width * a.height}, max delta {max(max(p) for p in diff.getdata())}, box {box}')
