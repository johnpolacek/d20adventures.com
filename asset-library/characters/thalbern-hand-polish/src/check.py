"""Measure hand deformation on thalbern-scabbard vs thalbern-hand-polish across Shoot and Bow Idle in Blender."""

import json
import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path("../thalbern-skintokens/src").resolve()))
from contacts import crossings
from play import geometry, select

tests = [(clip, frame, side + "Hand")
         for clip, frame in [("Shoot", n) for n in (26, 28, 42, 46, 47, 48)] + [("Bow Idle", 0)]
         for side in ("Left", "Right")]


def measure(x, triangles):
    a, b, c = x[triangles].transpose(1, 0, 2)
    edges = np.stack([np.linalg.norm(d, axis=1) for d in (b - a, c - b, a - c)], axis=1)
    return edges, np.linalg.norm(np.cross(b - a, c - a), axis=1)


report = {}
for lod, variant in [(i, v) for i in range(3) for v in ("scabbard", "hands")]:
    folder = Path("../thalbern-scabbard" if variant == "scabbard" else ".")
    glb_path = (folder / f"lod{lod}.glb").resolve()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = 30
    bpy.ops.import_scene.gltf(
        filepath=str(glb_path),
        merge_vertices=False,
        import_pack_images=False,
    )
    arm = next(o for o in scene.objects if o.type == "ARMATURE")
    meshes = [o for o in scene.objects if o.type == "MESH"]

    def combined(rest=False):
        return np.vstack([geometry(m, rest) for m in meshes])

    bind = combined(True)
    offset = 0
    faces = []
    for m in meshes:
        tris = np.empty((len(m.data.loop_triangles), 3), "i")
        m.data.loop_triangles.foreach_get("vertices", tris.ravel())
        faces.append(tris + offset)
        offset += len(m.data.vertices)
    indices = np.vstack(faces)
    rest, first, inv = np.unique(bind, axis=0, return_index=True, return_inverse=True)
    tri = inv.reshape(-1)[indices]
    unit = np.ptp(rest[:, 2]) / 1.82
    lengths, areas = measure(rest, tri)

    def joint(name):
        return np.array(arm.matrix_world @ arm.data.bones[name].head_local)

    for clip, frame, bone in tests:
        select(arm, clip)
        scene.frame_set(frame + 1)
        posed_all = combined()
        assert any(key.key_blocks.get("Curl.L") and key.key_blocks["Curl.L"].value > 0.99
                   for key in bpy.data.shape_keys)
        pos = posed_all[first]
        offset = (rest - joint(bone)) / unit
        axis = joint(bone + "Middle1") - joint(bone)
        reach = offset @ (axis / np.linalg.norm(axis))
        # Match thalbern-mpfb's hand measurement box (reach > 0.018m past wrist cuff, within 0.225m).
        region = (reach > 0.018) & (np.linalg.norm(offset, axis=1) < 0.225)
        patch = np.flatnonzero(region[tri].all(1) & (areas > 1e-10))
        edges, surface = measure(pos, tri[patch])
        pairs = crossings(pos, tri, patch) - crossings(rest, tri, patch)
        key = f"lod{lod} {clip} {frame / 30:.2f} {bone}"
        stats = report.setdefault(key, {})
        stats[variant] = {
            "triangles": int(len(patch)),
            "stretch99": round(float(np.quantile((edges / lengths[patch]).max(1), 0.99)), 3),
            "shrinkPercent": round(
                float(np.maximum(0, areas[patch] - surface).sum() / areas[patch].sum()) * 100, 2
            ),
            "newPairs": int(len(pairs)),
        }
        if variant == "hands":
            assert stats["scabbard"]["triangles"] == len(patch)
            assert stats["hands"]["newPairs"] <= stats["scabbard"]["newPairs"], key
            assert stats["hands"]["stretch99"] <= stats["scabbard"]["stretch99"] + 0.001, key
        print(key, variant, stats[variant], flush=True)

Path("work/check.json").write_text(json.dumps(report, indent=2) + "\n")
