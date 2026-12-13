"""Re-fit the undersides of the shoulder pieces after subdivision.
Optimize against the actual combined clip set including the high reaches.
"""

import sys

import numpy as np
from scipy.sparse import coo_matrix


def underarm(p, weights):
    # Ease the two corners of the fold under the right pauldron.
    # Share load with the twist joint across the inside seam.
    for point, delta in [
        ((-198, 1270, -15), -0.038),
        ((-193, 1270, 0), 0.038),
        ((-195, 1268, -40), 0.009),
        ((-190, 1268, -23), -0.009),
    ]:
        row = np.linalg.norm(p - point, axis=1) < 1
        assert row.any() and (weights[row, :2] == [26, 53]).all()
        weights[row, 4:6] += [delta, -delta]


def drape(l):
    v = np.fromfile(f"work/sculpt{l}.f32", "f").reshape(-1, 11)
    w = np.fromfile(f"work/weights{l}.f32", "f").reshape(-1, 8)
    p, first, index = np.unique(v[:, :3], axis=0, return_index=True, return_inverse=True)
    x, y, z = p.T
    # Coarser triangles span the whole underarm. Include an extra row
    # of cloth and the intervening animation frames for those two levels.
    reduced = l != 0
    live = (abs(x) > 88) & (abs(x) < 307) & (y > 1240) & (y < 1500) & (abs(z) < 141)
    if not reduced:
        live = (abs(x) > 98) & (abs(x) < 307) & (y > 1260) & (y < 1500) & (abs(z) < 125)
    t = index[np.fromfile(f"work/body{l}.u32", "I").reshape(-1, 3)]
    tri = t[live[t].any(1)]
    edges = np.sort(np.c_[tri.ravel(), np.roll(tri, 1, 1).ravel()], axis=1)
    ids, e = np.unique(np.unique(edges, axis=0), return_inverse=True)
    i, j = e.T
    movable = live[ids]
    pts = p[ids]
    r = np.maximum(0.65, np.linalg.norm(pts[i] - pts[j], axis=1))
    k = np.arange(len(i))
    D = coo_matrix((np.r_[1 / r, -1 / r], (np.r_[k, k], np.r_[i, j])), shape=(len(k), len(ids))).tocsr()
    frames = np.fromfile("work/drape.f32" if reduced else "work/training.f32", "f").reshape(-1, 56, 4, 4)
    ref = w[first[ids]]
    weights = ref[:, 4:]
    bones = ref[:, :4].astype(int)
    valid = weights > 0
    bones = np.where(valid, bones, bones[:, :1])
    vertices = np.c_[(pts - [0.5654, 910, 0.4957]) / 910, np.ones(len(ids))].astype("f")
    g = np.stack([np.einsum("ij,ikjl->ikl", vertices, F[bones, :, :3]) * 1000 for F in frames], axis=2)
    base = g[:, :1].copy()
    g -= base
    step = (0.25 if reduced else 0.42) / np.maximum(2, (g * g).sum((1, 2, 3)) * D.power(2).sum(0).A1)
    step[~movable] = 0
    prev = y = weights
    for it in range(680 if reduced else 180):
        P = np.einsum("ik,ikjl->ijl", y, g) + base[:, 0]
        d = (D @ P.reshape(len(ids), -1)).reshape(len(k), -1, 3)
        size = np.maximum(0.075, np.linalg.norm(d, axis=-1))
        # Bias the fit towards peak strain and keep the other edges free.
        if not reduced:
            error = 1 - np.clip(size, 0.58, 1.37) / size
            error *= 1 + np.clip((size - 1.7) * 2, 0, 3)
        else:
            error = 1 - np.clip(size, 0.55, 1.38) / size
            error *= 1 + np.clip((0.5 - size) * 9, 0, 3)
        if reduced and it > 130:
            error = 0.11 * error + (1 - np.clip(size, 0.455, 1.64) / size) * np.where(size < 0.42, 3.6, 2.4)
        gradient = (D.T @ (error[:, :, None] * d).reshape(len(k), -1)).reshape(P.shape)
        dw = np.einsum("ijl,ikjl->ik", gradient, g) + (0.16 if reduced else 0.65) * (y - weights)
        z = np.where(valid, y - step[:, None] * dw, -1e6)
        shift = np.max((np.cumsum(-np.sort(-z, axis=1), axis=1) - 1) / np.arange(1, 5), axis=1)
        a = np.maximum(0, z - shift[:, None]).astype("f")
        y = a + it / (it + 4) * (a - prev)
        prev = a
    values = w[first]
    values[ids, 4:] = prev
    w[live[index]] = values[index[live[index]]]
    if l == 1:
        underarm(v[:, :3], w)
    w.tofile(f"work/weights{l}.f32")


for l in [2] if "far" in sys.argv else [0, 1]:
    drape(l)
