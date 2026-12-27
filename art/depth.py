"""3D Depth & Parallax: one flat picture pulled apart into its depth layers."""
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *  # noqa: E402,F403

scene = reset()
m = palette()
gloss = material("gloss", (0.012, 0.017, 0.032), 0.0, 0.42, spec=0.10)
box((120, 120, 0.4), (0, 10, -0.2), gloss, 0)

W, H, GAP, N = 10.0, 6.4, 1.75, 6
rnd = random.Random(4)


def ridge(level, rough, seed):
    r = random.Random(seed)
    waves = [(r.uniform(0.5, 1.0) / (k + 1), r.uniform(0.7, 1.25) * (k + 1) * 0.9, r.uniform(0, 6.3))
             for k in range(7)]
    return lambda x: level + rough * sum(a * math.sin(f * x + p) for a, f, p in waves) / 1.7


def plate(y, height, mat):
    """A frame-width sheet whose top edge follows the ridge line."""
    n = 220
    xs = [-W / 2 + W * i / n for i in range(n + 1)]
    outline = [(x, max(0.35, min(H - 0.2, height(x)))) for x in xs] + [(W / 2, 0.12), (-W / 2, 0.12)]
    t = 0.07
    verts = [(x, y - t, z) for x, z in outline] + [(x, y + t, z) for x, z in outline]
    k = len(outline)
    faces = [tuple(range(k)), tuple(range(k, 2 * k))[::-1]]
    faces += [(i, i + k, (i + 1) % k + k, (i + 1) % k) for i in range(k)]
    mesh = bpy.data.meshes.new("plate")
    mesh.from_pydata(verts, [], faces)
    o = bpy.data.objects.new("plate", mesh)
    bpy.context.collection.objects.link(o)
    mesh.materials.append(mat)
    b = o.modifiers.new("bevel", "BEVEL")
    b.width, b.segments, b.limit_method, b.angle_limit = 0.018, 2, "ANGLE", math.radians(50)
    return o


# near layers are bright, far layers dark: the plates are their own depth map
for i in range(N):
    k = 1 - i / (N - 1)
    tone = 0.030 + 0.40 * k ** 1.7
    mat = material(f"layer {i}", (tone * 0.86, tone * 0.95, tone * 1.14), 0.10, 0.45)
    plate(i * GAP, ridge(1.15 + i * 0.72, 0.42 + 0.10 * i, 20 + i * 3), mat)

    # slim silver frame around every layer
    y, r = i * GAP, 0.035
    for a, b in (((-W / 2, y, 0.1), (W / 2, y, 0.1)), ((-W / 2, y, H), (W / 2, y, H)),
                 ((-W / 2, y, 0.1), (-W / 2, y, H)), ((W / 2, y, 0.1), (W / 2, y, H))):
        tube([a, b], r, m["silver"], smooth=False)

# rails that carry the frames
for x in (-W / 2, W / 2):
    tube([(x, -0.9, 0.06), (x, (N - 1) * GAP + 0.9, 0.06)], 0.05, m["satin"], smooth=False)

# the dot: a moon between the last layers, clear of the frames in front of it
ball(0.62, (1.7, 3.55 * GAP, 4.5), m["dot"])
point((1.7, 3.55 * GAP - 0.2, 4.5), 1100, BLUE, 0.6)

area((-10, -11, 10), (0, 1, 2.5), 8, 2300, (0.88, 0.93, 1.0), 4)
area((9, 10, 14), (0, 5, 2), 10, 2000, (0.68, 0.80, 1.0), 4)
area((-12, 12, 7), (0, 6, 3), 7, 620, (0.75, 0.85, 1.0), 2)

camera((-13.6, -15.0, 8.6), (0.35, 3.7, 2.55), 50, 3.2, (0, 1.75, 2.5))
render("depth", (2000, 1250), 13, 34)
