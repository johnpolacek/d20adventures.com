"""Compare nonadjacent triangle contacts, including contacts with the rest of the figure."""

import json
import sys
from pathlib import Path

import numpy as np

radii = {"shoulder": 0.14, "elbow": 0.115, "hip": 0.155, "knee": 0.135}


def patch(m, p):
    pts = m["rest"]
    tris = m["tri"]
    size = radii[p["site"]] * np.ptp(pts[:, 2]) / 1.82
    d = np.linalg.norm(pts - m[p["bone"]], axis=1)
    valid = d[tris].max(axis=1) < size
    q = pts[tris]
    valid &= np.linalg.norm(np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]), axis=1) > 1e-10
    return np.flatnonzero(valid), d < size


def crossings(x, t, region):
    from mathutils.bvhtree import BVHTree

    # Retain all triangles that could intersect the current patch, even
    # if they came from a distant part of the body.
    window = x[t[region]]
    low, high = window.min((0, 1)), window.max((0, 1))
    corners = x[t]
    ix = np.flatnonzero(((corners.min(1) <= high) & (corners.max(1) >= low)).all(1))

    def bvh(ids):
        uv, inv = np.unique(t[ids], return_inverse=True)
        return BVHTree.FromPolygons(x[uv].tolist(), inv.reshape(-1, 3).tolist(), all_triangles=True)

    pairs = np.asarray(bvh(region).overlap(bvh(ix)), int).reshape(-1, 2)
    a, b = region[pairs[:, 0]], ix[pairs[:, 1]]
    keep = (t[a, :, None] != t[b, None, :]).all(axis=(1, 2))
    return {tuple(sorted(ab)) for ab in zip(a[keep], b[keep])}


if __name__ == "__main__":
    kind, *keys = sys.argv[sys.argv.index("--") + 1 :]
    root = Path("work") / kind
    plan = json.loads((root / "plan.json").read_text())
    results = {}
    m = dict(np.load(root / "mesh.npz"))
    for i, p in enumerate(plan["poses"]):
        region, _ = patch(m, p)
        ref = crossings(m["rest"], m["tri"], region)
        counts = {}
        for key in keys:
            x = np.load(root / (key + ".npy"), mmap_mode="r")[i]
            collisions = crossings(x, m["tri"], region) - ref
            affected = np.intersect1d(region, np.array(list(collisions), int).ravel())
            counts[key] = {"newPairs": len(collisions), "touched": len(affected)}
        print(p["bone"], len(region), [v["newPairs"] for v in counts.values()], flush=True)
        results[p["bone"]] = counts
    (root / "contacts.json").write_text(json.dumps(results, indent=2) + "\n")
