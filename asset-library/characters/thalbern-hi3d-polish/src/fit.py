"""Fit shoulder weights against the deformed lengths of actual costume edges."""

import numpy as np
from scipy.sparse import coo_matrix


def fit(P, first, index, tri, l):
    w = np.fromfile(f"work/skin{l}.f32", "f").reshape(-1, 8)
    x, y, _ = P.T
    movable = (abs(x) > 90) & (abs(x) < 405) & (y > 1000) & (y < 1525)
    links = np.unique(np.sort(np.vstack([tri[[i, (i + 1) % 3]].T for i in range(3)]), axis=1), axis=0)
    links = links[movable[links].any(axis=1)]
    ids, edge = np.unique(links, return_inverse=True)
    u, j = edge.T
    live = movable[ids]
    points = P[ids]
    lengths = np.maximum(0.85, np.linalg.norm(points[u] - points[j], axis=1))
    D = np.arange(len(u))
    diff = coo_matrix(
        (np.r_[1 / lengths, -1 / lengths], (np.r_[D, D], np.r_[u, j])), shape=(len(u), len(ids))
    ).tocsr()
    adj = diff.T.tocsr()
    poses = np.fromfile("work/training.f32", "f").reshape(-1, 56, 4, 4)
    # Limit change to the existing bone palette at each point.
    W = w[first[ids], 4:].copy()
    W /= np.maximum(0.0001, W.sum(axis=1, keepdims=True))
    bones = w[first[ids], :4].astype(int)
    bones = np.where(W > 0, bones, bones[:, 0:1])
    p = np.column_stack(((points - [0.5654, 910, 0.4957]) / 910, np.ones(len(ids)))).astype("f")
    G = np.stack([np.einsum("ij,ikjl->ikl", p, pose[bones, :, :3]) * 1000 for pose in poses], axis=2)
    B = G[:, 0:1].copy()
    G -= B
    valid = W > 0

    def project(v):
        # Euclidean projection to non-negative unit weights.
        v = np.where(valid, v, -1e6)
        s = -np.sort(-v, axis=1)
        q = (np.cumsum(s, axis=1) - 1) / np.arange(1, 5)
        return np.maximum(0, v - q.max(axis=1, keepdims=True)).astype("f")

    bound = np.maximum(1, (G**2).sum(axis=(1, 2, 3)))
    lam = 1.6
    step = 0.52 / (lam + bound * (diff.power(2).sum(axis=0).A1))
    step[~live] = 0
    current = look = W
    for i in range(105 if not l else 36):
        posed = (np.einsum("ik,ikjl->ijl", look, G) + B[:, 0]).reshape(len(ids), -1)
        e = (diff @ posed).reshape(len(u), -1, 3)
        ratio = np.maximum(0.08, np.linalg.norm(e, axis=-1))
        loss = np.clip(ratio, 0.67, 1.39)
        grad = (adj @ (e * (1 - loss / ratio)[:, :, None]).reshape(len(u), -1)).reshape(len(ids), -1, 3)
        d = np.einsum("ijl,ikjl->ik", grad, G) + lam * (look - W)
        nxt = project(look - step[:, None] * d)
        look = nxt + (i / (i + 3)) * (nxt - current)
        current = nxt
    h = w[first].copy()
    h[ids, 4:] = current
    w[movable[index]] = h[index[movable[index]]]
    w.astype("f").tofile(f"work/weights{l}.f32")
