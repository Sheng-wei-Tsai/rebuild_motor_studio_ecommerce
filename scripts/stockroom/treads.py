"""Height maps of six tyre treads, unrolled: white is rubber, dark is groove. One pitch of each, repeated round the tyre.

Drawn by eye from the makers' own product pictures (listed in README.md); an illustration of the pattern, not a
technical drawing.   python3 scripts/stockroom/treads.py /tmp/stock
"""
import sys
from PIL import Image, ImageDraw, ImageFilter

W, S = 1024, 3  # pixels across the tread, supersampling


def bez(points, n=24):
    """A smooth line through the points (Catmull-Rom)."""
    p = [points[0], *points, points[-1]]
    out = []
    for i in range(1, len(p) - 2):
        for k in range(n):
            t = k / n
            out.append(tuple(.5 * (2 * p[i][j] + (p[i + 1][j] - p[i - 1][j]) * t + (2 * p[i - 1][j] - 5 * p[i][j] + 4 * p[i + 1][j] - p[i + 2][j]) * t * t
                                   + (3 * p[i][j] - p[i - 1][j] - 3 * p[i + 1][j] + p[i + 2][j]) * t ** 3) for j in (0, 1)))
    return out + [points[-1]]


# each groove: points (across 0 centre to 1 shoulder, along in pitches), width at the first and last point, smooth, depth
G = {
    # MAXXIS M6237: long kinked grooves with short ones between, running down towards the shoulder
    "m6237": (1.25, [([(.08, .0), (.19, .39), (.60, .74), (.90, .77)], 26, 16, 0, 1), ([(.28, .67), (.45, .95), (.70, 1.04)], 25, 16, 0, 1),
                     ([(.35, .10), (.50, .27), (.60, .325)], 9, 9, 0, .8), ([(.60, .315), (.70, .37), (.93, .41)], 21, 14, 0, 1)]),
    # BRIDGESTONE BATTLAX SCOOTER SC2, rear: sweeping curves, straight cuts, and fine sipes in between
    "sc2": (.80, [([(1.0, -.03), (.66, .08), (.36, .40), (.18, .77)], 13, 27, 1, 1), ([(1.02, .64), (.27, .98)], 25, 17, 0, 1),
                  ([(1.0, .30), (.53, .62)], 22, 15, 0, 1), ([(1.0, -.16), (.60, .30), (.38, .80), (.60, .70), (1.0, .22)], 5, 5, 0, .55)]),
    # MICHELIN Power Shift, rear: bent grooves that narrow to a point, hooks at the shoulder, sipes that end in a dot
    "power-shift": (.88, [([(.72, -.01), (.46, .09), (.14, .96)], 46, 15, 0, 1), ([(.90, .42), (.72, .47), (.53, .75)], 40, 24, 0, 1), ([(.88, .50), (.70, .60)], 18, 12, 0, 1),
                          ([(.77, .25), (.56, .37), (.47, .61)], 7, 7, 0, .7), ([(.77, .25), (.769, .251)], 21, 21, 0, 1), ([(.47, .61), (.469, .611)], 21, 21, 0, 1),
                          *[([(.96, .60 + k * .07), (.88, .64 + k * .07)], 15, 15, 0, .5) for k in range(3)]]),
    # MAXXIS MA-R1: one long hook and one short comma a side, wide bare rubber between
    "ma-r1": (.86, [([(.86, .0), (.44, .24), (.15, .60), (.05, .98)], 13, 24, 1, 1), ([(.68, .72), (.42, .86), (.30, 1.08)], 11, 24, 1, 1)]),
    # BRIDGESTONE RACING BATTLAX V02: bare, with small holes that show the wear
    "v02": (1.6, [([(x, y), (x + .001, y)], 11, 11, 0, 1) for x, y in ((.16, .3), (.58, .3), (.84, .8))]),
    # MICHELIN Power Slick 2: bare, with the faint lines of the mould
    # CHENG SHIN C922, after sellers' photos: long hooks up to the shoulder, short barbs between, and a bent line in the middle
    "c922": (1.05, [([(.22, .98), (.30, .72), (.56, .47), (1.02, .34)], 24, 34, 1, 1), ([(.36, .60), (.60, .30), (.72, .20), (.66, .14)], 17, 17, 0, .9),
                    ([(.80, .02), (.70, .10), (.72, .18)], 7, 7, 0, .5)]),
    # KENDA K6010: slanted blades that swell towards the shoulder, dashes between, one waving line off centre
    "k6010": (1.0, [([(.20, 1.02), (.34, .74), (.62, .52), (1.02, .42)], 13, 36, 1, 1), ([(.24, .52), (.42, .24)], 13, 13, 0, .9), ([(.98, .06), (.70, .14)], 26, 20, 0, 1)]),
    # MAXXIS MA-R1N, front: a zigzag down the middle and slim arcs that run out before the shoulder
    "ma-r1n": (1.0, [([(.24, .92), (.44, .60), (.90, .42)], 11, 22, 1, 1), ([(.34, .38), (.50, .16), (.62, .10)], 10, 18, 1, 1)]),
    "power-slick-2": (1.5, [([(0, .5), (.5, .47), (1.0, .40)], 2, 2, 1, .35), ([(.80, .2), (.802, .23)], 9, 9, 0, 1)]),
}

# lines that are not mirrored: across -1 to 1, along one pitch and back to where they began
MIDDLE = {"c922": ([(0, 0), (.0, .42), (.10, .56), (.0, .70), (0, 1)], 11), "k6010": ([(-.10, 0), (.10, .5), (-.10, 1)], 13), "ma-r1n": ([(-.09, 0), (.09, .5), (-.09, 1)], 12)}


def draw(name):
    pitch, grooves = G[name]
    h = round(W * pitch / 2) * 2
    big = Image.new("L", (W * S, h * S), 255)
    for side in (1, -1):
        for points, a, b, smooth, depth in grooves:
            line = bez(points) if smooth else [(x0 + (x1 - x0) * k / 12, y0 + (y1 - y0) * k / 12) for (x0, y0), (x1, y1) in zip(points, points[1:]) for k in range(13)]
            layer = Image.new("L", big.size, 0)
            d = ImageDraw.Draw(layer)
            for i, (x, y) in enumerate(line):
                r = (a + (b - a) * i / max(1, len(line) - 1)) * S / 2
                nx, ny = line[min(i + 1, len(line) - 1)]
                for along in (-1, 0, 1):
                    shift = .5 if side < 0 else 0
                    p, q = [((.5 + side * u / 2) * W * S, (v + shift + along) * h * S) for u, v in ((x, y), (nx, ny))]
                    d.line([p, q], fill=255, width=max(1, round(r * 2)))
                    d.ellipse([p[0] - r, p[1] - r, p[0] + r, p[1] + r], fill=255)
            big.paste(round(255 * (1 - depth)), mask=layer)
    if name in MIDDLE:
        points, width = MIDDLE[name]
        d = ImageDraw.Draw(big)
        for (a, b), (c, e) in zip(points, points[1:]):
            d.line([(.5 + a / 2) * W * S, b * h * S, (.5 + c / 2) * W * S, e * h * S], fill=0, width=width * S)
    # blur across the seam as well, so the pitches join
    tall = Image.new("L", (W * S, h * S * 3))
    for k in range(3):
        tall.paste(big, (0, k * h * S))
    tall = tall.filter(ImageFilter.GaussianBlur(S * 1.3))
    return tall.crop((0, h * S, W * S, 2 * h * S)).resize((W, h), Image.LANCZOS)


if __name__ == "__main__":
    for n in G:
        draw(n).save(f"{sys.argv[1]}/tread-{n}.png")
