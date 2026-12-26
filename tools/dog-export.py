"""Turns the Rocketbox German shepherd into public/assets/dogs/shepherd.glb. Run by tools/fetch-dog.mjs, in Blender:
blender -b --factory-startup -P tools/dog-export.py -- in.fbx colour.tga bump.tga out.glb
The mesh is made smoother, and gets a skeleton named and laid out like the cat's: no joint is turned at
rest, so the same leg and tail code can move it."""
import sys

import bpy
from mathutils import Matrix, Vector

fbx, colour, bump, out = sys.argv[sys.argv.index('--') + 1:]
# old name: (new name, parent)
BONES = {'Pelvis': ('Root', None), 'Spine': ('Hips', 'Root'), 'Spine1': ('Spine', 'Hips'), 'Spine2': ('Chest', 'Spine'), 'Neck': ('Shoulders', 'Chest'),
         'Neck1': ('Neck1', 'Shoulders'), 'Neck2': ('Neck2', 'Neck1'), 'Head': ('Head', 'Neck2'), 'Xtra Mouth': ('Jaw', 'Head'),
         'Ear L': ('Ear_L', 'Head'), 'Ear R': ('Ear_R', 'Head'), 'Xtra Eye L': ('Eye_L', 'Head'), 'Xtra Eye R': ('Eye_R', 'Head'),
         'Tail': ('Tail1', 'Hips'), 'Tail1': ('Tail2', 'Tail1'), 'Tail2': ('Tail3', 'Tail2'), 'Tail3': ('Tail4', 'Tail3')}
for s in 'LR':
    BONES |= {f'{s} Clavicle': (f'Blade_{s}', 'Shoulders'), f'{s} UpperArm': (f'Front_Upper_{s}', f'Blade_{s}'), f'{s} Forearm': (f'Front_Lower_{s}', f'Front_Upper_{s}'),
              f'{s} Hand': (f'Front_Pastern_{s}', f'Front_Lower_{s}'), f'{s} Finger0': (f'Front_Paw_{s}', f'Front_Pastern_{s}'),
              f'{s} Thigh': (f'Hind_Upper_{s}', 'Hips'), f'{s} Calf': (f'Hind_Lower_{s}', f'Hind_Upper_{s}'),
              f'{s} Foot': (f'Hind_Pastern_{s}', f'Hind_Lower_{s}'), f'{s} Toe0': (f'Hind_Paw_{s}', f'Hind_Pastern_{s}')}

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=fbx)
old = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
mesh = next(o for o in bpy.data.objects if o.type == 'MESH')
heads = {b.name.removeprefix('dog '): old.matrix_world @ b.head_local for b in old.data.bones}
print('LEFT OUT', [n for n in heads if n not in BONES])

for m in list(mesh.modifiers): mesh.modifiers.remove(m)
mesh.data.transform(mesh.matrix_world)
mesh.parent = None
mesh.matrix_world = Matrix()
low = min(v.co.z for v in mesh.data.vertices)
mesh.data.transform(Matrix.Translation((0, 0, -low)))
for g in mesh.vertex_groups: g.name = BONES[g.name.removeprefix('dog ')][0]

data = bpy.data.armatures.new('Dog'); rig = bpy.data.objects.new('Dog', data); bpy.context.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode='EDIT')
UP = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0))).to_4x4()  # stands upright: not turned once Y is up
for was, (name, parent) in BONES.items():
    b = data.edit_bones.new(name); b.length = .04
    b.matrix = Matrix.Translation(heads[was] - Vector((0, 0, low))) @ UP
    b.length = .04
for name, parent in BONES.values():
    if parent: data.edit_bones[name].parent = data.edit_bones[parent]
bpy.ops.object.mode_set(mode='OBJECT')

bpy.context.view_layer.objects.active = mesh; mesh.select_set(True)
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.mesh.remove_doubles(threshold=.0002); bpy.ops.mesh.tris_convert_to_quads(); bpy.ops.mesh.customdata_custom_splitnormals_clear()
bpy.ops.object.mode_set(mode='OBJECT'); bpy.ops.object.shade_smooth()
smooth = mesh.modifiers.new('smooth', 'SUBSURF'); smooth.levels = 1
bpy.ops.object.modifier_apply(modifier='smooth')
mesh.modifiers.new('rig', 'ARMATURE').object = rig; mesh.parent = rig; mesh.name = 'Shepherd'

paint = bpy.data.materials.new('Fur'); paint.use_nodes = True
nodes, links = paint.node_tree.nodes, paint.node_tree.links
shade = next(n for n in nodes if n.type == 'BSDF_PRINCIPLED'); shade.inputs['Roughness'].default_value = .8
def picture(path, name, plain):
    image = bpy.data.images.load(path); image.name = name; image.scale(1024, 1024)
    n = nodes.new('ShaderNodeTexImage'); n.image = image
    if plain: image.colorspace_settings.name = 'Non-Color'
    return n
links.new(picture(colour, 'colour', False).outputs[0], shade.inputs['Base Color'])
if bump != '-':
    normal = nodes.new('ShaderNodeNormalMap'); links.new(picture(bump, 'normal', True).outputs[0], normal.inputs['Color']); links.new(normal.outputs[0], shade.inputs['Normal'])
mesh.data.materials.clear(); mesh.data.materials.append(paint)
for o in list(bpy.data.objects):
    if o not in (rig, mesh): bpy.data.objects.remove(o)
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_animations=False, export_image_format='WEBP', export_image_quality=85, export_yup=True)
print('TRIS', sum(len(p.vertices) - 2 for p in mesh.data.polygons))
