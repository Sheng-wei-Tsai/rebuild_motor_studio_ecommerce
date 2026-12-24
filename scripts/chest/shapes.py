"""Small modelling vocabulary for the tool chest. 1 unit = 10 cm; tools lie in the XY plane."""
import math

import bpy
from mathutils import Matrix, Vector
from shapely import affinity
from shapely.geometry import LineString, MultiPolygon, Point, Polygon, box
from shapely.ops import unary_union

MATERIALS = {
    # name: (colour, metallic, roughness, clearcoat)
    "lacquer": ((0.006, 0.0065, 0.008), 0, 0.22, 1),
    "chrome": ((0.86, 0.87, 0.88), 1, 0.09, 0),
    "steel": ((0.52, 0.53, 0.55), 1, 0.3, 0),
    "dark-steel": ((0.12, 0.125, 0.135), 1, 0.38, 0),
    "aluminium": ((0.80, 0.81, 0.83), 1, 0.24, 0),
    "bench": ((0.60, 0.61, 0.62), 1, 0.33, 0),
    "red": ((0.52, 0.008, 0.022), 0, 0.28, 1),
    "red-grip": ((0.50, 0.010, 0.022), 0, 0.42, 0),
    "rubber": ((0.014, 0.014, 0.016), 0, 0.62, 0),
    "brass": ((0.80, 0.55, 0.22), 1, 0.24, 0),
    "ceramic": ((0.85, 0.84, 0.80), 0, 0.15, 1),
    "wood": ((0.42, 0.20, 0.075), 0, 0.42, 0.4),
    "paper": ((0.82, 0.80, 0.74), 0, 0.8, 0),
    "foam": ((0.017, 0.018, 0.020), 0, 0.95, 0),
    "foam-red": ((0.42, 0.012, 0.022), 0, 0.92, 0),
    "paint": ((0.86, 0.86, 0.84), 0, 0.4, 0),
    "inside": ((0.010, 0.010, 0.012), 0, 0.7, 0),
    "glass": ((0.02, 0.05, 0.045), 0, 0.05, 1),
    "webbing": ((0.40, 0.012, 0.022), 0, 0.85, 0),
}


def material(name):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    colour, metal, rough, coat = MATERIALS[name]
    bsdf.inputs["Base Color"].default_value = (*colour, 1)
    bsdf.inputs["Metallic"].default_value = metal
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Coat Weight"].default_value = coat
    bsdf.inputs["Coat Roughness"].default_value = 0.06
    return m


def finish(ob, mat, smooth=38):
    ob.data.materials.clear()
    ob.data.materials.append(material(mat))
    ob.data.polygons.foreach_set("use_smooth", [True] * len(ob.data.polygons))
    ob.data.set_sharp_from_angle(angle=math.radians(smooth))
    return ob


def mesh_object(name, verts, faces, mat, smooth=38):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.validate()
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    return finish(ob, mat, smooth)


def apply_modifiers(ob):
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    ob.modifiers.clear()
    ob.data = me
    return ob


def bevel(ob, width, segments=2, angle=30):
    m = ob.modifiers.new("bevel", "BEVEL")
    m.width, m.segments, m.limit_method, m.angle_limit = width, segments, "ANGLE", math.radians(angle)
    m.harden_normals = False
    mat = ob.data.materials[0].name
    return finish(apply_modifiers(ob), mat)


def block(w, d, h, mat, at=(0, 0, 0), r=0.03, seg=2):
    """A bevelled box. at = centre of its base."""
    x, y, z = at
    v = [(x + sx * w / 2, y + sy * d / 2, z + sz * h) for sz in (0, 1) for sy in (-1, 1) for sx in (-1, 1)]
    f = [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)]
    ob = mesh_object("block", v, f, mat)
    return bevel(ob, r, seg) if r else ob


def lathe(profile, mat, n=32, flutes=0, depth=0.0, axis="x", at=(0, 0, 0), smooth=32):
    """Turns (position, radius) pairs around an axis. flutes/depth press grooves along it."""
    verts, faces = [], []
    if profile[0][1] > 0:
        profile = [(profile[0][0], 0), *profile]
    if profile[-1][1] > 0:
        profile = [*profile, (profile[-1][0], 0)]
    for p, r in profile:
        for i in range(n):
            a = 2 * math.pi * i / n
            rr = r * (1 - depth * (0.5 + 0.5 * math.cos(flutes * a)) ** 2) if flutes else r
            c, s = math.cos(a) * rr, math.sin(a) * rr
            verts.append({"x": (p, c, s), "y": (c, p, s), "z": (c, s, p)}[axis])
    for j in range(len(profile) - 1):
        for i in range(n):
            q = (j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i)
            faces.append(q if axis != "y" else q[::-1])
    faces = [f[::-1] for f in faces]
    ob = mesh_object("lathe", [tuple(a + b for a, b in zip(v, at)) for v in verts], faces, mat)
    weld = ob.modifiers.new("weld", "WELD")
    weld.merge_threshold = 1e-5
    return finish(apply_modifiers(ob), mat, smooth)


def plate(shape, thickness, mat, z=0.0, r=0.02, seg=2):
    """Extrudes a shapely shape with rounded edges, from z up."""
    polys = list(shape.geoms) if isinstance(shape, MultiPolygon) else [shape]
    cu = bpy.data.curves.new("plate", "CURVE")
    cu.dimensions, cu.fill_mode = "2D", "BOTH"
    r = min(r, thickness / 2 - 1e-4)
    cu.extrude, cu.bevel_depth, cu.bevel_resolution, cu.offset = thickness / 2 - r, r, seg - 1, -r
    for poly in polys:
        for ring in (poly.exterior, *poly.interiors):
            pts = list(ring.coords)[:-1]
            sp = cu.splines.new("POLY")
            sp.points.add(len(pts) - 1)
            for p, (x, y) in zip(sp.points, pts):
                p.co = (x, y, 0, 1)
            sp.use_cyclic_u = True
    tmp = bpy.data.objects.new("plate", cu)
    bpy.context.collection.objects.link(tmp)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(tmp)
    me.transform(Matrix.Translation((0, 0, z + thickness / 2)))
    ob = bpy.data.objects.new("plate", me)
    bpy.context.collection.objects.link(ob)
    return finish(ob, mat)


def tube(points, radius, mat, n=10, smooth_path=True, caps=True):
    """A round cable or rod through 3D points."""
    cu = bpy.data.curves.new("tube", "CURVE")
    cu.dimensions, cu.bevel_depth, cu.bevel_resolution, cu.use_fill_caps = "3D", radius, max(1, n // 4 - 1), caps
    sp = cu.splines.new("NURBS" if smooth_path else "POLY")
    sp.points.add(len(points) - 1)
    for p, co in zip(sp.points, points):
        p.co = (*co, 1)
    if smooth_path:
        sp.use_endpoint_u, sp.order_u, sp.resolution_u = True, 4, 6
    tmp = bpy.data.objects.new("tube", cu)
    bpy.context.collection.objects.link(tmp)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(tmp)
    ob = bpy.data.objects.new("tube", me)
    bpy.context.collection.objects.link(ob)
    return finish(ob, mat, 50)


def move(obs, x=0, y=0, z=0, turn=0):
    """Moves (and turns, in degrees around Z) one or more objects, baked into their vertices."""
    m = Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(turn), 4, "Z")
    for ob in obs if isinstance(obs, (list, tuple)) else [obs]:
        ob.data.transform(m)
    return obs


def grow(obs, k):
    for ob in obs:
        ob.data.transform(Matrix.Scale(k, 4))
    return obs


def join(obs, name):
    obs = [o for o in obs if o]
    for o in bpy.context.selected_objects:
        o.select_set(False)
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    if len(obs) > 1:
        bpy.ops.object.join()
    obs[0].name = obs[0].data.name = name
    return obs[0]


def silhouette(ob):
    """The object's outline seen from above."""
    me = ob.data
    me.calc_loop_triangles()
    co = [v.co for v in me.vertices]
    tris = []
    for t in me.loop_triangles:
        a, b, c = (co[i] for i in t.vertices)
        if abs((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y)) > 1e-7:
            tris.append(Polygon([(a.x, a.y), (b.x, b.y), (c.x, c.y)]))
    return unary_union(tris).buffer(0.004)


def circle(x, y, r, n=12):
    return Point(x, y).buffer(r, n)


def ngon(x, y, r, n, turn=0):
    return Polygon([(x + r * math.cos(math.radians(turn) + 2 * math.pi * i / n), y + r * math.sin(math.radians(turn) + 2 * math.pi * i / n)) for i in range(n)])


def star(x, y, r, n=12, dip=0.12):
    """A 12-point ring opening."""
    pts = []
    for i in range(n * 2):
        rr = r if i % 2 == 0 else r * (1 - dip)
        a = math.pi * i / n
        pts.append((x + rr * math.cos(a), y + rr * math.sin(a)))
    return Polygon(pts)


def stroke(points, width, n=10):
    return LineString(points).buffer(width / 2, n)


rotate, shift, rect, union = affinity.rotate, affinity.translate, box, unary_union
__all__ = [n for n in dir() if not n.startswith("_")]
