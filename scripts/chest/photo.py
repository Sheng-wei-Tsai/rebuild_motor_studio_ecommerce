"""Cycles pictures of the bench, taken from exactly the eye of the live scene (src/lib/chest.ts, VIEW and ROW).

    blender -b -P scripts/chest/build.py -- --font F --out DIR --shapely /tmp/pylib --row row-wide,row-tall

Each picture is a crop around the middle can, in can heights; src/components/walk/walk.css places it by the same numbers.
"""
import math
import os
import sys

import bpy
from mathutils import Euler, Matrix, Vector

from shapes import *  # noqa: F403

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../..")
CAN_H = 2.4
# the same numbers as in src/lib/chest.ts
VIEW = dict(wide=dict(height=13.6, middle=6.5, distance=36, rise=2.5), tall=dict(height=15.8, middle=7.25, distance=36, rise=5.3))
ROW = dict(wide=(-7.6, -1.0), tall=(-1.1, -1.0))
# where the page hangs the neon sign: its width and the bottom of its red band, in stage heights from the middle and the top (chest.css)
SIGN = dict(wide=(0.57, 0.284), tall=(0.45, -0.235))
# left of the can, above its foot, below it, full width: in can heights. Then pixels wide.
CROP = dict(wide=(2.35, 1.64, 0.4, 4.7, 3200), tall=(1.3, 2.62, 0.58, 2.6, 1600), can=(0.3125, 1.04, 0.04, 0.5, 800))


def cycles(samples):
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "METAL"
    prefs.get_devices()
    for dev in prefs.devices:
        dev.use = dev.type == "METAL"
    sc.cycles.device = "GPU"
    sc.cycles.samples, sc.cycles.use_denoising = samples, True
    sc.cycles.use_adaptive_sampling, sc.cycles.adaptive_threshold = True, 0.015
    sc.render.image_settings.file_format, sc.render.image_settings.color_mode = "PNG", "RGBA"
    sc.view_settings.view_transform = "AgX"
    sc.view_settings.look = "AgX - Medium High Contrast"
    sc.view_settings.exposure = 0.32
    return sc


def world(sc, colour, strength):
    w = sc.world or bpy.data.worlds.new("w")
    sc.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes["Background"]
    bg.inputs[0].default_value, bg.inputs[1].default_value = (*colour, 1), strength


def lamp(at, to, sx, sy, power, colour=(1, 1, 1), kind="AREA", spread=180, **extra):
    li = bpy.data.lights.new("lamp", kind)
    li.energy, li.color = power, colour
    if kind == "AREA":
        li.shape, li.size, li.size_y, li.spread = "RECTANGLE", sx, sy, math.radians(spread)
    for k, v in extra.items():
        setattr(li, k, v)
    ob = bpy.data.objects.new("lamp", li)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = at
    ob.rotation_euler = (Vector(to) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    return ob


def bumpy(name, scale, strength, stretch=(1, 1, 1), rough=None):
    """Gives a material a fine surface: the tooth of wall paint, the brushing of the bench."""
    m = material(name)
    nt = m.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    geo, mapping, tex, bump = (nt.nodes.new(t) for t in ("ShaderNodeNewGeometry", "ShaderNodeMapping", "ShaderNodeTexNoise", "ShaderNodeBump"))
    mapping.inputs["Scale"].default_value = stretch
    tex.inputs["Scale"].default_value, tex.inputs["Detail"].default_value = scale, 6
    bump.inputs["Strength"].default_value, bump.inputs["Distance"].default_value = strength, 0.01
    nt.links.new(geo.outputs["Position"], mapping.inputs["Vector"])
    nt.links.new(mapping.outputs["Vector"], tex.inputs["Vector"])
    nt.links.new(tex.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    if rough:
        ramp = nt.nodes.new("ShaderNodeMapRange")
        ramp.inputs["To Min"].default_value, ramp.inputs["To Max"].default_value = rough
        nt.links.new(tex.outputs["Fac"], ramp.inputs["Value"])
        nt.links.new(ramp.outputs["Result"], bsdf.inputs["Roughness"])
    return m


def eye(sc, layout):
    v = VIEW[layout]
    cam = bpy.data.objects.new("eye", bpy.data.cameras.new("eye"))
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.location = (0, -v["distance"], v["middle"] + v["rise"])
    cam.rotation_euler = (Vector((0, 0, v["middle"])) - cam.location).to_track_quat("-Z", "Y").to_euler()
    cam.data.sensor_fit, cam.data.clip_end = "VERTICAL", 200
    cam.data.angle_y = 2 * math.atan(v["height"] / 2 / math.hypot(v["rise"], v["distance"]))
    return cam


def project(layout, x, y, z):
    v = VIEW[layout]
    length = math.hypot(v["rise"], v["distance"])
    dy, dz = z - v["middle"] - v["rise"], -y - v["distance"]
    depth = (-dy * v["rise"] - dz * v["distance"]) / length
    k = length / depth / v["height"]
    return x * k, (dy * v["distance"] - dz * v["rise"]) / length * k  # y up, from the centre


def crop(sc, cam, layout, which, bench):
    """Points the camera's window at the crop without moving the eye."""
    x, z = ROW[layout]
    px, foot = project(layout, x, -z, bench)
    can = project(layout, x, -z, bench + CAN_H)[1] - foot
    left, up, down, w, pixels = CROP[which]
    h = up + down
    cx, cy = px + (w / 2 - left) * can, foot + (up - down) / 2 * can
    sc.render.resolution_x, sc.render.resolution_y = pixels, round(pixels * h / w)
    cam.data.sensor_fit = "VERTICAL"
    k = h * can  # share of the full stage height
    cam.data.angle_y = 2 * math.atan(math.tan(cam.data.angle_y / 2) * k)
    cam.data.shift_x, cam.data.shift_y = cx / k, cy / k


def shoot(args, size, make):
    sc = cycles(args.samples)
    for name in args.row.split(","):
        for o in list(bpy.data.objects):
            bpy.data.objects.remove(o)
        if name == "badge":
            badge_picture(sc, args, make)
            continue
        layout = "tall" if name.endswith("tall") else "wide"
        bench_z = size["H"] * (1 if layout == "wide" else 2)
        top = bench_z + 0.2
        room(sc, size, make, layout, bench_z)
        if name.startswith("glow"):
            glow(sc, args, layout, top, name)
            continue
        alone = name.startswith("row-can")
        cans(layout, top, [3] if alone else [1, 2, 4, 5] if "taken" in name else [1, 2, 3, 4, 5])
        cam = eye(sc, layout)
        sc.render.film_transparent = alone
        if alone:
            for o in bpy.data.objects:
                if o.type == "MESH" and not o.name.startswith("can"):
                    o.visible_camera = False
        crop(sc, cam, layout, "can" if alone else layout, top)
        sc.render.filepath = os.path.join(args.out, name + ".png")
        bpy.ops.render.render(write_still=True)


def cans(layout, top, which):
    sys.path.insert(0, os.path.join(ROOT, "scripts/wurth"))
    import build as wurth  # noqa: PLC0415
    x, z = ROW[layout]
    turn = math.atan2(-x, VIEW[layout]["distance"] - z)  # every label faces the eye, as in scene.ts
    for n in which:
        before = set(bpy.data.objects)
        wurth.can(n, (x + n - 3, -z, top))
        for o in set(bpy.data.objects) - before:
            o.name = "can-" + o.name
            if not o.parent:
                o.rotation_euler.z += turn


def glow(sc, args, layout, top, name):
    """What the light of the neon sign alone does to the wall, the bench and everything on it."""
    import neon  # noqa: PLC0415
    cans(layout, top, [1, 2, 3, 4, 5])
    neon.args = args
    neon.dark()
    metal, glass = neon.sign()
    v = VIEW[layout]
    width, bottom = SIGN[layout]
    # size and height on the wall that the page's picture of the sign has on the screen
    z = v["middle"]
    for _ in range(40):
        z += (0.5 - bottom - project(layout, 0, neon.WALL, z)[1]) * v["height"]
    k = width / (2 * project(layout, 442 / 2 * neon.K, neon.WALL, z)[0])
    for g, obs in glass.items():
        neon.light_up(obs, neon.RED if g == "frame" else neon.WHITE, neon.FAR[g == "frame"])
    for o in [*metal, *sum(glass.values(), [])]:
        o.location, o.scale = (0, neon.WALL, z), (k, k, k)
        o.visible_camera = False
    eye(sc, layout)
    w, h = (2.4, 1) if layout == "wide" else (0.98, 1)
    sc.render.film_transparent = False
    sc.render.resolution_x, sc.render.resolution_y = round(800 * w), 800
    neon.linear(name)


def room(sc, size, make, layout, bench_z):
    """Grey painted wall, steel bench, black cabinets: the shop, lit by daylight from the left and warm spots."""
    top = bench_z + 0.2
    MATERIALS["wall"] = ((0.108, 0.120, 0.133), 0, 0.85, 0)
    bumpy("wall", 9, 0.16)
    bumpy("bench", 26, 0.05, (0.05, 1, 1), (0.24, 0.42))
    wall = mesh_object("wall", [(-45, 4.9, -6), (45, 4.9, -6), (45, 4.9, 34), (-45, 4.9, 34)], [(0, 1, 2, 3)], "wall")
    parts = [wall]
    b = make["bench"]()
    b.location.z = bench_z
    banks = [(-(size["W"] / 2 + 0.1), 0), (size["W"] / 2 + 0.1, 0)] if layout == "wide" else [(0, size["H"])]
    for i, (x, z) in enumerate(banks):
        c = make["cabinet"]()
        c.location = (x, 0, z)
        up = z + size["plinth"] + sum(d["h"] for d in size["drawers"] if d["bank"] == i)
        first = next(d for d in size["drawers"] if d["bank"] == i)
        f = make["front"](first)
        f.location = (x, 0, up - first["h"])
    if layout == "wide":
        for made, x, y, z, turn in BOXES_WIDE:
            o = make[made]()
            o.location, o.rotation_euler.z = (x, y, top + z), math.radians(turn)
    else:
        for made, x, y, z, turn in BOXES_TALL:
            o = make[made]()
            o.location, o.rotation_euler.z = (x, y, top + z), math.radians(turn)
    # light
    world(sc, (0.55, 0.62, 0.70), 0.32)
    rx = ROW[layout][0]
    lamp((rx - 9, -9, top + 7), (rx, 1, top + 1), 5, 7, 1000, (0.90, 0.95, 1))
    lamp((rx + 8, -7, top + 4), (rx, 1, top + 1.2), 1.4, 6, 190, (1, 0.93, 0.84))
    lamp((rx, -3, top + 9), (rx, 1.5, top), 9, 0.8, 260, (1, 0.97, 0.92))
    lamp((rx + 0.6, -1.5, top + 9.5), (rx + 0.6, 4.9, top + 2.8), 0.6, 0.6, 2300, (1, 0.93, 0.82), "SPOT", spot_size=math.radians(62), spot_blend=1, shadow_soft_size=0.5)


# what stands on the bench: part, x, distance behind the drawer fronts, height above the bench, turn in degrees. The page's scene.ts repeats it.
BOXES_WIDE = [("top_chest", 7.9, 2.7, 0, 0), ("set_case", 7.4, 2.5, 2.62, 0)]
BOXES_TALL = [("set_case", 2.7, 1.9, 0.456 * i, 0) for i in range(3)]


def badge_picture(sc, args, make):
    """The chrome badge from the front, for the small badges in the live scene."""
    ob = make["badge"](1.0, (0, 0, 0))
    world(sc, (0.5, 0.55, 0.62), 0.35)
    lamp((-3, -4, 4), (0, 0, 0), 3, 3, 160, (0.95, 0.97, 1))
    lamp((0, -5, -2), (0, 0, 0), 5, 0.6, 50, (1, 0.95, 0.9))
    cam = bpy.data.objects.new("eye", bpy.data.cameras.new("eye"))
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.type, cam.data.ortho_scale = "ORTHO", 1.0
    cam.location, cam.rotation_euler = (0, -5, 0), Euler((math.pi / 2, 0, 0))
    sc.render.film_transparent = True
    sc.render.resolution_x, sc.render.resolution_y = 1024, round(1024 * LOGO_RATIO)
    sc.render.filepath = os.path.join(args.out, "badge.png")
    bpy.ops.render.render(write_still=True)
