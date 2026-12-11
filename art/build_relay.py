"""Model the Porto Bruma pirate radio relay. Run with Blender in background mode."""
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "public" / "models" / "relay.glb"
bpy.ops.wm.read_factory_settings(use_empty=True)


def material(name, color, metallic=0, roughness=0.55, emission=0):
    result = bpy.data.materials.new(name)
    result.use_nodes = True
    node = result.node_tree.nodes.get("Principled BSDF")
    rgba = (*color, 1)
    node.inputs["Base Color"].default_value = rgba
    node.inputs["Metallic"].default_value = metallic
    node.inputs["Roughness"].default_value = roughness
    node.inputs["Emission Color"].default_value = rgba
    node.inputs["Emission Strength"].default_value = emission
    return result


orange = material("Rain-worn vermilion enamel", (0.69, 0.11, 0.037), 0.20)
steel = material("Satin nickel", (0.16, 0.23, 0.24), 0.73, 0.4)
graphite = material("Molded graphite", (0.022, 0.035, 0.034))
cream = material("Warm silk screen", (0.90, 0.67, 0.34), 0, 0.82)
green = material("Frequency display", (0.08, 0.77, 0.56), 0.12, 0.35, 1.2)
led = material("On air", (1.0, 0.08, 0.023), 0, 0.24, 2.0)


def box(name, at, dimensions, surface, bevel=0.014):
    bpy.ops.mesh.primitive_cube_add(size=1, location=at)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = dimensions
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel:
        modifier = obj.modifiers.new("Machined edges", type="BEVEL")
        modifier.width = bevel
        modifier.segments = 2
        normal = obj.modifiers.new("Weighted face normals", type="WEIGHTED_NORMAL")
        normal.keep_sharp = True
    obj.data.materials.append(surface)
    return obj


def rod(name, start, end, radius, surface, vertices=12):
    diff = Vector(end) - Vector(start)
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=vertices, radius=radius, depth=diff.length,
        location=(Vector(start) + Vector(end)) * 0.5,
    )
    obj = bpy.context.object
    obj.name = name
    obj.rotation_euler = diff.to_track_quat("Z", "Y").to_euler()
    obj.data.materials.append(surface)
    for face in obj.data.polygons:
        face.use_smooth = len(face.vertices) == 4
    return obj


box("Four-point curb footing", (0, 0, 0.065), (0.51, 0.38, 0.13), graphite)
for x in (-0.18, 0.18):
    for y in (-0.13, 0.13):
        rod("Footing bolt", (x, y, 0.12), (x, y, 0.149), 0.021, steel, vertices=6)
box("Square pedestal", (0.0, 0.02, 0.57), (0.14, 0.17, 0.96), steel)
box("Powder-coated equipment body", (0, 0, 1.14), (0.66, 0.35, 0.39), orange, 0.04)
box("Face gasket", (0, -0.171, 1.15), (0.60, 0.051, 0.316), graphite, 0.025)
box("Face plate", (0, -0.203, 1.158), (0.552, 0.027, 0.278), steel, 0.014)
for x in (-0.244, 0.244):
    for z in (1.05, 1.271):
        rod("Plate screw", (x, -0.218, z), (x, -0.234, z), 0.012, graphite, vertices=8)
box("Screen bezel", (-0.057, -0.224, 1.18), (0.306, 0.019, 0.14), graphite, 0.011)
box("Glowing display", (-0.057, -0.236, 1.18), (0.275, 0.007, 0.106), green, 0.005)
rod("Selector collar", (0.166, -0.220, 1.174), (0.166, -0.254, 1.174), 0.050, graphite)
rod("Knurled frequency knob", (0.166, -0.25, 1.174), (0.166, -0.276, 1.174), 0.039, cream)
rod("Status lens", (0.201, -0.222, 1.263), (0.201, -0.239, 1.263), 0.010, led)
for i, height in enumerate((0.023, 0.042, 0.057, 0.073, 0.053, 0.039, 0.021)):
    box("Meter bar", (-0.159 + i * 0.034, -0.242, 1.145 + height / 2), (0.011, 0.003, height), graphite, 0.001)
for i in range(7):
    box("Right-side vent", (0.334, 0.04, 1.02 + i * 0.028), (0.008, 0.17, 0.010), graphite, 0.002)

rod("Whip mount", (-0.206, 0.07, 1.30), (-0.206, 0.07, 1.40), 0.042, graphite)
rod("Antenna main", (-0.206, 0.07, 1.38), (-0.239, 0.079, 1.88), 0.013, steel)
rod("Antenna extension", (-0.239, 0.079, 1.86), (-0.266, 0.087, 2.13), 0.007, cream)


def text(name, value, at, size, surface):
    from math import pi
    data = bpy.data.curves.new(name, type="FONT")
    data.body = value
    data.size = size
    data.extrude = 0.00035
    data.resolution_u = 4
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    obj.location = at
    obj.rotation_euler = (pi/2, 0, 0)
    obj.data.materials.append(surface)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.convert(target="MESH")


text("Equipment inscription", "BRUMA // RX-03", (-0.199, -0.222, 1.049), 0.035, cream)
bpy.ops.export_scene.gltf(filepath=str(OUTPUT), export_format="GLB", export_yup=True)
