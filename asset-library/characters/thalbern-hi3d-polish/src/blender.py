"""Open the fully rigged LOD0 source with its 20 actions and editable maps."""

from pathlib import Path

import bpy

root = Path(__file__).resolve().parent.parent
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = "METRIC"
scene.render.fps = 30
bpy.ops.import_scene.gltf(filepath=str(root / "work/edit.glb"), import_pack_images=True, merge_vertices=False)
arm = next(obj for obj in scene.objects if obj.type == "ARMATURE")
arm.name = "Thalbern • Portrait study"
arm.show_in_front = False
arm.data.display_type = "STICK"
assert len(arm.data.bones) >= 59 and len(bpy.data.actions) >= 20
for image in bpy.data.images:
    if image.source == "FILE" and not image.packed_file:
        image.pack()
for obj in scene.objects:
    if obj.type == "MESH":
        obj.name = "Thalbern • costume and portrait"
    obj.select_set(False)
bpy.context.view_layer.objects.active = arm
anim = arm.animation_data
for track in anim.nla_tracks:
    track.mute = "Idle" not in track.name or "Sword" in track.name
scene.frame_end = 75
scene.frame_set(18)
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == "VIEW_3D":
            view = area.spaces.active
            view.overlay.show_overlays = False
            view.shading.color_type = "TEXTURE"
            view.shading.light = "STUDIO"
            view.region_3d.view_distance = 3.25
            view.region_3d.view_location = (0, 0, 0)
            view.region_3d.view_rotation = (0.7071068, 0.7071068, 0, 0)
print(
    "Editable source:",
    len(arm.data.bones),
    "bones",
    len(bpy.data.actions),
    "actions",
    len(bpy.data.images),
    "images",
)
print("Active tracks", [t.name for t in anim.nla_tracks if not t.mute])
bpy.ops.wm.save_as_mainfile(filepath=str(root / "Thalbern-polished.blend"), compress=True)
