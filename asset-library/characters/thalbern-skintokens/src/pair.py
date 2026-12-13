"""Editable local split screen. Reuse Blender's imported GLB actions and skin."""

from pathlib import Path

import bpy
import numpy as np
from mathutils import Quaternion

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 30
actors = []
for name, tag, delta in [("Polished", "base", -1.02), ("SkinTokens 17", "17", 1.02)]:
    prior = set(scene.objects)
    bpy.ops.import_scene.gltf(
        filepath=str(Path(f"work/{tag}-edit.glb").resolve()), import_pack_images=True, merge_vertices=False
    )
    objects = set(scene.objects) - prior
    col = bpy.data.collections.new(name)
    scene.collection.children.link(col)
    arm = next(o for o in objects if o.type == "ARMATURE")
    mesh = next(o for o in objects if o.type == "MESH" and o.data.shape_keys)
    arm.name = name
    mesh.name = name + " costume"
    assert len(arm.data.bones) == 59 and len(arm.animation_data.nla_tracks) == 20
    arm.data.display_type = "STICK"
    for obj in objects:
        for group in list(obj.users_collection):
            group.objects.unlink(obj)
        col.objects.link(obj)
        if obj.parent is None:
            obj.location.x += delta
        obj.select_set(False)
    for obj in [arm, mesh.data.shape_keys]:
        a = obj.animation_data
        a.action = None
        a.use_nla = True
        # If the importer suffixes duplicate action names, strip the suffix on tracks.
        for track in a.nla_tracks:
            track.name = track.name.split(".")[0]
            track.mute = track.name != "Dodge"
    for key in list(mesh.data.shape_keys.key_blocks)[1:]:
        key.value = 0
    assert any(not track.mute for track in arm.animation_data.nla_tracks)
    actors.append(arm)

scene.frame_start = 1
scene.frame_end = 46
for frame, title in [(9, "L shoulder"), (23, "Hips"), (26, "R knee")]:
    scene.timeline_markers.new(title, frame=frame)
for frame in [1, 9, 26, 23]:
    scene.frame_set(frame)
    assert abs(actors[0].matrix_world.translation.x - actors[1].matrix_world.translation.x + 2.04) < 0.0001
    for b in actors[0].pose.bones:
        np.testing.assert_allclose(
            np.array(b.matrix), np.array(actors[1].pose.bones[b.name].matrix), atol=0.00001
        )
assert (actors[0].pose.bones["LeftUpLeg"].head - actors[0].data.bones["LeftUpLeg"].head_local).length > 0.05
bpy.context.view_layer.objects.active = actors[1]
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == "VIEW_3D":
            space = area.spaces.active
            space.overlay.show_overlays = False
            space.shading.color_type = "TEXTURE"
            space.region_3d.view_distance = 3.3
            space.region_3d.view_location = (0, 0, -0.25)
            space.region_3d.view_rotation = Quaternion((1, 0, 0), 1.4)
            space.region_3d.view_perspective = "ORTHO"
bpy.ops.wm.save_as_mainfile(filepath=str(Path("Thalbern-SkinTokens.blend").resolve()), compress=True)
