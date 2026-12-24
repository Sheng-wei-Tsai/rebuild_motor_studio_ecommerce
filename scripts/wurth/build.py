"""The five Würth spray cans. 1 unit = 10 cm, base at z=0, label facing -Y (so +Z in glTF).

Import it and call can(1..5, (x, y, 0)), or run it to write the web files:
  node scripts/wurth/labels.mjs /tmp/wurth/labels
  blender -b -P scripts/wurth/build.py -- --labels /tmp/wurth/labels --out /tmp/wurth [--only glb|row|held]
"""
import math, os, sys
import bpy

LABELS = os.environ.get("WURTH_LABELS", "/tmp/wurth/labels")
CAPPED = {2, 4}  # plain overcap; the other three have a spray head and a straw
TAU = math.tau

# radius, height
STEEL_FOOT = [(.0, .012), (.27, .012), (.305, .0), (.324, .004), (.331, .018), (.331, .036), (.325, .046), (.322, .05)]
SKIN = [(.322, .05), (.325, .06), (.325, 1.90), (.322, 1.925), (.312, 1.945)]
SHOULDER = [(.312, 1.945), (.322, 1.952), (.327, 1.966), (.326, 1.982), (.318, 1.99), (.309, 1.986), (.300, 1.99), (.272, 2.03),
            (.232, 2.068), (.196, 2.092), (.176, 2.104), (.172, 2.118), (.176, 2.13), (.168, 2.14), (.150, 2.14), (.146, 2.11), (.0, 2.11)]
OVERCAP = [(.306, 1.992), (.3105, 1.996), (.3095, 2.05), (.304, 2.365), (.300, 2.385), (.288, 2.397), (.268, 2.4), (.262, 2.392), (.255, 2.388), (.0, 2.388)]
HEAD = [(.166, 2.128), (.172, 2.132), (.170, 2.2), (.164, 2.212), (.136, 2.214), (.131, 2.224), (.128, 2.335), (.122, 2.35), (.108, 2.356), (.0, 2.35)]

# the same shapes with fewer rings, for the live scene
LIGHT = {id(STEEL_FOOT): (0, 3, 5, 7), id(SHOULDER): (0, 2, 5, 7, 9, 12, 16), id(OVERCAP): (0, 2, 3, 5, 9), id(HEAD): (0, 2, 4, 6, 7, 9)}


def rings(profile, seg):
    return profile if seg >= 48 else [profile[i] for i in LIGHT[id(profile)]]


def material(name, color, rough, metal=0.0, coat=0.0, image=None, sss=0.0):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    b.inputs["Coat Weight"].default_value = coat
    b.inputs["Coat Roughness"].default_value = .08
    if sss:
        b.inputs["Subsurface Weight"].default_value = sss
        b.inputs["Subsurface Radius"].default_value = (.05, .01, .01)
    if image:
        t = m.node_tree.nodes.new("ShaderNodeTexImage")
        t.image = bpy.data.images.load(image, check_existing=True)
        m.node_tree.links.new(t.outputs["Color"], b.inputs["Base Color"])
    return m


def lathe(profile, seg, verts, faces, uvs, mats, slot, uv=False):
    """Turn a profile. A ring at radius 0 becomes one point, so there are no slivers in the middle."""
    start = []
    for r, z in profile:
        start.append((len(verts), r == 0))
        verts.extend([(0, 0, z)] if r == 0 else [(math.sin(i / seg * TAU) * r, -math.cos(i / seg * TAU) * r, z) for i in range(seg)])
    lo, hi = profile[0][1], profile[-1][1]
    for k in range(len(profile) - 1):
        (a, pa), (b, pb) = start[k], start[k + 1]
        va, vb = (profile[k][1] - lo) / (hi - lo), (profile[k + 1][1] - lo) / (hi - lo)
        for i in range(seg):
            j = (i + 1) % seg
            # half a turn of offset puts the middle of the label at the front
            u0, u1 = i / seg + .5, (i + 1) / seg + .5
            if u0 >= 1 - 1e-9:
                u0, u1 = u0 - 1, u1 - 1
            if pa:
                f, t = (a, b + j, b + i), [(u0, va), (u1, vb), (u0, vb)]
            elif pb:
                f, t = (a + i, a + j, b), [(u0, va), (u1, va), (u0, vb)]
            else:
                f, t = (a + i, a + j, b + j, b + i), [(u0, va), (u1, va), (u1, vb), (u0, vb)]
            faces.append(f)
            uvs.append(t if uv else [(0, 0)] * len(f))
            mats.append(slot)


def tube(a, b, r0, r1, seg, verts, faces, uvs, mats, slot):
    """A tapered tube along X between two points (x, y, z), closed at the far end with a dark bore."""
    s = len(verts)
    for (x, y, z), r in ((a, r0), (b, r1), (b, r1 * .55), ((b[0] + r1 * 1.2, b[1], b[2]), r1 * .5)):
        verts.extend((x, y + math.cos(i / seg * TAU) * r, z + math.sin(i / seg * TAU) * r) for i in range(seg))
    for k in range(3):
        for i in range(seg):
            j = (i + 1) % seg
            faces.append((s + k * seg + i, s + (k + 1) * seg + i, s + (k + 1) * seg + j, s + k * seg + j))
            uvs.append([(0, 0)] * 4)
            mats.append(slot)


def mesh(name, build, materials):
    m = bpy.data.meshes.get(name)
    if m:
        return m
    verts, faces, uvs, mats = [], [], [], []
    build(verts, faces, uvs, mats)
    m = bpy.data.meshes.new(name)
    m.from_pydata(verts, [], faces)
    layer = m.uv_layers.new(name="UVMap")
    flat = [c for f in uvs for c in f]
    for i, c in enumerate(flat):
        layer.data[i].uv = c
    for x in materials:
        m.materials.append(x)
    for p, s in zip(m.polygons, mats):
        p.material_index = s
        p.use_smooth = True
    m.update()
    return m


def can(n, location=(0, 0, 0), seg=128, labels=None):
    """Can n (1 to 5) as one empty with a body and a cap under it."""
    tin = material("tinplate", (.72, .72, .70), .24, 1)
    red = material("cap red", (.70, .006, .012), .34, sss=.12, coat=.15)
    straw = material("straw", (.78, .02, .02), .3, sss=.2)
    skin = material(f"label {n}", (1, 1, 1), .42, coat=.32, image=os.path.join(labels or LABELS, f"can-{n}.png"))
    small = max(16, seg // 2)

    def body(*o):
        lathe(SKIN, seg, *o, 0, uv=True)
        lathe(rings(STEEL_FOOT, seg), seg, *o, 1)
        lathe(rings(SHOULDER, seg), seg, *o, 1)

    def cap(*o):
        lathe(rings(OVERCAP, seg), seg, *o, 0)

    def head(*o):
        lathe(rings(HEAD, seg), small, *o, 0)
        tube((-.10, 0, 2.275), (-.205, 0, 2.275), .052, .045, max(10, small // 4), *o, 0)
        tube((-.19, 0, 2.275), (-.585, 0, 2.275), .0165, .0165, max(8, small // 6), *o, 1)

    root = bpy.data.objects.new(f"can-{n}", None)
    root.location = location
    bpy.context.scene.collection.objects.link(root)
    b = bpy.data.objects.new(f"can-{n}-body", mesh(f"body-{seg}", body, [None, tin]))
    b.material_slots[0].link = "OBJECT"
    b.material_slots[0].material = skin
    top = mesh(f"overcap-{seg}", cap, [red]) if n in CAPPED else mesh(f"head-{seg}", head, [red, straw])
    c = bpy.data.objects.new(f"can-{n}-cap", top)
    for o in (b, c):
        o.parent = root
        bpy.context.scene.collection.objects.link(o)
    return root


def light(name, loc, target, size, power, color=(1, 1, 1), size_y=None):
    from mathutils import Vector
    d = bpy.data.lights.new(name, "AREA")
    d.shape, d.size, d.size_y, d.energy, d.color = "RECTANGLE", size, size_y or size, power, color
    o = bpy.data.objects.new(name, d)
    o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(o)


def stage(samples):
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    s.cycles.samples, s.cycles.use_denoising = samples, True
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "METAL"
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == "METAL"
    s.cycles.device = "GPU"
    s.render.film_transparent = True
    s.view_settings.view_transform = "Standard"
    s.world = s.world or bpy.data.worlds.new("w")
    s.world.use_nodes = True
    tree = s.world.node_tree
    bg = tree.nodes["Background"]
    # a dark floor, a pale band at the horizon and a dim ceiling, so the bare tinplate has something to mirror
    pos, split = tree.nodes.new("ShaderNodeTexCoord"), tree.nodes.new("ShaderNodeSeparateXYZ")
    ramp = tree.nodes.new("ShaderNodeValToRGB")
    remap = tree.nodes.new("ShaderNodeMapRange")
    remap.inputs[1].default_value = -1
    tree.links.new(pos.outputs["Generated"], split.inputs[0])
    tree.links.new(split.outputs[2], remap.inputs[0])
    tree.links.new(remap.outputs[0], ramp.inputs[0])
    tree.links.new(ramp.outputs[0], bg.inputs[0])
    e = ramp.color_ramp.elements
    e[0].position, e[0].color = .40, (.02, .022, .025, 1)
    e[1].position, e[1].color = .95, (.10, .105, .11, 1)
    for at, v in ((.50, .16), (.60, .62), (.72, .20)):
        e.new(at).color = (v * .95, v * .98, v, 1)
    bg.inputs[1].default_value = .62
    # cool daylight from the upper left front, a warm spot from the upper right, a thin strip to edge the tins
    light("window", (-4.2, -5.2, 4.6), (0, 0, 1.1), 2.6, 390, (.93, .97, 1), 4.2)
    light("lamp", (4.4, -3.0, 5.0), (0, 0, 1.2), 1.1, 105, (1, .87, .72))
    light("edge", (3.6, 1.2, 1.7), (0, 0, 1.2), .5, 60, (1, 1, 1), 3.4)


def camera(loc, target, lens_deg, res):
    from mathutils import Vector
    c = bpy.data.cameras.new("cam")
    o = bpy.data.objects.new("cam", c)
    o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    c.sensor_fit, c.angle = "VERTICAL", math.radians(lens_deg)
    s = bpy.context.scene
    s.collection.objects.link(o)
    s.camera = o
    s.render.resolution_x, s.render.resolution_y = res


def render(path):
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


def main():
    import argparse
    p = argparse.ArgumentParser()
    p.add_argument("--labels", default=LABELS)
    p.add_argument("--out", required=True)
    p.add_argument("--only", choices=["glb", "row", "held"])
    p.add_argument("--samples", type=int, default=160)
    a = p.parse_args(sys.argv[sys.argv.index("--") + 1:])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if a.only in (None, "glb"):
        for n in range(1, 6):
            can(n, ((n - 3) * 1.0, 0, 0), seg=28, labels=a.labels)
        bpy.ops.export_scene.gltf(filepath=f"{a.out}/can-raw.glb", export_format="GLB", export_yup=True, export_apply=False)
        bpy.ops.wm.read_factory_settings(use_empty=True)
    if a.only in (None, "row"):
        stage(a.samples)
        for n in range(1, 6):
            can(n, ((n - 3) * 1.0, 0, 0), labels=a.labels)
        # the zoom ends on LANDING's bench; this row is for reduced motion, sharing and checking
        ground = bpy.data.objects.new("ground", bpy.data.meshes.new("ground"))
        ground.data.from_pydata([(-9, -9, 0), (9, -9, 0), (9, 9, 0), (-9, 9, 0)], [], [(0, 1, 2, 3)])
        ground.is_shadow_catcher = True
        bpy.context.scene.collection.objects.link(ground)
        camera((0, -27.9, 1.3 + 27.9 * math.tan(math.radians(4)) * 0), (0, 0, 1.17), 6.1, (2200, 1160))
        render(f"{a.out}/row.png")
        bpy.ops.wm.read_factory_settings(use_empty=True)
    if a.only in (None, "held"):
        # can 3 as it is held over the part: leaning towards it, straw first
        stage(a.samples)
        root = can(3, (0, 0, 0), labels=a.labels)
        root.rotation_euler = (math.radians(-9), 0, math.radians(-13))
        camera((0, -20, 2.4), (-.13, 0, 1.2), 7.45, (760, 1760))
        render(f"{a.out}/held.png")


if __name__ == "__main__":
    main()
