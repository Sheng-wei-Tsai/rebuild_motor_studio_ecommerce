"""Close-ups for the tools section: the torque wrench under two lights, a socket and a bolt head, new and rounded off.
Seen from straight above on a transparent ground, so the page can turn them.

    blender -b -P scripts/chest/macro.py -- --out DIR [--shapely DIR] [--samples 256]
"""
import argparse
import math
import os
import sys

import bpy

args = argparse.ArgumentParser()
args.add_argument("--out", required=True)
args.add_argument("--shapely", default="")
args.add_argument("--samples", type=int, default=256)
args.add_argument("--only", default="")
args = args.parse_args(sys.argv[sys.argv.index("--") + 1:])
sys.path[:0] = [p for p in (args.shapely, os.path.dirname(os.path.abspath(__file__))) if p]
from shapes import *  # noqa: E402,F403
from shapes import DETAIL  # noqa: E402
import tools as T  # noqa: E402

DETAIL["high"] = True

bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete()
sc = bpy.context.scene
sc.render.engine = "CYCLES"
prefs = bpy.context.preferences.addons["cycles"].preferences
prefs.compute_device_type = "METAL"
prefs.get_devices()
for dev in prefs.devices:
    dev.use = dev.type == "METAL"
sc.cycles.device = "GPU"
sc.cycles.samples, sc.cycles.use_denoising = args.samples, True
sc.view_settings.view_transform = "AgX"
sc.view_settings.look = "AgX - High Contrast"
sc.render.film_transparent = True
sc.render.image_settings.file_format, sc.render.image_settings.color_mode = "PNG", "RGBA"
world = sc.world or bpy.data.worlds.new("w")
sc.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (0.11, 0.12, 0.13, 1)
world.node_tree.nodes["Background"].inputs[1].default_value = 0.6

HEX = 0.62  # half the width across the flats of the hexagon


def light(x, y, z, sx, sy, power, colour=(1, 1, 1)):
    li = bpy.data.lights.new("a", "AREA")
    li.shape, li.size, li.size_y, li.energy, li.color = "RECTANGLE", sx, sy, power, colour
    ob = bpy.data.objects.new("a", li)
    sc.collection.objects.link(ob)
    ob.location = (x, y, z)
    ob.rotation_euler = (-ob.location).to_track_quat("-Z", "Y").to_euler()


def dark():
    for o in list(bpy.data.objects):
        if o.type == "LIGHT":
            bpy.data.objects.remove(o)


def shoot(name, obs, width, height, across, at=(0, 0)):
    if args.only and name not in args.only.split(","):
        return
    for o in bpy.data.objects:
        if o.type == "MESH":
            o.hide_render = o not in obs
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.type, cam.data.ortho_scale = "ORTHO", across
    cam.location = (at[0], at[1], 12)
    sc.render.resolution_x, sc.render.resolution_y = width, height
    sc.render.filepath = os.path.join(args.out, name + ".png")
    bpy.ops.render.render(write_still=True)


# the middle of the head at the origin, the handle to the right
wrench = T.torque_wrench()
for o in wrench:
    apply_modifiers(o)
    o.location.x += 2.2 - 0.32
def surroundings(side):
    """What the chrome mirrors, from one side of the bench to the other: a bright sky that ends in a hard dark edge."""
    nt = world.node_tree
    bg = nt.nodes["Background"]
    co, sep, ramp = (nt.nodes.new(t) for t in ("ShaderNodeTexCoord", "ShaderNodeSeparateXYZ", "ShaderNodeMapRange"))
    ramp.inputs["From Min"].default_value, ramp.inputs["From Max"].default_value = -side, side
    col = nt.nodes.new("ShaderNodeValToRGB")
    stops = [(0.0, 0.25), (0.1, 0.05), (0.24, 0.012), (0.4, 0.05), (0.52, 0.2), (0.66, 0.62), (0.76, 1.0), (0.79, 1.0), (0.8, 0.015), (0.88, 0.02), (0.96, 0.3), (1.0, 0.5)]
    el = col.color_ramp.elements
    while len(el) < len(stops):
        el.new(0.5)
    tint = (0.92, 0.97, 1) if side > 0 else (1, 0.98, 0.95)
    for e, (at, v) in zip(el, stops):
        e.position, e.color = at, (*(v * t for t in tint), 1)
    nt.links.new(co.outputs["Generated"], sep.inputs[0])
    nt.links.new(sep.outputs["Y"], ramp.inputs["Value"])
    nt.links.new(ramp.outputs["Result"], col.inputs["Fac"])
    nt.links.new(col.outputs["Color"], bg.inputs[0])
    bg.inputs[1].default_value = 1.1


# Two lights for one tool. The page fades from the first to the second while it scrolls by, as when you turn it in your hand.
surroundings(1)
light(1.2, 5, 4.5, 8, 0.7, 170, (0.90, 0.95, 1))
shoot("wrench-1", wrench, 3200, 760, 4.8, (1.85, 0))
dark()
surroundings(-1)
light(1.8, -4.4, 5, 8, 0.7, 170, (1, 0.94, 0.86))
shoot("wrench-2", wrench, 3200, 760, 4.8, (1.85, 0))
dark()

for link in list(world.node_tree.nodes["Background"].inputs[0].links):
    world.node_tree.links.remove(link)
world.node_tree.nodes["Background"].inputs[1].default_value = 0.6
light(-5, 2.5, 5, 3, 6, 420, (0.88, 0.94, 1))
light(3.5, -1, 7, 0.7, 7, 260, (1, 0.98, 0.94))
light(0, 7, 3, 7, 1.2, 180, (1, 0.9, 0.78))
edge = ngon(0, 0, HEX / math.cos(math.pi / 6), 6)
body = plate(circle(0, 0, 1.0, 48).difference(edge.buffer(0.012)), 0.9, "chrome", 0, 0.055, 4)
wall = plate(circle(0, 0, 0.86, 32).difference(edge.buffer(0.013)), 0.3, "dark-steel", -0.02, 0.0, 1)
deep = lathe([(0, 0.9), (0.02, 0.9)], "rubber", 40, axis="z", at=(0, 0, -0.03))
shoot("socket", [body, wall, deep], 1000, 1000, 2.1)


def bolt(name, shape, chamfer=0.93):
    head = plate(shape, 0.5, "steel", 0, 0.035, 3)
    face = lathe([(0.0, HEX * chamfer), (0.02, HEX * (chamfer - 0.03)), (0.02, HEX * 0.42), (-0.03, HEX * 0.36)], "steel", 64, axis="z", at=(0, 0, 0.5))
    shoot(name, [head, face], 760, 760, 1.6)


bolt("bolt", edge)
# rounded off: the corners are gone, more on the side the socket pushed against
worn = edge.intersection(circle(0, 0, HEX * 1.075, 48)).intersection(affinity.rotate(affinity.scale(edge, 1.075, 1.075, origin=(0, 0)), 14, origin=(0, 0)))
bolt("bolt-worn", worn.simplify(0.004), 0.9)
