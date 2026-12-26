"""Run by fetch-cars.mjs in Blender: brings a car to its real size, with the middle on the ground
and the front to +Z, and takes the wheels off so that they can turn.
Usage: blender -b -P car-export.py -- in.glb out.glb length radius front rear
`front` and `rear` are where the axles are, measured forward from the middle."""
import sys

import bpy
import mathutils

source, out, *numbers = sys.argv[sys.argv.index('--') + 1:]
length, radius, front, rear = map(float, numbers)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=source)
car = next(o for o in bpy.data.objects if o.type == 'MESH')
corners = [car.matrix_world @ v.co for v in car.data.vertices]
low, high = ([pick(c[k] for c in corners) for k in range(3)] for pick in (min, max))
scale = length / (high[1] - low[1])
place = mathutils.Matrix.Scale(scale, 4) @ mathutils.Matrix.Translation((-(low[0] + high[0]) / 2, -(low[1] + high[1]) / 2, -low[2])) @ car.matrix_world
for o in [o for o in bpy.data.objects if o is not car]: bpy.data.objects.remove(o)
car.parent = None
car.matrix_world = mathutils.Matrix.Identity(4)
car.data.transform(place)
car.name = car.data.name = 'Body'

# Blender looks along -Y where the game looks along +Z.
mesh = car.data
found = {}
for name, side, along in (('Wheel_FL', 1, front), ('Wheel_FR', -1, front), ('Wheel_RL', 1, rear), ('Wheel_RR', -1, rear)):
    inside = [v.co.x * side > .52 and (v.co.y + along) ** 2 + (v.co.z - radius) ** 2 < (radius * 1.03) ** 2 for v in mesh.vertices]
    found[name] = ({p.index for p in mesh.polygons if all(inside[i] for i in p.vertices)}, side, along)
for name, (faces, side, along) in found.items():
    wheel = car.copy()
    wheel.data = mesh.copy()
    wheel.name = wheel.data.name = name
    bpy.context.collection.objects.link(wheel)
    found[name] = wheel
    for o, keep in ((wheel, True),):
        import bmesh
        b = bmesh.new(); b.from_mesh(o.data); b.faces.ensure_lookup_table()
        bmesh.ops.delete(b, geom=[f for f in b.faces if (f.index in faces) != keep], context='FACES')
        b.to_mesh(o.data); b.free()
    at = mathutils.Vector((side * (sum(abs(v.co.x) for v in wheel.data.vertices) / len(wheel.data.vertices)), -along, radius))
    wheel.data.transform(mathutils.Matrix.Translation(-at))
    wheel.location = at
    print(name, len(faces), [round(n, 3) for n in at])
    found[name] = faces
b = bmesh.new(); b.from_mesh(mesh); b.faces.ensure_lookup_table()
gone = set().union(*found.values())
bmesh.ops.delete(b, geom=[f for f in b.faces if f.index in gone], context='FACES')
b.to_mesh(mesh); b.free()

for image in bpy.data.images:
    if image.size[0] > 1024: image.scale(1024, 1024)
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_image_format='WEBP', export_image_quality=82, export_animations=False)
