"""Shared studio for the project illustrations.

Every scene uses the same world: dark satin surfaces, brushed silver and one
glowing blue dot (the dot in "aref.hasan"). Run a scene with:

    blender --background --python art/<scene>.py -- <output-dir> [scale%] [depth]

Each run writes <name>.png plus <name>.depth.png (white = near), which the
website uses for its parallax and to hide moving light behind objects. With
"depth" at the end only the depth picture is made.
"""
import math
import os
import sys

import bpy
from mathutils import Vector

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT = os.path.abspath(ARGS[0]) if ARGS else os.path.join(os.path.dirname(os.path.abspath(__file__)), "out")
SCALE = int(ARGS[1]) if len(ARGS) > 1 else 100
DEPTH_ONLY = "depth" in ARGS[2:]

BLUE = (0.022, 0.17, 1.0)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    for kind in ("OPTIX", "CUDA"):
        try:
            prefs.compute_device_type = kind
            prefs.get_devices()
            for d in prefs.devices:
                d.use = d.type == kind
            if any(d.use for d in prefs.devices):
                scene.cycles.device = "GPU"
                break
        except TypeError:
            continue
    scene.cycles.samples = 384
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 8
    scene.cycles.sample_clamp_indirect = 6
    world = bpy.data.worlds.new("World")
    scene.world = world
    world.use_nodes = True
    bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs[0].default_value = (0.010, 0.016, 0.034, 1)
    # ambient light only: camera rays see pure black, so there is no horizon line
    nodes, links = world.node_tree.nodes, world.node_tree.links
    rays = nodes.new("ShaderNodeLightPath")
    remap = nodes.new("ShaderNodeMapRange")
    remap.inputs[3].default_value = 0.22
    remap.inputs[4].default_value = 0.0
    links.new(rays.outputs["Is Camera Ray"], remap.inputs[0])
    links.new(remap.outputs[0], bg.inputs[1])
    views = [i.identifier for i in
             bpy.types.ColorManagedViewSettings.bl_rna.properties["view_transform"].enum_items]
    try:
        scene.view_settings.view_transform = "Khronos PBR Neutral"
    except TypeError:
        scene.view_settings.view_transform = "Standard"
    print("view transform:", scene.view_settings.view_transform, views)
    return scene


def material(name, color=(0.8, 0.8, 0.8), metal=0.0, rough=0.5, emit=None, power=0.0, coat=0.0,
             spec=0.5):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    p = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    p.inputs["Base Color"].default_value = (*color, 1)
    p.inputs["Metallic"].default_value = metal
    p.inputs["Roughness"].default_value = rough
    p.inputs["Specular IOR Level"].default_value = spec
    if coat:
        p.inputs["Coat Weight"].default_value = coat
        p.inputs["Coat Roughness"].default_value = 0.06
    if emit:
        p.inputs["Emission Color"].default_value = (*emit, 1)
        p.inputs["Emission Strength"].default_value = power
    return mat


def palette():
    return {
        "silver": material("silver", (0.62, 0.65, 0.70), 1, 0.24),
        "satin": material("satin", (0.30, 0.33, 0.39), 1, 0.42),
        "floor": material("floor", (0.010, 0.014, 0.026), 0.0, 0.40, spec=0.2),
        "dark": material("dark", (0.022, 0.030, 0.052), 0.35, 0.38),
        "navy": material("navy", (0.030, 0.048, 0.100), 0.45, 0.36),
        "white": material("white", (0.72, 0.75, 0.80), 0, 0.55),
        "glass": material("glass", (0.006, 0.009, 0.018), 0.2, 0.08, coat=1),
        "lamp": material("lamp", (0.9, 0.93, 1.0), 0, 0.5, (0.82, 0.89, 1.0), 2.6),
        "dot": material("dot", (0, 0, 0), 0, 0.5, BLUE, 1.25),
        "glow": material("glow", (0, 0, 0), 0, 0.5, BLUE, 1.1),
    }


def _finish(obj, mat, bevel=0.0, segments=3, smooth=True):
    if mat:
        obj.data.materials.append(mat)
    if bevel:
        m = obj.modifiers.new("bevel", "BEVEL")
        m.width = bevel
        m.segments = segments
        m.limit_method = "ANGLE"
    if smooth:
        for poly in obj.data.polygons:
            poly.use_smooth = True
        if bevel:
            m = obj.modifiers.new("normals", "WEIGHTED_NORMAL")
            m.keep_sharp = True
    return obj


def box(size, loc, mat, bevel=0.03, rot=(0, 0, 0), segments=3):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.object
    o.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return _finish(o, mat, bevel, segments)


def cyl(radius, depth, loc, mat, bevel=0.0, rot=(0, 0, 0), verts=64):
    bpy.ops.mesh.primitive_cylinder_add(radius=radius, depth=depth, location=loc,
                                        rotation=rot, vertices=verts)
    return _finish(bpy.context.object, mat, bevel or min(radius, depth) * 0.08)


def cone(r1, r2, depth, loc, mat, verts=48):
    bpy.ops.mesh.primitive_cone_add(radius1=r1, radius2=r2, depth=depth, location=loc,
                                    vertices=verts)
    return _finish(bpy.context.object, mat, min(r1, depth) * 0.06)


def ball(radius, loc, mat):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=radius, location=loc, segments=64, ring_count=32)
    return _finish(bpy.context.object, mat)


def ring(radius, thickness, loc, mat, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=radius, minor_radius=thickness, location=loc,
                                     rotation=rot, major_segments=160, minor_segments=16)
    return _finish(bpy.context.object, mat)


def tube(points, radius, mat, cyclic=False, smooth=True):
    curve = bpy.data.curves.new("tube", "CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = radius
    curve.bevel_resolution = 4
    curve.resolution_u = 24
    if smooth:
        s = curve.splines.new("BEZIER")
        s.bezier_points.add(len(points) - 1)
        for bp, p in zip(s.bezier_points, points):
            bp.co = p
            bp.handle_left_type = bp.handle_right_type = "AUTO"
    else:
        s = curve.splines.new("POLY")
        s.points.add(len(points) - 1)
        for sp, p in zip(s.points, points):
            sp.co = (*p, 1)
    s.use_cyclic_u = cyclic
    o = bpy.data.objects.new("tube", curve)
    bpy.context.collection.objects.link(o)
    curve.materials.append(mat)
    return o


def area(loc, target, size, power, color=(1, 1, 1), size_y=None):
    light = bpy.data.lights.new("area", "AREA")
    light.energy = power
    light.color = color
    light.size = size
    if size_y:
        light.shape = "RECTANGLE"
        light.size_y = size_y
    o = bpy.data.objects.new("area", light)
    o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.collection.objects.link(o)
    return o


def point(loc, power, color=BLUE, radius=0.2):
    light = bpy.data.lights.new("point", "POINT")
    light.energy = power
    light.color = color
    light.shadow_soft_size = radius
    o = bpy.data.objects.new("point", light)
    o.location = loc
    bpy.context.collection.objects.link(o)
    return o


def camera(loc, target, lens=60, fstop=None, focus=None, shift=(0, 0)):
    cam = bpy.data.cameras.new("cam")
    cam.lens = lens
    cam.clip_end = 400
    cam.shift_x, cam.shift_y = shift
    o = bpy.data.objects.new("cam", cam)
    o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.collection.objects.link(o)
    bpy.context.scene.camera = o
    if fstop:
        cam.dof.use_dof = True
        cam.dof.aperture_fstop = fstop
        cam.dof.focus_distance = (Vector(focus or target) - Vector(loc)).length
    return o


def render(name, size, near, far):
    """Beauty render, then a depth render (white = near) with an override material."""
    scene = bpy.context.scene
    r = scene.render
    r.resolution_x, r.resolution_y = size
    r.resolution_percentage = SCALE
    r.image_settings.file_format = "PNG"
    os.makedirs(OUT, exist_ok=True)
    r.filepath = os.path.join(OUT, name + ".png")
    if not DEPTH_ONLY:
        bpy.ops.render.render(write_still=True)

    mat = bpy.data.materials.new("depth")
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    nodes.clear()
    data = nodes.new("ShaderNodeCameraData")
    remap = nodes.new("ShaderNodeMapRange")
    remap.inputs[1].default_value = near
    remap.inputs[2].default_value = far
    remap.inputs[3].default_value = 1
    remap.inputs[4].default_value = 0
    emit = nodes.new("ShaderNodeEmission")
    out = nodes.new("ShaderNodeOutputMaterial")
    links.new(data.outputs["View Z Depth"], remap.inputs[0])
    links.new(remap.outputs[0], emit.inputs[0])
    links.new(emit.outputs[0], out.inputs[0])

    layer = bpy.context.view_layer
    layer.material_override = mat
    keep = (scene.cycles.samples, scene.view_settings.view_transform, scene.world,
            scene.cycles.use_denoising, scene.camera.data.dof.use_dof)
    scene.cycles.samples = 16
    scene.cycles.use_denoising = False
    scene.camera.data.dof.use_dof = False
    scene.world = None
    try:
        scene.view_settings.view_transform = "Raw"
    except TypeError:
        scene.view_settings.view_transform = "Standard"
    r.resolution_percentage = max(20, SCALE // 2)
    r.filepath = os.path.join(OUT, name + ".depth.png")
    bpy.ops.render.render(write_still=True)
    layer.material_override = None
    (scene.cycles.samples, scene.view_settings.view_transform, scene.world,
     scene.cycles.use_denoising, scene.camera.data.dof.use_dof) = keep


def polar(radius, degrees, z=0.0):
    a = math.radians(degrees)
    return (radius * math.cos(a), radius * math.sin(a), z)
