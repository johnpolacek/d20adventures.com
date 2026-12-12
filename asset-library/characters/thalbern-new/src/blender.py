"""Run with Blender from the character directory. Keep each tailored piece editable."""

import bpy, pickle, numpy as np
from pathlib import Path
from mathutils import Vector
from collections import defaultdict

B = bpy
B.ops.wm.read_factory_settings(use_empty=True)
D = Path.cwd()
bones, meshes = pickle.load(open("work/mesh.pkl", "rb"))
# Pixel chart, offset, roughness, metal fraction, bump scale. Export applies albedo tints.
spec = {
    "Skin": ("head", 0, 0, 0.54, 0, 0.48),
    "Eye": ("kit", 0, 1938, 0.17, 0, 0),
    "Fibre": ("kit", 0, 1938, 0.74, 0, 0),
    "Profile": ("kit", 1624, 1312, 0.59, 0, 0.4),
    "Hair": ("kit", 1090, 2570, 0.69, 0, 0.66),
    "Iron": ("kit", 1624, 0, 0.49, 0.61, 0.74),
    "Steel": ("kit", 0, 0, 0.49, 0.59, 0.78),
    "Hide": ("kit", 0, 0, 0.66, 0.04, 0.64),
    "Linen": ("kit", 0, 0, 0.88, 0, 0.84),
    "Bronze": ("kit", 0, 0, 0.4, 0.72, 0.44),
    "Hands": ("kit", 0, 0, 0.62, 0, 0.34),
}
textures = {}


def image(name):
    if name not in textures:
        im = B.data.images.load(str(D / "work" / (name + ".jpg")))
        if name.endswith(("-n", "-mr")):
            im.colorspace_settings.name = "Non-Color"
        im.pack()
        textures[name] = im
    return textures[name]


def material(key):
    if key in B.data.materials:
        return B.data.materials[key]
    sheet, dx, dy, rough, metal, bump = spec[key]
    m = B.data.materials.new(key)
    m.use_nodes = True
    nodes = m.node_tree.nodes
    link = m.node_tree.links.new
    bs = nodes.get("Principled BSDF")
    bs.inputs["Roughness"].default_value = rough
    bs.inputs["Metallic"].default_value = metal
    color = nodes.new("ShaderNodeTexImage")
    color.image = image(sheet)
    color.location = (-620, 250)
    link(color.outputs[0], bs.inputs["Base Color"])
    if key in ["Skin", "Steel", "Iron", "Bronze"]:
        # Preserve the packed channels through glTF export.
        packed = nodes.new("ShaderNodeTexImage")
        packed.image = image(sheet + "-mr")
        packed.location = (-640, -480)
        split = nodes.new("ShaderNodeSeparateColor")
        split.location = (-290, -500)
        link(packed.outputs[0], split.inputs[0])
        link(split.outputs[1], bs.inputs["Roughness"])
        if key != "Skin":
            link(split.outputs[2], bs.inputs["Metallic"])
    if bump:
        normal = nodes.new("ShaderNodeTexImage")
        normal.image = image(sheet + "-n")
        normal.location = (-620, -110)
        nm = nodes.new("ShaderNodeNormalMap")
        nm.location = (-290, -110)
        nm.inputs["Strength"].default_value = bump
        link(normal.outputs[0], nm.inputs["Color"])
        link(nm.outputs[0], bs.inputs["Normal"])
    return m


def xyz(p):
    x, y, z = p
    return Vector((x, -z, y)) * 0.001


arm = B.data.armatures.new("Ranger")
rig = B.data.objects.new("Myr", arm)
B.context.collection.objects.link(rig)
B.context.view_layer.objects.active = rig
rig.select_set(True)
B.ops.object.mode_set(mode="EDIT")
for name, (p, parent) in bones.items():
    b = arm.edit_bones.new(name)
    b.head = xyz(p)
    children = [xyz(x) for n, (x, r) in bones.items() if r == name and not n.endswith(("Half", "Roll"))]
    if name.endswith("Hand"):
        children = [xyz(bones[name + "Middle1"][0])]
    if name.endswith("Half"):
        children = [xyz(bones[name[:-7] + "ForeArm"][0])]
    if name.endswith("Mid"):
        children = [xyz(bones[name[:-10] + "Hand"][0])]
    if name.endswith("Roll"):
        children = [xyz(bones[name[:-11] + "Hand"][0])]
    if parent:
        b.parent = arm.edit_bones[parent]
    if name == "Root":
        b.tail = Vector((0, 0, 0.12))
    elif name == "Head":
        b.tail = Vector((0, -0.02, 1.79))
    elif children:
        b.tail = children[0]
    elif name.endswith("ToeBase"):
        b.tail = b.head + Vector((0, -0.06, 0))
    else:
        b.tail = b.head + (b.head - b.parent.head).normalized() * 0.019
    b.use_connect = False
B.ops.object.mode_set(mode="OBJECT")
for name, key, p, faces, t, weights in meshes:
    mesh = B.data.meshes.new(name)
    mesh.from_pydata(p[:, [0, 2, 1]] * [0.001, -0.001, 0.001], [], faces.tolist(), shade_flat=False)
    mesh.update()
    obj = B.data.objects.new(name, mesh)
    obj.parent = rig
    B.context.collection.objects.link(obj)
    obj.data.materials.append(material(key))
    chart, x, y, *_ = spec[key]
    coords = (t + [x, y]) / np.array(image(chart).size[:])
    coords[:, 1] = 1 - coords[:, 1]
    layout = mesh.uv_layers.new(name="Cut")
    layout.uv.foreach_set("vector", coords[faces.ravel()].astype("f").ravel())
    for n, w in weights.items():
        vg = obj.vertex_groups.new(name=n)
        groups = defaultdict(list)
        for i, val in enumerate(np.round(2048 * w).astype(int)):
            if val > 0:
                groups[val].append(i)
        for val, ids in groups.items():
            vg.add(ids, float(val / 2048), "REPLACE")
    obj.modifiers.new("Skin", "ARMATURE").object = rig
B.context.view_layer.update()
B.context.preferences.filepaths.save_version = 0
B.ops.wm.save_as_mainfile(filepath=str(D / "Thalbern.blend"), compress=True)
B.ops.export_scene.gltf(
    filepath=str(D / "work/bind.glb"),
    export_animations=False,
    export_yup=True,
    export_skins=True,
    export_image_format="AUTO",
    export_format="GLB",
)
