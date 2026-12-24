"""Close-ups for the two instruments in the tools section: a torque wrench, and a socket with a bolt head.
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
args = args.parse_args(sys.argv[sys.argv.index("--") + 1:])
sys.path[:0] = [p for p in (args.shapely, os.path.dirname(os.path.abspath(__file__))) if p]
from shapes import *  # noqa: E402,F403
import tools as T  # noqa: E402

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


def shoot(name, obs, width, height, across, at=(0, 0)):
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


light(-5, 2.5, 5, 3, 6, 420, (0.88, 0.94, 1))
light(3.5, -1, 7, 0.7, 7, 260, (1, 0.98, 0.94))
light(0, 7, 3, 7, 1.2, 180, (1, 0.9, 0.78))

# handle upwards, the middle of the head at the origin
wrench = T.torque_wrench()
for o in wrench:
    apply_modifiers(o)
    o.location.x += 2.2
bpy.context.view_layer.update()
turn = bpy.data.objects.new("turn", None)
sc.collection.objects.link(turn)
for o in wrench:
    o.parent = turn
turn.rotation_euler.z = math.pi / 2
shoot("torque", wrench, 260, 2000, 4.9, (0, 2.12))

edge = ngon(0, 0, HEX / math.cos(math.pi / 6), 6)
body = plate(circle(0, 0, 1.0, 48).difference(edge.buffer(0.012)), 0.9, "chrome", 0, 0.055, 4)
wall = plate(circle(0, 0, 0.86, 32).difference(edge.buffer(0.013)), 0.3, "dark-steel", -0.02, 0.0, 1)
deep = lathe([(0, 0.9), (0.02, 0.9)], "rubber", 40, axis="z", at=(0, 0, -0.03))
shoot("socket", [body, wall, deep], 1000, 1000, 2.1)

head = plate(edge, 0.5, "steel", 0, 0.035, 3)
face = lathe([(0.0, HEX * 0.93), (0.02, HEX * 0.9), (0.02, HEX * 0.42), (-0.03, HEX * 0.36)], "steel", 64, axis="z", at=(0, 0, 0.5))
shoot("bolt", [head, face], 760, 760, 1.6)
