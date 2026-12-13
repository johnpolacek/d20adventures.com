"""Open the fully rigged LOD0 source with its 20 actions and editable maps."""

from pathlib import Path

import bpy

root = Path(__file__).resolve().parent.parent
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = "METRIC"
scene.render.fps = 30
bpy.ops.import_scene.gltf(
    filepath=str(root / "work/edit.glb"), import_pack_images=True, merge_vertices=False
)
arm = next(obj for obj in scene.objects if obj.type == "ARMATURE")
arm.name = "Thalbern, Rodin study"
arm.show_in_front = False
arm.data.display_type = "STICK"
assert len(arm.data.bones) >= 59 and len(bpy.data.actions) >= 20
for image in bpy.data.images:
    if image.source == "FILE" and not image.packed_file:
        image.pack()
assert len(bpy.data.shape_keys) == 1
for obj in scene.objects:
    if obj.type == "MESH" and obj.data.shape_keys:
        obj.name = "Thalbern • costume and portrait"
    obj.select_set(False)
bpy.context.view_layer.objects.active = arm
keys = bpy.data.shape_keys[0]
names = ("Curl.L", "Curl.R", "Open.R", "Elbow.R")
assert set(names).issubset(keys.key_blocks.keys())
anim = arm.animation_data

# In the editor keep the shape-key stack evaluating even on Idle.
# Otherwise a muted last strip can leave the previous pose on the arm.
idle = bpy.data.actions["Idle"]
slot = idle.slots.new("KEY", keys.name)
bag = idle.layers[0].strips[0].channelbag(slot, ensure=True)
for name in names:
    curve = bag.fcurves.new(keys.key_blocks[name].path_from_id("value"))
    curve.keyframe_points.insert(0, 0)
    curve.keyframe_points.insert(idle.frame_range[1], 0)
track = keys.animation_data.nla_tracks.new()
track.name = "Idle"
track.strips.new("Idle", 1, idle).action_slot = slot


def select_clip(name):
    # The importer leaves Idle active over the NLA stack. Clear that
    # override so the armature and shape tracks can play together.
    for data in (anim, keys.animation_data):
        data.action = None
        data.use_nla = True
        for track in data.nla_tracks:
            track.mute = track.name != name


select_clip("Shoot")
# Imported NLA strips start at scene frame 1.
for frame, expected in [(43, [1, 1, 0, 1]), (49, [1, 0, 1, 1]), (65, [1, 0, 1, 0])]:
    scene.frame_set(frame)
    assert [round(keys.key_blocks[n].value, 4) for n in names] == expected
select_clip("Idle")
for name in names:
    keys.key_blocks[name].value = 0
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
bpy.ops.wm.save_as_mainfile(filepath=str(root / "Thalbern-Rodin-Polished.blend"), compress=True)
