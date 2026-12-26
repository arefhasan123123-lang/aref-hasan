"""MIMO & BER: a 4x4 link. Four transmit rods, four receive rods, sixteen paths."""
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *  # noqa: E402,F403

scene = reset()
m = palette()
rnd = random.Random(11)
gloss = material("gloss", (0.012, 0.017, 0.032), 0.0, 0.42, spec=0.08)
thread = material("thread", (0.6, 0.68, 0.8), 0, 0.4, (0.55, 0.70, 1.0), 0.55)
strong = material("strong", (0, 0, 0), 0, 0.4, BLUE, 1.15)

box((90, 90, 0.4), (0, 0, -0.2), gloss, 0)

TX = [(-6.0, -3.3 + i * 2.2) for i in range(4)]
RX = [(6.0, -3.3 + i * 2.2) for i in range(4)]
H = 3.9


def antenna(x, y):
    cyl(0.52, 0.16, (x, y, 0.08), m["dark"], 0.03)
    cyl(0.40, 0.10, (x, y, 0.21), m["silver"], 0.02)
    cyl(0.075, H - 0.2, (x, y, H / 2), m["silver"], 0.01, verts=32)
    for k in range(5):
        cyl(0.17, 0.05, (x, y, 1.05 + k * 0.20), m["satin"], 0.012, verts=48)
    ball(0.21, (x, y, H), m["silver"])


for x, y in TX + RX:
    antenna(x, y)

# scatterers: the environment that bends the paths
SC = []
for i in range(9):
    x, y = rnd.uniform(-2.9, 2.9), rnd.uniform(-4.2, 4.6)
    s = rnd.uniform(0.5, 1.15)
    SC.append((x, y, s))
    box((s, s, s * 1.7), (x, y, s * 0.85), m["navy"], 0.05, (0, 0, rnd.uniform(0, 1.5)))

for i, (x0, y0) in enumerate(TX):
    for j, (x1, y1) in enumerate(RX):
        hot = (i, j) == (0, 1)
        lift = rnd.uniform(0.9, 2.9)
        bend = rnd.uniform(-1.0, 1.0)
        pts = []
        for k in range(9):
            t = k / 8
            arc = math.sin(math.pi * t)
            wob = 0.10 * math.sin(t * math.pi * 6 + i + j) * arc
            pts.append((x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + bend * arc + wob, H + lift * arc * 0.75))
        tube(pts, 0.042 if hot else 0.014, strong if hot else thread)
        if hot:
            p = pts[5]
            ball(0.34, p, m["dot"])
            point((p[0], p[1], p[2] - 0.1), 420, BLUE, 0.3)

area((-6, -9, 15), (0, 0, 2), 10, 2400, (0.88, 0.93, 1.0), 6)
area((7, 14, 13), (0, 0, 1), 14, 2600, (0.62, 0.76, 1.0), 5)
area((-15, 3, 10), (-3, 0, 2), 6, 1100, (0.8, 0.88, 1.0), 4)

camera((8.8, -21.0, 9.8), (0.35, 0.0, 2.55), 52, 2.6, (0.5, -2.6, 4))
render("mimo", (2000, 1250), 15, 32)
