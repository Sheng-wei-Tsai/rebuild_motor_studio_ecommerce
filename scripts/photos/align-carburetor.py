"""Lines up the two photos of one float bowl, before and after cleaning, for the wipe on the site.

The first was taken a quarter turn round and from another angle. It is only turned and
straightened to match the second (same gasket corners, screw and holes), and both are cut
out along the edge of the casting. Nothing is painted.

    uv run --with pillow --with numpy python scripts/photos/align-carburetor.py
"""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

CASE = "public/cases/carburetor-maintenance"
# the same points on the turned "before" photo and on the "after" photo, with how far to trust them
PAIRS = [
    ((218, 78), (513, 21), 3), ((291, 88), (581, 58), 3), ((93, 262), (308, 152), 2), ((172, 146), (440, 72), 2),
    ((350, 102), (627, 95), 2), ((478, 197), (722, 240), 2), ((497, 415), (675, 445), 2), ((430, 517), (556, 522), 2),
    ((235, 528), (352, 463), 2), ((195, 530), (312, 450), 2), ((112, 452), (262, 340), 2), ((303, 483), (440, 440), 2),
    ((513, 512), (651, 550), 1),
]
# the edge of the casting, on the "after" photo
EDGE = [(288, 124), (300, 113), (352, 86), (412, 47), (430, 41), (452, 41), (478, 47), (508, 62), (560, 75), (582, 76), (606, 69), (628, 73), (650, 88),
        (704, 158), (752, 218), (758, 234), (757, 252), (704, 474), (694, 486), (562, 550), (548, 552), (518, 541), (496, 528), (486, 512), (482, 488),
        (474, 462), (462, 446), (446, 438), (424, 438), (406, 446), (392, 462), (378, 480), (364, 488), (344, 489), (308, 484), (296, 474), (240, 362),
        (235, 346), (236, 328), (280, 146)]
BOX = (222, 28, 772, 566)

rows = []
for (x, y), (u, v), w in PAIRS:  # after (u, v) -> before (x, y), which is what PIL wants
    rows += [[w * c for c in (u, v, 1, 0, 0, 0, -x * u, -x * v, -x)], [w * c for c in (0, 0, 0, u, v, 1, -y * u, -y * v, -y)]]
scale = np.diag([1 / 800, 1 / 800, 1] * 2 + [1 / 800, 1 / 800, 1])
h = scale @ np.linalg.svd(np.array(rows) @ scale)[2][-1]
h /= h[8]
for (x, y), (u, v), _ in PAIRS:
    q = h.reshape(3, 3) @ [u, v, 1]
    print(f"{np.hypot(q[0] / q[2] - x, q[1] / q[2] - y):.1f}px", end=" ")

before = Image.open(f"{CASE}/03.jpg").convert("RGB").rotate(90, expand=True)
after = Image.open(f"{CASE}/05.jpg").convert("RGB")
before = before.transform(after.size, Image.PERSPECTIVE, h[:8], Image.BICUBIC, fillcolor=(236, 234, 230))
k = 4
mask = Image.new("L", (after.width * k, after.height * k))
ImageDraw.Draw(mask).polygon([(x * k, y * k) for x, y in EDGE], fill=255)
mask = mask.filter(ImageFilter.GaussianBlur(3 * k)).point(lambda v: 255 if v > 128 else 0).resize(after.size, Image.LANCZOS)
for name, im in (("before", before), ("after", after)):
    im.putalpha(mask)
    im.crop(BOX).save(f"{CASE}/bowl-{name}.webp", quality=86, method=6)
