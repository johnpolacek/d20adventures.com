"""Headless Blender 5.x unit tests for prop_kit.py QA, seam-welding, and GLB verification.

Run with:
  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 -P asset-library/props/test_prop_kit.py
"""
import math
import os
import sys
import tempfile
import unittest

import bmesh
import bpy
import numpy as np

PROPS_DIR = os.path.dirname(os.path.abspath(__file__))
if PROPS_DIR not in sys.path:
    sys.path.insert(0, PROPS_DIR)

import prop_kit


def _reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def _make_uv_cube(name="Cube", size=1.0):
    bpy.ops.mesh.primitive_cube_add(size=size, location=(0.0, 0.0, size * 0.5))
    obj = bpy.context.active_object
    obj.name = name
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66.0), island_margin=8.0 / 1024.0)
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(shape_method="AABB", margin_method="FRACTION", margin=4.0 / 1024.0)
    bpy.ops.object.mode_set(mode="OBJECT")
    return obj


class PropKitTest(unittest.TestCase):
    def test_uv_stats_clean_and_planted_defects(self):
        _reset_scene()
        obj = _make_uv_cube("CleanCube", size=1.0)
        stats = prop_kit._uv_stats(obj, tex_res=1024)
        self.assertEqual(stats["uv_maps"], 1)
        self.assertEqual(stats["uv_zero_area_faces"], 0)
        self.assertEqual(stats["uv_overlap_pct"], 0.0)
        self.assertEqual(stats["flipped_faces"], 0)
        self.assertGreater(stats["td_px_per_m"], 100.0)
        self.assertLessEqual(stats["angle_err_p95_deg"], 1.0)
        self.assertEqual(stats["sharp_edges_not_on_seams"], 0)
        self.assertAlmostEqual(stats["td_island_spread_p95_p05"], 1.0, delta=0.05)
        self.assertEqual(stats["warnings"], [])

        # Plant a flipped face and a sharp edge inside a continuous UV island (two merged quads)
        _reset_scene()
        bm = bmesh.new()
        v0 = bm.verts.new((0, 0, 0))
        v1 = bm.verts.new((1, 0, 0))
        v2 = bm.verts.new((1, 1, 0))
        v3 = bm.verts.new((0, 1, 0))
        v4 = bm.verts.new((2, 0, 0))
        v5 = bm.verts.new((2, 1, 0))
        f0 = bm.faces.new((v0, v1, v2, v3))
        f1 = bm.faces.new((v1, v4, v5, v2))
        uv_layer = bm.loops.layers.uv.new("UVMap")
        uv_coords = {
            v0: (0.1, 0.1),
            v1: (0.5, 0.1),
            v2: (0.5, 0.5),
            v3: (0.1, 0.5),
            v4: (0.9, 0.1),
            v5: (0.9, 0.5),
        }
        for f in (f0, f1):
            for loop in f.loops:
                loop[uv_layer].uv = uv_coords[loop.vert]
        # Flip f1 in UV by swapping U across its right vertices
        f1_uvs = [loop[uv_layer].uv.copy() for loop in f1.loops]
        f1.loops[0][uv_layer].uv = f1_uvs[1]
        f1.loops[1][uv_layer].uv = f1_uvs[0]
        f1.loops[2][uv_layer].uv = f1_uvs[3]
        f1.loops[3][uv_layer].uv = f1_uvs[2]
        # Make the shared edge sharp while keeping continuous UVs on a separate pair
        me = bpy.data.meshes.new("DefectMesh")
        bm.to_mesh(me)
        bm.free()
        bad = bpy.data.objects.new("DefectMesh", me)
        bpy.context.collection.objects.link(bad)
        bad_stats = prop_kit._uv_stats(bad, tex_res=512)
        self.assertEqual(bad_stats["flipped_faces"], 1)
        self.assertTrue(any("flipped" in w for w in bad_stats["warnings"]))

        # Continuous UV pair with a sharp interior edge
        bm = bmesh.new()
        a0 = bm.verts.new((0, 0, 0))
        a1 = bm.verts.new((1, 0, 0))
        a2 = bm.verts.new((1, 1, 0))
        a3 = bm.verts.new((0, 1, 0))
        a4 = bm.verts.new((1, 0, 1))
        a5 = bm.verts.new((1, 1, 1))
        fa = bm.faces.new((a0, a1, a2, a3))
        fb = bm.faces.new((a1, a4, a5, a2))
        uv_layer = bm.loops.layers.uv.new("UVMap")
        uvs = {a0: (0.1, 0.1), a1: (0.4, 0.1), a2: (0.4, 0.4), a3: (0.1, 0.4), a4: (0.7, 0.1), a5: (0.7, 0.4)}
        for f in (fa, fb):
            for loop in f.loops:
                loop[uv_layer].uv = uvs[loop.vert]
        shared = next(e for e in bm.edges if len(e.link_faces) == 2)
        shared.smooth = False
        me2 = bpy.data.meshes.new("SharpCont")
        bm.to_mesh(me2)
        bm.free()
        sharp_obj = bpy.data.objects.new("SharpCont", me2)
        bpy.context.collection.objects.link(sharp_obj)
        s2 = prop_kit._uv_stats(sharp_obj, tex_res=512)
        self.assertEqual(s2["sharp_edges_not_on_seams"], 1)
        self.assertTrue(any("sharp edge" in w for w in s2["warnings"]))

    def test_bake_sanity_clean_and_defects(self):
        h, w = 32, 32
        mask = np.zeros((h, w), dtype=bool)
        mask[4:28, 4:28] = True
        norm = np.zeros((h, w, 4), dtype=np.float32)
        norm[:, :, 0] = 0.52
        norm[:, :, 1] = 0.49
        norm[:, :, 2] = 0.999
        norm[:, :, 3] = 1.0
        ao = np.full((h, w), 0.72, dtype=np.float32)

        ok = prop_kit._bake_sanity(norm, ao, mask)
        self.assertEqual(ok["nan"], 0)
        self.assertEqual(ok["normal"]["inverted_pct"], 0.0)
        self.assertEqual(ok["warnings"], [])

        # Plant inverted normals + black AO inside UV mask
        bad_norm = norm.copy()
        bad_norm[6:20, 6:20, 2] = 0.2
        bad_ao = ao.copy()
        bad_ao[6:20, 6:20] = 0.01
        bad = prop_kit._bake_sanity(bad_norm, bad_ao, mask)
        self.assertGreater(bad["normal"]["inverted_pct"], 2.0)
        self.assertGreater(bad["ao"]["black_pct"], 10.0)
        self.assertTrue(any("inverted normal" in w for w in bad["warnings"]))
        self.assertTrue(any("near-black" in w for w in bad["warnings"]))

        # Plant NaN
        nan_norm = norm.copy()
        nan_norm[10, 10, 0] = np.nan
        nan_rep = prop_kit._bake_sanity(nan_norm, ao, mask)
        self.assertEqual(nan_rep["nan"], 1)
        self.assertTrue(any("NaN" in w for w in nan_rep["warnings"]))

    def test_pbr_value_audit(self):
        h, w = 32, 32
        mask = np.ones((h, w), dtype=bool)
        rng = np.random.default_rng(7)
        albedo = np.full((h, w, 4), [0.45, 0.35, 0.25, 1.0], dtype=np.float32)
        rough = np.clip(0.65 + rng.normal(0.0, 0.08, (h, w)), 0.1, 0.95).astype(np.float32)
        metal = np.zeros((h, w), dtype=np.float32)

        clean = prop_kit._pbr_value_audit(albedo, rough, metal, mask, albedo_is_linear=False)
        self.assertEqual(clean["warnings"], [])
        self.assertAlmostEqual(clean["albedo_srgb_max_channel"]["dielectric_p1_p50_p99"][1], 0.45 * 255.0, delta=0.5)

        # Linear-to-sRGB path check (0.214 linear ~= 127 sRGB)
        lin_alb = np.full((h, w, 4), [0.214, 0.214, 0.214, 1.0], dtype=np.float32)
        lin_rep = prop_kit._pbr_value_audit(lin_alb, rough, metal, mask, albedo_is_linear=True)
        self.assertAlmostEqual(lin_rep["albedo_srgb_max_channel"]["dielectric_p1_p50_p99"][1], 127.0, delta=1.5)

        # Crushed black dielectric + grey metallic + flat roughness
        bad_alb = np.full((h, w, 4), [0.02, 0.02, 0.02, 1.0], dtype=np.float32)
        bad_rough = np.full((h, w), 0.5, dtype=np.float32)
        bad_metal = np.full((h, w), 0.3, dtype=np.float32)
        bad = prop_kit._pbr_value_audit(bad_alb, bad_rough, bad_metal, mask, albedo_is_linear=False)
        self.assertTrue(any("darker than sRGB 30" in w for w in bad["warnings"]))
        self.assertTrue(any("fractional metallic" in w for w in bad["warnings"]))
        self.assertTrue(any("uniform" in w for w in bad["warnings"]))

    def test_weld_boundary_seams_prevents_lod_cracks(self):
        _reset_scene()
        obj = _make_uv_cube("SplitCube", size=1.0)
        # Split every face along edges to simulate a glTF import with split UV seams
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.mesh.edge_split(type="EDGE")
        bpy.ops.object.mode_set(mode="OBJECT")
        self.assertEqual(len(obj.data.vertices), 24)

        welded = prop_kit._weld_boundary_seams(obj)
        self.assertEqual(welded, 16)
        self.assertEqual(len(obj.data.vertices), 8)
        self.assertGreater(len(obj.data.uv_layers), 0)

        # Verify 0 open boundary edges remain after welding
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        open_edges = sum(1 for e in bm.edges if len(e.link_faces) == 1)
        bm.free()
        self.assertEqual(open_edges, 0)

    def test_glb_summary_reads_exported_glb(self):
        _reset_scene()
        obj = _make_uv_cube("ExportBox", size=0.8)
        img = bpy.data.images.new("Tex", width=16, height=16, alpha=False)
        img.generated_color = (0.5, 0.4, 0.3, 1.0)
        img.pack()
        mat = bpy.data.materials.new("BoxMat")
        nt = mat.node_tree
        bsdf = nt.nodes["Principled BSDF"]
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = img
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
        obj.data.materials.append(mat)

        with tempfile.TemporaryDirectory() as tmp:
            path = os.path.join(tmp, "box.glb")
            bpy.ops.object.select_all(action="DESELECT")
            obj.select_set(True)
            bpy.context.view_layer.objects.active = obj
            bpy.ops.export_scene.gltf(
                filepath=path,
                export_format="GLB",
                use_selection=True,
                export_yup=True,
                export_image_format="WEBP",
            )
            info = prop_kit.glb_summary(path)
            self.assertEqual(info["meshes"], 1)
            self.assertEqual(info["triangles"], 12)
            self.assertEqual(info["materials"], 1)
            self.assertEqual(info["images"], ["image/webp"])
            self.assertIn("EXT_texture_webp", info["extensions_used"])


if __name__ == "__main__":
    suite = unittest.defaultTestLoader.loadTestsFromTestCase(PropKitTest)
    result = unittest.TextTestRunner(verbosity=2).run(suite)
    if not result.wasSuccessful():
        sys.exit(1)
