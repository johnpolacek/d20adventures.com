"""Choose a local shoulder edit by measuring the actual rig in its own clips."""

import json
import sys
from pathlib import Path

import numpy as np

SEEDS = (17, 41, 83)
COLUMNS = ["Spine1", "Spine2", "LeftShoulder", "LeftArm", "RightShoulder", "RightArm"]


def skeleton(names, parents):
    # Traverse from the hips in joint order. The pilot's twist and prop helpers
    # are for playback only. SkinTokens sees the original skeleton.
    order, parent = [], []

    def visit(i, up):
        if i in order:
            raise ValueError("Joint cycle")
        parent.append(up)
        here = len(order)
        order.append(i)
        for child, p in enumerate(parents):
            if p == i and not names[child].endswith(("Half", "Roll")):
                visit(child, here)

    visit(names.index("Hips"), -1)
    if len(order) > 128:
        raise ValueError("Unsupported skeleton size")
    return order, parent, [order.index(names.index(n)) for n in COLUMNS]


def patches(names, centres, points, indices, weights, protected):
    """Restrict both by distance and by the original owners of each point."""
    for s, side in enumerate(("Left", "Right")):
        owners = [names.index(n) for n in ("Spine1", "Spine2", side + "Shoulder", side + "Arm")]
        if side + "ArmHalf" in names:
            owners.append(names.index(side + "ArmHalf"))
        arm = centres[owners[3]]
        length = np.linalg.norm(centres[names.index(side + "ForeArm")] - arm)
        if length < 1e-7:
            raise ValueError("Zero length upper arm")
        radius = np.linalg.norm(points - arm, axis=1) / length
        own = ((weights == 0) | np.isin(indices, owners)).all(1)
        has_arm = ((weights > 0) & np.isin(indices, owners[2:])).any(1)
        ids = np.flatnonzero(own & has_arm & ~protected & (radius < 0.56))
        if not len(ids):
            raise ValueError("No editable shoulder on " + side)
        t = np.clip((0.56 - radius[ids]) / 0.31, 0, 1)
        blend = t * t * (3 - 2 * t)
        yield ids, owners, blend, [0, 1, 2 + s * 2, 3 + s * 2]


def proposal(indices, weights, patches, prediction, strength):
    j, w = indices.copy(), weights.copy()
    start = 0
    for ids, owners, blend, columns in patches:
        scores = prediction[start : start + len(ids), columns]
        start += len(ids)
        old = ((indices[ids, :, None] == owners) * weights[ids, :, None]).sum(1)
        total = scores.sum(1, keepdims=True)
        target = scores / np.maximum(total, 1e-8)
        # Preserve the authored twist distribution between the arm and its helper.
        if len(owners) == 5:
            half = old[:, 4] / np.maximum(old[:, 3] + old[:, 4], 1e-8)
            target = np.column_stack((target, target[:, 3] * half))
            target[:, 3] *= 1 - half
        updated = old + strength * blend[:, None] * (target - old)
        top = np.argsort(-updated, axis=1)[:, :4]
        values = np.take_along_axis(updated, top, axis=1)
        values /= np.maximum(values.sum(1, keepdims=True), 1e-8)
        # Leave low-confidence predictions and unchanged vertices byte-for-byte intact.
        use = (total[:, 0] >= 0.4) & (np.abs(updated - old).max(1) > 0.0001)
        j[ids[use]] = np.asarray(owners)[top[use]]
        w[ids[use]] = values[use]
    return j, w


def measure(points, triangles, ids, matrices):
    # Include fixed neighbours so a discontinuity at the edge of the edit counts.
    tri = triangles[np.isin(triangles, ids).any(1)]
    if not len(tri):
        raise ValueError("Missing shoulder faces")
    used, local = np.unique(tri, return_inverse=True)
    local = local.reshape(-1, 3)
    homogeneous = np.column_stack((points[used], np.ones(len(used), dtype="f")))

    def shape(p):
        a, b, c = (p[:, i] for i in local.T)

        def length(v):
            return np.linalg.norm(v, axis=-1)

        return np.stack([length(b - a), length(c - b), length(a - c)], axis=-1), length(
            np.cross(b - a, c - a)
        )

    edges, area = shape(points[used][None])
    valid = area[0] > area.max() * 1e-7
    if not valid.any():
        raise ValueError("Degenerate shoulder")
    local = local[valid]
    edges, area = edges[:, valid], area[:, valid]

    def score(j, w):
        rows = []
        weighted = w[used, :, None] * homogeneous[:, None, :]
        for start in range(0, len(matrices), 6):
            m = matrices[start : start + 6, :, :3, :]
            deformed = np.einsum("fvjik,vjk->fvi", m[:, j[used]], weighted)
            e, a = shape(deformed)
            # Symmetric log strain penalizes stretch and collapse equally.
            strain = np.abs(np.log(np.maximum(e / edges, 1e-6))).reshape(len(m), -1)
            loss = np.maximum(0, 1 - a / area)
            rows.append(
                np.column_stack(
                    (strain.mean(1), np.quantile(strain, 0.99, axis=1), loss.mean(1), strain.max(1))
                )
            )
        return np.vstack(rows)

    return score


def metrics(rows):
    return dict(zip(("meanStrain", "p99Strain", "areaLoss", "worstStrain"), np.mean(rows, axis=0).tolist()))


def cost(rows):
    return float(np.mean(rows[:, 0] + 0.25 * rows[:, 1] + 0.5 * rows[:, 2]))


def safe(base, candidate):
    # No single sampled frame or side can hide a new pinch in a good average.
    return bool(
        np.isfinite(candidate).all()
        and (candidate <= base * [1.12, 1.12, 1.15, 1.08] + [0.005, 0.025, 0.01, 0.10]).all()
    )


def choose(folder, predict):
    data = json.loads((folder / "rig.json").read_text())
    names = data["names"]
    order, parents, columns = skeleton(names, data["parents"])
    bind = np.asarray(data["bind"], dtype="f").reshape(-1, 4, 4).transpose(0, 2, 1)
    centres = np.linalg.inv(bind)[:, :3, 3]
    verts = np.fromfile(folder / "vertices.f32", "<f4").reshape(-1, 12)
    points, indices, weights = verts[:, :3], verts[:, 3:7].astype(int), verts[:, 7:11]
    tri = np.fromfile(folder / "triangles.u32", "<u4").reshape(-1, 3)
    poses = np.fromfile(folder / "poses.f32", "<f4").reshape(-1, len(names), 4, 4).transpose(0, 1, 3, 2)
    regions = list(patches(names, centres, points, indices, weights, verts[:, 11] != 0))
    ids = np.concatenate([region[0] for region in regions])
    checks = [measure(points, tri, r[0], poses) for r in regions]

    def evaluate(j, w):
        return np.vstack([check(j, w) for check in checks])

    base = evaluate(indices, weights)
    if not np.isfinite(base).all():
        raise ValueError("Invalid deformation in source rig")
    report = {
        "frames": len(poses),
        "original": {**metrics(base), "cost": cost(base)},
        "candidates": [],
        "seed": None,
    }
    best = cost(base) * 0.99
    patch = np.empty((0, 9), dtype="f")
    for seed in SEEDS:
        scores = predict(points, tri, centres[order], parents, columns, points[ids], seed)
        # A lighter blend can keep a useful reduction in stretch while
        # avoiding a new pinch at the most extreme part of an animation.
        attempts = []
        for strength in (0.7, 0.4, 0.2):
            j, w = proposal(indices, weights, regions, scores, strength)
            result = evaluate(j, w)
            ok = safe(base, result)
            attempts.append(dict(strength=strength, safe=ok, cost=cost(result), **metrics(result)))
            if ok and cost(result) < best:
                best = cost(result)
                report.update(seed=seed, strength=strength)
                changed = np.flatnonzero((indices != j).any(1) | (weights != w).any(1))
                patch = np.column_stack((changed, j[changed], w[changed]))
        report["candidates"].append({"seed": seed, "blends": attempts})
    patch.astype("<f4").tofile(folder / "patch.f32")
    (folder / "result.json").write_text(json.dumps(report, allow_nan=False))


if __name__ == "__main__":
    import model

    model.check_model()
    choose(Path(sys.argv[1]), model.predict)
