"""Draws the site's large titles the way the shop sign is drawn.

On the sign the top line of characters is cut to the hexagon's roof and the
bottom line to its keel. This takes glyph outlines from WDXL Lubrifont TC (OFL)
and bends them to the same two shapes, with the sign's red band between two lines.
It writes public/lettering/<id>.svg in white, <id>-ink.svg in black, and their sizes
to src/lib/lettering.json.

    uv run --with fonttools --with shapely python scripts/brand/lettering.py path/to/WDXLLubrifontTC-Regular.ttf

In a keel line "&" stands in a red tab that hangs from the band, cut to the same keel. It is drawn here, with the
stroke of the characters: the font's own is too light beside them.

Add a title to TITLES, run it again, and use <Lettering id="..."/>.
"""
import json
import os
import sys
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.ttLib import TTFont
from shapely.geometry import LineString

# id: list of (text, shape). roof: rises to the middle. keel: hangs to the middle. flat: straight.
TITLES = {
    "home": [("天母機車維修保養", "roof"), ("&排氣定檢站", "keel")],
    "home-tall": [("天母機車", "roof"), ("維修保養", "flat"), ("&排氣定檢站", "keel")],
    "services": [("服務項目", "roof")],
    "cases": [("施工案例", "roof")],
    "journal": [("今天，在天母", "roof"), ("修了什麼", "keel")],
    "guide": [("天母騎士的", "roof"), ("保養指南", "keel")],
    "check": [("車款規格", "roof"), ("與症狀快篩", "keel")],
    "new": [("新車", "roof")],
    "used": [("二手車", "roof")],
    "shop": [("零件配件", "roof")],
    "about": [("關於好發達", "roof")],
    "motto": [("把每一台車", "roof"), ("當成自己的", "keel")],
    "contact": [("天母東路", "roof"), ("8巷99號", "keel")],
    "booking": [("預約進廠", "roof")],
    "status": [("我的預約", "roof")],
    "missing": [("這一格", "roof"), ("是空的", "keel")],
    "snapon": [("咬得準", "roof"), ("鎖得對", "keel")],
}
EM, CAP = 1000, 860  # CAP: ink height of a full character
SIDE, MID = 0.8, 1.28  # height at the two ends and in the middle
BAND, MARGIN = 118, 112  # the red band and the space above and below it
STROKE = 9  # a hair heavier than the font, like the cut letters on the sign
WHITE, INK, RED = "#fbfaf6", "#17181a", "#c8173a"

font = TTFont(sys.argv[1])
glyphs, cmap = font.getGlyphSet(), font.getBestCmap()
SCALE = EM / font["head"].unitsPerEm


AMP, TAB_GAP = 900, 96  # width of the tab with the ampersand, and the space after it


def width_of(text):
    return sum(AMP + TAB_GAP if c == "&" else glyphs[cmap[ord(c)]].width * SCALE for c in text)


def ampersand():
    """One heavy stroke with squarish bowls, like the characters. In units of the em, foot at -BASE."""
    centre = [(742, 74), (610, 226), (300, 556), (262, 640), (286, 738), (384, 776), (482, 740), (512, 652), (468, 566), (262, 396), (186, 300), (178, 180), (252, 84), (400, 66), (536, 122), (640, 240), (700, 392)]
    pts = []
    for i in range(len(centre) - 1):  # a smooth line through all of them
        a, b, c, d = (centre[max(0, min(len(centre) - 1, i + k))] for k in (-1, 0, 1, 2))
        for t in (j / 12 for j in range(12)):
            pts.append(tuple(0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t**3) for n in (0, 1)))
    shape = LineString([*pts, centre[-1]]).buffer(66, 12, cap_style=2, join_style=1)
    shape = shape.buffer(-20, 8).buffer(40, 8).buffer(-20, 8).simplify(1.2)
    k = 0.94
    return [[(((x - 440) * k + AMP / 2, (y - 420) * k + 452 - BASE), ((u - 440) * k + AMP / 2, (v - 420) * k + 452 - BASE)) for (x, y), (u, v) in zip(r.coords, r.coords[1:])] for r in (shape.exterior, *shape.interiors)]


def lerp(a, b, t):
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)


def segments(char):
    """Closed contours as lists of cubic or straight segments."""
    pen = DecomposingRecordingPen(glyphs)
    glyphs[cmap[ord(char)]].draw(pen)
    contours, cur, start = [], None, None
    for op, pts in pen.value:
        pts = [p and (p[0] * SCALE, p[1] * SCALE) for p in pts]
        if op == "moveTo":
            cur, start = pts[0], pts[0]
            contours.append([])
        elif op == "lineTo":
            contours[-1].append((cur, pts[0]))
            cur = pts[0]
        elif op == "qCurveTo":
            if pts[-1] is None:  # all points off the curve
                pts = pts[:-1]
                cur = start = lerp(pts[-1], pts[0], 0.5)
                contours.append([])
                pts.append(start)
            offs, end = pts[:-1], pts[-1]
            for i, c in enumerate(offs):
                to = end if i == len(offs) - 1 else lerp(c, offs[i + 1], 0.5)
                contours[-1].append((cur, c, to))
                cur = to
        elif op == "curveTo":
            contours[-1].append((cur, *pts))
            cur = pts[-1]
        elif op == "closePath" and cur != start:
            contours[-1].append((cur, start))
    return [c for c in contours if c]


def split(seg, x):
    """Cut a segment where it crosses x, so the apex stays sharp."""
    if (seg[0][0] - x) * (seg[-1][0] - x) >= 0:
        return [seg]
    lo, hi = 0.0, 1.0
    for _ in range(30):
        t = (lo + hi) / 2
        left = cut(seg, t)[0]
        lo, hi = (lo, t) if (seg[0][0] - x) * (left[-1][0] - x) < 0 else (t, hi)
    return list(cut(seg, lo))


def cut(seg, t):
    rows = [list(seg)]
    while len(rows[-1]) > 1:
        r = rows[-1]
        rows.append([lerp(r[i], r[i + 1], t) for i in range(len(r) - 1)])
    return tuple(r[0] for r in rows), tuple(r[-1] for r in reversed(rows))


def line(text, shape, width):
    """One line of text, bent. Returns path data, its width and its height."""
    adv = width_of(text)
    k = width / adv if width else 1
    total = adv * k
    top = CAP * k * (MID if shape != "flat" else 1)

    def bend(p):
        u = abs(2 * p[0] / total - 1)
        h = 1 if shape == "flat" else SIDE + (MID - SIDE) * (1 - u)
        y = p[1] * h
        # y runs down in SVG. A keel hangs from its flat top instead.
        return (p[0], top - y) if shape != "keel" else (p[0], CAP * k * h - y)

    out, x, tab = [], 0, None
    for c in text:
        if c == "&":
            right = AMP * k
            tab = [(x, 0), (x + right, 0), bend((x + right, 0)), bend((x, 0))]
        for contour in ampersand() if c == "&" else segments(c):
            pts = [tuple((p[0] * k + x, (p[1] + BASE) * k) for p in s) for s in contour]
            parts = [q for s in pts for q in split(s, total / 2)]
            d = "M%d %d" % tuple(round(v) for v in bend(parts[0][0]))
            for s in parts:
                op = {2: "l", 3: "q", 4: "c"}[len(s)]
                ps = [tuple(round(v) for v in bend(p)) for p in s]
                rel = [v - o for p in ps[1:] for v, o in zip(p, ps[0])]
                d += op + "".join(("" if i == 0 or v < 0 else " ") + str(v) for i, v in enumerate(rel))
            out.append(d + "Z")
        x += width_of(c) * k
    return "".join(out), total, top, tab


def svg(w, h, lines, bands, tabs, colour, pad):
    body = "".join(f'<path transform="translate(0 {y})" d="{d}"/>' for y, d in lines)
    bars = "".join(f'<path fill="{RED}" d="M0 {y}h{w}v{BAND}H0z"/>' for y in bands) + "".join(f'<path fill="{RED}" d="{d}"/>' for d in tabs)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{-pad} {-pad} {w + 2 * pad} {h + 2 * pad}">{bars}'
            f'<g fill="{colour}" stroke="{colour}" stroke-width="{STROKE}" stroke-linejoin="round">{body}</g></svg>')


BASE = 90  # moves the lowest ink to y=0
result = {}
os.makedirs("public/lettering", exist_ok=True)
for name, lines in TITLES.items():
    # Every line is set to the same width, as on the sign.
    width = max(width_of(t) for t, _ in lines)
    y, paths, bands, tabs = 0, [], [], []
    for i, (text, shape) in enumerate(lines):
        d, w, h, tab = line(text, shape, width)
        if tab:  # from the band above it down to the keel, and a little past the feet of the letters
            up, foot = round(-MARGIN - 1), 14
            tabs.append("M" + "L".join(f"{round(px)} {round(y + py + (foot if n > 1 else up))}" for n, (px, py) in enumerate(tab)) + "z")
        paths.append((round(y), d))
        y += h
        if i < len(lines) - 1:
            if lines[i + 1][1] == "keel":
                bands.append(round(y + MARGIN))
                y += 2 * MARGIN + BAND
            else:
                y += MARGIN * 2.1
    w, h = round(width), round(y)
    pad = 40 if name.startswith("home") else 12  # room for the strokes that rise above the roof line
    for suffix, colour in (("", WHITE), ("-ink", INK)):
        open(f"public/lettering/{name}{suffix}.svg", "w").write(svg(w, h, paths, bands, tabs, colour, pad))
    result[name] = {"w": w + 2 * pad, "h": h + 2 * pad}
json.dump(result, open("src/lib/lettering.json", "w"), ensure_ascii=False, indent=1)
