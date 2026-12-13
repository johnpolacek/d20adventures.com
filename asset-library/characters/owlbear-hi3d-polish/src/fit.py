"""Fit the owlbear's pelt to sample poses using Thalbern's edge loss and local fold correction."""
import sys
import numpy as np
from scipy.sparse import coo_matrix, diags
from scipy.spatial import cKDTree


def unit(x):
    return x / np.maximum(1e-9, np.linalg.norm(x, axis=-1, keepdims=True))


def refine(v, t, l):
    P, first, index = np.unique(v[:, :3], axis=0, return_index=True, return_inverse=True)
    a, b, c = tri = index[t].T
    a0, b0 = np.r_[a, b, c], np.r_[b, c, a]
    mat = coo_matrix((np.ones(len(a0)), (a0, b0)), shape=(len(P), len(P))).tocsr()
    mat = mat + mat.T
    mat = diags(1 / np.maximum(1, np.asarray(mat.sum(1)).ravel())) @ mat
    y = P[:, 1]
    if l:
        return fit(P, first, index, tri, l, v[:, 6:])

    # A small rolling clearance around folds. Smooth locally only where
    # the outward side runs into another face of the same scan.
    def normals():
        tri_n = np.cross(P[b] - P[a], P[c] - P[a])
        n = np.zeros_like(P)
        for i in tri:
            np.add.at(n, i, tri_n)
        return unit(n), unit(tri_n)

    N0, _ = normals()
    mask = np.clip((y + 1640) / 30, 0, 1)
    for _ in range(4):
        N, M = normals()
        probe = P + N * 4.8
        tree = cKDTree((P[a] + P[b] + P[c]) / 3)
        ids = np.where(mask > 0)[0]
        _, j = tree.query(probe[ids], k=7)
        delta = probe[ids, None] - P[a[j]]
        side = (M[j] * delta).sum(axis=2)
        opposed = (N[ids, None] * M[j]).sum(axis=2) < 0.3
        inside = (side < 0.28) & opposed
        flagged = np.zeros(len(P))
        flagged[ids] = inside.any(axis=1)
        strength = flagged.copy()
        for i in range(2):
            strength = np.maximum(strength, 0.84 * (mat @ strength))
        change = mat @ P - P
        P += change * (mask * strength * np.clip((16 - np.linalg.norm(change, axis=1)) / 12, 0, 1) * 0.55)[:, None]
    # Separate surfaces facing into the same narrow gap. Spread the
    # displacement to their one-ring so the pelt keeps its curved edge.
    for _ in range(6):
        N, _ = normals()
        near = cKDTree(P).query_pairs(7.6, output_type="ndarray")
        i, j = near.T
        d = P[j] - P[i]
        n = unit(N[i] - N[j])
        select = ((N[i] * N[j]).sum(axis=1) < -0.32) & ((unit(d) * n).sum(axis=1) > 0.18)
        i, j, d, n = i[select], j[select], d[select], n[select]
        move = n * (7.6 - np.linalg.norm(d, axis=1))[:, None] * 0.32
        out = np.zeros_like(P)
        np.add.at(out, i, -move)
        np.add.at(out, j, move)
        out /= np.maximum(1, np.bincount(np.r_[i, j], minlength=len(P)))[:, None]
        P += (0.65 * out + 0.35 * (mat @ out)) * mask[:, None]

    N, _ = normals()
    v[:, :3] = P[index]
    v[:, 3:6] = unit(v[:, 3:6] + (N - N0)[index])
    fit(P, first, index, tri, l, v[:, 6:])


def fit(P, first, index, tri, l, w):
    # Include wrists, claws and the crouched knees, excluding the rigid skull.
    movable = P[:, 1] < 760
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
    p = np.column_stack((points / 1650, np.ones(len(ids)))).astype("f")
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
    for i in range(65 if not l else 36):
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


v = np.fromfile("work/skin.f32", "f").reshape(-1, 14)
v[:, :3] *= 1650
refine(v, np.fromfile("work/tri.u32", "I").reshape(-1, 3), int(sys.argv[1]))
v[:, :3] /= 1650
v.tofile("work/fit.f32")
