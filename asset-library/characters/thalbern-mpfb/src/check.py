"""Measure the same triangles in both LOD0 models, including animated correctives."""

import json
import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path("../thalbern-skintokens/src").resolve()))
from contacts import crossings
from play import geometry, select

# Peak elevations, then the hand stretch peaks from assets:arms, grip and release.
tests = [
    ("Dodge", 8, "LeftArm"),
    ("Fall", 73, "RightArm"),
    ("Shoot", 26, "LeftHand"),
    ("Shoot", 28, "RightHand"),
    ("Shoot", 42, "LeftHand"),
    ("Shoot", 42, "RightHand"),
    ("Shoot", 48, "RightHand"),
]


def measure(x, triangles):
    a, b, c = x[triangles].transpose(1, 0, 2)
    edges = np.stack([np.linalg.norm(d, axis=1) for d in (b - a, c - b, a - c)], axis=1)
    return edges, np.linalg.norm(np.cross(b - a, c - a), axis=1)


report = {}
for variant in ("base", "mpfb"):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = 30
    bpy.ops.import_scene.gltf(
        filepath=str(Path(f"work/{variant}-edit.glb").resolve()),
        merge_vertices=False,
        import_pack_images=False,
    )
    arm = next(o for o in scene.objects if o.type == "ARMATURE")
    mesh = max((o for o in scene.objects if o.type == "MESH"), key=lambda o: len(o.data.vertices))
    xyz = geometry(mesh, True)
    tris = np.empty((len(mesh.data.loop_triangles), 3), "i")
    mesh.data.loop_triangles.foreach_get("vertices", tris.ravel())
    if variant == "base":
        bind, indices = xyz, tris
        rest, first, inv = np.unique(bind, axis=0, return_index=True, return_inverse=True)
        tri = inv.reshape(-1)[indices]
        unit = np.ptp(rest[:, 2]) / 1.82
        lengths, areas = measure(rest, tri)
    else:
        np.testing.assert_array_equal(indices, tris)
        np.testing.assert_allclose(xyz, bind, atol=1e-6)

    def joint(name):
        return np.array(arm.matrix_world @ arm.data.bones[name].head_local)

    for clip, frame, bone in tests:
        select(arm, clip)
        scene.frame_set(frame + 1)
        pos = geometry(mesh)[first]
        offset = (rest - joint(bone)) / unit
        if bone.endswith("Hand"):
            axis = joint(bone + "Middle1") - joint(bone)
            reach = offset @ (axis / np.linalg.norm(axis))
            region = (reach > 0.008) & (np.linalg.norm(offset, axis=1) < 0.225)
        else:
            region = np.linalg.norm(offset, axis=1) < 0.14
        patch = np.flatnonzero(region[tri].all(1) & (areas > 1e-10))
        edges, surface = measure(pos, tri[patch])
        pairs = crossings(pos, tri, patch) - crossings(rest, tri, patch)
        key = f"{clip} {frame / 30:.2f} {bone}"
        stats = report.setdefault(key, {})
        stats[variant] = {
            "triangles": len(patch),
            "stretch99": round(float(np.quantile((edges / lengths[patch]).max(1), 0.99)), 3),
            "shrinkPercent": round(
                float(np.maximum(0, areas[patch] - surface).sum() / areas[patch].sum()) * 100, 2
            ),
            "newPairs": len(pairs),
        }
        print(key, stats, flush=True)

Path("work/check.json").write_text(json.dumps(report, indent=2) + "\n")
