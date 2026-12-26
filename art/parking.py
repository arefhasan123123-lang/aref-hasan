"""Smart Parking Escape: three lanes, two temporary bays, one car that must get out."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *  # noqa: E402,F403

scene = reset()
m = palette()
asphalt = material("asphalt", (0.020, 0.026, 0.044), 0.0, 0.55, spec=0.2)
line = material("line", (0.55, 0.60, 0.70), 0, 0.6)
silver = material("paint silver", (0.50, 0.53, 0.58), 0.9, 0.26, coat=0.8)
graphite = material("paint graphite", (0.055, 0.066, 0.092), 0.8, 0.30, coat=0.9)
white = material("paint white", (0.60, 0.63, 0.68), 0.1, 0.32, coat=0.9)
blue = material("paint blue", (0.010, 0.085, 0.72), 0.45, 0.22, coat=1.0)
tyre = material("tyre", (0.010, 0.011, 0.014), 0, 0.6)
tail = material("tail", (0.8, 0.85, 1), 0, 0.4, (0.80, 0.88, 1.0), 3.0)
arrow = material("arrow", (0, 0, 0), 0, 0.5, BLUE, 1.0)

box((80, 80, 0.4), (0, 0, -0.2), asphalt, 0)


def prism(profile, width, taper, mat, loc, bevel, facing=1):
    """Extrude a side profile across the car, pulling the roof in by `taper`."""
    top = max(z for _, z in profile)
    low = min(z for _, z in profile)
    verts, n = [], len(profile)
    for side in (-1, 1):
        for y, z in profile:
            k = (z - low) / (top - low)
            verts.append((side * (width / 2 - taper * k), y * facing, z))
    faces = [tuple(range(n))[::-1], tuple(range(n, 2 * n))]
    faces += [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
    mesh = bpy.data.meshes.new("prism")
    mesh.from_pydata(verts, [], faces)
    o = bpy.data.objects.new("prism", mesh)
    bpy.context.collection.objects.link(o)
    o.location = loc
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    o.select_set(False)
    mesh.materials.append(mat)
    b = o.modifiers.new("bevel", "BEVEL")
    b.width, b.segments, b.limit_method = bevel, 5, "ANGLE"
    b.angle_limit = math.radians(12)
    for p in mesh.polygons:
        p.use_smooth = True
    o.modifiers.new("normals", "WEIGHTED_NORMAL").keep_sharp = True
    return o


BODY = [(-2.12, 0.34), (-2.18, 0.62), (-2.05, 0.80), (-1.0, 0.94), (1.35, 0.98), (2.05, 0.92),
        (2.16, 0.66), (2.08, 0.34)]
CABIN = [(-1.05, 0.88), (-0.35, 1.40), (0.85, 1.43), (1.62, 0.92)]


def car(x, y, paint, facing=1):
    prism(BODY, 1.84, 0.07, paint, (x, y, 0), 0.11, facing)
    prism(CABIN, 1.62, 0.20, m["glass"], (x, y, 0), 0.09, facing)
    box((1.04, 0.94, 0.03), (x, y + 0.24 * facing, 1.417), paint, 0.014)
    for sx in (-1, 1):
        for sy in (-1.32, 1.30):
            cyl(0.35, 0.22, (x + sx * 0.83, y + sy * facing, 0.35), tyre, 0.04, (0, math.pi / 2, 0))
            cyl(0.21, 0.03, (x + sx * 0.945, y + sy * facing, 0.35), m["silver"], 0.006, (0, math.pi / 2, 0))
        box((0.40, 0.05, 0.05), (x + sx * 0.62, y - 2.135 * facing, 0.68), tail, 0.015)


LANE, STEP = 3.0, 5.15
xs = [-LANE, 0.0, LANE]
ys = [0.0, STEP, STEP * 2]       # row 1 is next to the aisle
top, bottom = ys[2] + 2.6, ys[0] - 2.6

for x in (-1.5 * LANE, -0.5 * LANE, 0.5 * LANE, 1.5 * LANE):
    box((0.10, top - bottom, 0.012), (x, (top + bottom) / 2, 0.006), line, 0)
for y in ys[1:]:
    for x in xs:
        box((0.55, 0.08, 0.012), (x - 1.17, y - STEP / 2, 0.006), line, 0)
        box((0.55, 0.08, 0.012), (x + 1.17, y - STEP / 2, 0.006), line, 0)

# the two temporary bays, across the aisle side
for i, x in enumerate((7.9, 11.1)):
    for dx in (-1.5, 1.5):
        box((0.10, 5.2, 0.012), (x + dx, 0.0, 0.006), line, 0)
    box((3.1, 0.10, 0.012), (x, 2.6, 0.006), line, 0)

car(xs[0], ys[0], graphite)
car(xs[0], ys[1], silver)
car(xs[1], ys[0], silver)
car(xs[1], ys[1], white)
car(xs[1], ys[2], blue)
car(xs[2], ys[0], white)
car(xs[2], ys[1], graphite)
car(xs[2], ys[2], silver)
car(xs[0], ys[2], white)

# the plan: blockers move to the bays, then the lane is clear
def route(points):
    tube(points, 0.035, arrow)

route([(0.0, -2.5, 0.05), (0.6, -4.0, 0.05), (4.0, -4.5, 0.05), (7.0, -4.2, 0.05), (7.9, -2.6, 0.05), (7.9, 0.9, 0.05)])
route([(-0.35, -2.5, 0.05), (0.2, -4.7, 0.05), (4.0, -5.35, 0.05), (9.6, -5.0, 0.05), (11.1, -2.9, 0.05), (11.1, 0.9, 0.05)])
for x in (7.9, 11.1):
    ring(0.42, 0.03, (x, 0.9, 0.06), arrow)

# the dot marks the requested car
ball(0.42, (0, ys[2] + 0.2, 2.55), m["dot"])
point((0, ys[2] + 0.2, 2.45), 420, BLUE, 0.3)

area((-9, 5, 14), (1, 4, 0), 3.0, 3600, (0.88, 0.93, 1.0), 14)
area((13, 16, 8), (2, 5, 0), 8, 2600, (0.62, 0.76, 1.0), 3)
area((6, -13, 9), (2, 1, 0), 10, 700, (0.8, 0.88, 1.0), 2)

camera((16.8, -21.0, 20.5), (3.55, 1.15, 0.2), 50, 2.8, (0, ys[1], 1))
render("parking", (2000, 1250), 24, 48)
