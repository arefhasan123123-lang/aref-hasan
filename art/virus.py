"""Virus Propagation: a ring network, one infected machine, some protected ones."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *  # noqa: E402,F403

scene = reset()
m = palette()
gloss = material("gloss", (0.012, 0.017, 0.032), 0.0, 0.40, spec=0.10)
screen_off = material("screen off", (0.010, 0.014, 0.024), 0.1, 0.12, coat=1)
screen_hot = material("screen hot", (0, 0, 0), 0, 0.3, BLUE, 1.25)
screen_warm = material("screen warm", (0, 0, 0), 0, 0.3, BLUE, 0.34)
cable = material("cable", (0.32, 0.35, 0.42), 1, 0.35)
cable_hot = material("cable hot", (0, 0, 0), 0, 0.4, BLUE, 1.05)

box((90, 90, 0.4), (0, 0, -0.2), gloss, 0)

N, R = 14, 6.2
START = -62           # degrees: the infected machine faces the camera
SHIELDED = {3, 6, 9, 11}


def machine(deg, screen, shell):
    """A small terminal that faces the centre of the ring's outside."""
    x, y, _ = polar(R, deg)
    a = math.radians(deg) + math.pi / 2
    rot = (0, 0, a)
    out = Vector((math.cos(math.radians(deg)), math.sin(math.radians(deg)), 0))
    box((1.25, 0.86, 0.14), (x, y, 0.07), m["dark"], 0.04, rot)
    cyl(0.10, 0.34, (x, y, 0.30), m["satin"], 0.01, verts=32)
    tilt = (math.radians(-10), 0, a)
    c = Vector((x, y, 0.94))
    box((1.42, 0.15, 0.96), c, shell, 0.06, tilt)
    f = c + out * 0.085 + Vector((0, 0, 0.0))
    box((1.24, 0.03, 0.78), f, screen, 0.02, tilt)


for i in range(N):
    deg = START + i * 360 / N
    if i == 0:
        machine(deg, screen_hot, m["silver"])
    elif i in (1, N - 1):
        machine(deg, screen_warm, m["silver"])
    else:
        machine(deg, screen_off, m["silver"])
    if i in SHIELDED:
        x, y, _ = polar(R, deg)
        ring(1.08, 0.030, (x, y, 0.05), m["silver"])
        ring(1.20, 0.012, (x, y, 0.05), m["satin"])

# links between neighbours
for i in range(N):
    a, b = START + i * 360 / N, START + (i + 1) * 360 / N
    pts = [polar(R, a + (b - a) * t, 0.05) for t in (0.0, 0.25, 0.5, 0.75, 1.0)]
    hot = i in (0, N - 1)
    tube(pts, 0.05 if hot else 0.035, cable_hot if hot else cable)

# the dot travels along the infected link
p = polar(R, START + 180 / N, 0.30)
ball(0.33, p, m["dot"])
point((p[0], p[1], 0.75), 260, BLUE, 0.27)
q = polar(R + 1.3, START, 1.2)
point(q, 70, BLUE, 0.4)

area((-7, -11, 15), (0, 0, 0), 10, 2600, (0.88, 0.93, 1.0), 6)
area((7, 14, 14), (0, 0, 0), 14, 2600, (0.62, 0.76, 1.0), 5)
area((-15, 4, 10), (0, 0, 0), 6, 1000, (0.78, 0.87, 1.0), 4)

camera((8.2, -18.6, 11.4), (0.45, -0.75, 0.25), 51, 2.8, polar(R, START, 0.9))
render("virus", (2000, 1250), 12, 32)
