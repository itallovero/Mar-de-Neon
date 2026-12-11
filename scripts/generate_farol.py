"""Generate the original Farol do Porto landmark with Blender 3.4+.

Run from the repository root:
    blender -b -t 2 -P scripts/generate_farol.py
"""
from math import cos, pi, sin
from pathlib import Path

import bpy

bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)


def material(name, rgb, metallic=0.0, roughness=0.6, emission=0.0):
    surface = bpy.data.materials.new(name)
    surface.diffuse_color = (*rgb, 1)
    surface.use_nodes = True
    principled = surface.node_tree.nodes.get('Principled BSDF')
    principled.inputs['Base Color'].default_value = (*rgb, 1)
    principled.inputs['Metallic'].default_value = metallic
    principled.inputs['Roughness'].default_value = roughness
    if emission:
        color = principled.inputs.get('Emission Color') or principled.inputs.get('Emission')
        strength = principled.inputs.get('Emission Strength')
        color.default_value = (*rgb, 1)
        strength.default_value = emission
    return surface


plaster = material('Argamassa amarela', (0.63, 0.51, 0.38), roughness=0.89)
brick = material('Cerâmica da Enseada', (0.38, 0.14, 0.105), roughness=0.74)
concrete = material('Concreto batido', (0.32, 0.35, 0.38), roughness=0.87)
iron = material('Ferro do Cais', (0.069, 0.097, 0.12), metallic=0.65, roughness=0.44)
brass = material('Latão envelhecido', (0.57, 0.33, 0.13), metallic=0.59, roughness=0.38)
glass = material('Vidro da lanterna', (0.58, 0.28, 0.11), metallic=0.15, roughness=0.26, emission=1.55)
teal = material('Vidro da vigia', (0.08, 0.22, 0.25), metallic=0.42, roughness=0.28)


def set_object(name, surface, bevel=0.0):
    obj = bpy.context.object
    obj.name = name
    obj.data.materials.append(surface)
    if bevel:
        edge = obj.modifiers.new('Arestas usinadas', 'BEVEL')
        edge.width = bevel
        edge.segments = 2
        normal = obj.modifiers.new('Normais ponderadas', 'WEIGHTED_NORMAL')
        normal.keep_sharp = True
    return obj


def cone(name, z, radius_bottom, radius_top, height, surface, sides=16, xy=(0, 0), bevel=0.0):
    bpy.ops.mesh.primitive_cone_add(vertices=sides, radius1=radius_bottom, radius2=radius_top,
                                   depth=height, location=(*xy, z))
    return set_object(name, surface, bevel)


def ring(name, z, radius, tube, surface):
    bpy.ops.mesh.primitive_torus_add(major_radius=radius, minor_radius=tube,
                                   major_segments=36, minor_segments=6, location=(0, 0, z))
    return set_object(name, surface)


def box(name, location, dimensions, surface, rotation=0, bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=location)
    obj = bpy.context.object
    obj.dimensions = dimensions
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.rotation_euler.z = rotation
    return set_object(name, surface, bevel)


cone('Fundação de pedra', 0.16, 1.92, 1.83, 0.32, concrete, bevel=0.04)
cone('Soclo cerâmico', 0.48, 1.74, 1.67, 0.31, brick, bevel=0.04)

levels = [(0.64, 2.57), (2.57, 4.16), (4.16, 6.18), (6.18, 7.72), (7.72, 9.95)]
for i, (bottom, top) in enumerate(levels):
    radius_bottom = 1.66 - (bottom - 0.64) * 0.064
    radius_top = 1.66 - (top - 0.64) * 0.064
    cone('Faixa histórica ' + str(i + 1), (top + bottom) / 2, radius_bottom, radius_top,
         top - bottom, plaster if i % 2 == 0 else brick)
    ring('Reboco de junta', top, radius_top, 0.022, concrete)
    if i and i < 4:
        wx = radius_bottom + 0.028
        angle = pi * (i - 1) * 0.5
        pos = (cos(angle) * wx, sin(angle) * wx, (top + bottom) / 2)
        box('Moldura em ferro', pos, (0.16, 0.49, 0.92), iron, angle, 0.025)
        inset = (cos(angle) * (wx + 0.085), sin(angle) * (wx + 0.085), pos[2])
        box('Vigia', inset, (0.035, 0.31, 0.73), teal, angle, 0.025)

box('Portal', (0, -1.60, 1.30), (0.94, 0.22, 2.19), concrete, bevel=0.065)
box('Porta de inspeção', (0, -1.75, 1.24), (0.66, 0.13, 1.87), iron, bevel=0.035)
box('Descanso da soleira', (0, -1.89, 0.37), (1.12, 0.61, 0.16), concrete, bevel=0.02)
box('Maçaneta', (0.23, -1.83, 1.24), (0.13, 0.10, 0.045), brass, bevel=0.015)

cone('Saliência da galeria', 10.06, 1.04, 1.95, 0.29, brick)
cone('Galeria', 10.28, 1.96, 1.96, 0.20, concrete, sides=32)
for i in range(18):
    angle = pi * 2 * i / 18
    point = (1.83 * cos(angle), 1.83 * sin(angle))
    cone('Haste do guarda-corpo ' + str(i + 1), 10.81, 0.028, 0.026, 0.99, iron, sides=8, xy=point)
ring('Corrimão superior', 11.31, 1.83, 0.035, iron)
ring('Corrimão inferior', 10.76, 1.83, 0.026, iron)
cone('Estrado da lanterna', 10.54, 1.22, 1.18, 0.29, iron, sides=12)
cone('Lanterna Fresnel', 11.41, 1.08, 1.08, 1.58, glass, sides=12)
for i in range(12):
    angle = 2 * pi * i / 12
    pos = (cos(angle) * 1.078, sin(angle) * 1.078, 11.41)
    box('Prumada envidraçada ' + str(i + 1), pos, (0.09, 0.095, 1.67), iron, angle, 0.009)
ring('Armação central', 11.42, 1.063, 0.05, brass)
cone('Beiral da lanterna', 12.22, 1.45, 1.45, 0.19, iron, sides=12)
cone('Telhado de cobre', 12.77, 1.46, 0.13, 1.02, brick, sides=12)
cone('Ponteira', 13.39, 0.145, 0.048, 0.35, brass, sides=12)

for i, height in enumerate((12.34, 12.49, 12.66, 12.85)):
    radius = 1.43 - (height - 12.34) * 1.22
    ring('Junta do cobre ' + str(i + 1), height, radius, 0.025, brass)

bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.convert(target='MESH')
for surface in (plaster, brick, concrete, iron, brass, glass, teal):
    parts = [obj for obj in bpy.context.scene.objects
             if obj.type == 'MESH' and obj.data.materials and obj.data.materials[0] == surface]
    bpy.ops.object.select_all(action='DESELECT')
    for obj in parts:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    parts[0].name = surface.name

dest = Path('public/models/farol-do-porto.glb')
dest.parent.mkdir(exist_ok=True, parents=True)
bpy.ops.export_scene.gltf(filepath=str(dest.resolve()), export_format='GLB',
                         export_materials='EXPORT', export_animations=False)
