"""The three machines of the tools section, at one scale: tyre changer, motorcycle lift, wheel balancer.
Typical equipment of each kind, drawn after the official manuals and catalogues listed in README.md; no particular model.

    blender -b -P scripts/chest/machines.py -- --out DIR [--shapely DIR] [--samples 192] [--only machines,changer,lift,balancer]
"""
import argparse
import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

args = argparse.ArgumentParser()
args.add_argument("--out", required=True)
args.add_argument("--shapely", default="")
args.add_argument("--samples", type=int, default=192)
args.add_argument("--scale", type=float, default=1)
args.add_argument("--only", default="machines,changer,lift,balancer")
args = args.parse_args(sys.argv[sys.argv.index("--") + 1:])
sys.path[:0] = [p for p in (args.shapely, os.path.dirname(os.path.abspath(__file__))) if p]
from shapes import *  # noqa: E402,F403
from shapes import DETAIL  # noqa: E402
from photo import bumpy, cycles, lamp, world  # noqa: E402

DETAIL["high"] = True
MATERIALS.update({
    "machine-red": ((0.50, 0.006, 0.018), 0, 0.3, 0.6),
    "machine-black": ((0.020, 0.0205, 0.023), 0, 0.36, 0.25),
    "cast": ((0.42, 0.43, 0.45), 1, 0.42, 0),
    "display": ((0.02, 0.022, 0.026), 0, 0.08, 1),
    "key": ((0.22, 0.225, 0.235), 0, 0.5, 0),
    "white": ((0.82, 0.82, 0.80), 0, 0.4, 0),
    "floor": ((0.026, 0.027, 0.030), 0, 0.4, 0),
})


def turned(ob, x=0, y=0, z=0, at=(0, 0, 0)):
    """Turns a finished part (degrees, x then y then z) and puts it at a place."""
    m = Matrix.Translation(at)
    for angle, axis in ((z, "Z"), (y, "Y"), (x, "X")):
        m = m @ Matrix.Rotation(math.radians(angle), 4, axis)
    apply_modifiers(ob)
    ob.data.transform(m)
    return ob


def upright(shape, depth, mat, y=0.0, r=0.03):
    """A shape drawn in x and z, extruded backwards from y."""
    return turned(plate(shape, depth, mat, 0, r), 90, at=(0, y + depth, 0))


def sideways(shape, width, mat, x=0.0, r=0.03):
    """A shape drawn in y and z, extruded to the right from x."""
    return turned(turned(plate(shape, width, mat, 0, r), 90), 0, 0, 90, at=(x, 0, 0))


def bar(a, b, w, h, mat, r=0.04):
    """A box section from a to b; w sideways, h across it."""
    a, b = Vector(a), Vector(b)
    ob = block(w, (b - a).length, h, mat, (0, 0, -h / 2), r)
    q = (b - a).to_track_quat("Y", "Z").to_matrix().to_4x4()
    ob.data.transform(Matrix.Translation((a + b) / 2) @ q)
    return ob


def bolts(places, r=0.11, axis="y", d=-1):
    return [lathe([(0, r), (0.05 * d, r), (0.08 * d, r * 0.75)], "chrome", 6, axis=axis, at=p, smooth=10) for p in places]


def changer():
    red, black = "machine-red", "machine-black"
    obs = [
        block(6.2, 0.9, 0.35, red, (0, -2.7, 0), 0.06), block(6.2, 0.9, 0.35, red, (0, 2.6, 0), 0.06),
        block(5.0, 5.4, 4.7, red, (0, 0, 1.3), 0.22, 4), block(5.0, 4.6, 1.1, red, (0, 0.4, 0.3), 0.06),
        block(4.5, 0.9, 0.95, "inside", (0, -2.1, 0.34), 0.03),
        # the sloping top
        upright(Polygon([(-2.5, 5.9), (2.5, 5.9), (1.75, 6.75), (-1.75, 6.75)]), 4.6, red, -2.3, 0.1),
        # pedal cover
        sideways(Polygon([(-2.7, 3.55), (-3.0, 3.45), (-3.55, 1.75), (-3.4, 1.55), (-2.7, 1.55)]), 4.6, black, -2.3, 0.08),
    ]
    for i in range(4):
        x = -1.62 + i * 1.08
        obs += [block(0.62, 1.5, 0.16, black, (x, -3.35, 0.72), 0.06), block(0.22, 0.9, 0.2, black, (x, -2.6, 0.7), 0.03)]
        obs += [turned(lathe([(0, 0.21), (0.02, 0.21), (0.02, 0.15), (0.0, 0.15)], "white", 32, axis="z"), 108.5, at=(x, -3.31, 2.6))]
        obs += [block(0.06, 0.02, 0.12 + 0.05 * i, "white", (x, -3.335, 2.5), 0)]
    mark = stand(logo(3.3, "white", 0, 0.03))
    mark.data.transform(Matrix.Translation((0, -2.72, 4.75)))
    obs.append(mark)
    # turntable
    obs += [
        lathe([(6.7, 1.5), (6.95, 1.5), (7.05, 1.25), (7.5, 1.15), (7.6, 1.35)], "cast", 64, axis="z"),
        lathe([(7.6, 2.95), (7.66, 3.05), (7.86, 3.05), (7.92, 2.98), (7.92, 0.75), (7.8, 0.7), (7.8, 0.1)], "steel", 128, axis="z"),
        lathe([(7.55, 0.5), (7.95, 0.5), (8.0, 0.42)], "dark-steel", 48, axis="z"),
    ]
    for i in range(4):
        a = 45 + 90 * i
        slot = block(1.9, 0.34, 0.03, "inside", (1.95, 0, 7.915), 0)
        jaw = plate(Polygon([(1.9, -0.42), (2.9, -0.34), (3.2, -0.2), (3.2, 0.2), (2.9, 0.34), (1.9, 0.42)]), 0.2, black, 7.94, 0.03)
        claw = turned(plate(Polygon([(0, 0), (0.75, 0), (0.62, 0.22), (0.42, 0.3), (0.32, 0.72), (0.05, 0.78), (0.0, 0.5)]), 0.5, black, -0.25, 0.04), 90, at=(2.45, 0, 8.12))
        obs += [turned(o, 0, 0, a) for o in (slot, jaw, claw, lathe([(8.14, 0.12), (8.24, 0.12), (8.27, 0.09)], "chrome", 6, axis="z", at=(2.15, 0, 0)))]
    # tilting column, arm and the bar with the mounting head
    obs += [
        block(2.0, 1.5, 0.9, black, (-0.2, 3.3, 1.4), 0.08), block(1.25, 1.25, 13.0, black, (-0.2, 3.7, 1.9), 0.1),
        block(1.5, 1.5, 1.9, black, (-0.2, 3.7, 13.6), 0.14, 3), bar((-0.2, 3.7, 14.55), (-0.2, 0.75, 14.55), 0.95, 1.0, black, 0.09),
        block(1.25, 1.35, 2.1, black, (-0.2, 0.45, 13.5), 0.2, 4), bar((0.85, 3.4, 5.0), (0.85, 3.4, 9.5), 0.5, 0.5, "dark-steel"),
        lathe([(8.9, 0.24), (18.0, 0.24), (18.05, 0.2)], "satin", 6, axis="z", at=(-0.2, 0.4, 0), smooth=10),
        lathe([(16.6, 0.36), (16.65, 0.42), (18.1, 0.42), (18.35, 0.3)], black, 40, axis="z", at=(-0.2, 0.4, 0)),
        tube([(-0.65, -0.1, 14.9), (-1.0, -0.6, 14.6), (-1.0, -0.6, 13.4), (-0.65, -0.1, 13.0)], 0.13, "rubber", 14),
        # the head itself: a hooked casting that lifts the bead over the rim
        turned(plate(Polygon([(-0.7, -0.1), (-0.45, -0.34), (0.3, -0.36), (0.85, -0.12), (0.92, 0.1), (0.5, 0.2), (0.1, 0.42), (-0.4, 0.36)]), 0.36, "steel", 0, 0.1, 4), 12, 6, -20, at=(-0.2, 0.25, 8.62)),
        lathe([(8.85, 0.36), (9.3, 0.36), (9.4, 0.28)], "steel", 32, axis="z", at=(-0.2, 0.4, 0)),
    ]
    # helper arm on its own mast at the right
    obs += [
        block(1.0, 1.0, 13.8, black, (2.55, 3.9, 1.2), 0.08), block(1.35, 1.35, 1.6, black, (2.55, 3.9, 10.4), 0.12, 3),
        lathe([(5.2, 0.5), (5.3, 0.55), (9.1, 0.55), (9.2, 0.5)], "aluminium", 48, axis="z", at=(3.6, 4.2, 0)),
        lathe([(9.2, 0.16), (10.8, 0.16)], "chrome", 24, axis="z", at=(3.6, 4.2, 0)),
        tube([(2.55, 3.3, 11.6), (3.9, 2.2, 11.6), (4.4, 0.8, 11.6), (3.4, -0.5, 11.6), (2.3, -0.8, 11.6)], 0.27, black, 20),
        tube([(2.55, 3.3, 10.9), (3.9, 2.2, 10.9), (4.4, 0.8, 10.9), (3.4, -0.5, 10.9), (2.3, -0.8, 10.9)], 0.27, black, 20),
        block(0.7, 0.7, 1.5, black, (2.2, -0.8, 10.45), 0.12, 3), lathe([(9.2, 0.16), (10.5, 0.16)], "chrome", 24, axis="z", at=(2.2, -0.8, 0)),
        lathe([(8.55, 0.2), (8.62, 0.42), (9.1, 0.42), (9.2, 0.25)], "rubber", 40, axis="z", at=(2.2, -0.8, 0)),
        block(1.1, 0.7, 1.3, black, (4.3, 0.7, 11.95), 0.12, 3), block(0.34, 0.05, 0.34, "white", (4.3, 0.34, 12.5), 0.02),
        lathe([(0, 0.13), (-0.1, 0.13), (-0.5, 0.05), (-0.75, 0.13)], "rubber", 24, axis="y", at=(4.3, 0.33, 12.25)),
        tube([(4.3, 0.9, 13.2), (4.1, 1.4, 14.1), (3.4, 2.6, 14.6), (2.7, 3.7, 14.4)], 0.07, "rubber", 10),
    ]
    # bead breaker at the right side
    obs += [
        sideways(rect(-1.0, 1.7, 1.7, 5.4), 0.22, "rubber", 2.5, 0.05), *[sideways(rect(-0.9, 1.95 + i * 0.42, 1.6, 2.15 + i * 0.42), 0.12, "rubber", 2.68, 0.03) for i in range(8)],
        tube([(2.6, 3.0, 2.6), (4.4, 2.9, 2.7), (5.3, 1.6, 2.9), (5.2, 0.4, 3.2)], 0.3, black, 20),
        turned(plate(Polygon([(-1.1, 0), (1.1, 0), (0.8, 1.5), (0.3, 2.1), (-0.3, 2.1), (-0.8, 1.5)]), 0.16, "steel", 0, 0.04), 90, 8, 90, at=(4.55, 0.4, 2.3)),
        bar((5.0, 0.4, 3.5), (4.6, 0.4, 3.7), 0.4, 0.4, black), tube([(5.25, 0.5, 3.2), (5.5, 0.2, 4.6), (5.55, 0.1, 5.9)], 0.11, black, 14),
        tube([(5.55, 0.1, 5.5), (5.55, 0.1, 6.3)], 0.17, "rubber", 16),
        tube([(-1.1, 3.3, 5.2), (-1.7, 3.9, 8), (-1.3, 4.3, 12), (-0.6, 4.2, 14.2)], 0.08, "rubber", 10),
    ]
    return obs + bolts([(-2.15, -2.72, 5.55), (2.15, -2.72, 5.55), (-2.15, -2.72, 3.95), (2.15, -2.72, 3.95)], 0.09)


def wheel(r=3.15):
    """A laced motorcycle wheel with its axle along x, centred."""
    c = "chrome"
    tread = [(-0.62, r - 0.5), (-0.72, r - 0.34), (-0.66, r - 0.14), (-0.42, r - 0.03), (0, r), (0.42, r - 0.03), (0.66, r - 0.14), (0.72, r - 0.34), (0.62, r - 0.5)]
    side = [(-0.44, r - 0.98), (-0.56, r - 0.9)]
    obs = [
        lathe([(-0.4, r - 1.0), *side, *tread, (0.56, r - 0.9), (0.44, r - 0.98), (0.4, r - 1.0), (0.3, r - 0.94), (-0.3, r - 0.94), (-0.4, r - 1.0)], "tyre", 160),
        lathe([(-0.47, r - 0.92), (-0.5, r - 0.98), (-0.44, r - 1.04), (-0.22, r - 1.1), (-0.14, r - 1.2), (0.14, r - 1.2), (0.22, r - 1.1), (0.44, r - 1.04), (0.5, r - 0.98), (0.47, r - 0.92), (0.4, r - 0.9), (0.2, r - 1.02), (-0.2, r - 1.02), (-0.4, r - 0.9), (-0.47, r - 0.92)], c, 160),
        lathe([(-0.62, 0.3), (-0.6, 0.5), (-0.5, 0.52), (-0.45, 0.34), (0.45, 0.34), (0.5, 0.52), (0.6, 0.5), (0.62, 0.3)], "aluminium", 64),
    ]
    n = 36
    for i in range(n):
        a = 2 * math.pi * i / n
        s = -1 if i % 2 else 1
        b = a + (0.55 if i % 4 < 2 else -0.55)
        obs.append(tube([(s * 0.55, 0.45 * math.cos(a), 0.45 * math.sin(a)), (s * 0.06, (r - 1.16) * math.cos(b), (r - 1.16) * math.sin(b))], 0.021, c, 8, False))
    # tread blocks: grooves cut to the left and right in turn
    for i in range(56):
        a = 360 * i / 56
        s = -1 if i % 2 else 1
        g = turned(block(0.62, 0.05, 0.05, "inside", (0, 0, 0), 0.0), 0, s * 13, 24 * s, at=(s * 0.33, 0, r - 0.055))
        obs.append(turned(g, a))
    return obs


def balancer():
    red, black = "machine-red", "machine-black"
    foot = Polygon([(-3.0, 0.0), (0.4, 0.0), (0.4, 7.2), (-0.8, 7.2), (-3.0, 1.7)])
    obs = [
        upright(foot, 3.6, red, -1.8, 0.06), block(2.0, 3.0, 7.0, red, (1.2, 0.15, 0.2), 0.05), block(5.4, 4.6, 0.55, red, (2.4, -0.2, 0.1), 0.08),
        # black body with the wordmark
        upright(Polygon([(-3.3, 7.9), (0.35, 7.9), (0.35, 6.2), (-0.8, 6.0), (-1.55, 4.7)]), 3.3, black, -1.65, 0.06),
        block(2.3, 2.6, 1.3, black, (1.55, 0.1, 6.2), 0.16, 3),
        block(1.3, 0.7, 0.2, black, (2.6, -2.75, 0.32), 0.08),
        *[block(0.06, 0.55, 0.03, "rubber", (2.15 + i * 0.15, -2.78, 0.51), 0) for i in range(7)],
    ]
    mark = stand(logo(1.4, "white", 0, 0.02))
    mark.data.transform(Matrix.Translation((-2.02, -1.67, 7.3)))
    obs.append(mark)
    obs += bolts([(0.05, -1.82, 6.7), (0.05, -1.82, 6.1), (0.05, -1.82, 5.5)], 0.08)
    # weight tray: drawn flat, then tipped towards the mechanic
    outline = Polygon([(-3.6, -0.9), (-2.4, -1.9), (1.7, -1.9), (2.35, -1.2), (2.35, 1.75), (1.9, 2.1), (-3.7, 2.1), (-4.25, 1.5)])
    holes = [box(-3.55 + i * 1.16, 0.62, -2.52 + i * 1.16, 1.72) for i in range(3)] + [box(-3.2 + i * 1.12, -0.62, -2.2 + i * 1.12, 0.45) for i in range(3)]
    dish = Polygon([(-2.0, -1.62), (1.35, -1.62), (1.35, -0.86), (-2.6, -0.86)])
    cup = circle(-3.0 + 3.35, 1.18, 0.4, 24)
    top = outline.difference(unary_union([h.buffer(-0.07).buffer(0.07) for h in [*holes, dish, cup]]))
    tray = [plate(top, 0.85, black, 0, 0.07, 3), plate(outline.buffer(-0.08), 0.12, black, -0.05, 0.03)]
    tray += [block(0.1, 0.62, 0.05, "rubber", (-1.9 + i * 0.27, -1.24, 0.08), 0) for i in range(12)]
    # console
    con = [block(1.95, 1.75, 0.5, black, (0, 0, 0), 0.1, 3), block(1.6, 0.68, 0.03, "display", (0, 0.4, 0.49), 0.02)]
    con += [block(0.27, 0.15, 0.05, "key" if (i, j) != (4, 1) else red, (-0.62 + i * 0.31, -0.2 - j * 0.25, 0.49), 0.03) for i in range(5) for j in range(2)]
    seg = [text_line("0.00", 0.34, (-0.38, 0.4, 0.525)), text_line("0.00", 0.34, (0.4, 0.4, 0.525))]
    tray += [turned(o, 24, at=(1.28, 0.85, 0.72)) for o in con + seg]
    obs += [turned(o, 24, at=(-0.1, 0.0, 8.15)) for o in tray]
    # shaft, wheel, quick nut
    obs += [
        lathe([(2.6, 0.62), (2.7, 0.7), (3.3, 0.7), (3.4, 0.55), (3.5, 0.36)], black, 48, at=(0, 0.1, 6.85)),
        lathe([(3.4, 0.36), (4.1, 0.36), (4.15, 0.16), (6.9, 0.16), (6.95, 0.12)], "chrome", 40, at=(0, 0.1, 6.85)),
        lathe([(5.0, 0.55), (5.1, 0.62), (5.45, 0.5), (5.7, 0.3)], black, 40, at=(0, 0.1, 6.85)),
        *[turned(o, 90 * i + 20, at=(0, 0.1, 6.85)) for i in range(2) for o in [bar((5.55, 0, -0.8), (5.55, 0, 0.8), 0.24, 0.2, black, 0.07)]],
        # the arm that measures the distance
        lathe([(1.9, 0.09), (3.3, 0.09)], "chrome", 20, at=(0, -1.05, 8.0)), lathe([(3.3, 0.16), (3.4, 0.2), (3.6, 0.2), (3.7, 0.1)], "rubber", 24, at=(0, -1.05, 8.0)),
    ]
    return obs + [turned(o, 7, at=(4.55, 0.1, 6.85)) for o in wheel()]


def text_line(value, size, at):
    cu = bpy.data.curves.new("digits", "FONT")
    cu.body, cu.size, cu.align_x, cu.align_y, cu.extrude = value, size, "CENTER", "CENTER", 0.002
    ob = bpy.data.objects.new("digits", cu)
    bpy.context.collection.objects.link(ob)
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(ob)
    ob = bpy.data.objects.new("digits", me)
    bpy.context.collection.objects.link(ob)
    ob.data.transform(Matrix.Translation(at))
    m = bpy.data.materials.get("led") or bpy.data.materials.new("led")
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Emission Color"].default_value, b.inputs["Emission Strength"].default_value = (1, 0.06, 0.04, 1), 2.6
    ob.data.materials.clear()
    ob.data.materials.append(m)
    return ob


def lift(h=7.4):
    """Scissor table: a frame on the floor, crossed legs, a plate of 220 by 80 cm with a wheel clamp and a ramp."""
    black = "machine-black"
    w, d = 3.35, 0.36
    obs = [bar((-9.4, s * w, 0.45), (9.4, s * w, 0.45), 0.7, 0.75, black, 0.06) for s in (-1, 1)]
    obs += [bar((x, -w, 0.45), (x, w, 0.45), 0.8, 0.7, black, 0.06) for x in (-9.1, 9.1)]
    lo, up, span = 0.95, h - 0.75, 7.3
    for s in (-1, 1):
        obs += [bar((-span, s * (w - 0.12), lo), (span, s * (w - 0.12), up), 0.42, 0.95, black, 0.07), bar((span, s * (w - 0.62), lo), (-span, s * (w - 0.62), up), 0.42, 0.95, black, 0.07)]
        obs += [lathe([(0, 0.42), (s * 0.28, 0.42), (s * 0.34, 0.3)], "chrome", 40, axis="y", at=(0, s * (w + 0.06), (lo + up) / 2))]
        for x, z in ((-span, lo), (span, lo), (-span, up), (span, up)):
            obs += [lathe([(0, 0.3), (s * 0.2, 0.3), (s * 0.24, 0.2)], "chrome", 32, axis="y", at=(x, s * (w + 0.06), z))]
    obs += [bar((x, -w, z), (x, w, z), 0.35, 0.35, "dark-steel") for x, z in ((-span, lo), (span, lo), (0, (lo + up) / 2))]
    # hydraulic ram
    obs += [tube([(-6.2, 0, 0.9), (-2.4, 0, 2.6)], 0.45, black, 28, False), tube([(-2.4, 0, 2.6), (0.9, 0, 4.1)], 0.24, "chrome", 28, False), block(2.6, 2.4, 1.2, black, (-7.4, 0, 0.5), 0.12, 3)]
    # plate with rolled edges and raised treads
    obs += [block(22, 8, 0.32, black, (0, 0, h - 0.32), 0.05), *[block(22, 0.22, 0.62, black, (0, s * 4.0, h - 0.62), 0.05) for s in (-1, 1)]]
    for i in range(37):
        for j in range(12):
            t = block(0.34, 0.07, 0.035, black, (0, 0, 0), 0.012, 1)
            obs.append(turned(t, 0, 0, 45 if (i + j) % 2 else -45, at=(-10.4 + i * 0.577, -3.35 + j * 0.61, h - 0.004)))
    # wheel clamp at the front
    for s in (-1, 1):
        obs += [
            block(2.6, 0.26, 1.25, black, (8.6, s * 0.82, h), 0.08), block(0.5, 0.9, 0.9, black, (8.6, s * 1.6, h), 0.08),
            lathe([(s * 0.95, 0.13), (s * 2.7, 0.13)], "chrome", 24, axis="y", at=(8.6, 0, h + 0.7)),
            lathe([(s * 2.7, 0.2), (s * 2.8, 0.42), (s * 3.05, 0.42), (s * 3.15, 0.2)], "rubber", 48, 10, 0.12, axis="y", at=(8.6, 0, h + 0.7)),
        ]
    obs += [block(0.3, 3.4, 1.5, black, (10.2, 0, h), 0.08)]
    # ramp
    obs += [turned(block(4.4, 6.4, 0.18, black, (-2.2, 0, 0), 0.04), 0, -58, 0, at=(-11.0, 0, h - 0.12))]
    # hand control on its cable
    obs += [block(0.75, 0.5, 1.7, black, (5.2, -4.32, h - 1.9), 0.16, 4), *[lathe([(0, 0.16), (-0.09, 0.16), (-0.12, 0.1)], m, 28, axis="y", at=(5.2, -4.57, h - 0.65 - i * 0.42)) for i, m in enumerate(("white", "white", "machine-red"))],
            tube([(5.2, -4.3, h - 1.9), (5.1, -4.4, h - 3.4), (3.6, -4.1, h - 5.4), (0.5, -3.9, 0.5), (-4, -3.7, 0.35), (-6.4, -2.6, 0.9)], 0.07, "rubber", 10)]
    return obs


def place(obs, x, y, turn):
    m = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(math.radians(turn), 4, "Z")
    for o in obs:
        apply_modifiers(o)
        o.data.transform(m)


def shot(name, w, h, eye, to, lens):
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.lens, cam.data.sensor_width, cam.data.clip_end = lens, 36, 500
    cam.location, cam.rotation_euler = eye, (Vector(to) - Vector(eye)).to_track_quat("-Z", "Y").to_euler()
    sc.render.resolution_x, sc.render.resolution_y = round(w * args.scale), round(h * args.scale)
    sc.render.filepath = os.path.join(args.out, name + ".png")
    bpy.ops.render.render(write_still=True)


def studio(x, wide):
    """A dark painted cove: a long lamp above, a tall one in front, an edge light from each side, a glow on the wall behind."""
    world(sc, (0.5, 0.56, 0.64), 0.07)
    line = [(-120, 0), (20, 0)] + [(20 + 22 * math.sin(a), 22 - 22 * math.cos(a)) for a in (math.pi / 2 * i / 24 for i in range(1, 25))] + [(42, 120)]
    verts = [(sx * 260, y, z) for y, z in line for sx in (-1, 1)]
    mesh_object("floor", verts, [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(line) - 1)], "floor", 80)
    bumpy("floor", 3, 0.03, (1, 1, 1), (0.32, 0.44))
    lamp((x, -9, 27), (x, 1, 5), wide, 6, 330 * wide, (0.95, 0.97, 1))
    lamp((x - wide * 0.8, 13, 13), (x, 0, 7), 4, 16, 6500, (0.82, 0.91, 1), spread=80)
    lamp((x + wide * 0.8, 13, 13), (x, 0, 7), 4, 16, 5600, (1, 0.90, 0.78), spread=80)
    lamp((x - wide * 0.45, -34, 14), (x, 0, 8), 6, 18, 7500, (1, 1, 1))
    lamp((x, 16, 3), (x, 42, 16), wide * 0.8, 2, 42 * wide, (0.80, 0.88, 1))


sc = cycles(args.samples)
sc.view_settings.exposure = 0
MAKE = dict(changer=(changer, -18.6, 0, 16), lift=(lift, -0.4, 2.0, -13), balancer=(balancer, 17.6, 0, -34))
for name in args.only.split(","):
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    if name == "machines":
        for make, x, y, turn in MAKE.values():
            place(make(), x, y, turn)
        studio(0, 46)
        shot(name, 3000, 1300, (0, -84, 15), (0, 0, 8.7), 56)
    else:
        make, x, y, turn = MAKE[name]
        place(make(), 0, 0, turn)
        wide = name == "lift"
        studio(0, 34 if wide else 24)
        shot(name, 1400, 1050 if wide else 1400, (0, -58, 14), (-0.6 if wide else 0.6, 0, 4.4 if wide else 8.6 if name == "changer" else 5.4), 74 if wide else 92 if name == "changer" else 118)
