"""Headless Blender 5.x unit tests for rig_qa.py (robust garment transfer, posed depth QA, pose-to-rest with shape keys, face morph reports).

Run with:
  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 -P asset-library/pipeline/test_rig_qa.py
"""
import math
import os
import sys
import unittest

import bmesh
import bpy
import numpy as np

PIPE_DIR = os.path.dirname(os.path.abspath(__file__))
if PIPE_DIR not in sys.path:
    sys.path.insert(0, PIPE_DIR)

import rig_qa


def _reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def _add_cylinder(bm, center_xy, z0, z1, r0, r1, segs=24, rings=10, cap=True):
    cx, cy = center_xy
    loops = []
    for k in range(rings + 1):
        t = k / rings
        z = z0 + (z1 - z0) * t
        r = r0 + (r1 - r0) * t
        ring = []
        for i in range(segs):
            a = math.tau * i / segs
            ring.append(bm.verts.new((cx + r * math.cos(a), cy + r * math.sin(a), z)))
        loops.append(ring)
    for a, b in zip(loops, loops[1:]):
        for i in range(segs):
            j = (i + 1) % segs
            bm.faces.new((a[i], a[j], b[j], b[i]))
    if cap:
        bm.faces.new(list(reversed(loops[0])))
        bm.faces.new(loops[-1])
    return loops


class RigQaTest(unittest.TestCase):
    def test_robust_weights_and_garment_depth(self):
        _reset_scene()
        # Armature with hips + thighL + thighR
        arm_data = bpy.data.armatures.new("TestRig")
        rig = bpy.data.objects.new("TestRig", arm_data)
        bpy.context.collection.objects.link(rig)
        rig_qa._activate(rig, "EDIT")
        eb = rig.data.edit_bones
        hips = eb.new("hips")
        hips.head, hips.tail = (0.0, 0.0, 0.90), (0.0, 0.0, 1.15)
        tl = eb.new("thighL")
        tl.head, tl.tail, tl.parent = (0.12, 0.0, 0.90), (0.12, 0.0, 0.40), hips
        tr = eb.new("thighR")
        tr.head, tr.tail, tr.parent = (-0.12, 0.0, 0.90), (-0.12, 0.0, 0.40), hips
        bpy.ops.object.mode_set(mode="OBJECT")

        # Body mesh: pelvis cylinder (z 0.90..1.15) + two leg cylinders (z 0.40..0.90)
        bm = bmesh.new()
        _add_cylinder(bm, (0.0, 0.0), 0.90, 1.15, 0.20, 0.20, segs=24, rings=6, cap=True)
        _add_cylinder(bm, (0.12, 0.0), 0.40, 0.90, 0.08, 0.08, segs=18, rings=8, cap=True)
        _add_cylinder(bm, (-0.12, 0.0), 0.40, 0.90, 0.08, 0.08, segs=18, rings=8, cap=True)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        body_me = bpy.data.meshes.new("Body")
        bm.to_mesh(body_me)
        bm.free()
        body = bpy.data.objects.new("Body", body_me)
        bpy.context.collection.objects.link(body)
        am = body.modifiers.new("Armature", "ARMATURE")
        am.object = rig
        body.parent = rig

        # Assign exact clean weights to body (hips above z=0.90, thighL/R below)
        W_body = np.zeros((len(body.data.vertices), 3), dtype=np.float64)
        for v in body.data.vertices:
            if v.co.z >= 0.899:
                W_body[v.index, 0] = 1.0
            elif v.co.x >= 0.0:
                W_body[v.index, 1] = 1.0
            else:
                W_body[v.index, 2] = 1.0
        rig_qa.write_weights(body, W_body, ["hips", "thighL", "thighR"])

        # Flared skirt: waist hugs pelvis closely (r=0.205 at z=1.10..0.95), hem flares out around legs (r=0.27 at z=0.50)
        bm = bmesh.new()
        _add_cylinder(bm, (0.0, 0.0), 0.50, 1.10, 0.27, 0.205, segs=32, rings=12, cap=False)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        skirt_me = bpy.data.meshes.new("Skirt")
        bm.to_mesh(skirt_me)
        bm.free()
        skirt = bpy.data.objects.new("Skirt", skirt_me)
        bpy.context.collection.objects.link(skirt)

        info = rig_qa.transfer_weights_robust(body, skirt, rig=rig, max_dist=0.025, max_angle=35.0, max_influences=4)
        self.assertGreater(info["matched"], 0)
        self.assertGreater(info["inpainted"], 0)

        W_skirt, names = rig_qa.weight_matrix(skirt, ["hips", "thighL", "thighR"])
        # Hanging skirt hem is inpainted from the waistband -> 100% hips, zero thigh tearing
        self.assertTrue(np.all(W_skirt[:, 0] > 0.99))
        self.assertTrue(np.all(W_skirt[:, 1] < 0.01))
        self.assertTrue(np.all(W_skirt[:, 2] < 0.01))
        self.assertLessEqual(max(len(v.groups) for v in skirt.data.vertices), 4)

        # Posed garment depth check: swinging thighL forward (-Y) by 55 deg pokes straight through the skirt
        poses = [
            {"name": "rest_check", "bones": {"thighL": (0.0, 0.0, 0.0)}},
            {"name": "leg_forward", "bones": {"thighL": (55.0, 0.0, 0.0)}},
        ]
        dep = rig_qa.garment_depth(rig, body, [skirt], poses, limit=0.005)
        self.assertEqual(dep["poses"]["rest_check"]["Skirt"]["over"], 0)
        self.assertGreater(dep["poses"]["leg_forward"]["Skirt"]["over"], 0)
        self.assertGreater(dep["poses"]["leg_forward"]["Skirt"]["max"], 0.01)
        self.assertIn(("leg_forward", "Skirt"), dep["fail"])

    def test_apply_pose_as_rest_keeps_shape_keys_and_modifier_order(self):
        _reset_scene()
        arm_data = bpy.data.armatures.new("Arm")
        rig = bpy.data.objects.new("Arm", arm_data)
        bpy.context.collection.objects.link(rig)
        rig_qa._activate(rig, "EDIT")
        b = rig.data.edit_bones.new("Bone")
        b.head, b.tail = (0.0, 0.0, 0.0), (0.0, 0.0, 1.0)
        bpy.ops.object.mode_set(mode="OBJECT")

        bpy.ops.mesh.primitive_cube_add(size=0.4, location=(0.0, 0.0, 0.5))
        mesh_obj = bpy.context.active_object
        mesh_obj.name = "SkinnedHead"
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        vg = mesh_obj.vertex_groups.new(name="Bone")
        vg.add(list(range(len(mesh_obj.data.vertices))), 1.0, "REPLACE")
        am = mesh_obj.modifiers.new("Armature", "ARMATURE")
        am.object = rig
        sub = mesh_obj.modifiers.new("Subsurf", "SUBSURF")
        sub.levels = 1
        mesh_obj.parent = rig

        mesh_obj.shape_key_add(name="Basis", from_mix=False)
        smile = mesh_obj.shape_key_add(name="smile", from_mix=False)
        smile.value = 0.0
        for p in smile.data:
            p.co.z += 0.05

        # Pose Bone by 35 deg around X and record posed coordinates for Basis & smile=1.0
        rig.pose.bones["Bone"].rotation_mode = "XYZ"
        rig.pose.bones["Bone"].rotation_euler = (math.radians(35.0), 0.0, 0.0)
        before_basis = rig_qa.world_coords(mesh_obj, no_subdiv=True)
        smile.value = 1.0
        before_smile = rig_qa.world_coords(mesh_obj, no_subdiv=True)
        smile.value = 0.0

        res = rig_qa.apply_pose_as_rest(rig, [mesh_obj])
        self.assertEqual(res["SkinnedHead"], 2)
        self.assertEqual([m.type for m in mesh_obj.modifiers], ["ARMATURE", "SUBSURF"])

        after_basis = rig_qa.world_coords(mesh_obj, no_subdiv=True)
        smile.value = 1.0
        after_smile = rig_qa.world_coords(mesh_obj, no_subdiv=True)
        self.assertLess(float(np.abs(after_basis - before_basis).max()), 1e-5)
        self.assertLess(float(np.abs(after_smile - before_smile).max()), 1e-5)

    def test_shape_report_split_and_mirror(self):
        _reset_scene()
        bm = bmesh.new()
        bmesh.ops.create_grid(bm, x_segments=6, y_segments=4, size=0.1)
        me = bpy.data.meshes.new("FaceGrid")
        bm.to_mesh(me)
        bm.free()
        face = bpy.data.objects.new("FaceGrid", me)
        bpy.context.collection.objects.link(face)

        face.shape_key_add(name="Basis", from_mix=False)
        # Symmetric smile -> split L/R
        sym = face.shape_key_add(name="mouthSmile", from_mix=False)
        sym.value = 0.0
        for p in sym.data:
            p.co.z += 0.01
        kb_l, kb_r = rig_qa.split_shape_lr(face, "mouthSmile")
        self.assertEqual((kb_l.name, kb_r.name), ("mouthSmile.L", "mouthSmile.R"))
        kb_l.value = 1.0
        kb_r.value = 1.0
        combined = rig_qa.world_coords(face)
        self.assertAlmostEqual(float(combined[:, 2].mean()), 0.01, delta=1e-4)
        kb_l.value = 0.0
        kb_r.value = 0.0

        # eyeBlinkLeft on +X, mirrored onto eyeBlinkRight (-X)
        blink_l = face.shape_key_add(name="eyeBlinkLeft", from_mix=False)
        blink_l.value = 0.0
        for p in blink_l.data:
            if p.co.x > 0.02:
                p.co.z -= 0.015
        missing_partners = rig_qa.mirror_shape_key(face, "eyeBlinkLeft")
        self.assertEqual(missing_partners, 0)

        # Empty jawOpen + wrong-case MouthFunnel
        empty_jaw = face.shape_key_add(name="jawOpen", from_mix=False)
        empty_jaw.value = 0.0
        wrong_funnel = face.shape_key_add(name="MouthFunnel", from_mix=False)
        wrong_funnel.value = 0.0

        rep = rig_qa.shape_report(
            face,
            names=("eyeBlinkLeft", "eyeBlinkRight", "jawOpen", "mouthFunnel", "browInnerUp"),
        )
        self.assertEqual(rep["left_is"], "+X")
        self.assertEqual(rep["side_conflicts"], [])
        self.assertEqual(rep["empty"], ["jawOpen"])
        self.assertEqual(rep["wrong_case"], {"MouthFunnel": "mouthFunnel"})
        self.assertEqual(rep["missing"], ["browInnerUp"])


if __name__ == "__main__":
    suite = unittest.defaultTestLoader.loadTestsFromTestCase(RigQaTest)
    result = unittest.TextTestRunner(verbosity=2).run(suite)
    if not result.wasSuccessful():
        sys.exit(1)
