"""Headless Blender 5.x helpers for garment weight transfer, posed penetration QA, rest-pose baking with shape keys, and face morph audits.

Adapted from scenario-labs/skills (skills/dcc/blender/scenario-blender-rigging/scripts/bx_rig.py, MIT).
Robust garment weight inpainting follows Abdrashitov et al., "Robust Skin Weights Transfer via Weight Inpainting" (SIGGRAPH Asia 2023).
"""

import math

import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

ARKIT_52 = (
    "browDownLeft", "browDownRight", "browInnerUp", "browOuterUpLeft", "browOuterUpRight",
    "cheekPuff", "cheekSquintLeft", "cheekSquintRight",
    "eyeBlinkLeft", "eyeBlinkRight", "eyeLookDownLeft", "eyeLookDownRight", "eyeLookInLeft",
    "eyeLookInRight", "eyeLookOutLeft", "eyeLookOutRight", "eyeLookUpLeft", "eyeLookUpRight",
    "eyeSquintLeft", "eyeSquintRight", "eyeWideLeft", "eyeWideRight",
    "jawForward", "jawLeft", "jawOpen", "jawRight",
    "mouthClose", "mouthDimpleLeft", "mouthDimpleRight", "mouthFrownLeft", "mouthFrownRight",
    "mouthFunnel", "mouthLeft", "mouthLowerDownLeft", "mouthLowerDownRight", "mouthPressLeft",
    "mouthPressRight", "mouthPucker", "mouthRight", "mouthRollLower", "mouthRollUpper",
    "mouthShrugLower", "mouthShrugUpper", "mouthSmileLeft", "mouthSmileRight",
    "mouthStretchLeft", "mouthStretchRight", "mouthUpperUpLeft", "mouthUpperUpRight",
    "noseSneerLeft", "noseSneerRight", "tongueOut",
)

VISEMES_15 = ("sil", "PP", "FF", "TH", "DD", "kk", "CH", "SS", "nn", "RR", "aa", "E", "I", "O", "U")
SHAPE_SETS = {"arkit": ARKIT_52, "visemes": VISEMES_15}


def _activate(obj, mode="OBJECT"):
    if bpy.context.mode != "OBJECT":
        bpy.ops.object.mode_set(mode="OBJECT")
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    if mode != "OBJECT":
        bpy.ops.object.mode_set(mode=mode)


def _evaluate():
    bpy.context.view_layer.update()
    return bpy.context.evaluated_depsgraph_get()


def world_coords(obj, evaluated=True, no_subdiv=False):
    """Return (N, 3) world-space vertex positions (hiding Subdivision/Multires when no_subdiv=True)."""
    if not evaluated and not no_subdiv:
        me = obj.data
        co = np.empty(len(me.vertices) * 3, dtype=np.float64)
        me.vertices.foreach_get("co", co)
        mw = np.array(obj.matrix_world, dtype=np.float64)
        return co.reshape(-1, 3) @ mw[:3, :3].T + mw[:3, 3]
    hidden = [m for m in obj.modifiers if no_subdiv and m.type in ("SUBSURF", "MULTIRES") and m.show_viewport]
    for m in hidden:
        m.show_viewport = False
    try:
        eo = obj.evaluated_get(_evaluate())
        me = eo.to_mesh()
        co = np.empty(len(me.vertices) * 3, dtype=np.float64)
        me.vertices.foreach_get("co", co)
        mw = np.array(eo.matrix_world, dtype=np.float64)
        eo.to_mesh_clear()
        return co.reshape(-1, 3) @ mw[:3, :3].T + mw[:3, 3]
    finally:
        for m in hidden:
            m.show_viewport = True


def _triangles(obj):
    me = obj.data
    me.calc_loop_triangles()
    T = np.empty(len(me.loop_triangles) * 3, dtype=np.int64)
    me.loop_triangles.foreach_get("vertices", T)
    return T.reshape(-1, 3)


def _edges(obj):
    me = obj.data
    ed = np.empty(len(me.edges) * 2, dtype=np.int64)
    me.edges.foreach_get("vertices", ed)
    return ed.reshape(-1, 2)


def _surface(obj):
    """Evaluated world positions and (T, 3) triangles with Subdivision hidden."""
    hidden = [m for m in obj.modifiers if m.type in ("SUBSURF", "MULTIRES") and m.show_viewport]
    for m in hidden:
        m.show_viewport = False
    try:
        eo = obj.evaluated_get(_evaluate())
        me = eo.to_mesh()
        co = np.empty(len(me.vertices) * 3, dtype=np.float64)
        me.vertices.foreach_get("co", co)
        me.calc_loop_triangles()
        T = np.empty(len(me.loop_triangles) * 3, dtype=np.int64)
        me.loop_triangles.foreach_get("vertices", T)
        mw = np.array(eo.matrix_world, dtype=np.float64)
        eo.to_mesh_clear()
    finally:
        for m in hidden:
            m.show_viewport = True
    return co.reshape(-1, 3) @ mw[:3, :3].T + mw[:3, 3], T.reshape(-1, 3)


def weight_matrix(obj, groups=None):
    """Return (n_verts, n_groups) float64 vertex weight matrix and group names."""
    names = list(groups) if groups is not None else [g.name for g in obj.vertex_groups]
    idx = {obj.vertex_groups[n].index: j for j, n in enumerate(names) if n in obj.vertex_groups}
    W = np.zeros((len(obj.data.vertices), len(names)), dtype=np.float64)
    for v in obj.data.vertices:
        for g in v.groups:
            j = idx.get(g.group)
            if j is not None:
                W[v.index, j] = g.weight
    return W, names


def write_weights(obj, W, names, eps=1e-6, max_influences=None):
    """Replace vertex-group weights on obj from W (optionally capping to top max_influences per vertex and normalizing)."""
    W = np.array(W, dtype=np.float64, copy=True)
    if max_influences is not None and W.shape[1] > max_influences:
        keep = np.argpartition(W, -max_influences, axis=1)[:, -max_influences:]
        mask = np.zeros_like(W, dtype=bool)
        mask[np.arange(len(W))[:, None], keep] = True
        W = np.where(mask, W, 0.0)
    W[W < eps] = 0.0
    s = W.sum(axis=1, keepdims=True)
    W = np.where(s > 1e-9, W / np.maximum(s, 1e-9), W)

    all_verts = list(range(len(obj.data.vertices)))
    for j, name in enumerate(names):
        vg = obj.vertex_groups.get(name) or obj.vertex_groups.new(name=name)
        if all_verts:
            vg.remove(all_verts)
        nz = np.nonzero(W[:, j] >= eps)[0]
        for i in nz.tolist():
            vg.add([i], float(W[i, j]), "REPLACE")


def _seed_from(ok, edges, P):
    """For each vertex, find the nearest matched vertex over mesh edges (or KDTree for detached parts)."""
    src = np.where(ok, np.arange(len(ok)), -1)
    if len(edges):
        a = np.r_[edges[:, 0], edges[:, 1]]
        b = np.r_[edges[:, 1], edges[:, 0]]
        while True:
            m = (src[a] >= 0) & (src[b] < 0)
            if not m.any():
                break
            src[b[m]] = src[a[m]]
    lost = np.nonzero(src < 0)[0]
    if len(lost):
        idx = np.nonzero(ok)[0]
        kd = KDTree(len(idx))
        for j, i in enumerate(idx):
            kd.insert(Vector(P[i]), j)
        kd.balance()
        for i in lost:
            src[i] = idx[kd.find(Vector(P[i]))[1]]
    return src


def _diffuse(F, edges, iterations, step, fixed=None, tol=None):
    """Laplacian diffusion of vertex weights over mesh edges, holding fixed rows constant."""
    n = len(F)
    if not len(edges) or iterations <= 0:
        return F
    a = np.r_[edges[:, 0], edges[:, 1]]
    b = np.r_[edges[:, 1], edges[:, 0]]
    order = np.argsort(a, kind="stable")
    a, b = a[order], b[order]
    deg = np.bincount(a, minlength=n)
    has = np.nonzero(deg)[0]
    if not len(has):
        return F
    starts = np.searchsorted(a, has)
    move = np.zeros(n, dtype=bool)
    move[has] = True
    if fixed is not None:
        move &= ~fixed
    for _ in range(iterations):
        avg = np.add.reduceat(F[b], starts, axis=0) / deg[has, None]
        new = F.copy()
        new[has] = (1.0 - step) * F[has] + step * avg
        new = np.where(move[:, None], new, F)
        done = tol is not None and float(np.abs(new - F).max(initial=0.0)) < tol
        F = new
        if done:
            break
    return F


def robust_weights(src, dst, max_dist=None, max_angle=35.0, inpaint=5000, smooth=10):
    """Transfer weights from body mesh src to garment/armor mesh dst via distance+normal gates and Laplacian inpainting.

    Vertices within max_dist (default 5% of dst bbox diagonal) whose normals align within max_angle
    (either facing, so inner cloth walls match) copy barycentric skin weights from src. All other vertices
    (hanging skirts, cloaks, coat tails, detached trim) are inpainted over dst's edges, then lightly smoothed.
    Returns (W, names, matched_mask).
    """
    S = world_coords(src, evaluated=False)
    if len(world_coords(src, no_subdiv=True)) != len(S):
        raise ValueError(
            f"robust_weights: modifiers on {src.name} add vertices (live Mirror?); apply them first"
        )
    T = _triangles(src)
    tree = BVHTree.FromPolygons([tuple(v) for v in S], T.tolist())
    Ws, names = weight_matrix(src)
    used = np.nonzero(Ws.any(axis=0))[0]
    Ws, names = Ws[:, used], [names[j] for j in used]

    D = world_coords(dst, evaluated=False)
    nv = np.empty(len(dst.data.vertices) * 3, dtype=np.float64)
    dst.data.vertex_normals.foreach_get("vector", nv)
    N = nv.reshape(-1, 3) @ np.linalg.inv(np.array(dst.matrix_world, dtype=np.float64)[:3, :3])
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)

    if max_dist is None:
        max_dist = 0.05 * float(np.linalg.norm(np.ptp(D, axis=0)))
    cos_gate = math.cos(math.radians(max_angle))
    W = np.zeros((len(D), len(names)), dtype=np.float64)
    ok = np.zeros(len(D), dtype=bool)
    gap = math.inf

    for i, p in enumerate(D):
        loc, nrm, ti, dist = tree.find_nearest(Vector(p))
        if loc is None:
            continue
        gap = min(gap, dist)
        a, b, c = S[T[ti]]
        v0, v1, v2 = b - a, c - a, np.array(loc) - a
        d00, d01, d11, d20, d21 = v0 @ v0, v0 @ v1, v1 @ v1, v2 @ v0, v2 @ v1
        den = d00 * d11 - d01 * d01
        if abs(den) < 1e-18:
            bary = np.array([1.0, 0.0, 0.0])
        else:
            v = (d11 * d20 - d01 * d21) / den
            w = (d00 * d21 - d01 * d20) / den
            bary = np.clip([1.0 - v - w, v, w], 0.0, 1.0)
            bary /= bary.sum()
        W[i] = bary @ Ws[T[ti]]
        ok[i] = dist <= max_dist and abs(float(N[i] @ np.array(nrm))) >= cos_gate

    if not ok.any():
        raise ValueError(
            f"robust_weights: no vertex of {dst.name} within max_dist={max_dist:.4f} of {src.name} "
            f"with normals within {max_angle} deg (closest gap {gap:.4f})"
        )

    ed = _edges(dst)
    if (~ok).any():
        W = W[_seed_from(ok, ed, D)]
        W = _diffuse(W, ed, inpaint, 1.0, fixed=ok, tol=1e-6)
    W = _diffuse(W, ed, smooth, 0.1)
    s = W.sum(axis=1, keepdims=True)
    W = np.where(s > 1e-9, W / np.maximum(s, 1e-9), W)
    return W, names, ok


def transfer_weights_robust(src, dst, rig=None, max_dist=None, max_angle=35.0, max_influences=4):
    """Apply robust garment weight transfer from src to dst, capping to max_influences (default 4 for WebGL2)."""
    W, names, ok = robust_weights(src, dst, max_dist=max_dist, max_angle=max_angle)
    write_weights(dst, W, names, max_influences=max_influences)
    dst["d20_matched"] = int(ok.sum())
    dst["d20_inpainted"] = int((~ok).sum())
    if rig is not None:
        if not any(m.type == "ARMATURE" and m.object == rig for m in dst.modifiers):
            am = dst.modifiers.new("Armature", "ARMATURE")
            am.object = rig
        mw = dst.matrix_world.copy()
        dst.parent = rig
        dst.matrix_world = mw
    return {"matched": int(ok.sum()), "inpainted": int((~ok).sum()), "groups": len(names)}


def _reset_pose(rig):
    for pb in rig.pose.bones:
        pb.location = (0.0, 0.0, 0.0)
        pb.rotation_quaternion = (1.0, 0.0, 0.0, 0.0)
        pb.rotation_euler = (0.0, 0.0, 0.0)
        pb.scale = (1.0, 1.0, 1.0)
    _evaluate()


def _apply_pose_spec(rig, pose):
    """Apply a pose dict: {'name': str, 'bones': {name: (rx_deg, ry_deg, rz_deg)}} or {'name': str, 'apply': fn}."""
    _reset_pose(rig)
    if callable(pose.get("apply")):
        pose["apply"](rig)
        _evaluate()
        return
    missing = []
    for bname, degs in (pose.get("bones") or {}).items():
        pb = rig.pose.bones.get(bname)
        if pb is None:
            missing.append(bname)
            continue
        rads = tuple(math.radians(a) for a in degs)
        if pb.rotation_mode == "QUATERNION":
            pb.rotation_quaternion = Euler(rads, "XYZ").to_quaternion()
        else:
            pb.rotation_euler = Euler(rads, pb.rotation_mode)
    if missing:
        raise ValueError(f"garment_depth: pose {pose['name']} references missing bones on {rig.name}: {missing}")
    _evaluate()


def garment_depth(rig, body, garments, poses, limit=0.005):
    """Measure per-pose penetration depth of garment vertices inside body relative to rest pose.

    Overlap already present at rest is subtracted out so intentional contact does not false-positive.
    Returns {'limit', 'rest_inside': {name: count}, 'poses': {pose: {garment: {'max', 'over'}}}, 'fail': [(pose, garment)]}.
    """
    def _depth(surface, PG):
        PB, T = surface
        tree = BVHTree.FromPolygons([tuple(v) for v in PB], T.tolist())
        out = np.zeros(len(PG), dtype=np.float64)
        for i, p in enumerate(PG):
            loc, nrm, _ti, _d = tree.find_nearest(Vector(p))
            if loc is not None:
                out[i] = max(0.0, -float((np.array(p) - np.array(loc)) @ np.array(nrm)))
        return out

    _reset_pose(rig)
    rest_surf = _surface(body)
    rest = {g.name: _depth(rest_surf, world_coords(g, no_subdiv=True)) for g in garments}
    rep = {
        "limit": limit,
        "rest_inside": {k: int((v > 1e-6).sum()) for k, v in rest.items()},
        "poses": {},
        "fail": [],
    }
    try:
        for pose in poses:
            _apply_pose_spec(rig, pose)
            surf = _surface(body)
            row = {}
            for g in garments:
                delta = _depth(surf, world_coords(g, no_subdiv=True)) - rest[g.name]
                over = int((delta > limit).sum())
                row[g.name] = {"max": round(float(delta.max(initial=0.0)), 5), "over": over}
                if over:
                    rep["fail"].append((pose["name"], g.name))
            rep["poses"][pose["name"]] = row
    finally:
        _reset_pose(rig)
    return rep


def apply_pose_as_rest(rig, meshes):
    """Bake rig's current pose as rest pose while preserving every shape key and the full modifier stack.

    Blender 5.x's modifier_apply refuses meshes with shape keys; evaluating Basis and each key through the
    rig's Armature modifier alone preserves both shape keys and modifier order.
    """
    meshes = list(dict.fromkeys(meshes))
    owners = {}
    for obj in meshes:
        owners.setdefault(obj.data.as_pointer(), (obj.data.name, []))[1].append(obj.name)
    shared = {d: names for d, names in owners.values() if len(names) > 1}
    if shared:
        raise ValueError(f"apply_pose_as_rest: meshes share mesh data (make single-user first): {shared}")

    out = {}
    dg = _evaluate()
    for obj in meshes:
        vis = [(m, m.show_viewport) for m in obj.modifiers]
        for m in obj.modifiers:
            m.show_viewport = m.type == "ARMATURE" and m.object == rig
        keys = obj.data.shape_keys.key_blocks if obj.data.shape_keys else []
        only, active = obj.show_only_shape_key, obj.active_shape_key_index
        coords = []
        try:
            for i in range(max(len(keys), 1)):
                if keys:
                    obj.show_only_shape_key, obj.active_shape_key_index = True, i
                dg.update()
                ev = obj.evaluated_get(dg)
                me = ev.to_mesh()
                co = np.empty(len(me.vertices) * 3, dtype=np.float64)
                me.vertices.foreach_get("co", co)
                ev.to_mesh_clear()
                coords.append(co)
        finally:
            obj.show_only_shape_key, obj.active_shape_key_index = only, active
            for m, v in vis:
                m.show_viewport = v
        obj.data.vertices.foreach_set("co", coords[0])
        for kb, co in zip(keys, coords):
            kb.data.foreach_set("co", co)
        obj.data.update()
        out[obj.name] = len(keys)

    _activate(rig, "POSE")
    bpy.ops.pose.armature_apply(selected=False)
    _activate(rig, "OBJECT")
    return out


def split_shape_lr(obj, key_name, blend=None, left="shapekey_left", right="shapekey_right"):
    """Split a symmetric shape key into .L and .R copies using complementary vertex groups summing to 1 across X=0."""
    me = obj.data
    V = np.empty(len(me.vertices) * 3, dtype=np.float64)
    me.vertices.foreach_get("co", V)
    V = V.reshape(-1, 3)
    blend = blend or 0.02 * float(np.ptp(V[:, 0]))
    wl = np.clip(0.5 + V[:, 0] / max(2.0 * blend, 1e-9), 0.0, 1.0)
    all_verts = list(range(len(V)))
    for nm, w in ((left, wl), (right, 1.0 - wl)):
        g = obj.vertex_groups.get(nm) or obj.vertex_groups.new(name=nm)
        if all_verts:
            g.remove(all_verts)
        for val in np.unique(np.round(w, 4)):
            ids = np.nonzero(np.round(w, 4) == val)[0].tolist()
            if val > 0:
                g.add(ids, float(val), "REPLACE")
    src = me.shape_keys.key_blocks[key_name]
    co = np.empty(len(V) * 3, dtype=np.float64)
    src.data.foreach_get("co", co)
    base = key_name[:-2] if key_name.endswith((".L", ".R")) else key_name
    out = []
    for sfx, grp in ((".L", left), (".R", right)):
        kb = me.shape_keys.key_blocks.get(base + sfx) or obj.shape_key_add(name=base + sfx, from_mix=False)
        kb.data.foreach_set("co", co)
        kb.vertex_group = grp
        kb.slider_min, kb.slider_max = src.slider_min, src.slider_max
        kb.value = 0.0
        out.append(kb)
    src.mute = True
    me.update()
    return out


def _flip_side(name):
    for a, b in ((".L", ".R"), (".R", ".L"), ("Left", "Right"), ("Right", "Left"), ("_L", "_R"), ("_R", "_L")):
        if name.endswith(a):
            return name[: -len(a)] + b
    raise ValueError(f"cannot infer mirrored name for {name!r}; pass dst explicitly")


def mirror_shape_key(obj, src, dst=None, tol=None, exact=False):
    """Mirror a shape key's displacements across X onto dst (returns count of verts without an exact mirror partner)."""
    me = obj.data
    kbs = me.shape_keys.key_blocks
    dst = dst or _flip_side(src)
    n = len(me.vertices)
    base = np.empty(n * 3, dtype=np.float64)
    kbs[0].data.foreach_get("co", base)
    base = base.reshape(-1, 3)
    co = np.empty(n * 3, dtype=np.float64)
    kbs[src].data.foreach_get("co", co)
    off = co.reshape(-1, 3) - base
    tol = tol or 1e-4 * float(np.ptp(base[:, 2]) or 1.0)
    kd = KDTree(n)
    for i, c in enumerate(base):
        kd.insert(c, i)
    kd.balance()
    new = base.copy()
    missing = 0
    for i, c in enumerate(base):
        _, j, d = kd.find((-c[0], c[1], c[2]))
        if d > tol:
            missing += 1
            if exact:
                continue
        new[i] = base[i] + off[j] * np.array([-1.0, 1.0, 1.0])
    kb = kbs.get(dst) or obj.shape_key_add(name=dst, from_mix=False)
    kb.data.foreach_set("co", new.ravel())
    kb.slider_min, kb.slider_max = kbs[src].slider_min, kbs[src].slider_max
    kb.value = 0.0
    me.update()
    return missing


def shape_report(obj, kind="arkit", names=None, eps=None):
    """Audit face morph targets for missing keys, wrong case, zero-offset empty keys, and Left/Right X-side conflicts."""
    expected = tuple(names) if names is not None else SHAPE_SETS[kind]
    keys = obj.data.shape_keys
    kbs = {kb.name: kb for kb in keys.key_blocks[1:]} if keys else {}
    n = len(obj.data.vertices)
    base = np.empty(n * 3, dtype=np.float64)
    (keys.key_blocks[0].data if keys else obj.data.vertices).foreach_get("co", base)
    base = base.reshape(-1, 3)
    size = float(np.ptp(base, axis=0).max() or 1.0)
    eps = eps or 1e-4 * size
    lower = {k.lower(): k for k in kbs}
    missing, wrong_case, empty, side = [], {}, [], {}

    for name in expected:
        kb = kbs.get(name)
        if kb is None:
            if name.lower() in lower:
                wrong_case[lower[name.lower()]] = name
            else:
                missing.append(name)
            continue
        co = np.empty(n * 3, dtype=np.float64)
        kb.data.foreach_get("co", co)
        off = co.reshape(-1, 3) - base
        d = np.linalg.norm(off, axis=1)
        if d.max(initial=0.0) < eps:
            empty.append(name)
            continue
        w, x = d[d >= eps], base[d >= eps, 0]
        plus, minus = float(w[x > 1e-3 * size].sum()), float(w[x < -1e-3 * size].sum())
        if plus + minus and max(plus, minus) >= 0.8 * (plus + minus):
            sign = 1.0 if plus > minus else -1.0
        else:
            mx = float((off[d >= eps, 0] * w).sum() / w.sum())
            sign = float(np.sign(mx)) if abs(mx) >= 0.1 * float((w * w).sum() / w.sum()) else 0.0
        if sign:
            side[name] = sign

    lefts = [v for k, v in side.items() if k.endswith(("Left", ".L"))]
    left_is = (1.0 if sum(lefts) >= 0 else -1.0) if lefts else None
    conflicts = []
    for name in expected:
        if name in side and name.endswith(("Left", ".L")) and side[name] != left_is:
            conflicts.append(name)
        if name in side and name.endswith(("Right", ".R")) and side[name] == left_is:
            conflicts.append(name)

    return {
        "kind": "custom" if names is not None else kind,
        "expected": len(expected),
        "present": len(expected) - len(missing) - len(wrong_case),
        "missing": missing,
        "wrong_case": wrong_case,
        "empty": empty,
        "left_is": {1.0: "+X", -1.0: "-X"}.get(left_is),
        "side_conflicts": conflicts,
        "extra": sorted(k for k in kbs if k not in expected and k not in wrong_case),
    }
