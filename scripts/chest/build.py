"""Builds the shop's tool chest: black lacquered drawers, bright full-width pulls, foam trays.

    blender -b -P scripts/chest/build.py -- --font WDXLLubrifontTC-Regular.ttf --figures BarlowCondensed-SemiBold.ttf --out DIR [--shapely DIR]

Writes DIR/chest.glb (cabinet, bench, sign box, seven drawer fronts) and DIR/tray-<id>.glb
(foam and tools, loaded one by one), DIR/shade-<id>.png (soft shade of each foam tray) and
DIR/chest.json (sizes). scripts/chest/README.md has the whole recipe.
"""
import argparse
import json
import math
import os
import re
import sys

import bpy

args = argparse.ArgumentParser()
args.add_argument("--font", required=True)
args.add_argument("--figures", required=True)
args.add_argument("--out", required=True)
args.add_argument("--shapely", default="")
args.add_argument("--only", default="")
args.add_argument("--blend", default="")
args.add_argument("--no-shade", action="store_true")
args.add_argument("--row", default="", help="comma list of pictures to take instead: row-wide, row-tall, row-taken-wide, row-taken-tall, row-can, badge")
args.add_argument("--samples", type=int, default=192)
args = args.parse_args(sys.argv[sys.argv.index("--") + 1:])
sys.path[:0] = [p for p in (args.shapely, os.path.dirname(os.path.abspath(__file__))) if p]
from shapes import *  # noqa: E402,F403
import tools as T  # noqa: E402

W, FRONT_W, TRAY_D = 7.2, 6.96, 4.0
FOAM_TOP, FOAM_FLOOR = 0.5, 0.17

# Labels repeat plainName and duration in src/lib/data.ts; tests/unit/chest.test.ts compares them.
DRAWERS = [
    dict(id="maintenance", bank=0, h=0.92, label="保養、換機油", time="60 分鐘", tools=[
        ("ratchet", lambda: grow(T.ratchet(), 1.12), -1.74, 3.42, 0), ("extension", lambda: grow(T.extension(), 1.15), 0.84, 3.42, 0),
        ("sockets", lambda: T.sockets(k=1.32), -1.48, 2.5, 0), ("filter", lambda: grow(T.filter_cup(), 1.15), 2.62, 3.24, 12),
        ("wrenches", lambda: sum((move(T.combination(mm, 1.1), (mm - 17) * 0.066, 0.78 - i * 0.52) for i, mm in enumerate((17, 14, 12, 10))), []), 1.77, 1.45, 0),
        ("driver", lambda: grow(T.screwdriver(2.5), 1.1), -1.78, 1.1, 0)]),
    dict(id="repair", bank=0, h=0.92, label="修車", time="依故障", tools=[
        ("torque", lambda: grow(T.torque_wrench(), 1.0), -0.9, 3.5, 0), ("meter", lambda: grow(T.multimeter(), 1.04), -2.2, 1.55, 0),
        ("pliers", lambda: grow(T.pliers(), 1.02), 0.2, 2.35, 180), ("driver", lambda: T.screwdriver(2.5, False), 0.14, 0.8, 0),
        ("wrenches", lambda: sum((move(T.combination(mm, 1.1), i * 0.54 - 0.54, (mm - 19) * 0.066, 0, 90) for i, mm in enumerate((19, 17, 14))), []), 2.49, 2.1, 0)]),
    dict(id="emission-test", bank=0, h=1.16, label="驗排氣", time="20 分鐘", tools=[
        ("probe", lambda: grow(T.probe(), 1.16), 0.0, 3.05, 0), ("pickup", lambda: grow(T.pickup(), 1.1), 0.5, 1.1, 0),
        ("record", lambda: grow(T.clipboard(), 0.84), -2.15, 1.25, 90), ("cone", lambda: grow(T.cone(), 1.05), 2.6, 1.2, 0)]),
    dict(id="roadside", bank=0, h=1.6, label="道路救援", time="30 分鐘起", tools=[
        ("leads", T.jump_leads, -0.45, 3.0, 0), ("strap", lambda: grow(T.strap(), 1.05), -2.05, 1.05, 0),
        ("plug", lambda: move(T.plug_tool(), 0, 0) + move(T.plug_tool("needle"), 1.0, 0.0, 0, 180), 0.6, 1.0, 0), ("torch", lambda: grow(T.torch(), 1.1), 2.8, 1.55, 90)]),
    dict(id="vespa-specialist", bank=1, h=1.16, label="老偉士整修", time="30 天起", tools=[
        ("hammer", lambda: grow(T.body_hammer(), 1.25), -1.3, 2.95, 0), ("gun", lambda: grow(T.spray_gun(), 1.3), 1.95, 2.2, 0),
        ("dolly", lambda: grow(T.dolly(), 1.15), -2.35, 1.0, 0), ("block", lambda: grow(T.sanding_block(), 1.15), -0.55, 0.95, 0)]),
    dict(id="two-stroke-overhaul", bank=1, h=1.5, label="二行程整修", time="5-14 天", tools=[
        ("piston", lambda: grow(T.piston(), 1.2), -2.45, 3.2, 0), ("rings", lambda: grow(T.piston_rings(), 1.2), -0.8, 3.2, 0), ("puller", lambda: grow(T.puller(), 1.15), 1.2, 3.25, 0),
        ("jets", lambda: grow(T.jets(), 1.3), 2.72, 2.0, 0), ("feeler", lambda: grow(T.feeler(), 1.12), -1.85, 1.25, 0), ("plug", lambda: grow(T.spark_plug(), 1.3), 0.75, 1.3, 0)]),
    dict(id="errands", bank=1, h=1.94, label="買賣、托運、保險", time="", tools=[
        ("papers", lambda: grow(T.clipboard(), 1.2), -1.65, 2.1, 90), ("keys", lambda: grow(T.keys(), 1.15), 1.6, 3.2, 0), ("tiedown", lambda: grow(T.tie_down(), 1.12), 1.6, 1.3, 0)]),
]
RAIL, PLINTH, SIDE_T = 0.58, 0.34, 0.14
STACK = sum(d["h"] for d in DRAWERS if d["bank"] == 0)
BANK_H = PLINTH + STACK + RAIL
assert abs(sum(d["h"] for d in DRAWERS if d["bank"] == 1) - STACK) < 1e-6

bpy.ops.wm.read_factory_settings(use_empty=True)
font = bpy.data.fonts.load(os.path.abspath(args.font))
figures = bpy.data.fonts.load(os.path.abspath(args.figures))  # numerals: the other face draws 5 like S and 7 like 1


def text(value, size, at, align="LEFT", mat="paint"):
    obs, x = [], 0
    for run in re.findall(r"[0-9-]+|\s+|[^0-9\s-]+", value):
        if run.isspace():
            x += size * 0.2
            continue
        number = run[0].isdigit()
        cu = bpy.data.curves.new("text", "FONT")
        cu.body, cu.font, cu.size, cu.align_y = run, figures if number else font, size * (1.02 if number else 1), "CENTER"
        cu.extrude, cu.resolution_u, cu.offset = 0.0, 3, size * (0 if number else 0.006)
        tmp = bpy.data.objects.new("text", cu)
        bpy.context.collection.objects.link(tmp)
        bpy.context.view_layer.update()
        me = bpy.data.meshes.new_from_object(tmp.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        bpy.data.objects.remove(tmp)
        lo, hi = (f(v.co.x for v in me.vertices) for f in (min, max))
        me.transform(Matrix.Translation((x - lo, 0, 0)))
        x += hi - lo
        ob = bpy.data.objects.new("text", me)
        bpy.context.collection.objects.link(ob)
        obs.append(ob)
    for ob in obs:
        ob.data.transform(Matrix.Translation(at) @ Matrix.Rotation(math.pi / 2, 4, "X") @ Matrix.Translation((-x if align == "RIGHT" else 0, 0, 0)))
        finish(ob, mat)
    return join(obs, "text") if len(obs) > 1 else obs[0]


def pull(h):
    """The rolled aluminium lip along the top of every drawer."""
    profile = [(0.03, h - 0.03), (-0.13, h - 0.03), (-0.185, h - 0.05), (-0.205, h - 0.10), (-0.205, h - 0.185), (-0.185, h - 0.225), (-0.155, h - 0.225),
               (-0.145, h - 0.19), (-0.145, h - 0.125), (-0.12, h - 0.10), (-0.035, h - 0.10), (-0.022, h - 0.115), (-0.022, h - 0.33), (-0.01, h - 0.345), (0.03, h - 0.345)]
    n, w = len(profile), FRONT_W / 2
    verts = [(s * w, y, z) for s in (-1, 1) for y, z in profile]
    faces = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [tuple(range(n))[::-1], tuple(range(n, 2 * n))]
    return bevel(mesh_object("pull", verts, faces, "aluminium"), 0.012, 2, 25)


def front(d):
    h = d["h"]
    mid = (h - 0.36) / 2 + 0.015
    size = min(0.68, 0.54 + (h - 0.92) * 0.15)
    parts = [
        block(FRONT_W, 0.12, h - 0.06, "lacquer", (0, 0.06, 0.03), 0.035, 3), pull(h),
        text(d["label"], size, (-FRONT_W / 2 + 0.26, -0.003, mid)),
        text(d["time"], size * 0.78, (FRONT_W / 2 - 0.26, -0.003, mid), "RIGHT") if d["time"] else None,
    ]
    # tray box
    t, w, depth = 0.05, FRONT_W - 0.16, TRAY_D
    wall_h = lift(d) + FOAM_TOP + 0.14
    parts += [block(w, depth, 0.05, "inside", (0, depth / 2 + 0.1, 0.05), 0)]
    parts += [block(t, depth, wall_h, "lacquer", (s * (w / 2 - t / 2), depth / 2 + 0.1, 0.05), 0.012) for s in (-1, 1)]
    parts += [block(w, t, wall_h, "lacquer", (0, depth + 0.1, 0.05), 0.012)]
    return join(parts, f"drawer-{d['id']}")


def cabinet():
    H, D = BANK_H, 4.6
    parts = [block(SIDE_T, D, H, "lacquer", (s * (W / 2 - SIDE_T / 2 + 0.06), D / 2 - 0.02, 0), 0.03, 3) for s in (-1, 1)]
    parts += [block(W - 0.1, D - 0.1, RAIL, "lacquer", (0, D / 2 + 0.06, H - RAIL), 0.03, 3)]
    parts += [block(W - 0.1, 0.1, PLINTH, "lacquer", (0, 0.35, 0), 0.02)]
    parts += [block(W - 0.1, 0.05, STACK, "inside", (0, D - 0.1, PLINTH), 0), block(W - 0.1, D - 0.4, 0.05, "inside", (0, D / 2, PLINTH - 0.05), 0)]
    # lock
    parts += [lathe([(0, 0.105), (0.02, 0.105), (0.035, 0.09)], "chrome", 40, axis="y", at=(0, 0, 0))]
    lock = parts[-1]
    lock.data.transform(Matrix.Translation((W / 2 - 0.62, 0.02, H - RAIL / 2 - 0.02)) @ Matrix.Rotation(math.pi, 4, "Z"))
    slot = block(0.022, 0.012, 0.11, "inside", (W / 2 - 0.62, -0.018, H - RAIL / 2 - 0.075), 0)
    return join([*parts, slot, badge(1.12, (-W / 2 + 0.95, -0.005, H - RAIL + 0.215))], "bank")


def bench():
    top = block(44, 5.1, 0.2, "bench", (0, 2.25, 0), 0.07, 4)
    lip = block(44, 0.05, 0.34, "bench", (0, -0.27, -0.14), 0.02, 2)
    return join([top, lip], "bench")


def badge(w, at):
    """The chrome maker's badge on a front that faces the viewer."""
    ob = stand(logo(w, "badge", 0, 0.035))
    ob.data.transform(Matrix.Translation(at))
    return ob


def drawer_front(w, h, z, y, mat="red"):
    """One drawer of a portable chest, with the bright pull along its top edge."""
    return [block(w, 0.06, h - 0.035, mat, (0, y - 0.03, z), 0.02, 2), block(w - 0.02, 0.07, 0.075, "aluminium", (0, y - 0.075, z + h - 0.125), 0.02, 2),
            block(w - 0.02, 0.012, 0.02, "inside", (0, y - 0.062, z + h - 0.145), 0)]


def top_chest():
    """A large red chest: a lid over two rows of narrow drawers and two deep ones."""
    w, d, h = 5.3, 2.3, 2.62
    f = -d / 2
    parts = [block(w, d, 2.0, "red", (0, 0, 0.05), 0.04, 3), block(w + 0.05, d + 0.05, h - 2.08, "red", (0, 0, 2.08), 0.09, 4),
             block(w - 0.06, d - 0.06, 0.04, "inside", (0, 0, 2.05), 0), block(w - 0.2, d - 0.1, 0.05, "rubber", (0, 0, 0), 0.01)]
    z = 0.12
    for hh in (0.62, 0.52, 0.38, 0.38):
        parts += drawer_front(w - 0.16, hh, z, f)
        z += hh
    parts += [badge(1.3, (-w / 2 + 0.9, f - 0.03, 2.36))]
    parts += [block(0.3, 0.05, 0.2, "chrome", (x, f - 0.035, 1.98), 0.015) for x in (-1.5, 1.5)]
    for s in (-1, 1):
        x = s * (w / 2 + 0.05)
        parts += [tube([(x, -0.5, 1.3), (x + s * 0.13, -0.42, 1.3), (x + s * 0.13, 0.42, 1.3), (x, 0.5, 1.3)], 0.045, "chrome", 12)]
    return join(parts, "topchest")


def hand_box():
    """A mid-size portable box: lid with latches and a folding handle, two drawers."""
    w, d = 3.7, 1.75
    f = -d / 2
    parts = [block(w, d, 0.86, "red", (0, 0, 0.04), 0.035, 3), block(w + 0.04, d + 0.04, 0.42, "red", (0, 0, 0.92), 0.09, 4), block(w - 0.06, d - 0.06, 0.04, "inside", (0, 0, 0.89), 0)]
    parts += drawer_front(w - 0.14, 0.4, 0.09, f) + drawer_front(w - 0.14, 0.36, 0.49, f)
    parts += [block(0.24, 0.05, 0.22, "chrome", (x, f - 0.045, 0.82), 0.014) for x in (-1.25, 1.25)]
    parts += [badge(0.86, (0, f - 0.025, 1.12))]
    parts += [tube([(-0.62, 0, 1.33), (-0.58, 0, 1.47), (0.58, 0, 1.47), (0.62, 0, 1.33)], 0.045, "chrome", 12), lathe([(-0.42, 0.06), (-0.4, 0.075), (0.4, 0.075), (0.42, 0.06)], "rubber", 24, at=(0, 0, 1.455))]
    parts += [block(0.16, 0.3, 0.05, "chrome", (x, 0, 1.33), 0.015) for x in (-0.62, 0.62)]
    return join(parts, "redbox")


def set_case():
    """A flat steel case, the kind a socket set comes in."""
    w, d = 2.15, 1.05
    f = -d / 2
    parts = [block(w, d, 0.24, "red", (0, 0, 0.0), 0.035, 3), block(w + 0.02, d + 0.02, 0.2, "red", (0, 0, 0.255), 0.05, 4), block(w - 0.05, d - 0.05, 0.02, "inside", (0, 0, 0.238), 0)]
    parts += [block(0.2, 0.035, 0.16, "chrome", (x, f - 0.03, 0.17), 0.012) for x in (-0.82, 0.82)]
    parts += [badge(0.7, (0, f - 0.013, 0.355))]
    return join(parts, "setcase")


def sign():
    k = 3.3 / 444
    hexagon = lambda pts: Polygon([((x - 222) * k, (186 - y) * k) for x, y in pts])
    outer = hexagon([(222, 1), (443, 78), (443, 279), (222, 371), (1, 279), (1, 78)])
    body = plate(outer, 0.55, "red", 0, 0.03, 3)
    body.data.transform(Matrix.Translation((0, -0.55, 0)) @ Matrix.Rotation(math.pi / 2, 4, "X") @ Matrix.Translation((0, 0, -0.55)))
    pts = list(outer.buffer(-0.015).exterior.coords)[:-1]
    face = mesh_object("signface", [(x, -0.56, y) for x, y in pts], [tuple(range(len(pts)))[::-1]], "paint")
    uv = face.data.uv_layers.new(name="UVMap")
    for loop in face.data.loops:
        v = face.data.vertices[loop.vertex_index].co
        uv.data[loop.index].uv = (v.x / k / 444 + 0.5, v.z / k / 372 + 0.5)
    face.name = "signface"
    return join([body], "sign"), face


def lift(d):
    """Height of the tray inside its drawer: the foam always sits just under the pull."""
    return d["h"] - 0.92


def tray(d):
    """Foam with the outline of every tool cut out of it, and the tools lying inside."""
    obs, cuts, info = [], [], []
    for key, make, x, y, turn in d["tools"]:
        ob = join(make(), f"tool-{key}")
        shape = silhouette(ob)
        cx, cy = (shape.bounds[0] + shape.bounds[2]) / 2, (shape.bounds[1] + shape.bounds[3]) / 2
        ob.data.transform(Matrix.Rotation(math.radians(turn), 4, "Z") @ Matrix.Translation((-cx, -cy, 0)))
        shape = silhouette(ob).buffer(0.055, 6).buffer(0.05, 6).buffer(-0.05, 6).simplify(0.006)
        polys = [Polygon(p.exterior) for p in (shape.geoms if isinstance(shape, MultiPolygon) else [shape])]
        shape = union(polys)
        ob.location = (x, y, FOAM_FLOOR)
        obs.append(ob)
        x0, y0, x1, y1 = shape.bounds
        cuts.append(shift(shape, x, y))
        # a finger notch where the tool is easiest to lift
        cuts.append(circle(x + (x0 + x1) / 2 * 0.2, y + y0 * 0.55, 0.2, 14).intersection(shift(shape, x, y).buffer(0.13)))
        info.append(dict(key=key, x=x, y=y, w=round(x1 - x0, 2), d=round(y1 - y0, 2), h=round(max(v.co.z for v in ob.data.vertices), 2)))
    slab = rect(-FRONT_W / 2 + 0.15, 0.16, FRONT_W / 2 - 0.15, TRAY_D + 0.03)
    for a in range(0, len(cuts), 2):
        if not slab.buffer(-0.05).contains(cuts[a]):
            print("OUTSIDE", d["id"], info[a // 2]["key"], [round(b, 2) for b in cuts[a].bounds])
    for i in range(0, len(cuts), 2):
        for j in range(i + 2, len(cuts), 2):
            if cuts[i].buffer(0.09).intersects(cuts[j]):
                print("OVERLAP", d["id"], info[i // 2]["key"], info[j // 2]["key"])
    foam = plate(slab.difference(union(cuts).buffer(0.03).buffer(-0.03)), FOAM_TOP - FOAM_FLOOR, "foam", FOAM_FLOOR, 0.035, 3)
    floor = mesh_object("floor", [(-FRONT_W / 2 + 0.12, 0.14, 0), (FRONT_W / 2 - 0.12, 0.14, 0), (FRONT_W / 2 - 0.12, TRAY_D + 0.05, 0), (-FRONT_W / 2 + 0.12, TRAY_D + 0.05, 0)], [(0, 1, 2, 3)], "foam-red")
    floor.data.transform(Matrix.Translation((0, 0, FOAM_FLOOR - 0.005)))
    top = sum(p.area for p in foam.data.polygons if p.normal.z > 0.99 and foam.data.vertices[p.vertices[0]].co.z > FOAM_TOP - 0.01)
    if abs(top / slab.difference(union(cuts)).area - 1) > 0.2:
        print("OVERLAP foam filled wrongly in", d["id"], round(top, 1), round(slab.difference(union(cuts)).area, 1))
    foam.name, floor.name = "foam", "foamfloor"
    return [foam, floor, *obs], info


def triangles(obs):
    return sum(len(p.vertices) - 2 for o in obs for p in o.data.polygons)


def export(obs, path):
    for o in bpy.context.selected_objects:
        o.select_set(False)
    for o in obs:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, use_selection=True, export_format="GLB", export_yup=True, export_apply=True, export_texcoords=True,
                              export_materials="EXPORT", export_animations=False, export_skins=False, export_morph=False)


def shade(d, obs):
    """Ambient shade of the foam, seen from straight above."""
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.samples, sc.cycles.use_denoising = 96, True
    sc.world = sc.world or bpy.data.worlds.new("w")
    sc.world.use_nodes = True
    sc.world.node_tree.nodes["Background"].inputs[0].default_value = (1, 1, 1, 1)
    white = bpy.data.materials.get("white") or bpy.data.materials.new("white")
    white.use_nodes = True
    white.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.5, 0.5, 0.5, 1)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    sc.collection.objects.link(cam)
    cam.data.type, cam.data.ortho_scale = "ORTHO", FRONT_W
    cam.location, cam.data.clip_end = (0, 2.1, 20), 100
    sc.camera = cam
    sc.render.resolution_x, sc.render.resolution_y = 1160, 700
    sc.view_settings.view_transform = "Raw"
    sc.render.image_settings.file_format, sc.render.image_settings.color_mode = "PNG", "BW"
    keep = [o.data.materials[0] for o in obs[:2]]
    for o in bpy.data.objects:
        o.hide_render = o not in obs and o is not cam
    for o in obs[:2]:
        o.data.materials[0] = white
    for o in obs[2:]:
        o.visible_camera = False
    sc.render.filepath = os.path.join(args.out, f"shade-{d['id']}.png")
    bpy.ops.render.render(write_still=True)
    for o, m in zip(obs, keep):
        o.data.materials[0] = m
    for o in obs:
        o.visible_camera = True
    bpy.data.objects.remove(cam)


os.makedirs(args.out, exist_ok=True)
if args.row:
    import photo

    DETAIL["high"] = True
    photo.shoot(args, dict(W=W, H=BANK_H, drawers=DRAWERS, plinth=PLINTH), dict(cabinet=cabinet, bench=bench, top_chest=top_chest, hand_box=hand_box, set_case=set_case, sign=sign, front=front, badge=badge))
    sys.exit()
manifest = dict(bankWidth=W, bankHeight=BANK_H, plinth=PLINTH, trayDepth=TRAY_D, foamTop=FOAM_TOP, foamFloor=FOAM_FLOOR, drawers=[])
if not args.only:
    s, face = sign()
    parts = [cabinet(), bench(), top_chest(), hand_box(), set_case(), s, face, *[front(d) for d in DRAWERS]]
    export(parts, os.path.join(args.out, "chest.glb"))
    print("TRIS chest", triangles(parts))
for d in DRAWERS:
    if args.only and d["id"] not in args.only.split(","):
        continue
    obs, info = tray(d)
    manifest["drawers"].append(dict(id=d["id"], bank=d["bank"], h=d["h"], lift=round(lift(d), 3), label=d["label"], time=d["time"], tools=info))
    export(obs, os.path.join(args.out, f"tray-{d['id']}.glb"))
    print("TRIS", d["id"], triangles(obs))
    if not args.no_shade:
        shade(d, obs)
    group = bpy.data.objects.new(f"tray-{d['id']}", None)
    bpy.context.collection.objects.link(group)
    group.location.z = lift(d)
    for o in obs:
        o.parent = group
if not args.only:
    json.dump(manifest, open(os.path.join(args.out, "chest.json"), "w"), ensure_ascii=False, indent=1)
if args.blend:
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(args.blend))
