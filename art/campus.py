"""CampusWorld: a campus as an architect's night model.

The blue dot is the player; the rings around it are the proximity-voice range.
"""
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *  # noqa: E402,F403

scene = reset()
m = palette()
rnd = random.Random(7)
warm = material("window", (0.9, 0.93, 1), 0, 0.5, (0.74, 0.84, 1.0), 0.95)
dim = material("window dim", (0.05, 0.07, 0.11), 0.2, 0.2, (0.5, 0.62, 0.9), 0.10)
path = material("path", (0.095, 0.115, 0.16), 0.1, 0.5)
leaf = material("leaf", (0.10, 0.125, 0.18), 0.55, 0.46)
lawn = material("lawn", (0.012, 0.020, 0.036), 0, 0.8)

# ground and plinth
box((60, 60, 0.4), (0, 0, -0.5), m["floor"], 0)
box((25, 19, 0.5), (0, 0, -0.05), m["dark"], 0.08)


def windows(w, h, base, x, y, side, floors, bays, skip=0.35):
    """Rows of recessed panes along one face of a block."""
    for f in range(floors):
        for b in range(bays):
            mat = warm if rnd.random() > skip else dim
            z = base + (f + 0.5) * h / floors
            u = (b + 0.5) / bays * w - w / 2
            size = (w / bays * 0.62, 0.05, h / floors * 0.52)
            if side == "front":
                box(size, (x + u, y, z), mat, 0)
            else:
                box((0.05, size[0], size[2]), (x, y + u, z), mat, 0)


def block(cx, cy, w, d, h, mat, floors, bays, dbays, skip=0.35):
    box((w, d, h), (cx, cy, 0.2 + h / 2), mat, 0.05)
    box((w + 0.16, d + 0.16, 0.10), (cx, cy, 0.2 + h + 0.03), m["satin"], 0.02)
    windows(w * 0.92, h * 0.88, 0.32, cx, cy - d / 2 - 0.005, "front", floors, bays, skip)
    windows(d * 0.92, h * 0.88, 0.32, cx + w / 2 + 0.005, cy, "side", floors, dbays, skip)


# main hall: long bar with a silver colonnade and a taller core
block(-2.6, 5.6, 11.5, 2.6, 2.5, m["navy"], 4, 22, 5, 0.42)
block(-4.6, 6.1, 2.6, 2.4, 4.4, m["dark"], 7, 5, 5, 0.5)
box((8.4, 1.1, 0.12), (-1.2, 3.75, 1.62), m["silver"], 0.03)
for i in range(13):
    cyl(0.055, 1.4, (-5.2 + i * 0.667, 3.35, 0.9), m["silver"], 0.005, verts=24)
for i in range(4):
    box((8.4 + i * 0.35, 0.28, 0.09), (-1.2, 2.95 - i * 0.26, 0.40 - i * 0.07), path, 0.01)

# library: stacked, rotated slabs
for i, (w, d, a) in enumerate(((5.0, 4.4, 0), (4.5, 4.0, 5), (3.9, 3.5, 10), (3.2, 2.9, 15))):
    z = 0.2 + i * 0.86
    rot = (0, 0, math.radians(a))
    box((w, d, 0.16), (7.6, 3.9, z + 0.78), m["satin"], 0.03, rot)
    box((w - 0.5, d - 0.5, 0.70), (7.6, 3.9, z + 0.36), warm if i in (0, 2) else dim, 0.02, rot)
    for k in range(int(w / 0.34)):
        for sgn in (-1, 1):
            off = Vector((-w / 2 + 0.22 + k * 0.34, sgn * (d / 2 - 0.16), 0))
            off.rotate(__import__("mathutils").Euler(rot))
            box((0.05, 0.10, 0.70), (7.6 + off.x, 3.9 + off.y, z + 0.36), m["silver"], 0.005, rot)

# lecture hall: a drum with fins
cyl(1.9, 1.5, (-9.0, -0.6, 0.95), m["dark"], 0.05, verts=96)
cyl(2.05, 0.12, (-9.0, -0.6, 1.76), m["satin"], 0.03, verts=96)
for i in range(44):
    x, y, _ = polar(1.96, i * 360 / 44)
    box((0.05, 0.16, 1.45), (-9.0 + x, -0.6 + y, 0.95), m["silver"], 0.005,
        (0, 0, math.radians(i * 360 / 44 + 90)))

# labs
block(8.4, -3.9, 4.6, 3.0, 1.7, m["navy"], 3, 10, 6, 0.4)
block(-7.6, -6.2, 5.4, 2.4, 1.5, m["navy"], 2, 11, 4, 0.55)

# plaza, paths, lawns
cyl(3.5, 0.07, (-0.6, -1.7, 0.21), path, 0.01, verts=128)
ring(3.5, 0.035, (-0.6, -1.7, 0.25), m["satin"])
box((1.3, 5.0, 0.06), (-0.6, 1.0, 0.21), path, 0.01)
box((19, 0.95, 0.06), (0.6, -1.7, 0.205), path, 0.01)
box((1.1, 6.0, 0.06), (-0.6, -6.4, 0.205), path, 0.01)
for x, y, w, d in ((-5.5, 0.9, 3.0, 2.2), (3.6, 0.9, 2.2, 2.2), (3.6, -5.6, 4.0, 3.2), (-3.4, -7.2, 1.6, 2.6)):
    box((w, d, 0.09), (x, y, 0.21), lawn, 0.03)

# trees: silver pins with a dark crown
for x, y in ((-6.5, 1.4), (-5.4, 0.4), (-4.5, 1.5), (3.1, 1.4), (4.2, 0.4), (2.4, -4.6), (3.7, -5.4),
             (5.0, -6.4), (2.5, -6.7), (4.9, -4.7), (-3.5, -6.5), (-3.3, -8.0), (10.6, -0.6),
             (11.4, 0.7), (-11.2, 3.0), (-11.3, 5.0), (-10.4, 7.6), (10.8, 7.6), (11.4, -7.6)):
    s = rnd.uniform(0.75, 1.2)
    cyl(0.03, 0.6 * s, (x, y, 0.2 + 0.3 * s), m["satin"], 0.002, verts=12)
    ball(0.42 * s, (x, y, 0.2 + 0.85 * s), leaf)

# street lamps
for x in (-8, -5.2, 2.7, 5.5, 8.3):
    cyl(0.02, 0.9, (x, -1.1, 0.65), m["satin"], 0.002, verts=12)
    ball(0.075, (x, -1.1, 1.13), m["lamp"])
    point((x, -1.1, 1.1), 5, (0.75, 0.85, 1.0), 0.08)


def person(x, y, mat=None, s=1.0):
    mat = mat or m["silver"]
    cone(0.17 * s, 0.075 * s, 0.50 * s, (x, y, 0.25 + 0.25 * s), mat)
    ball(0.115 * s, (x, y, 0.25 + 0.60 * s), mat)


# the player, their voice range, and everyone else
P = (0.1, -2.3)
ball(0.36, (*P, 0.66), m["dot"])
point((*P, 1.35), 150, BLUE, 0.3)
for r, t in ((1.0, 0.030), (1.85, 0.022), (2.75, 0.016)):
    ring(r, t, (*P, 0.265), m["glow"])
for x, y in ((-1.1, -1.5), (1.35, -1.55), (0.75, -3.6), (-1.5, -3.2),
             (-2.9, -0.2), (4.7, -1.8), (6.6, -1.5), (-6.4, -1.8), (-0.9, 1.6), (-0.3, 2.0),
             (-5.9, -1.5), (-0.7, -6.2), (0.0, -6.9), (9.0, -1.9)):
    person(x, y)

area((-9, -10, 13), (0, 0, 0), 9, 2300, (0.86, 0.92, 1.0))
area((13, 13, 9), (0, 2, 0), 10, 2600, (0.62, 0.76, 1.0), 3)
area((-15, 9, 5), (-2, 3, 1), 6, 1100, (0.75, 0.84, 1.0), 2)

camera((13.8, -25.6, 14.6), (0.6, 1.15, 0.75), 53, 1.4, (*P, 0.6))
render("campus", (2400, 1200), 21, 43)

camera((9.6, -20.5, 15.5), (0.1, -0.7, 0.3), 66, 1.1, (*P, 0.6))
render("campus-tall", (1200, 1500), 16, 36)
