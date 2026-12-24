"""The neon sign of the hero, and the telephone and the tear-off calendar that hang under it.

    blender -b -P scripts/chest/neon.py -- --out DIR --shapely /tmp/pylib [--only sign,phone,calendar,pull] [--samples 256]

Writes PNG pictures with a transparent ground (their shadow on the wall included), and the light of every group of tubes as
linear numbers (DIR/lit-<group>.npy). scripts/chest/light.py turns those into the pictures the page fades in and out.
photo.py builds the same sign to see what its light does to the wall, the bench and the cans.
"""
import argparse
import math
import os
import re
import sys

import bpy
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
if __name__ == "__main__":
    args = argparse.ArgumentParser()
    args.add_argument("--out", required=True)
    args.add_argument("--shapely", default="")
    args.add_argument("--only", default="sign,phone,calendar,pull")
    args.add_argument("--samples", type=int, default=256)
    args.add_argument("--scale", type=float, default=1)
    args = args.parse_args(sys.argv[sys.argv.index("--") + 1:])
    sys.path[:0] = [p for p in (args.shapely, HERE) if p]
from shapes import *  # noqa: E402,F403
from shapes import DETAIL, MATERIALS, outline  # noqa: E402
from tubes import TUBES, bend, smooth  # noqa: E402

WALL = 4.9  # where the wall stands behind the drawer fronts
SIGN_W = 7.85  # the sign is 444 units of the SVG wide
K = SIGN_W / 444
GROUPS = ["hao", "fa", "road", "da", "frame"]
# the picture of the sign, in units of the SVG: left, top, width, height
FRAME = (-58, -42, 560, 300)
HALO = 2.6  # the picture of the glow on the wall is this much larger
WHITE, RED = (1, 0.80, 0.58), (1, 0.030, 0.040)
POWER = (20, 24)  # white, red
FAR = (46, 15)  # the same for the wide glow on the room, which is mostly the red of the frame otherwise

MATERIALS.update({
    "sign-red": ((0.40, 0.010, 0.030), 0, 0.30, 1),
    "sign-black": ((0.007, 0.007, 0.009), 0, 0.26, 1),
    "sign-white": ((0.80, 0.78, 0.72), 0, 0.35, 0.6),
    "milk": ((0.66, 0.63, 0.57), 0, 0.12, 1),
    "ruby": ((0.36, 0.018, 0.030), 0, 0.10, 1),
    "boot": ((0.010, 0.010, 0.011), 0, 0.5, 0),
    "box": ((0.075, 0.080, 0.086), 0, 0.42, 0.3),
    "phone-red": ((0.47, 0.008, 0.024), 0, 0.20, 1),
    "phone-dark": ((0.10, 0.003, 0.007), 0, 0.30, 1),
    "cream": ((0.80, 0.77, 0.69), 0, 0.36, 0.5),
    "sheet": ((0.84, 0.82, 0.76), 0, 0.85, 0),
    "sheet-edge": ((0.60, 0.58, 0.53), 0, 0.9, 0),
    "ink": ((0.012, 0.012, 0.013), 0, 0.5, 0),
})


def sx(x):
    return (x - 222) * K


def upright(ob, y):
    """Something lying flat, turned to face the viewer, its underside y in front of the origin."""
    ob.data.transform(Matrix.Translation((0, y, 0)) @ Matrix.Rotation(math.pi / 2, 4, "X"))
    return ob


def sign():
    """The upper half of the shop's hexagon as a frame of red enamel, its three characters in black, and glass in front of both.

    The middle of the bottom edge of the red band is the origin; the wall is at y = 0. Returns (metal, {group: tubes})."""
    svg = open(os.path.join(HERE, "../../public/assets/sign.svg")).read()
    paths = re.findall(r'd="([^"]+)"', svg)
    place = lambda s: affinity.scale(affinity.translate(s, -222, -204), K, -K, origin=(0, 0))
    half = box(-10, -10, 454, 204)
    ring = outline(paths[0]).difference(affinity.scale(outline(paths[1]), 0.985, 0.985, origin=(222, 140))).intersection(half)
    band = box(1, 174, 443, 204)
    words = outline(paths[3], 4.6)
    letters = outline(paths[4])
    letters = MultiPolygon([p for p in letters.geoms if p.bounds[3] < 170])
    metal = [upright(plate(place(union([ring, band])), 0.07, "sign-red", 0, 0.016, 3), -0.30),
             upright(plate(place(words), 0.012, "sign-white", 0, 0.003, 1), -0.368),
             upright(plate(place(letters), 0.06, "sign-black", 0, 0.014, 3), -0.27)]
    # the returns of the frame, folded back towards the wall
    edge = union([ring, band])
    rim = edge.difference(edge.buffer(-1.6))
    metal.append(upright(plate(place(rim), 0.16, "sign-red", 0, 0.01, 1), -0.14))
    # two rails carry the letters; six studs hold everything off the wall
    for y in (108, 152):
        metal.append(tube([(sx(12), -0.20, (204 - y) * K), (sx(432), -0.20, (204 - y) * K)], 0.035, "dark-steel", 12, False))
    for x, y in ((16, 108), (16, 189), (150, 189), (294, 189), (428, 189), (428, 108), (222, 12)):
        metal.append(tube([(sx(x), 0, (204 - y) * K), (sx(x), -0.26, (204 - y) * K)], 0.05, "dark-steel", 16, False))
    # the transformer in the free corner over the roof, and the lead that feeds the tubes
    bx, bz = sx(414), (204 - 24) * K
    metal += [block(0.86, 0.34, 0.50, "box", (bx, -0.18, bz - 0.25), 0.05, 3), block(0.70, 0.02, 0.30, "dark-steel", (bx, -0.36, bz - 0.15), 0.01)]
    metal += [lathe([(-0.02, 0.028), (0, 0.034), (0.012, 0.034), (0.02, 0.024)], "steel", 16, axis="y", at=(bx + a * 0.36, -0.36, bz + b * 0.18)) for a in (-1, 1) for b in (-1, 1)]
    metal.append(tube([(bx - 0.43, -0.12, bz - 0.08), (bx - 0.62, -0.10, bz - 0.12), (bx - 0.80, -0.10, bz + 0.10), (bx - 1.00, -0.12, bz + 0.12), (sx(352), -0.14, (204 - 58) * K), (sx(350), -0.2, (204 - 64) * K)], 0.026, "rubber", 12))
    metal.append(tube([(bx + 0.18, -0.12, bz + 0.24), (bx + 0.18, -0.10, bz + 0.7), (bx + 0.18, -0.10, bz + 9)], 0.032, "rubber", 12))
    # glass
    glass = {g: [] for g in GROUPS}
    for group, over, points in TUBES:
        red = group == "frame"
        r = 0.050 if red else 0.043
        front = (-0.44 if red else -0.40) - 0.085 * over
        line = bend(points) if red else smooth(points)
        pts = [(sx(x / 4), front, (204 - y / 4) * K) for x, y in line]
        glass[group].append(tube(pts, r, "ruby" if red else "milk", 20, False))
        # each end goes back through the metal in a black rubber boot
        for a, b in ((pts[0], pts[2]), (pts[-1], pts[-3])):
            d = (Vector(a) - Vector(b)).normalized()
            a = Vector(a)
            path = [a - d * 0.030, a + d * 0.005, a + d * 0.040 + Vector((0, 0.015, 0)), a + d * 0.048 + Vector((0, 0.06, 0)), a + d * 0.048 + Vector((0, 0.16, 0))]
            metal.append(tube([tuple(p) for p in path], r * 1.22, "boot", 16))
        # small glass posts carry it
        length = sum(math.dist(p, q) for p, q in zip(pts, pts[1:]))
        n = max(2, round(length / 0.75))
        walked, k = 0, 0
        for p, q in zip(pts, pts[1:]):
            walked += math.dist(p, q)
            if walked > length * (k + 0.5) / n:
                k += 1
                metal.append(tube([(q[0], front + 0.02, q[2]), (q[0], -0.30 if red else -0.27, q[2])], 0.022, "chrome", 10, False))
    return metal, glass


def light_up(obs, colour, strength):
    """Swaps the glass for glass with the gas burning in it."""
    name = f"gas-{colour[1]}-{strength}"
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    em, out = nt.nodes.new("ShaderNodeEmission"), nt.nodes.new("ShaderNodeOutputMaterial")
    em.inputs[0].default_value, em.inputs[1].default_value = (*colour, 1), strength
    nt.links.new(em.outputs[0], out.inputs[0])
    for o in obs:
        o.data.materials.clear()
        o.data.materials.append(m)


def pull_cord():
    """The bead chain that switches the sign, 1.5 long, hanging from the origin."""
    parts = [lathe([(-0.021 + 0.007 * i, 0.021 * math.sin(math.pi * (i + 0.6) / 7.2)) for i in range(7)], "chrome", 12, axis="z", at=(0, 0, -0.05 - 0.052 * n)) for n in range(23)]
    parts.append(lathe([(-0.20, 0.012), (-0.20, 0.05), (-0.185, 0.075), (-0.10, 0.085), (-0.03, 0.05), (0.02, 0.024), (0.03, 0.012)], "sign-red", 40, axis="z", at=(0, 0, -1.27)))
    parts.append(lathe([(0, 0.03), (0.03, 0.03)], "chrome", 24, axis="z", at=(0, 0, -1.255)))
    return parts


def helix(path, r, turns, wire, mat):
    """A coiled lead along a path."""
    n = turns * 14
    pts = []
    seg = [Vector(p) for p in path]
    def at(t):
        t = min(t * (len(seg) - 1), len(seg) - 1 - 1e-6)
        i = int(t)
        p = [seg[max(0, min(len(seg) - 1, i + j))] for j in (-1, 0, 1, 2)]
        t -= i
        return 0.5 * (2 * p[1] + (p[2] - p[0]) * t + (2 * p[0] - 5 * p[1] + 4 * p[2] - p[3]) * t * t + (3 * p[1] - p[0] - 3 * p[2] + p[3]) * t**3)
    for i in range(n + 1):
        t = i / n
        c = at(t)
        d = (at(min(1, t + 0.004)) - at(max(0, t - 0.004))).normalized()
        u = d.cross(Vector((0, 1, 0))).normalized()
        v = d.cross(u)
        a = t * turns * 2 * math.pi
        k = r * min(1, t * 14, (1 - t) * 14)
        pts.append(tuple(c + u * math.cos(a) * k + v * math.sin(a) * k))
    return tube(pts, wire, mat, 10, False)


def telephone():
    """A wall telephone, 1.7 wide and 2.2 high; the wall is y = 0 and its foot z = 0. Returns body, lead, handset."""
    # housing: narrow under the handset, wide at the foot, with hollow sides
    side = [(0.80, 0.0), (0.80, 0.16), (0.755, 0.55), (0.66, 0.95), (0.55, 1.30), (0.47, 1.58), (0.45, 1.76)]
    curve = smooth([(x, z) for x, z in side], 6)
    outer = Polygon([(-x, z) for x, z in curve] + [(x, z) for x, z in reversed(curve)]).buffer(-0.06).buffer(0.06, 8)
    body = upright(plate(outer, 0.62, "phone-red", 0, 0.13, 8), 0)
    foot = upright(plate(outer.buffer(0.02), 0.09, "phone-dark", 0, 0.02, 2), 0)
    for v in body.data.vertices:  # the front leans back towards the top
        v.co.y *= 1 - 0.34 * max(0, v.co.z / 1.76)
    lean = math.atan(0.62 * 0.34 / 1.76)
    face = lambda z: -0.62 * (1 - 0.34 * z / 1.76)

    def on_face(obs, z):
        for o in obs:
            o.data.transform(Matrix.Translation((0, face(z), z)) @ Matrix.Rotation(-lean, 4, "X") @ Matrix.Rotation(math.pi / 2, 4, "X"))
        return obs
    # dial: a cream ring with ten finger holes under a chrome wheel
    holes = [(0.355 * math.cos(math.radians(62 + i * 27.5)), 0.355 * math.sin(math.radians(62 + i * 27.5))) for i in range(10)]
    wheel = circle(0, 0, 0.47, 48).difference(union([circle(x, y, 0.077, 16) for x, y in holes]))
    dial = [lathe([(0, 0.545), (0.025, 0.545), (0.05, 0.52), (0.05, 0.40)], "chrome", 96, axis="z"), lathe([(0.0, 0.50), (0.052, 0.50)], "cream", 64, axis="z"),
            plate(wheel, 0.035, "chrome", 0.075, 0.012, 3), lathe([(0.06, 0.24), (0.118, 0.24), (0.13, 0.22), (0.13, 0.01)], "cream", 64, axis="z"),
            lathe([(0.06, 0.262), (0.122, 0.262), (0.122, 0.235)], "chrome", 64, axis="z")]
    dial += [lathe([(0.05, 0.020), (0.054, 0.020)], "ink", 12, axis="z", at=(x, y, 0)) for x, y in holes]
    stop = tube([(0.50, -0.20, 0.03), (0.50, -0.20, 0.14), (0.36, -0.17, 0.145)], 0.018, "chrome", 12)
    parts = [body, foot, *on_face(grow([*dial, stop], 0.86), 1.14)]
    # the card that says what it is for; the page writes the words
    card = [plate(rect(-0.64, -0.235, 0.64, 0.235).buffer(-0.05).buffer(0.05, 6), 0.03, "chrome", 0, 0.012, 3), plate(rect(-0.61, -0.205, 0.61, 0.205).buffer(-0.035).buffer(0.035, 6), 0.02, "cream", 0.02, 0.006, 2)]
    parts += on_face(card, 0.33)
    # cradle: two horns either side of the neck
    for s in (-1, 1):
        parts.append(tube([(s * 0.30, -0.24, 1.70), (s * 0.31, -0.24, 1.86), (s * 0.36, -0.24, 1.90)], 0.075, "phone-red", 24))
        parts.append(lathe([(0, 0.045), (0.07, 0.045), (0.085, 0.03)], "chrome", 24, axis="z", at=(s * 0.18, -0.26, 1.76)))
    # handset
    y = -0.27
    grip = tube([(-0.60, y, 2.02), (-0.42, y, 2.13), (-0.2, y, 2.17), (0.2, y, 2.17), (0.42, y, 2.13), (0.60, y, 2.02)], 0.115, "phone-red", 36)
    for v in grip.data.vertices:
        v.co.y = y + (v.co.y - y) * 1.25
    hand = [grip]
    for s in (-1, 1):
        cup = lathe([(1.66, 0.20), (1.67, 0.245), (1.70, 0.262), (1.80, 0.262), (1.86, 0.235), (1.95, 0.17), (2.06, 0.135), (2.12, 0.09)], "phone-red", 64, axis="z", at=(s * 0.66, y, 0))
        ring = lathe([(1.735, 0.266), (1.75, 0.270), (1.765, 0.266)], "phone-dark", 64, axis="z", at=(s * 0.66, y, 0))
        hand += [cup, ring]
    lead = [helix([(-0.70, y + 0.02, 1.66), (-0.92, y + 0.02, 1.30), (-1.02, y + 0.03, 0.86), (-0.96, y + 0.06, 0.46), (-0.78, y + 0.10, 0.22)], 0.052, 30, 0.018, "phone-dark"),
            tube([(-0.80, y + 0.10, 0.24), (-0.74, y + 0.10, 0.18), (-0.60, y + 0.10, 0.17)], 0.03, "phone-dark", 12)]
    return parts, lead, hand


def calendar():
    """A tear-off calendar on a black lacquered board, 1.6 wide and 2.2 high. The page writes on the board and draws the top sheet."""
    board = upright(plate(rect(-0.80, 0, 0.80, 2.2).buffer(-0.09).buffer(0.09, 8), 0.07, "sign-black", 0, 0.02, 3), 0)
    trim = upright(plate(rect(-0.765, 0.035, 0.765, 2.165).buffer(-0.06).buffer(0.06, 8).difference(rect(-0.745, 0.055, 0.745, 2.145).buffer(-0.05).buffer(0.05, 8)), 0.008, "sign-white", 0, 0.002, 1), -0.068)
    parts = [board, trim]
    # the pad: many sheets, not quite even
    import random
    rng = random.Random(4)
    n = 26
    for i in range(n):
        dx, dz = rng.uniform(-0.006, 0.006), rng.uniform(-0.010, 0.004)
        parts.append(block(1.36, 0.0068, 1.50, "sheet" if i % 5 else "sheet-edge", (dx, -0.074 - i * 0.0075, 0.10 + dz), 0))
    top = -0.074 - n * 0.0075
    parts += [block(1.40, 0.05, 0.10, "chrome", (0, top + 0.005, 1.53), 0.014, 3)]
    parts += [lathe([(-0.03, 0.02), (-0.022, 0.034), (0, 0.036)], "steel", 24, axis="y", at=(x, top - 0.02, 1.58)) for x in (-0.55, 0.55)]
    # the wire and the nail it hangs from
    parts += [tube([(-0.16, -0.035, 2.17), (0, -0.05, 2.33), (0.16, -0.035, 2.17)], 0.014, "steel", 10, False), lathe([(-0.10, 0.026), (-0.09, 0.042), (-0.075, 0.042), (-0.07, 0.014), (0, 0.014)], "steel", 24, axis="y", at=(0, 0, 2.325))]
    return parts


def lamps(at):
    """The hero's light: daylight from the left, a warm lamp above."""
    from photo import lamp, world  # noqa: PLC0415
    sc = bpy.context.scene
    world(sc, (0.55, 0.62, 0.70), 0.30)
    # bright above, dark below: what the chrome mirrors
    nt = sc.world.node_tree
    if not nt.nodes.get("sky"):
        co, sep, ramp = (nt.nodes.new(t) for t in ("ShaderNodeTexCoord", "ShaderNodeSeparateXYZ", "ShaderNodeValToRGB"))
        ramp.name = "sky"
        nt.links.new(co.outputs["Generated"], sep.inputs[0])
        half = nt.nodes.new("ShaderNodeMapRange")
        half.inputs["From Min"].default_value = -1
        nt.links.new(sep.outputs["Z"], half.inputs[0])
        nt.links.new(half.outputs[0], ramp.inputs[0])
        el = ramp.color_ramp.elements
        stops = [(0.0, 0.10), (0.40, 0.25), (0.47, 0.06), (0.53, 0.30), (0.60, 0.38), (0.68, 1.5), (0.80, 1.0), (1.0, 0.7)]
        while len(el) < len(stops):
            el.new(0.5)
        for e, (at_, v) in zip(el, stops):
            e.position, e.color = at_, (0.9 * v, 0.96 * v, v, 1)
        nt.links.new(ramp.outputs[0], nt.nodes["Background"].inputs[0])
    x, y, z = at
    lamp((x - 9, y - 12, z + 5), at, 5, 7, 1100, (0.90, 0.95, 1))
    lamp((x + 8, y - 9, z + 2), at, 1.4, 6, 170, (1, 0.93, 0.84))
    lamp((x + 0.4, y - 4.5, z + 8), at, 2.4, 1.0, 420, (1, 0.94, 0.86))


def camera(cx, cz, w, pixels, ratio, below=2.6):
    """Straight at the wall from as far away as the hero's eye and a little below, so nothing on the wall is distorted."""
    sc = bpy.context.scene
    cam = bpy.data.objects.new("eye", bpy.data.cameras.new("eye"))
    sc.collection.objects.link(cam)
    sc.camera = cam
    d = 32
    cam.location, cam.rotation_euler = (cx, -d, cz - below), (math.pi / 2, 0, 0)
    cam.data.sensor_fit, cam.data.clip_end = "HORIZONTAL", 100
    cam.data.angle_x = 2 * math.atan(w / 2 / d)
    cam.data.shift_y = below / w
    sc.render.resolution_x, sc.render.resolution_y = round(pixels * args.scale), round(pixels * ratio * args.scale)


def wall(catch):
    w = mesh_object("wall", [(-30, 0, -20), (30, 0, -20), (30, 0, 20), (-30, 0, 20)], [(0, 1, 2, 3)], "wall")
    w.is_shadow_catcher = catch
    return w


def render(name):
    bpy.context.scene.render.filepath = os.path.join(args.out, name + ".png")
    bpy.ops.render.render(write_still=True)


def linear(name):
    """Renders to numbers proportional to light."""
    import numpy as np  # noqa: PLC0415
    sc = bpy.context.scene
    keep = sc.render.image_settings.file_format
    sc.render.image_settings.file_format, sc.render.image_settings.color_depth = "OPEN_EXR", "32"
    path = os.path.join(args.out, name + ".exr")
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(path)
    im.colorspace_settings.name = "Non-Color"
    a = np.empty(len(im.pixels), np.float32)
    im.pixels.foreach_get(a)
    np.save(os.path.join(args.out, name + ".npy"), a.reshape(im.size[1], im.size[0], 4)[::-1, :, :3].astype(np.float32))
    bpy.data.images.remove(im)
    os.remove(path)
    sc.render.image_settings.file_format, sc.render.image_settings.color_mode = keep, "RGBA"
    sc.render.image_settings.color_depth = "8"


def clear():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)


def dark():
    bpy.context.scene.world.node_tree.nodes["Background"].inputs[1].default_value = 0
    for o in list(bpy.data.objects):
        if o.type == "LIGHT":
            bpy.data.objects.remove(o)


if __name__ == "__main__":
    from photo import cycles  # noqa: E402
    DETAIL["high"] = True
    os.makedirs(args.out, exist_ok=True)
    want = args.only.split(",")
    clear()
    sc = cycles(args.samples)
    sc.cycles.adaptive_threshold = 0.01
    sc.render.film_transparent = True
    MATERIALS["wall"] = ((0.108, 0.120, 0.133), 0, 0.85, 0)
    if "sign" in want:
        metal, glass = sign()
        left, top, w, h = FRAME
        w0 = wall(True)
        lamps((0, 0, 1.8))
        camera(sx(left + w / 2), (204 - top - h / 2) * K, w * K, 1960, h / w)
        render("sign")
        # one group of tubes burning at a time, in a dark room
        dark()
        w0.is_shadow_catcher = False
        for g in GROUPS:
            light_up(glass[g], RED if g == "frame" else WHITE, POWER[g == "frame"])
            linear("lit-" + g)  # the wall is smooth here: its grain is already in the picture underneath
            for o in glass[g]:
                finish(o, "ruby" if g == "frame" else "milk")
        # all of it, far around the sign, for the painted wall of the phone layout
        for g in GROUPS:
            light_up(glass[g], RED if g == "frame" else WHITE, FAR[g == "frame"])
        for o in [*metal, *sum(glass.values(), [])]:
            o.visible_camera = False
        camera(sx(left + w / 2), (204 - top - h / 2) * K, w * K * HALO, 700, h / w)
        linear("halo")
        clear()
    for name, make, size in (("phone", telephone, (2.5, 2.7, 0.95, 640)), ("calendar", calendar, (2.0, 2.6, 1.05, 520)), ("pull", lambda: pull_cord(), (0.5, 1.8, -0.75, 120))):
        if name not in want:
            continue
        w, h, cz, px = size
        made = make()
        layers = dict(body=made[0], lead=made[1], handset=made[2]) if name == "phone" else {"": made}
        if name == "pull":
            for o in made:
                o.location.y = -0.35
        if name != "pull":  # it hangs free
            wall(True)
        lamps((0, 0, 1))
        camera(-0.10 if name == "phone" else 0, cz, w, px, h / w, 0.6)
        for layer, obs in layers.items():
            for other in layers.values():
                for o in other:
                    o.hide_render = other is not obs
            render(f"{name}-{layer}" if layer else name)
        clear()
