"""The stockroom: one shelf that tiles, a drawer bin in two layers, the parts and six tyres. 1 unit = 10 cm.

Everything is seen through the same orthographic camera, 14 degrees from above. So a shelf repeats without a seam, one
bin picture serves every place on it, and a bin that slides out is a plain move down the screen.

  python3 scripts/stockroom/treads.py /tmp/stock
  blender -b -P scripts/stockroom/build.py -- --out /tmp/stock [--only shelf,bin,plug,...] [--samples 96]
"""
import argparse, json, math, os, random, sys
import bpy
from mathutils import Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "wurth"))
from build import lathe, material, mesh, render  # noqa: E402

TILT = math.radians(14)
PX = 200  # pixels to a unit
PERIOD = 2.75  # from one shelf to the next
TALL = 6.5  # and for the tyres
TAU = math.tau


def v(y, z):
    """Height on the picture of a point y deep and z high."""
    return z * math.cos(TILT) + y * math.sin(TILT)


def link(o):
    bpy.context.scene.collection.objects.link(o)
    return o


def solid(name, verts, faces, mat, bevel=0.0, smooth=False):
    m = bpy.data.meshes.new(name)
    m.from_pydata(verts, [], faces)
    m.materials.append(mat)
    m.update()
    o = link(bpy.data.objects.new(name, m))
    if smooth:
        for p in m.polygons:
            p.use_smooth = True
    if bevel:
        b = o.modifiers.new("bevel", "BEVEL")
        b.width, b.segments, b.limit_method = bevel, 3, "ANGLE"
        for p in m.polygons:
            p.use_smooth = True
        o.modifiers.new("normals", "WEIGHTED_NORMAL")
    return o


def box(name, lo, hi, mat, bevel=0.0):
    (a, b, c), (d, e, f) = lo, hi
    return solid(name, [(a, b, c), (d, b, c), (d, e, c), (a, e, c), (a, b, f), (d, b, f), (d, e, f), (a, e, f)],
                 [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], mat, bevel)


def turned(name, profile, mats, seg=96, slot=0):
    if profile[0][1] == profile[-1][1]:  # lathe() measures the label from the first ring to the last
        profile = [*profile[:-1], (profile[-1][0], profile[-1][1] + 1e-5)]
    return link(bpy.data.objects.new(name, mesh(name, lambda *o: lathe(profile, seg, *o, slot), mats)))


def prism(name, outline, depth, mat, bevel=0.0, holes=()):
    """An outline in x and z, given depth along y, with holes cut through."""
    c = bpy.data.curves.new(name, "CURVE")
    c.dimensions, c.fill_mode, c.extrude, c.bevel_depth, c.bevel_resolution = "2D", "BOTH", depth / 2 - bevel, bevel, 3
    for ring in (outline, *holes):
        s = c.splines.new("POLY")
        s.points.add(len(ring) - 1)
        for p, (x, y) in zip(s.points, ring):
            p.co = (x, y, 0, 1)
        s.use_cyclic_u = True
    c.materials.append(mat)
    o = link(bpy.data.objects.new(name, c))
    o.rotation_euler = (math.pi / 2, 0, 0)
    return o


def circle(x, y, r, n=48):
    return [(x + math.cos(i / n * TAU) * r, y + math.sin(i / n * TAU) * r) for i in range(n)]


def rounded(w, h, r, x=0, y=0, n=8):
    out = []
    for cx, cy, a in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 1), (-w / 2 + r, -h / 2 + r, 2), (w / 2 - r, -h / 2 + r, 3)):
        out += [(x + cx + math.cos((a + k / n) * TAU / 4) * r, y + cy + math.sin((a + k / n) * TAU / 4) * r) for k in range(n + 1)]
    return out


def under(name, objects, turn=(0, 0, 0), at=(0, 0, 0)):
    e = link(bpy.data.objects.new(name, None))
    for o in objects:
        o.parent = e
    e.rotation_euler, e.location = [math.radians(a) for a in turn], at
    return e


def stage(samples):
    """Suns only: every shelf must be lit alike, or the tiles would show."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine, s.cycles.samples, s.cycles.use_denoising = "CYCLES", samples, True
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "METAL"
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == "METAL"
    s.cycles.device = "GPU"
    s.render.film_transparent = True
    s.view_settings.view_transform = "Standard"
    s.world = bpy.data.worlds.new("w")
    s.world.use_nodes = True
    t = s.world.node_tree
    pos, split, ramp, remap = (t.nodes.new(f"ShaderNode{n}") for n in ("TexCoord", "SeparateXYZ", "ValToRGB", "MapRange"))
    remap.inputs[1].default_value = -1
    for a, b in ((pos.outputs["Generated"], split.inputs[0]), (split.outputs[2], remap.inputs[0]), (remap.outputs[0], ramp.inputs[0]),
                 (ramp.outputs[0], t.nodes["Background"].inputs[0])):
        t.links.new(a, b)
    e = ramp.color_ramp.elements
    e[0].position, e[0].color, e[1].position, e[1].color = .38, (.03, .032, .036, 1), .95, (.22, .22, .23, 1)
    for at, c in ((.5, .2), (.62, .9), (.74, .34)):
        e.new(at).color = (c * .96, c * .98, c, 1)
    t.nodes["Background"].inputs[1].default_value = .62
    for name, frm, power, soft, color in (("window", (-3.2, -6, 5.2), 2.5, 16, (.96, .98, 1)), ("lamp", (5, -4, 5), .85, 9, (1, .88, .74)), ("edge", (5, 3, 2.5), 1.1, 14, (1, 1, 1))):
        d = bpy.data.lights.new(name, "SUN")
        d.energy, d.angle, d.color = power, math.radians(soft), color
        link(bpy.data.objects.new(name, d)).rotation_euler = (-Vector(frm)).to_track_quat("-Z", "Y").to_euler()


def camera(x0, x1, v0, v1, px=PX, tilt=TILT):
    """Frame the picture plane from x0 to x1 and v0 to v1 (see v above)."""
    s = bpy.context.scene
    c = bpy.data.cameras.new("cam")
    c.type, c.sensor_fit, c.ortho_scale, c.clip_end = "ORTHO", "HORIZONTAL", x1 - x0, 200
    o = link(bpy.data.objects.new("cam", c))
    o.rotation_euler = (math.pi / 2 - tilt, 0, 0)
    mid, up, back = (v0 + v1) / 2, Vector((0, math.sin(tilt), math.cos(tilt))), Vector((0, -math.cos(tilt), math.sin(tilt)))
    o.location = Vector(((x0 + x1) / 2, 0, 0)) + up * mid + back * 60
    s.camera = o
    s.render.resolution_x, s.render.resolution_y = round((x1 - x0) * px), round((v1 - v0) * px)


# Shelf and bin -------------------------------------------------------------------------------------------------------

def shelf(period=PERIOD):
    cream = material("cream", (.70, .70, .60), .42, coat=.12)
    board = material("board", (.36, .27, .17), .8)
    dark = material("slot", (.012, .012, .014), .9)
    wall = material("far wall", (.105, .125, .145), .95)
    for k in range(-3, 4):
        z = k * period
        box("lip", (-4.5, -2.0, z - .45), (4.5, -1.95, z + .02), cream, .012)
        box("fold", (-4.5, -2.03, z - .45), (4.5, -1.95, z - .40), cream, .012)
        box("board", (-4.5, -1.95, z - .08), (4.5, 2.0, z), board)
        box("under", (-4.5, -1.9, z - .30), (4.5, 2.0, z - .1), cream)
        for x in (-4.62, 4.62):
            box("clip", (x - .12, -2.10, z - .40), (x + .12, -2.06, z - .04), cream, .02)
    top = 4 * period
    for side in (-1, 1):
        x = side * 4.62
        box("post", (x - .2, -2.08, -top), (x + .2, -2.03, top), cream, .015)
        box("web", (x + side * .15, -2.05, -top), (x + side * .2, -1.6, top), cream, .01)
        box("post back", (x - .2, 1.95, -top), (x + .2, 2.0, top), cream)
        n = round(period * 4)  # slots to a shelf, so they repeat with it
        for k in range(-n * 3, n * 3):
            z = (k + .5) * period / n
            m = [(x + .035 * math.cos(a), -2.0815, z + .05 + .045 * math.sin(a)) for a in [i / 20 * TAU for i in range(20)]]
            solid("slot", m, [tuple(range(20))], dark)
            solid("slot", [(x - .016, -2.0815, z - .055), (x + .016, -2.0815, z - .055), (x + .016, -2.0815, z + .02), (x - .016, -2.0815, z + .02)], [(0, 1, 2, 3)], dark)
    box("far", (-9, 3.2, -top * 1.3), (9, 3.3, top * 1.3), wall)


LIP = v(-2.03, -.45)  # the bottom of a shelf's lip: where one tile ends


def bin_parts():
    blue = material("bin blue", (.008, .055, .36), .34, coat=.3)
    white = material("card", (.86, .85, .80), .7)
    w, t = 1.94 / 2, .05
    side = [(-1.30, .0), (1.30, .0), (1.30, 1.38), (.2, 1.38), (-1.02, .98), (-1.36, .98)]  # y, z
    for s in (-1, 1):
        a, b = s * w, s * (w - t)
        ring = [(a, y, z) for y, z in side] + [(b, y, z) for y, z in side]
        n = len(side)
        faces = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, n + i, n + (i + 1) % n, (i + 1) % n) for i in range(n)]
        o = solid("side", ring, faces, blue, .02)
        bpy.context.view_layer.objects.active = o
        o.data.validate()
    box("floor", (-w, -1.3, 0), (w, 1.3, .06), blue)
    box("back", (-w, 1.25, 0), (w, 1.3, 1.38), blue, .02)
    front = [solid("front", [(-w, -1.30, 0), (w, -1.30, 0), (w, -1.25, 0), (-w, -1.25, 0), (-w, -1.36, .98), (w, -1.36, .98), (w, -1.31, .98), (-w, -1.31, .98)],
                   [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], blue, .02),
             box("rim", (-w - .01, -1.43, .92), (w + .01, -1.30, 1.0), blue, .03)]
    y = lambda z: -1.30 - .06 * z / .98
    lo, hi = .17, .80
    front.append(solid("card", [(-.82, y(lo) - .012, lo), (.82, y(lo) - .012, lo), (.82, y(hi) - .012, hi), (-.82, y(hi) - .012, hi)], [(0, 1, 2, 3)], white))
    for x0, x1, z0, z1 in ((-.87, .87, .11, .17), (-.87, -.81, .11, .84), (.81, .87, .11, .84)):
        front.append(solid("holder", [(x0, y(z0) - .045, z0), (x1, y(z0) - .045, z0), (x1, y(z1) - .045, z1), (x0, y(z1) - .045, z1),
                                      (x0, y(z0), z0), (x1, y(z0), z0), (x1, y(z1), z1), (x0, y(z1), z1)],
                           [(0, 1, 2, 3), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)], blue, .01))
    return front


# Parts. Plain shapes with no maker's mark on them ----------------------------------------------------------------------

def plug():
    steel, white, dark = material("plated", (.74, .74, .72), .22, 1), material("ceramic", (.90, .90, .87), .12, coat=.6), material("gap", (.05, .05, .055), .5, 1)
    ribs = []
    for k in range(5):
        z = 1.34 + k * .075
        ribs += [(.150, z), (.168, z + .02), (.168, z + .035), (.150, z + .055)]
    thread = []
    for k in range(13):
        z = -.02 + k * .042
        thread += [(.205, z), (.235, z + .021)]
    o = [turned("ceramic", [(.0, .84), (.215, .84), (.215, .98), (.20, 1.05), (.16, 1.12), (.15, 1.2), (.15, 1.30), *ribs, (.145, 1.74), (.12, 1.77), (.0, 1.77)], [white]),
         turned("tip", [(.0, 1.76), (.075, 1.76), (.075, 1.80), (.105, 1.81), (.115, 1.85), (.115, 1.93), (.095, 1.985), (.075, 1.995), (.075, 2.03), (.05, 2.05), (.0, 2.05)], [steel]),
         turned("shell", [(.0, -.06), (.17, -.06), (.20, -.05), *thread, (.205, .53), (.30, .53), (.325, .55), (.325, .59), (.30, .61), (.27, .62), (.27, .66), (.0, .66)], [steel], 128),
         turned("collar", [(.0, .84), (.30, .84), (.305, .87), (.27, .93), (.225, .95), (.0, .95)], [steel]),
         turned("nose", [(.0, -.17), (.035, -.17), (.04, -.13), (.07, -.11), (.085, -.02), (.0, -.02)], [white]), turned("wire", [(.0, -.21), (.028, -.21), (.028, -.1), (.0, -.1)], [steel])]
    hexa = [(math.cos((i + .5) / 6 * TAU) * .375, math.sin((i + .5) / 6 * TAU) * .375) for i in range(6)]
    n = solid("nut", [(x, y, z) for z in (.64, .86) for x, y in hexa], [tuple(range(5, -1, -1)), tuple(range(6, 12))] + [(i, (i + 1) % 6, 6 + (i + 1) % 6, 6 + i) for i in range(6)], steel, .02)
    strap = [box("strap", (-.045, -.215, -.30), (.045, -.175, -.05), steel, .012), box("strap", (-.045, -.215, -.30), (.045, .04, -.262), steel, .012)]
    under("plug", [*o, n, *strap], (12, 30, 0), (-.42, 0, .02))
    dark.use_fake_user = True


def battery():
    black, lid, lead, paper = material("case", (.017, .018, .02), .42, coat=.1), material("lid", (.035, .037, .04), .5), material("lead", (.62, .62, .60), .35, 1), material("card", (.86, .85, .80), .6)
    red, mark = material("plus", (.62, .012, .02), .4), material("minus", (.02, .02, .025), .5)
    o = [box("case", (-.92, -.52, 0), (.92, .52, 1.06), black, .035), box("lid", (-.94, -.54, 1.04), (.94, .54, 1.22), lid, .03), box("cover", (-.62, -.30, 1.21), (.62, .36, 1.27), lid, .02)]
    for s in (-1, 1):
        x = s * .76
        o += [box("post", (x - .11, -.50, 1.18), (x + .11, -.24, 1.40), lead, .015), box("base", (x - .16, -.52, 1.2), (x + .16, -.20, 1.235), red if s < 0 else mark, .01)]
        b = turned("bolt", [(.0, 0), (.075, 0), (.075, .05), (.06, .065), (.0, .065)], [lead], 6)
        b.location = (x, -.37, 1.40)
        o.append(b)
    for k in range(5):
        o.append(box("rib", (-.90 + k * .06, -.532, .06), (-.88 + k * .06, -.515, 1.0), black))
        o.append(box("rib", (.88 - k * .06, -.532, .06), (.90 - k * .06, -.515, 1.0), black))
    o += [box("label", (-.55, -.529, .16), (.55, -.519, .92), paper, .004), box("band", (-.55, -.532, .70), (.55, -.52, .92), red), ]
    for k, w in enumerate((.8, .62, .7)):
        o.append(box("line", (-.45, -.533, .56 - k * .13), (-.45 + w, -.52, .60 - k * .13), mark))
    under("battery", o, (0, 0, -24))


def bottle(color, w=.98, d=.56, h=1.62, cap=(.62, .012, .02), label=True, nozzle=False):
    skin, top, paper, ink = material("bottle", color, .33, coat=.3), material("cap", cap, .4), material("card", (.86, .85, .80), .55), material("minus", (.02, .02, .025), .5)
    # sections: width, depth, centre x, height
    path = [(w * .93, d * .9, 0, 0), (w, d, 0, .05), (w, d, 0, h * .60), (w * .98, d, 0, h * .66), (w * .80, d * .92, .02, h * .76), (w * .46, d * .72, .08, h * .85), (.34, .34, .10, h * .90), (.31, .31, .10, h * .97)]
    n, verts, faces = 64, [], []
    for a, b, x, z in path:
        for i in range(n):
            t, e = i / n * TAU, 2 / (3.6 if z < h * .8 else 2.2)
            verts.append((x + math.copysign(abs(math.cos(t)) ** e, math.cos(t)) * a / 2, math.copysign(abs(math.sin(t)) ** e, math.sin(t)) * b / 2, z))
    for k in range(len(path) - 1):
        faces += [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for i in range(n)]
    faces += [tuple(range(n - 1, -1, -1)), tuple(range(len(verts) - n, len(verts)))]
    body = solid("bottle", verts, faces, skin, smooth=True)
    sub = body.modifiers.new("soft", "SUBSURF")
    sub.levels = sub.render_levels = 2
    ribs = []
    for i in range(72):
        for z in (0, .22):
            r = .20 if i % 2 else .188
            ribs.append((.10 + math.cos(i / 72 * TAU) * r, math.sin(i / 72 * TAU) * r, h * .955 + z))
    c = solid("cap", ribs, [(2 * i, 2 * ((i + 1) % 72), 2 * ((i + 1) % 72) + 1, 2 * i + 1) for i in range(72)] + [tuple(2 * i + 1 for i in range(72))], top, .012)
    o = [body, c]
    if nozzle:
        t = turned("nozzle", [(.0, .0), (.10, .0), (.085, .1), (.035, .42), (.03, .46), (.0, .46)], [top], 48)
        t.location = (.10, 0, h * .955 + .21)
        o.append(t)
    if label:
        o += [box("label", (-w * .37, -d / 2 - .012, h * .12), (w * .37, -d / 2 + .02, h * .55), paper, .01), box("band", (-w * .37, -d / 2 - .015, h * .42), (w * .37, -d / 2, h * .55), top)]
        for k, x in enumerate((.6, .42)):
            o.append(box("line", (-w * .28, -d / 2 - .016, h * (.32 - k * .09)), (-w * .28 + x * w * .8, -d / 2, h * (.345 - k * .09)), ink))
    under("bottle", o, (0, 0, -20))


def gasket():
    steel, ring = material("sheet", (.40, .41, .42), .34, 1), material("bead", (.62, .63, .64), .22, 1)
    # one cylinder with the timing chain's slot on the right and four studs
    outline = bez([(-.80, .62), (-.30, .74), (.30, .72), (.72, .72), (1.02, .60), (1.02, -.60), (.72, -.72), (.30, -.72), (-.30, -.74), (-.80, -.62), (-.80, -.15), (-.80, .15)])
    holes = [circle(-.12, 0, .50, 96), rounded(.24, .86, .11, .78, 0), *[circle(x, y, .062, 24) for x, y in ((-.64, .56), (.46, .58), (-.64, -.56), (.46, -.58))], circle(-.14, .655, .03, 16), circle(.90, .57, .035, 16)]
    o = [prism("gasket", outline, .05, steel, .008, holes)]
    for r in (.545, .60):
        bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=.014, major_segments=128, location=(-.12, -.03, 0), rotation=(math.pi / 2, 0, 0))
        t = bpy.context.object
        t.data.materials.append(ring)
        o.append(t)
    under("gasket", o, (-12, 0, -24), (0, 0, .80))


def bez(points, n=14):
    p, out = points, []
    for i in range(len(p)):
        a, b, c, d = p[i - 1], p[i], p[(i + 1) % len(p)], p[(i + 2) % len(p)]
        out += [tuple(.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3) for j in (0, 1)) for t in [k / n for k in range(n)]]
    return out


def sheave():
    alu, bore, face = material("cast", (.56, .57, .58), .42, 1), material("bush", (.55, .38, .18), .3, 1), material("ground", (.74, .75, .76), .2, 1)
    # the cone the belt climbs, seen from its working side; profile is radius, height along the shaft
    o = [turned("cone", [(.17, .40), (.20, .46), (.30, .46), (.33, .42)], [face], 128), turned("ramp", [(.33, .42), (.98, .20), (1.0, .17), (1.0, .10), (.97, .07), (.90, .05), (.90, -.10), (.30, -.18), (.17, -.18)], [face], 160),
         turned("bush", [(.17, -.18), (.172, .40), (.150, .41), (.148, -.18)], [bore], 96)]
    for i in range(48):  # fan blades cast round the rim
        a = i / 48 * TAU
        b = box("blade", (-.012, .98, -.12), (.012, 1.10, .13), alu, .008)
        b.rotation_euler = (0, .35, a)
        o.append(b)
    o.append(turned("rim", [(.97, -.12), (1.12, -.12), (1.12, -.08), (.97, -.08)], [alu], 160))
    under("sheave", o, (66, 0, 22), (0, 0, 1.02))


def switch():
    black, steel, red, grey = material("nylon", (.02, .02, .022), .45), material("plated", (.74, .74, .72), .22, 1), material("wire", (.60, .015, .02), .4), material("wire 2", (.03, .10, .05), .4)
    o = [box("body", (-.36, -.24, .52), (.36, .24, 1.16), black, .05), box("flange", (-.52, -.10, .78), (.52, .10, .90), black, .03), box("ear", (.36, -.20, .60), (.44, .20, 1.06), black, .02)]
    p = turned("plunger", [(.0, 0), (.09, 0), (.09, .30), (.105, .32), (.105, .38), (.08, .42), (.0, .43)], [steel], 48)
    p.location = (-.10, 0, 1.14)
    s = turned("collar", [(.0, 0), (.16, 0), (.16, .07), (.14, .09), (.0, .09)], [black], 48)
    s.location = (-.10, 0, 1.14)
    o += [p, s, box("plug", (.42, -.17, -.02), (.98, .17, .34), black, .035), box("latch", (.56, -.21, .10), (.84, -.16, .28), black, .015)]
    for k, m in ((-1, red), (1, grey)):
        c = bpy.data.curves.new("wire", "CURVE")
        c.dimensions, c.bevel_depth, c.bevel_resolution = "3D", .042, 5
        b = c.splines.new("BEZIER")
        b.bezier_points.add(2)
        for q, co in zip(b.bezier_points, ((k * .10 - .02, 0, .54), (.02 + k * .09, -.04, .12), (.44, k * .08, .16))):
            q.co, q.handle_left_type, q.handle_right_type = co, "AUTO", "AUTO"
        c.materials.append(m)
        o.append(link(bpy.data.objects.new("wire", c)))
    under("switch", o, (0, 0, -22), (-.15, 0, .06))


def chain():
    plate, pin = material("plate", (.60, .52, .34), .28, 1), material("plated", (.74, .74, .72), .22, 1)
    pitch, w = .235, .11
    n = 44
    pts = [(math.cos(i / 400 * TAU) * .92, math.sin(i / 400 * TAU) * .60) for i in range(401)]
    total = sum(math.dist(a, b) for a, b in zip(pts, pts[1:]))
    n = 2 * round(total / pitch / 2)

    def at(d):
        d %= total
        for a, b in zip(pts, pts[1:]):
            s = math.dist(a, b)
            if d <= s:
                return a[0] + (b[0] - a[0]) * d / s, a[1] + (b[1] - a[1]) * d / s
            d -= s
        return pts[-1]

    eight = []
    for i in range(40):
        a = i / 40 * TAU
        eight.append((math.cos(a) * .095 + (pitch / 2 if math.cos(a) > 0 else -pitch / 2), math.sin(a) * .095 * (1 - .30 * max(0, 1 - abs(math.cos(a)) * 3))))
    o = []
    for turn in range(2):
        for i in range(n):
            a, b = at(i * total / n), at((i + 1) * total / n)
            mid, ang = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), math.atan2(b[1] - a[1], b[0] - a[0])
            y0 = turn * .40
            for s in (-1, 1):
                q = prism("link", eight, .028, plate, .004)
                q.location, q.rotation_euler = (mid[0], y0 + s * (w + (.03 if i % 2 else 0)), mid[1]), (math.pi / 2, -ang, 0)
                o.append(q)
            r = turned("roller", [(.0, -.17), (.036, -.17), (.036, -.14), (.06, -.10), (.06, .10), (.036, .14), (.036, .17), (.0, .17)], [pin], 24)
            r.location, r.rotation_euler = (a[0], y0, a[1]), (math.pi / 2, 0, 0)
            o.append(r)
    under("chain", o, (-8, 0, -30), (0, -.1, .74))


def fuse(color):
    clear, metal = material("fuse", color, .16, coat=.5), material("plated", (.74, .74, .72), .22, 1)
    b = clear.node_tree.nodes["Principled BSDF"]
    b.inputs["Transmission Weight"].default_value = .55
    head = [(-.72, .62), (.72, .62), (.72, 1.30), (.66, 1.36), (-.66, 1.36), (-.72, 1.30)]
    step = [(-.60, .40), (.60, .40), (.60, .66), (-.60, .66)]
    o = [prism("head", head, .34, clear, .03, [rounded(.62, .22, .05, 0, 1.12)]), prism("skirt", step, .24, clear, .02)]
    for s in (-1, 1):
        o.append(prism("blade", [(s * .36 - .17, .52), (s * .36 - .17, -.22), (s * .36 - .10, -.32), (s * .36 + .10, -.32), (s * .36 + .17, -.22), (s * .36 + .17, .52)], .06, metal, .008))
    o.append(prism("bridge", [(-.40, .60), (-.30, .60), (-.12, .86), (.12, .86), (.30, .60), (.40, .60), (.16, .94), (-.16, .94)], .04, metal))
    under("fuse", o, (-10, 0, -22), (0, 0, .42))


PARTS = {
    "plug": plug, "battery": battery, "gasket": gasket, "sheave": sheave, "switch": switch, "chain": chain,
    "oil-dark": lambda: bottle((.022, .024, .028)), "oil-silver": lambda: bottle((.46, .47, .49), cap=(.02, .02, .022)), "oil-green": lambda: bottle((.17, .42, .03), cap=(.17, .42, .03)),
    "gear-oil": lambda: bottle((.80, .79, .74), w=.60, d=.44, h=1.05, nozzle=True),
    "fuse-green": lambda: fuse((.02, .42, .12)), "fuse-tan": lambda: fuse((.72, .36, .12)),
}

# Tyres ----------------------------------------------------------------------------------------------------------------

HERE = os.path.dirname(os.path.abspath(__file__))
TYRES = json.load(open(os.path.join(HERE, "tyres.json")))  # millimetres of the size on the label, pitches round, label over tread
TURN = 18  # frames from the side wall to the label
ALONG = {"ma-r1"}  # the label reads along the tread


def picture(tree, path, data=False):
    n = tree.nodes.new("ShaderNodeTexImage")
    n.image = bpy.data.images.load(path, check_existing=True)
    if data:
        n.image.colorspace_settings.name = "Non-Color"
    return n


def section(name):
    """Outer radius, half width, radius and half angle of the tread arc. Its drop at the shoulder is .62 of the half width."""
    R, w = 2.5, 2.5 * TYRES[name]["width"] / TYRES[name]["height"]
    drop = w * .62
    rad = (w * w + drop * drop) / (2 * drop)
    return R, w, rad, math.asin(min(1, w / rad))


def paper(name, out):
    """The label: a sheet that cannot follow a surface curved both ways, so it folds along its long edges."""
    R, w, rad, edge = section(name)
    across = 2 * edge * rad * TYRES[name]["label"]
    ratio = json.load(open(f"{out}/labels.json"))[name]
    long = across / ratio if name in ALONG else across * ratio
    rnd = random.Random(name)
    folds = [(side, rnd.uniform(-.47, .47) * long, rnd.uniform(.014, .034), rnd.uniform(.012, .030), rnd.uniform(-.25, .25), rnd.uniform(.15, .55))
             for side in (-1, 1) for _ in range(round(long * 5))]
    lines = [(rnd.uniform(-.4, .4), rnd.uniform(-.45, .45) * long, rnd.uniform(-1.2, 1.2), rnd.uniform(.3, .7), rnd.uniform(.004, .009)) for _ in range(9)]
    lifts = [(rnd.choice((-1, 1)), v, rnd.uniform(.05, .10)) for v in (-1, 1)]
    nx, ny = 150, round(150 * long / across)

    def height(u, t):  # u -1 to 1 across, t in units along
        d = .012
        for side, at, width, tall, slant, start in folds:
            k = (side * u - start) / (1 - start)
            if k > 0:
                d += tall * k * k * (3 - 2 * k) * math.exp(-abs(t - at - slant * k * .3) / width)
        for x, y, slope, reach, tall in lines:
            dx = u - x
            if abs(dx) < reach:
                d += tall * (1 - abs(dx) / reach) * math.exp(-abs(t - y - slope * dx * across / 2) / .012)
        for su, sv, tall in lifts:
            k = su * u + sv * t / (long / 2) - 1.45
            if k > 0:
                d += tall * (k / .55) ** 1.6
        return d

    verts, faces, uvs = [], [], []
    for j in range(ny + 1):
        t = (j / ny - .5) * long
        for i in range(nx + 1):
            s = (i / nx - .5) * across
            a, d, q = s / rad, height(2 * i / nx - 1, t), t / R
            r = R - rad + math.cos(a) * (rad + d)
            verts.append((math.sin(a) * (rad + d), -math.cos(q) * r, math.sin(q) * r))
    for j in range(ny):
        for i in range(nx):
            ring = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
            faces.append(tuple(b * (nx + 1) + a for a, b in ring))
            uvs += [(b / ny, 1 - a / nx) if name in ALONG else (a / nx, b / ny) for a, b in ring]
    m = bpy.data.materials.new("paper")
    m.use_nodes = True
    t, b = m.node_tree, m.node_tree.nodes["Principled BSDF"]
    ink = picture(t, f"{out}/label-{name}.png")
    t.links.new(ink.outputs[0], b.inputs["Base Color"])
    t.links.new(ink.outputs[1], b.inputs["Alpha"])
    b.inputs["Roughness"].default_value = .42
    b.inputs["Coat Weight"].default_value, b.inputs["Coat Roughness"].default_value = .30, .16
    o = solid("label", verts, faces, m, smooth=True)
    layer = o.data.uv_layers.new(name="UVMap")
    for i, c in enumerate(uvs):
        layer.data[i].uv = c
    thick = o.modifiers.new("thick", "SOLIDIFY")
    thick.thickness, thick.offset = .010, -1
    return o, across, long


def tyre(name, out, yaw=13):
    R, w, rad, edge = section(name)
    pitches = TYRES[name]["pitches"]
    rubber = bpy.data.materials.new("rubber")
    rubber.use_nodes = True
    t, b = rubber.node_tree, rubber.node_tree.nodes["Principled BSDF"]
    b.inputs["Roughness"].default_value = .40 if "slick" in name or name == "v02" else .46
    image, bump, mix = picture(t, f"{out}/tread-{name}.png", True), t.nodes.new("ShaderNodeBump"), t.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.inputs[6].default_value, mix.inputs[7].default_value = (.002, .002, .0025, 1), (.040, .041, .045, 1)
    bump.inputs["Strength"].default_value, bump.inputs["Distance"].default_value = 1, .055
    t.links.new(image.outputs[0], mix.inputs[0])
    t.links.new(mix.outputs[2], b.inputs["Base Color"])
    t.links.new(image.outputs[0], bump.inputs["Height"])
    t.links.new(bump.outputs[0], b.inputs["Normal"])
    side = bpy.data.materials.new("side wall")
    side.use_nodes = True
    t, b = side.node_tree, side.node_tree.nodes["Principled BSDF"]
    b.inputs["Roughness"].default_value = .52
    letters, bump = picture(t, f"{out}/wall-{name}.png"), t.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value, bump.inputs["Distance"].default_value = .8, .05
    t.links.new(letters.outputs[0], b.inputs["Base Color"])
    t.links.new(letters.outputs[0], bump.inputs["Height"])
    t.links.new(bump.outputs[0], b.inputs["Normal"])
    n = 48
    tread = [(math.sin(a) * rad, R - rad + math.cos(a) * rad) for a in [edge * (2 * i / n - 1) for i in range(n + 1)]]
    seg = 256
    verts = [(x, -math.cos(i / seg * TAU) * r, math.sin(i / seg * TAU) * r) for x, r in tread for i in range(seg)]
    faces, uvs = [], []
    for k in range(n):
        for i in range(seg):
            j = (i + 1) % seg
            faces.append((k * seg + i, k * seg + j, (k + 1) * seg + j, (k + 1) * seg + i))
            a, c = i / seg * pitches, (i + 1) / seg * pitches
            uvs += [(k / n, a), (k / n, c), ((k + 1) / n, c), ((k + 1) / n, a)]
    o = solid("tread", verts, faces, rubber, smooth=True)
    layer = o.data.uv_layers.new(name="UVMap")
    for i, c in enumerate(uvs):
        layer.data[i].uv = c
    r0 = tread[0][1]
    wall = [(w, r0), (w * 1.02, r0 - .035), (w * 1.035, r0 - .12), (w * 1.03, r0 - .20), (w * 1.02, r0 - .28), (w * .99, r0 - .39), (w * .95, r0 - .48), (w * .82, r0 - .62), (w * .70, r0 - .66), (w * .55, r0 - .64), (w * .5, r0 - .3), (0, R - .25)]
    parts = [o]
    for s in (-1, 1):
        vs = [(s * x, -math.cos(i / seg * TAU) * r, math.sin(i / seg * TAU) * r) for x, r in wall for i in range(seg)]
        fs = [((k * seg + i, k * seg + (i + 1) % seg, (k + 1) * seg + (i + 1) % seg, (k + 1) * seg + i)[::s]) for k in range(len(wall) - 1) for i in range(seg)]
        o = solid("wall", vs, fs, side, smooth=True)
        layer = o.data.uv_layers.new(name="UVMap")
        for i, face in enumerate(o.data.polygons):  # square on, and the right way round from outside; nothing is written inside the tyre
            for loop in face.loop_indices:
                _, y, z = vs[o.data.loops[loop].vertex_index]
                layer.data[loop].uv = (.5 + s * y / (2 * R), .5 + z / (2 * R)) if i < 7 * seg else (.5, .5)
        parts.append(o)
        for r, h in ((r0 - .13, .010), (r0 - .52, .010)):  # raised rings either side of the lettering
            x = w * (1.036 if r > r0 - .2 else .925)
            bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=h, major_segments=200, location=(s * x, 0, 0), rotation=(0, math.pi / 2, 0))
            bpy.context.object.data.materials.append(material("ring", (.026, .027, .029), .55))
            parts.append(bpy.context.object)
    label, across, long = paper(name, out)
    under("tyre", parts + [label], (0, 0, yaw), (0, 0, R))
    return across, long


def turn(name, out, t, samples, scale, path, whole=False):
    """The tyre on its own: t 0 shows the side wall and all of the tyre, t 1 the label close to. 640 by 740."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    stage(samples)
    across, long = tyre(name, out, 58 + (8 - 58) * t)
    high = long if name not in ALONG else across
    wide = across if name not in ALONG else long
    near = (max(long * 1.08 * 640 / 740, across / .56) if whole else across / .56) if name not in ALONG else wide / .88
    far = 5.9 * 640 / 740
    view = far * (near / far) ** t * 740 / 640
    drop = max(0, high * .97 / 2 + view * .06 - view / 2) if t and not whole else 0  # keep the head of a long label in the picture
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    link(cam)
    lens = math.radians(24)
    cam.data.sensor_fit, cam.data.angle = "VERTICAL", lens
    q = math.radians(8 + (0 - 8) * t)
    front = Vector((math.sin(math.radians(58 - 50 * t)), -math.cos(math.radians(58 - 50 * t)), 0)) * 2.5
    aim = Vector((0, 0, 2.42)).lerp(front + Vector((0, 0, 2.5 + drop * t)), t ** 1.4)
    back = Vector((0, -math.cos(q), math.sin(q)))
    cam.location = aim + back * (view / 2 / math.tan(lens / 2))
    look = (-back).to_track_quat("-Z", "Y")
    if name in ALONG:
        from mathutils import Quaternion
        look = look @ Quaternion((0, 0, 1), math.radians(90) * t ** 1.4)
    cam.rotation_euler = look.to_euler()
    s = bpy.context.scene
    s.camera = cam
    s.render.resolution_x, s.render.resolution_y = round(640 * scale), round(740 * scale)
    render(path)


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--out", required=True)
    p.add_argument("--only", default="")
    p.add_argument("--samples", type=int, default=96)
    a = p.parse_args(sys.argv[sys.argv.index("--") + 1:])
    want = lambda n: not a.only or n in a.only.split(",")
    if want("shelf"):
        stage(a.samples)
        shelf()
        tile = PERIOD * math.cos(TILT)
        camera(-4.85, 4.85, LIP, LIP + tile)
        render(f"{a.out}/shelf.png")
    if want("bay"):  # the same shelf with room for tyres
        stage(a.samples)
        shelf(TALL)
        camera(-4.85, 4.85, LIP, LIP + TALL * math.cos(TILT), 150)
        render(f"{a.out}/bay.png")
    if want("bin"):
        stage(a.samples)
        front = bin_parts()
        camera(-1.1, 1.1, v(-1.45, -.1), v(1.4, 1.45))
        render(f"{a.out}/bin.png")
        for o in bpy.data.objects:  # the front alone: it goes over whatever stands in the bin
            if o.type == "MESH" and o not in front:
                o.visible_camera = False
        render(f"{a.out}/bin-front.png")
    for name, make in PARTS.items():
        if want(name):
            stage(a.samples)
            make()
            camera(-1.35, 1.35, -.45, 2.25, 230)
            render(f"{a.out}/part-{name}.png")
    for name in TYRES:
        if want(name):
            stage(a.samples)
            tyre(name, a.out)
            camera(-1.3, 1.3, -.2, 5.2, 190, math.radians(5))
            render(f"{a.out}/tyre-{name}.png")
        if want(f"{name}-label"):
            turn(name, a.out, 1, a.samples, 2, f"{a.out}/label-face-{name}.png")
        if want(f"{name}-side"):
            turn(name, a.out, 0, a.samples, 2, f"{a.out}/label-side-{name}.png")
        if f"{name}-whole" in a.only.split(","):  # the full label, for checking against the photographs
            turn(name, a.out, 1, a.samples, 2, f"{a.out}/whole-{name}.png", True)
        if want(f"{name}-turn"):
            for i in range(TURN):
                k = i / (TURN - 1)
                turn(name, a.out, k * k * (3 - 2 * k), max(24, a.samples // 3), 1, f"{a.out}/turn-{name}-{i:02d}.png")


if __name__ == "__main__":
    main()
