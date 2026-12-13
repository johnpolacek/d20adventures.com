"""Evaluate identical GLB animation strips and skin modifiers in Blender 5.3."""

import json
import sys
from math import degrees, floor
from pathlib import Path

import bpy
import numpy as np

sites = ["shoulder", "elbow", "hip", "knee"]
segments = ["Arm", "ForeArm", "Hand", "UpLeg", "Leg", "Foot"]
sides = ["Left", "Right"]


def joints(arm, rest=False):
    def locate(name):
        p = arm.data.bones[name].head_local if rest else arm.pose.bones[name].head
        return arm.matrix_world @ p

    return {s + b: locate(s + b) for s in sides for b in segments} | {
        b: locate(b) for b in ["Hips", "Spine2", "Neck", "Head"]
    }


def bends(p):
    for s in sides:
        a, e, h, t, k, f = [p[s + b] for b in segments]
        spine = p["Hips"] - p["Spine2"]
        for kind, bone, v, w in zip(
            sites,
            ("Arm", "ForeArm", "UpLeg", "Leg"),
            (spine, e - a, spine, k - t),
            (e - a, h - e, k - t, f - k),
        ):
            yield s + bone, kind, degrees(v.angle(w))


def select(arm, clip):
    for obj in [arm, *bpy.data.shape_keys]:
        data = obj.animation_data
        if not data:
            continue
        data.action = None
        data.use_nla = True
        if obj != arm:
            for key in list(obj.key_blocks)[1:]:
                key.value = 0
        for track in data.nla_tracks:
            track.mute = track.name != clip


def scan(arm, mesh):
    scene = bpy.context.scene
    best = {}
    spans = {}
    mesh.hide_viewport = True
    for track in arm.animation_data.nla_tracks:
        clip = track.name
        select(arm, clip)
        strip = track.strips[0]
        assert abs(strip.frame_start - 1) < 0.001
        spans[clip] = floor(strip.frame_end + 0.0001)
        for frame in range(1, spans[clip] + 1):
            scene.frame_set(frame)
            for name, kind, angle in bends(joints(arm)):
                if angle > best.get(name, {}).get("angle", -1):
                    best[name] = {
                        "bone": name,
                        "site": kind,
                        "clip": clip,
                        "frame": frame,
                        "angle": round(angle, 4),
                    }
    mesh.hide_viewport = False
    print("Scanned", sum(spans.values()), spans, flush=True)
    for v in best.values():
        print(v, flush=True)
    assert len(best) == 8
    return {"frames": spans, "poses": list(best.values())}


def geometry(obj, rest=False):
    o = obj if rest else obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
    p = np.empty((len(o.data.vertices), 3), "f")
    o.data.vertices.foreach_get("co", p.ravel())
    m = np.array(o.matrix_world, dtype="f")
    return p @ m[:3, :3].T + m[:3, 3]


def evaluate(folder, key, path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = 30
    print("Loading", path, flush=True)
    bpy.ops.import_scene.gltf(
        filepath=str(Path(path).resolve()), import_pack_images=False, merge_vertices=False
    )
    arm = next(o for o in scene.objects if o.type == "ARMATURE")
    mesh = max([o for o in scene.objects if o.type == "MESH"], key=lambda o: len(o.data.vertices))
    print(
        arm.name, len(arm.data.bones), len(arm.animation_data.nla_tracks), len(mesh.data.vertices), flush=True
    )
    assert len(arm.data.bones) in (52, 59)
    assert any(m.type == "ARMATURE" and m.object == arm for m in mesh.modifiers)
    plan = folder / "plan.json"
    if key == "base":
        details = scan(arm, mesh)
        plan.write_text(json.dumps(details, indent=2) + "\n")
    else:
        details = json.loads(plan.read_text())
    rest = geometry(mesh, True)
    tris = np.empty((len(mesh.data.loop_triangles), 3), "i")
    mesh.data.loop_triangles.foreach_get("vertices", tris.ravel())
    # Weld coincident UV and normal splits for geometry tests only.
    pos, first, inv = np.unique(rest, axis=0, return_index=True, return_inverse=True)
    # Blender applies the inverse bind conversion on import. Tiny roundoff
    # differences can change lexicographic order. Sort by first vertex ID.
    order = np.argsort(first)
    pos, first = pos[order], first[order]
    inv = np.argsort(order)[inv.reshape(-1)]
    triangles = inv[tris].astype("i")
    bind = joints(arm, True)
    print("Geometry", len(pos), len(tris), pos.min(0), pos.max(0), bind["LeftArm"], flush=True)
    if key == "base":
        np.savez(folder / "mesh.npz", tri=triangles, rest=pos, **{k: np.array(v) for k, v in bind.items()})
    else:
        with np.load(folder / "mesh.npz") as m:
            np.testing.assert_allclose(m["rest"], pos, rtol=0, atol=2e-6)
            np.testing.assert_array_equal(m["tri"], triangles)
            for bone in bind:
                assert np.allclose(m[bone], bind[bone], atol=1e-6)
    deformed = []
    transforms = []
    checks = []
    max_split = 0.0
    for pose in details["poses"]:
        select(arm, pose["clip"])
        scene.frame_set(pose["frame"])
        p = joints(arm)
        angle = next(a for n, _, a in bends(p) if n == pose["bone"])
        assert abs(pose["angle"] - angle) < 0.002
        verts = geometry(mesh)
        max_split = max(max_split, float(np.abs(verts - verts[first][inv.reshape(-1)]).max()))
        deformed.append(verts[first])
        transforms.append(np.array([b.matrix for b in arm.pose.bones]))
        checks.append({n: list(v) for n, v in p.items()})
    print("Peak discrepancy at coincident points", max_split, flush=True)
    if key == "base":
        (folder / "joints.json").write_text(json.dumps(checks))
        np.save(folder / "poses.npy", transforms)
    else:
        np.testing.assert_allclose(np.load(folder / "poses.npy"), transforms, rtol=0, atol=1e-6)
    np.save(folder / (key + ".npy"), np.array(deformed))
    print("Evaluated", key, flush=True)


if __name__ == "__main__":
    kind, *tags = sys.argv[sys.argv.index("--") + 1 :]
    dest = Path("work") / kind
    dest.mkdir(exist_ok=True)
    for tag in tags:
        if kind == "source":
            path = "work/base/Thalbern.glb" if tag == "base" else "work/runs/seed" + tag + ".glb"
        else:
            path = "work/" + tag + "-edit.glb"
        evaluate(dest, tag, path)
