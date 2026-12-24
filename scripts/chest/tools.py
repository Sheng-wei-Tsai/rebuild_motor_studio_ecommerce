"""The tools. Each function returns the parts of one tool, lying flat on z=0 and centred on the origin.

Proportions of the Snap-on hand tools follow the pictures and dimensions on shop.snapon.com (scripts/chest/README.md
lists the pages). They show the kind of tool; no model number is printed on them.
"""
from shapes import *


def ratchet_head(s, c, thick=0.13):
    """Sealed pear-shaped head: round cover plate, three screws, reverse lever towards the handle."""
    out = union([circle(0, 0, 0.168 * s, 32), Polygon([(0.0, 0.166 * s), (0.2 * s, 0.135 * s), (0.36 * s, 0.075 * s), (0.36 * s, -0.075 * s), (0.2 * s, -0.135 * s), (0.0, -0.166 * s)])])
    out = out.buffer(0.03 * s).buffer(-0.03 * s)
    top = c + thick * s / 2
    lever = union([circle(0.215 * s, 0, 0.036 * s), stroke([(0.215 * s, 0), (0.262 * s, 0.075 * s)], 0.04 * s)])
    return [
        plate(out, thick * s, "chrome", c - thick * s / 2, 0.035 * s, 4),
        lathe([(-0.02, 0.135 * s), (0.004 * s, 0.135 * s), (0.011 * s, 0.129 * s), (0.011 * s, 0.122 * s), (0.006 * s, 0.118 * s)], "satin", 48, axis="z", at=(0, 0, top)),
        *[lathe([(-0.01, 0.017 * s), (0.013 * s, 0.017 * s), (0.017 * s, 0.013 * s), (0.017 * s, 0.007 * s), (0.008 * s, 0.006 * s)], "dark-steel", 14, axis="z", at=(0.09 * s * math.cos(a), 0.09 * s * math.sin(a), top)) for a in (math.radians(d) for d in (90, 210, 330))],
        lathe([(-0.01, 0.046 * s), (0.012 * s, 0.046 * s), (0.016 * s, 0.04 * s)], "chrome", 24, axis="z", at=(0.215 * s, 0, top)),
        plate(lever, 0.032 * s, "chrome", top + 0.012 * s, 0.01 * s, 2),
        block(0.095 * s, 0.095 * s, 0.11 * s, "chrome", (0, 0, c - thick * s / 2 - 0.11 * s), 0.012 * s),
    ]


def ratchet(L=2.35):
    c = 0.2
    grip = [(1.33, 0.10), (1.35, 0.118), (1.42, 0.122), (1.52, 0.108), (1.72, 0.121), (1.95, 0.126), (2.12, 0.112), (2.22, 0.118), (2.28, 0.132)]
    end = [(2.28, 0.132), (2.285, 0.137), (2.33, 0.137), (L, 0.118), (L + 0.004, 0.09)]
    return move([
        *ratchet_head(1.12, c),
        lathe([(0.34, 0.07), (0.42, 0.07), (0.6, 0.056), (0.95, 0.052), (1.16, 0.062), (1.18, 0.088), (1.205, 0.092), (1.225, 0.082), (1.26, 0.082), (1.27, 0.09), (1.3, 0.09)], "chrome", 40, at=(0, 0, c)),
        lathe([(1.285, 0.09), (1.29, 0.124), (1.335, 0.128), (1.345, 0.118)], "red-grip", 40, at=(0, 0, c)),
        lathe(grip, "soft-grip", 40, at=(0, 0, c)),
        lathe(end, "red-grip", 40, at=(0, 0, c)),
        move([logo(0.46, "red", c + 0.1225, radius=0.1225)], 1.76)[0],
    ], -L / 2 + 0.06, 0, 0)


def socket(mm, h=0.27, k=1.0, x=0.0):
    """Shallow chrome socket, open end up. The corners of the hexagon are relieved, so the flats do the work."""
    od = (12.4 + (mm - 8) * 1.28) / 200 * k
    af = mm / 200 * k
    h *= k
    hexagon = ngon(x, 0, (af + 0.004) / math.cos(math.pi / 6), 6)
    opening = union([hexagon, *[circle(x + af * 1.12 * math.cos(math.radians(a)), af * 1.12 * math.sin(math.radians(a)), af * 0.13, 5) for a in range(0, 360, 60)]])
    return [
        plate(circle(x, 0, od, 20).difference(opening), h * 0.55, "chrome", h * 0.45, 0.01 * k, 3),
        lathe([(0, od * 0.93), (0.012 * k, od), (h * 0.2, od), (h * 0.22, od * 0.965), (h * 0.36, od * 0.965), (h * 0.38, od), (h * 0.46, od)], "chrome", 36, axis="z", at=(x, 0, 0)),
        lathe([(h * 0.235, od * 0.968), (h * 0.25, od * 0.992), (h * 0.33, od * 0.992), (h * 0.345, od * 0.968)], "satin", 72, 24, 0.03, axis="z", at=(x, 0, 0)),
        lathe([(0, od * 0.9), (0.004, od * 0.9)], "inside", 24, axis="z", at=(x, 0, h * 0.47)),
    ]


def sockets(sizes=(8, 10, 12, 13, 14, 15, 16, 17, 18, 19), k=1.3, gap=0.085):
    out, x = [], 0
    for mm in sizes:
        od = (12.4 + (mm - 8) * 1.28) / 200 * k
        x += od
        out += socket(mm, k=k, x=x)
        x += od + gap
    return move(out, -(x - gap) / 2)


def extension(L=1.55):
    c = 0.1
    return move([
        lathe([(0, 0.082), (0.008, 0.092), (0.2, 0.092), (0.235, 0.075), (0.27, 0.05), (L - 0.2, 0.05), (L - 0.17, 0.066), (L - 0.12, 0.066), (L - 0.11, 0.05)], "chrome", 36, at=(0, 0, c)),
        knurl(0.05, 0.17, 0.0965, "satin", 0.03, 0.007, (0, 0, c)),
        lathe([(-0.002, 0.07), (0.004, 0.07)], "inside", 24, at=(0, 0, c)),
        block(0.12, 0.093, 0.093, "chrome", (L - 0.06, 0, c - 0.0465), 0.012),
        lathe([(0, 0.014), (0.008, 0.012), (0.012, 0.004)], "steel", 12, axis="z", at=(L - 0.05, 0, c + 0.046)),
    ], -L / 2)


def combination(mm=13, k=1.0):
    """Combination spanner by size: length, head and ring widths as on the makers' dimension tables."""
    L = (1.71 + (mm - 10) * 0.12) * k
    ring_r, head_r = (7.5 + (mm - 10) * 0.715) / 100 * k, (10.5 + (mm - 10) * 1.0) / 100 * k
    thick, thin = (7 + (mm - 10) * 0.57) / 100 * k, (5 + (mm - 10) * 0.43) / 100 * k
    af = mm / 200 * k
    a, b = -L / 2 + ring_r, L / 2 - head_r * 0.95
    w = ring_r * 0.62
    shaft = Polygon([(a, w * 0.95), (a + L * 0.18, w * 0.8), (b - L * 0.16, w * 0.92), (b, w * 1.25), (b, -w * 1.25), (b - L * 0.16, -w * 0.92), (a + L * 0.18, -w * 0.8), (a, -w * 0.95)])
    jaw = affinity.scale(circle(b, 0, head_r, 24), 0.98, 1)
    throat = union([rect(b - af * 0.35, -af - 0.004, b + head_r * 2, af + 0.004), circle(b - af * 0.35, 0, af + 0.004, 16)])
    # the small grooves near the tips keep the jaws off the corners
    grooves = [circle(b + af * (0.25 + i * 0.22), s * (af + 0.004), af * 0.055, 4) for i in range(4) for s in (-1, 1)]
    mouth = rotate(union([throat, *grooves]), 15, origin=(b, 0))
    nose = rotate(rect(b + head_r * 0.72, -head_r * 2, b + head_r * 3, head_r * 2), 15, origin=(b, 0))
    outline = union([shaft, jaw]).buffer(-0.03 * k).buffer(0.06 * k, 10).buffer(-0.03 * k).difference(mouth).difference(nose)
    ring = circle(a, 0, ring_r, 32)
    hole = star(a, 0, (af + 0.004) / math.cos(math.pi / 6), 12, 0.115).buffer(0.004)
    panel = Polygon([(a + L * 0.2, w * 0.5), (b - L * 0.2, w * 0.58), (b - L * 0.2, -w * 0.58), (a + L * 0.2, -w * 0.5)]).buffer(w * 0.16)
    z = (thick - thin) / 2
    return [
        plate(outline.difference(hole), thin, "chrome", z, 0.017 * k, 4),
        plate(ring.difference(hole), thick, "chrome", 0, 0.022 * k, 4),
        plate(panel.difference(panel.buffer(-0.01 * k)), 0.004, "etch", z + thin - 0.0015, 0.0005, 1) if DETAIL["high"] else None,
        move([logo(L * 0.15, "etch", z + thin, 0.004)], (a + b) / 2)[0],
    ]


def filter_cup():
    r = 0.46
    wall = plate(ngon(0, 0, r * 1.03, 16).buffer(0.02).difference(circle(0, 0, 0.13, 4)), 0.34, "dark-steel", 0, 0.05, 3)
    top = lathe([(0, 0.36), (0.03, 0.36), (0.05, 0.33)], "steel", 48, axis="z", at=(0, 0, 0.33))
    hub = plate(circle(0, 0, 0.17, 16).difference(ngon(0, 0, 0.1, 4, 45)), 0.1, "chrome", 0.36, 0.025, 3)
    return [wall, top, hub]


def torque_wrench():
    """Click-type: sealed ratchet head, chrome tube with an oval front, engraved sleeve, locking ring, knurled steel grip."""
    c, L = 0.21, 3.96
    tube_ = lathe([(0.4, 0.072), (0.43, 0.1), (0.47, 0.112), (2.1, 0.112), (2.12, 0.118), (2.5, 0.118), (2.52, 0.112)], "chrome", 56, at=(0, 0, c))
    scale = [plate(rect(2.16 + i * 0.026, 0.0 if i % 5 else -0.018, 2.163 + i * 0.026, 0.045), 0.003, "etch", c + 0.1135, 0) for i in range(13)]
    return move([
        *ratchet_head(1.2, c),
        lathe([(0.36, 0.06), (0.42, 0.06)], "dark-steel", 32, at=(0, 0, c)),
        lathe([(0.33, 0.02), (0.34, 0.03), (0.46, 0.03), (0.47, 0.02)], "dark-steel", 20, axis="y", at=(0.5, -0.4, c)),
        tube_, *scale,
        lathe([(2.5, 0.125), (2.51, 0.142), (2.56, 0.142), (2.57, 0.134), (2.58, 0.134), (2.59, 0.15), (2.6, 0.155)], "chrome", 56, at=(0, 0, c)),
        lathe([(2.6, 0.155), (2.605, 0.162), (2.78, 0.162), (2.79, 0.152)], "chrome", 96, 24, 0.045, at=(0, 0, c)),
        lathe([(2.79, 0.15), (2.8, 0.156), (2.86, 0.156), (2.87, 0.148)], "chrome", 56, at=(0, 0, c)),
        knurl(2.87, 3.85, 0.158, "satin", 0.045, 0.011, (0, 0, c)),
        lathe([(3.84, 0.15), (3.85, 0.16), (3.9, 0.16), (3.91, 0.152)], "chrome", 56, at=(0, 0, c)),
        lathe([(3.9, 0.15), (3.91, 0.156), (3.945, 0.154), (L, 0.13)], "rubber", 48, at=(0, 0, c)),
        move([logo(0.62, "etch", c + 0.112, 0.004, radius=0.112)], 1.2)[0],
    ], -L / 2 + 0.1)


def screwdriver(L=2.3, cross=True):
    """Red core with black cushions on its three broad faces."""
    c, n = 0.17, 72
    shape = [(0, 0.07), (0.015, 0.105), (0.06, 0.13), (0.16, 0.142), (0.42, 0.158), (0.66, 0.148), (0.8, 0.112), (0.88, 0.108), (0.95, 0.122), (0.985, 0.118), (1.0, 0.075)]
    return move([
        lathe(shape, "red-grip", n, 6, 0.10, at=(0, 0, c)),
        lathe([(p, r * 1.022) for p, r in shape[3:7]], "soft-grip", n, 3, 0.16, at=(0, 0, c)),
        lathe([(-0.012, 0.05), (-0.006, 0.075), (0.02, 0.1)], "soft-grip", 32, at=(0, 0, c)),
        lathe([(0.98, 0.066), (1.0, 0.074), (1.05, 0.066), (1.07, 0.036)], "chrome", 28, at=(0, 0, c)),
        lathe([(1.05, 0.034), (L - 0.15, 0.034)], "chrome", 20, at=(0, 0, c)),
        lathe([(L - 0.15, 0.034), (L - 0.09, 0.034), (L - 0.02, 0.012), (L, 0.005)] if cross else [(L - 0.15, 0.034), (L - 0.12, 0.03)], "dark-steel", 24, 4 if cross else 0, 0.3 if cross else 0, at=(0, 0, c)),
        None if cross else plate(Polygon([(L - 0.14, 0.03), (L - 0.06, 0.05), (L, 0.05), (L, -0.05), (L - 0.06, -0.05), (L - 0.14, -0.03)]), 0.014, "dark-steel", c - 0.007, 0.002, 1),
        move([logo(0.3, "white", c + 0.1615, 0.004, radius=0.1615)], 0.42)[0],
    ], -L / 2)


def pliers():
    jaw = Polygon([(-0.02, 0.0), (0.12, 0.17), (0.42, 0.13), (0.78, 0.045), (0.78, 0.006), (0.3, 0.006)])
    pivot = circle(0, 0, 0.2, 16)
    arm = stroke([(-0.02, -0.03), (-0.25, -0.16), (-0.45, -0.2)], 0.17)
    half = union([jaw, pivot, arm]).buffer(0.015)
    other = affinity.scale(half, 1, -1, origin=(0, 0))
    grips = [tube([(-0.36, s * 0.19, 0.1), (-0.7, s * 0.235, 0.1), (-1.1, s * 0.25, 0.1), (-1.5, s * 0.2, 0.1), (-1.72, s * 0.21, 0.1)], 0.088, "red-grip", 16) for s in (-1, 1)]
    return move([
        plate(half, 0.1, "dark-steel", 0.05, 0.02), plate(other, 0.1, "dark-steel", 0.055, 0.02),
        lathe([(0, 0.11), (0.03, 0.11), (0.045, 0.09)], "chrome", 32, axis="z", at=(0, 0, 0.15)), *grips,
        *[plate(rect(0.36 + i * 0.035, -0.02, 0.372 + i * 0.035, 0.022), 0.012, "inside", 0.148, 0) for i in range(11)],
    ], 0.47)


def multimeter():
    w, h = 0.95, 1.65
    body = plate(rect(-w / 2, -h / 2, w / 2, h / 2).buffer(-0.1).buffer(0.14), 0.32, "red-grip", 0, 0.08, 3)
    face = plate(rect(-w / 2 + 0.08, -h / 2 + 0.08, w / 2 - 0.08, h / 2 - 0.08).buffer(-0.06).buffer(0.06), 0.05, "rubber", 0.3, 0.02)
    screen = plate(rect(-0.33, 0.28, 0.33, 0.66), 0.02, "glass", 0.35, 0.008)
    digits = [plate(rect(x, 0.38, x + 0.03, 0.56), 0.003, "paint", 0.369, 0) for x in (-0.2, -0.08, 0.04, 0.16)]
    dial = lathe([(0, 0.27), (0.03, 0.27), (0.045, 0.255)], "dark-steel", 40, axis="z", at=(0, -0.18, 0.345))
    knob = plate(rotate(stroke([(-0.2, -0.18), (0.2, -0.18)], 0.09), 55, origin=(0, -0.18)), 0.07, "rubber", 0.385, 0.02)
    mark = plate(rotate(rect(0.12, -0.19, 0.22, -0.17), 55, origin=(0, -0.18)), 0.006, "paint", 0.455, 0)
    ticks = [plate(rotate(rect(0.3, -0.187, 0.345, -0.173), a, origin=(0, -0.18)), 0.004, "paint", 0.35, 0) for a in range(-50, 235, 24)]
    ports = [lathe([(0, 0.055), (0.02, 0.055), (0.021, 0.03)], m, 24, axis="z", at=(x, -0.66, 0.345)) for x, m in ((-0.2, "steel"), (0, "steel"), (0.2, "red"))]
    lead = lambda s, m: [
        tube([(s * 0.2, -0.66, 0.37), (s * 0.25, -0.95, 0.24), (s * 0.7, -0.98, 0.1), (s * 0.86, -0.3, 0.07), (s * 0.78, 0.2, 0.08)], 0.032, m, 10),
        lathe([(0.15, 0.05), (0.2, 0.062), (0.62, 0.05), (0.64, 0.03)], m, 20, axis="y", at=(s * 0.78, 0, 0.08)),
        lathe([(0.62, 0.016), (0.84, 0.016), (0.88, 0.004)], "chrome", 10, axis="y", at=(s * 0.78, 0, 0.08)),
    ]
    face = [face, move([logo(0.42, "white", 0.35, 0.004)], 0, 0.71)[0]]
    return [body, *face, screen, *digits, dial, knob, mark, *ticks, *ports, *lead(1, "red-grip"), *lead(-1, "rubber")]


def probe():
    c = 0.15
    handle = lathe([(-1.0, 0.09), (-0.96, 0.13), (-0.5, 0.145), (-0.1, 0.12), (0, 0.12), (0.05, 0.08)], "rubber", 40, 10, 0.08, at=(0, 0, c))
    ring = lathe([(-0.02, 0.125), (0, 0.135), (0.06, 0.135), (0.08, 0.1)], "red-grip", at=(0, 0, c))
    rod = tube([(0.05, 0, c), (0.9, 0, c), (1.6, 0, c), (2.0, 0.05, c), (2.35, 0.25, c)], 0.05, "chrome", 14)
    tip = tube([(2.33, 0.24, c), (2.48, 0.33, c)], 0.062, "steel", 14, False)
    stop = lathe([(1.0, 0.055), (1.01, 0.2), (1.05, 0.2), (1.06, 0.055)], "rubber", 32, at=(0, 0, c))
    pts = [(-1.0, 0, c)]
    for i in range(27):
        a = math.radians(-90 + i * 40)
        pts.append((-1.9 + (0.62 - i * 0.004) * math.cos(a), 0.62 + (0.62 - i * 0.004) * math.sin(a), 0.09 + i * 0.012))
    return move([handle, ring, rod, tip, stop, tube(pts, 0.065, "rubber", 12)], 0.0, -0.35)


def pickup():
    arc = union([stroke([(0.05, 0.1), (0.5, 0.28), (0.95, 0.16), (1.0, 0.02)], 0.17), stroke([(0.05, 0.05), (-0.85, 0.3)], 0.17)])
    low = affinity.scale(arc, 1, -1, origin=(0, 0))
    return move([
        plate(arc, 0.2, "red-grip", 0.02, 0.05, 3), plate(low, 0.2, "rubber", 0, 0.05, 3),
        lathe([(0, 0.1), (0.05, 0.1), (0.07, 0.07)], "chrome", 24, axis="z", at=(0.0, 0, 0.2)),
        tube([(-0.8, -0.28, 0.1), (-1.1, -0.36, 0.07), (-1.15, 0.0, 0.06), (-0.75, 0.55, 0.06), (0.2, 0.62, 0.06)], 0.04, "rubber", 10),
    ], 0.1)


def cone():
    return [lathe([(0, 0.52), (0.05, 0.55), (0.12, 0.5), (0.13, 0.42), (0.2, 0.4), (0.21, 0.32), (0.29, 0.3), (0.3, 0.22), (0.4, 0.19), (0.42, 0.15), (0.41, 0.11), (0.2, 0.1)], "rubber", 48, axis="z")]


def clamp(mat):
    top = Polygon([(0, 0.02), (0.1, 0.1), (0.5, 0.17), (0.72, 0.07), (0.78, 0.0), (0.6, 0.03), (0.4, 0.03)]).union(stroke([(0.1, 0.05), (-0.4, 0.2)], 0.12))
    return [plate(top.buffer(0.012), 0.16, mat, 0, 0.035), plate(affinity.scale(top, 1, -1, origin=(0, 0)).buffer(0.012), 0.16, mat, 0.01, 0.035),
            lathe([(0, 0.075), (0.03, 0.075)], "brass", 20, axis="z", at=(0.12, 0, 0.16))]


def jump_leads():
    out = []
    for s, mat in ((1, "red-grip"), (-1, "rubber")):
        coil = []
        for i in range(24):
            a = math.radians(i * 45 + (0 if s > 0 else 25))
            coil.append((1.05 * math.cos(a), 0.62 * math.sin(a), 0.12 + i * 0.011 + (0 if s > 0 else 0.02)))
        out.append(tube([(1.8, s * 0.55, 0.14), (1.45, s * 0.5, 0.14), *coil, (-1.4, s * 0.45, 0.2), (-1.7, s * 0.5, 0.14)], 0.075, mat, 12))
        out += move(clamp(mat), 2.0, s * 0.5, 0.05)
        out += move(clamp(mat), -1.95, s * 0.5, 0.05, 180)
    return out


def strap():
    pts, r = [], 0.16
    for i in range(150):
        a = i * 0.21
        rr = r + a * 0.0142
        pts.append((rr * math.cos(a), rr * math.sin(a)))
    band = plate(LineString(pts).buffer(0.026, 2, cap_style=2), 0.5, "webbing", 0, 0.008, 1)
    a = pts[-1]
    tail = plate(LineString([a, (0.25, 0.68), (0.85, 0.66)]).buffer(0.03, 3, cap_style=2), 0.5, "webbing", 0, 0.008, 1)
    hook = tube([(0.8, 0.66, 0.25), (1.05, 0.66, 0.25), (1.45, 0.62, 0.25), (1.62, 0.36, 0.25), (1.4, 0.14, 0.25), (1.16, 0.26, 0.25)], 0.07, "chrome", 14)
    return move([band, tail, hook], -0.35, -0.1)


def plug_tool(tip="spiral"):
    c = 0.15
    handle = lathe([(-0.55, 0.08), (-0.52, 0.12), (0, 0.15), (0.52, 0.12), (0.55, 0.08)], "red-grip", 40, 8, 0.1, axis="y", at=(0, 0, c))
    shaft = lathe([(0.1, 0.06), (0.3, 0.05), (1.3, 0.05), (1.5, 0.008)] if tip != "spiral" else [(0.1, 0.06), (0.3, 0.05)] + [(0.7 + i * 0.03, 0.05 if i % 2 else 0.034) for i in range(24)] + [(1.5, 0.008)], "chrome", 16, at=(0, 0, c))
    return move([handle, shaft], -0.65)


def torch():
    c = 0.21
    return move([
        lathe([(0, 0.13), (0.03, 0.155), (0.3, 0.155), (0.33, 0.145)], "rubber", 40, at=(0, 0, c)),
        lathe([(0.33, 0.15), (1.2, 0.15), (1.25, 0.14)], "dark-steel", 60, 20, 0.06, at=(0, 0, c)),
        lathe([(1.25, 0.15), (1.4, 0.2), (1.62, 0.205), (1.64, 0.18)], "rubber", 40, at=(0, 0, c)),
        lathe([(1.62, 0.17), (1.65, 0.17)], "glass", 32, at=(0, 0, c)),
        lathe([(0.27, 0.157), (0.28, 0.163), (0.32, 0.163), (0.33, 0.157)], "red", 40, at=(0, 0, c)),
        block(0.16, 0.09, 0.03, "red-grip", (0.85, 0, c + 0.135), 0.01),
    ], -0.82)


def body_hammer():
    c = 0.17
    handle = lathe([(0, 0.07), (0.02, 0.095), (0.3, 0.105), (0.7, 0.08), (1.4, 0.07), (2.3, 0.062)], "wood", 28, at=(0, 0, c))
    face = lathe([(-0.62, 0.1), (-0.6, 0.19), (-0.54, 0.2), (-0.46, 0.14), (-0.2, 0.085), (-0.12, 0.11), (0.12, 0.11), (0.2, 0.08), (0.6, 0.05), (0.84, 0.02)], "chrome", 40, axis="y", at=(2.3, 0, c + 0.03))
    return move([handle, face, lathe([(2.38, 0.05), (2.44, 0.05)], "wood", 16, at=(0, 0, c + 0.03))], -1.25)


def dolly():
    shape = Polygon([(-0.6, -0.28), (0.45, -0.34), (0.62, -0.05), (0.5, 0.26), (0.05, 0.36), (-0.35, 0.18), (-0.62, 0.1)]).buffer(-0.12).buffer(0.16, 10)
    return [plate(shape, 0.5, "steel", 0, 0.15, 6)]


def spray_gun():
    grip = stroke([(-0.25, -0.05), (-0.55, -1.0)], 0.3)
    body = union([stroke([(-0.5, 0), (0.42, 0)], 0.34), grip, stroke([(-0.35, 0.05), (-0.6, 0.2)], 0.14)]).buffer(-0.05).buffer(0.05)
    trigger = stroke([(0.02, -0.12), (-0.02, -0.42), (0.02, -0.72)], 0.09)
    return move([
        plate(body, 0.24, "chrome", 0.12, 0.08, 4), plate(trigger, 0.1, "steel", 0.19, 0.03),
        lathe([(0.4, 0.13), (0.46, 0.19), (0.6, 0.19), (0.62, 0.16)], "red", 40, 20, 0.06, at=(0, 0, 0.24)),
        lathe([(0.6, 0.15), (0.68, 0.14), (0.7, 0.05)], "brass", 32, at=(0, 0, 0.24)),
        lathe([(-0.72, 0.07), (-0.7, 0.09), (-0.55, 0.09), (-0.5, 0.06)], "dark-steel", 30, 12, 0.08, at=(0, 0, 0.24)),
        lathe([(0.12, 0.09), (0.2, 0.09), (0.24, 0.14), (0.3, 0.34), (0.4, 0.4), (1.02, 0.4), (1.03, 0.42), (1.1, 0.42), (1.14, 0.38)], "dark-steel", 48, axis="y", at=(0.12, 0, 0.4)),
        lathe([(-1.22, 0.05), (-1.2, 0.07), (-1.08, 0.07), (-1.06, 0.09), (-1.0, 0.09)], "brass", 20, axis="y", at=(-0.6, 0, 0.24)),
    ], 0.05, 0.02)


def sanding_block():
    return [block(1.25, 0.62, 0.1, "paper", (0, 0, 0), 0.015), block(1.2, 0.58, 0.24, "rubber", (0, 0, 0.09), 0.08, 4)]


def piston():
    c, r = 0.42, 0.42
    prof = [(-0.42, r - 0.07), (-0.4, r - 0.005), (0.16, r)]
    for z in (0.18, 0.27):
        prof += [(z, r), (z + 0.004, r - 0.035), (z + 0.036, r - 0.035), (z + 0.04, r)]
    prof += [(0.4, r), (0.42, r - 0.02), (0.46, r * 0.6), (0.475, 0.0)]
    return [lathe(prof, "steel", 56, at=(0, 0, c)),
            lathe([(0.182, r - 0.006), (0.219, r - 0.006)], "dark-steel", 56, at=(0, 0, c)), lathe([(0.272, r - 0.006), (0.309, r - 0.006)], "dark-steel", 56, at=(0, 0, c)),
            plate(circle(-0.12, 0, 0.15, 16).difference(circle(-0.12, 0, 0.1, 16)), 0.06, "chrome", c + r - 0.045, 0.015),
            lathe([(0, 0.101), (0.004, 0.101)], "inside", 24, axis="z", at=(-0.12, 0, c + r - 0.006))]


def piston_rings():
    out = []
    for i, (x, y) in enumerate(((0, 0), (0.2, 0.1))):
        ring = circle(x, y, 0.42, 24).difference(circle(x, y, 0.375, 24)).difference(rotate(rect(x + 0.2, y - 0.02, x + 0.6, y + 0.02), 40 + i * 70, origin=(x, y)))
        out.append(plate(ring, 0.05, "chrome", 0.0 + i * 0.05, 0.012))
    return move(out, -0.1, -0.05)


def puller():
    c = 0.26
    return move([
        lathe([(-0.55, 0.2), (-0.53, 0.235)] + [(-0.5 + i * 0.03, 0.24 if i % 2 else 0.215) for i in range(16)] + [(0.0, 0.24)], "dark-steel", 40, at=(0, 0, c)),
        lathe([(0.0, 0.3), (0.03, 0.32), (0.26, 0.32), (0.29, 0.29)], "steel", 6, at=(0, 0, c), smooth=20),
        lathe([(0.28, 0.1)] + [(0.3 + i * 0.026, 0.105 if i % 2 else 0.088) for i in range(26)] + [(1.0, 0.1)], "chrome", 28, at=(0, 0, c)),
        lathe([(1.0, 0.12), (1.02, 0.19), (1.24, 0.19), (1.26, 0.15)], "chrome", 6, at=(0, 0, c), smooth=20),
        lathe([(-0.72, 0.05), (-0.55, 0.08)], "chrome", 20, at=(0, 0, c)),
    ], -0.27)


def feeler():
    out = []
    for i in range(7):
        blade = rotate(Polygon([(-0.1, -0.075), (1.5, -0.062), (1.56, 0), (1.5, 0.062), (-0.1, 0.075)]), 8 + i * 13, origin=(0, 0))
        out.append(plate(blade, 0.014, "steel" if i % 2 else "chrome", 0.045 + i * 0.018, 0.003, 1))
    case = stroke([(0.0, 0), (1.2, 0)], 0.27)
    out += [plate(case, 0.035, "dark-steel", 0.0, 0.01), plate(rotate(stroke([(0, 0), (1.15, 0)], 0.27), 1, origin=(0, 0)), 0.035, "dark-steel", 0.175, 0.01),
            lathe([(0, 0.09), (0.03, 0.09), (0.045, 0.07)], "chrome", 28, 14, 0.08, axis="z", at=(0, 0, 0.205))]
    return move(out, -0.62, -0.5)


def spark_plug():
    c = 0.17
    return move([
        lathe([(0, 0.05), (0.02, 0.065), (0.1, 0.065), (0.12, 0.045), (0.16, 0.045)], "steel", 24, at=(0, 0, c)),
        lathe([(0.15, 0.08)] + [(0.18 + i * 0.045, 0.105 if i % 2 else 0.088) for i in range(8)] + [(0.52, 0.11), (0.58, 0.12)], "ceramic", 32, at=(0, 0, c)),
        lathe([(0.56, 0.14), (0.58, 0.165), (0.78, 0.165), (0.8, 0.14)], "chrome", 6, at=(0, 0, c), smooth=20),
        lathe([(0.8, 0.13), (0.82, 0.15), (0.87, 0.15), (0.88, 0.1)] + [(0.89 + i * 0.022, 0.1 if i % 2 else 0.086) for i in range(16)] + [(1.24, 0.09)], "chrome", 32, at=(0, 0, c)),
        lathe([(1.24, 0.04), (1.29, 0.03)], "ceramic", 16, at=(0, 0, c)), lathe([(1.28, 0.014), (1.33, 0.014)], "brass", 10, at=(0, 0, c)),
        tube([(1.22, 0.08, c), (1.34, 0.08, c), (1.37, 0.06, c), (1.365, -0.02, c)], 0.018, "steel", 8, False),
    ], -0.68)


def jets():
    out = []
    for i, L in enumerate((0.72, 0.52, 0.42, 0.34)):
        y = (i - 1.5) * 0.27
        prof = [(0, 0.05), (0.01, 0.075), (0.09, 0.075), (0.1, 0.05)] + [(0.11 + k * 0.018, 0.058 if k % 2 else 0.046) for k in range(8)] + [(0.27, 0.04), (L, 0.034), (L + 0.01, 0.02)]
        out.append(move(lathe(prof, "brass", 20, at=(0, 0, 0.09)), -L / 2, y))
    return out


def keys():
    blade = union([rect(0, -0.05, 0.72, 0.05), Polygon([(0.72, -0.05), (0.8, 0), (0.72, 0.05)])]).difference(union([ngon(0.2 + i * 0.13, 0.06, 0.035, 3, 90) for i in range(4)]))
    head = union([circle(-0.24, 0, 0.24, 16), rect(-0.2, -0.11, 0.04, 0.11)]).difference(circle(-0.36, 0, 0.055))
    tag = Polygon([(0, 0.4), (0.44, 0.24), (0.44, -0.24), (0, -0.4), (-0.44, -0.24), (-0.44, 0.24)])
    inner = affinity.scale(tag, 0.84, 0.84)
    a = [plate(blade, 0.05, "chrome", 0.04, 0.008), plate(head, 0.13, "rubber", 0, 0.04, 3)]
    b = [plate(blade, 0.05, "chrome", 0.04, 0.008), plate(head, 0.13, "rubber", 0, 0.04, 3)]
    move(a, 0.36, 0, 0.06, -8), move(b, 0.36, 0, 0.0, 28)
    ring = [(0.17 * math.cos(t * math.pi / 8) - 0.1, 0.17 * math.sin(t * math.pi / 8), 0.1) for t in range(17)]
    label = [plate(tag.difference(circle(0.32, 0, 0.05)), 0.07, "red", 0, 0.02), plate(inner.difference(circle(0.32, 0, 0.07)), 0.012, "paint", 0.066, 0.003, 1), plate(rect(-0.37, -0.05, 0.22, 0.05), 0.006, "red", 0.078, 0)]
    move(label, -0.62)
    return move([*a, *b, tube(ring, 0.022, "chrome", 8), *label], 0.1)


def tie_down():
    pts = []
    for i in range(130):
        a = i * 0.21
        rr = 0.12 + a * 0.0165
        pts.append((rr * math.cos(a), rr * math.sin(a)))
    band = plate(LineString(pts).buffer(0.03, 2, cap_style=2), 0.55, "webbing", 0, 0.008, 1)
    side = Polygon([(0, -0.02), (0.25, 0.16), (1.15, 0.12), (1.3, 0), (1.15, -0.1), (0.2, -0.14)]).buffer(0.03)
    plates = [plate(side, 0.05, "chrome", z, 0.015) for z in (0.02, 0.5)]
    teeth = [plate(star(0.32, 0, 0.17, 12, 0.22), 0.03, "steel", z, 0.006, 1) for z in (0.08, 0.46)]
    pins = [lathe([(0.02, r), (0.56, r)], "chrome", 20, axis="z", at=(x, 0, 0)) for x, r in ((0.32, 0.08), (0.95, 0.06))]
    grip = plate(rect(1.02, -0.12, 1.34, 0.14).buffer(0.02), 0.5, "rubber", 0.04, 0.04, 3)
    lead = plate(LineString([pts[-1], (0.45, 0.25), (0.95, 0.06)]).buffer(0.03, 3, cap_style=2), 0.44, "webbing", 0.06, 0.008, 1)
    return move([band, *move([*plates, *teeth, *pins, grip], 0.55, 0.02), lead], -0.65)


def clipboard():
    w, h = 1.75, 2.35
    lines = [plate(rect(-0.66, 0.55 - i * 0.24, 0.66 - (0.5 if i in (2, 5) else 0), 0.565 - i * 0.24), 0.002, "rubber", 0.092, 0) for i in range(7)]
    clip = plate(rect(-0.42, 0.93, 0.42, 1.13).buffer(-0.04).buffer(0.05), 0.08, "chrome", 0.09, 0.03, 3)
    pen = [lathe([(-0.7, 0.03), (-0.68, 0.045), (0.5, 0.045), (0.55, 0.035), (0.68, 0.01)], "rubber", 20, axis="y", at=(0.72, -0.25, 0.14)),
           lathe([(-0.7, 0.047), (-0.35, 0.047)], "red", 20, axis="y", at=(0.72, -0.25, 0.14))]
    return [plate(rect(-w / 2, -h / 2, w / 2, h / 2).buffer(-0.06).buffer(0.06), 0.06, "wood", 0, 0.015), plate(rect(-0.78, -1.08, 0.78, 1.0), 0.03, "paper", 0.06, 0.004, 1), *lines, clip, *pen]
