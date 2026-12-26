"""Run by fetch-people.mjs inside Blender: turns the Rocketbox source files into plain GLB files.

blender -b -P tools/people-export.py -- <folder with src/ and anim/> <output folder>
"""
import bpy, glob, os, sys

SOURCE, OUT = sys.argv[sys.argv.index("--") + 1:][:2]


def fresh(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=path)


def image(path, size, data=False):
    img = bpy.data.images.load(path)
    if data:
        img.colorspace_settings.name = "Non-Color"
    if img.size[0] > size:
        img.scale(size, max(1, round(size * img.size[1] / img.size[0])))
    img.pack()
    return img


def person(path):
    who = os.path.basename(path).split("__")[0]
    fresh(path)
    for action in list(bpy.data.actions):
        bpy.data.actions.remove(action)
    pictures = {os.path.basename(f).split("__")[1]: f for f in glob.glob(f"{SOURCE}/src/{who}__*.tga")}
    find = lambda kind, what: next((f for n, f in pictures.items() if f"_{kind}_{what}" in n), None)
    for mat in bpy.data.materials:
        kind = mat.name.split("_")[1].split(".")[0]
        mat.use_nodes = True
        nodes, links = mat.node_tree.nodes, mat.node_tree.links
        nodes.clear()
        out = nodes.new("ShaderNodeOutputMaterial")
        bsdf = nodes.new("ShaderNodeBsdfPrincipled")
        links.new(bsdf.outputs[0], out.inputs[0])
        bsdf.inputs["Roughness"].default_value = 0.62 if kind == "head" else 0.8
        bsdf.inputs["Metallic"].default_value = 0
        color = find(kind, "color")
        if color:
            tex = nodes.new("ShaderNodeTexImage")
            tex.image = image(color, 1024)
            links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
            if kind == "opacity":
                links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])
        normal = find(kind, "normal")
        if normal:
            tex = nodes.new("ShaderNodeTexImage")
            tex.image = image(normal, 512, True)
            bump = nodes.new("ShaderNodeNormalMap")
            links.new(tex.outputs["Color"], bump.inputs["Color"])
            links.new(bump.outputs[0], bsdf.inputs["Normal"])
        mat.use_backface_culling = kind != "opacity"
    for o in list(bpy.data.objects):
        if o.type == "EMPTY":
            bpy.data.objects.remove(o)
    bpy.ops.export_scene.gltf(
        filepath=f"{OUT}/{who}.glb", export_format="GLB", export_image_format="WEBP", export_image_quality=82,
        export_animations=False, export_tangents=False, export_yup=True, export_morph=False)


def clip(path):
    fresh(path)
    for o in list(bpy.data.objects):
        if o.type == "EMPTY":
            bpy.data.objects.remove(o)
    rig = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    start, end = rig.animation_data.action.frame_range
    bpy.context.scene.frame_start, bpy.context.scene.frame_end = int(start), int(end)
    bpy.ops.export_scene.gltf(
        filepath=f"{OUT}/{os.path.basename(path)[:-4]}.glb", export_format="GLB", export_animations=True,
        export_force_sampling=True, export_frame_step=2 if end > 100 else 1,
        export_optimize_animation_size=False, export_yup=True)


os.makedirs(OUT, exist_ok=True)
ONLY = os.environ.get("ONLY", "")
for f in sorted(glob.glob(f"{SOURCE}/src/*.fbx")):
    if ONLY in f:
        person(f)
for f in sorted(glob.glob(f"{SOURCE}/anim/*.fbx")):
    if ONLY in f:
        clip(f)
