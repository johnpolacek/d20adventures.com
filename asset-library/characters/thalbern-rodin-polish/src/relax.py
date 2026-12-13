"""Local Blender pass. Unpinch folds in the bind mesh from either side.
UV islands and coincident points stay locked together. Preserve the eye seat.
"""

from mathutils.bvhtree import BVHTree
import numpy as np


def unit(x):
    return x / np.maximum(1e-10, np.linalg.norm(x, axis=-1, keepdims=True))


def accum(idx, d, n):
    return np.array([np.bincount(idx, weights=val, minlength=n) for val in d.T]).T


def relax(level):
    path = f"work/sculpt{level}.f32"
    v = np.fromfile(path, "f").reshape(-1, 11)
    p, idx = np.unique(v[:, :3].astype(float), axis=0, return_inverse=True)
    idx = idx.ravel()
    parts = [np.fromfile(f"work/{m}{level}.u32", "I").reshape(-1, 3) for m in ["body", "face"]]
    packed = np.concatenate([parts[0], parts[1] + len(v)])
    links = np.tile(idx, 2)
    tris = links[packed]
    a, b, c = tris.T
    i, j = np.r_[a, b, c, b, c, a], np.r_[b, c, a, a, b, c]
    count = np.maximum(1, np.bincount(i, minlength=len(p)))

    def avg(q):
        return accum(i, q[j], len(p)) / count[:, None]

    def normals():
        fn = np.cross(p[b] - p[a], p[c] - p[a])
        ns = sum(accum(q, fn, len(links)) for q in packed.T)
        return unit(ns), unit(ns[: len(v)] + ns[len(v) :])

    x, y, z = p.T
    active = (y > 4) & (y < 1818) & ~((abs(x) < 54) & (abs(y - 1673) < 19) & (z > 69))
    initial = normals()[1]
    candidates = np.flatnonzero(active[links] & np.isin(np.arange(len(links)), packed))
    tri_list = tris.tolist()
    for cycle in range(16):
        n, _ = normals()
        probe = p[links[candidates]] + n[candidates] * 2.35
        tree = BVHTree.FromPolygons(p.tolist(), tri_list, all_triangles=True)
        hit = []
        for k, point in enumerate(probe.tolist()):
            q, N, f, d = tree.find_nearest(point, 2.5)
            if f is not None and sum((point[j] - q[j]) * N[j] for j in range(3)) < 0.12:
                hit.append((candidates[k], f))
        print("Close folds", level, cycle, len(hit), flush=True)
        if not hit:
            break
        src, tar = np.asarray(hit).T
        vi = links[src]
        flag = np.zeros(len(p))
        flag[vi] = 1
        flag[tris[tar]] = np.maximum(flag[tris[tar]], 0.72)
        for _ in range(2):
            flag = np.maximum(flag, 0.74 * np.bincount(i, weights=flag[j], minlength=len(p)) / count)
        smooth = avg(p) - p
        factor = np.minimum(1, 1.7 / np.maximum(0.1, np.linalg.norm(smooth, axis=1)))
        # Retreat both facing surfaces, weighted towards the creased side.
        gap = np.zeros_like(p)
        np.add.at(gap, vi, -0.5 * n[src])
        for col in tris[tar].T:
            np.add.at(gap, col, 0.18 * n[src])
        gap /= np.maximum(1, np.linalg.norm(gap, axis=1, keepdims=True))
        change = (0.63 * flag * factor)[:, None] * smooth + 0.72 * gap + 0.28 * avg(gap)
        p += change * active[:, None]
        if cycle >= 8:
            # Press out particularly tight reentrant seams while the
            # surrounding rings retain their shape.
            p += (avg(p) - p) * (0.37 * flag * active)[:, None]
        # Update the local neighbourhood and its facing surfaces.
        if cycle % 3 != 2:
            zone = flag > 0
            for _ in range(2):
                zone = np.bincount(i, weights=zone[j], minlength=len(p)) > 0
            candidates = np.flatnonzero(
                active[links] & zone[links] & np.isin(np.arange(len(links)), packed)
            )
        else:
            candidates = np.flatnonzero(active[links] & np.isin(np.arange(len(links)), packed))
    # Round the point where three leather panels meet on the wrist.
    cuff = np.linalg.norm(p - [-409, 1022, -8], axis=1)
    factor = np.clip((18 - cuff) / 10, 0, 1)
    for _ in range(2):
        p += 0.59 * factor[:, None] * (avg(p) - p)
    v[:, :3] = p[idx]
    v[:, 3:6] = unit(v[:, 3:6] + normals()[1] - initial)
    v.tofile(path)


relax(0)
