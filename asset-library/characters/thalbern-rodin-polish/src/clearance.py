"""Ease rolled edges and narrow gaps on the original scan before fitting weights."""

import numpy as np
from scipy.sparse import coo_matrix, diags
from scipy.spatial import cKDTree


def ease(v, t, unit, ramp):
    p, first, index = np.unique(v[:, :3], axis=0, return_index=True, return_inverse=True)
    a, b, c = tri = index[t].T
    i, j = np.r_[a, b, c], np.r_[b, c, a]
    adj = coo_matrix((np.ones(len(i)), (i, j)), shape=(len(p), len(p))).tocsr()
    adj += adj.T
    avg = diags(1 / np.maximum(1, adj.sum(1).A1)) @ adj
    x, y, z = p.copy().T
    keep = ramp(5, 26, y) * (1 - ramp(1520, 1590, y) * ramp(125, 80, abs(x)))

    def normals():
        d = np.cross(p[b] - p[a], p[c] - p[a])
        m = np.zeros_like(p)
        for col in tri:
            np.add.at(m, col, d)
        return unit(m), unit(d)

    orig, _ = normals()
    for k in range(5):
        n, f = normals()
        test = p + 2.8 * n
        cent = (p[a] + p[b] + p[c]) / 3
        d, j = cKDTree(cent).query(test, k=12)
        facing = (n[:, None] * f[j]).sum(2)
        depth = ((test[:, None] - p[a[j]]) * f[j]).sum(2)
        danger = (facing < 0.35) & (depth < 0.35) & (d < 9)
        influence = danger.any(1).astype(float)
        for _ in range(2):
            influence = np.maximum(influence, 0.9 * (avg @ influence))
        move = avg @ p - p
        p += move * (influence * keep * ramp(9, 3, np.linalg.norm(move, axis=1)) * 0.59)[:, None]
    for _ in range(7):
        n, _ = normals()
        i, j = cKDTree(p).query_pairs(5.3, output_type="ndarray").T
        delta = p[j] - p[i]
        out = unit(n[i] - n[j])
        facing = ((n[i] * n[j]).sum(1) < -0.25) & ((unit(delta) * out).sum(1) > 0.08)
        i, j, delta, out = i[facing], j[facing], delta[facing], out[facing]
        move = 0.43 * (5.3 - np.linalg.norm(delta, axis=1))[:, None] * out
        d = np.zeros_like(p)
        np.add.at(d, i, -move)
        np.add.at(d, j, move)
        d /= np.maximum(1, np.bincount(np.r_[i, j], minlength=len(p)))[:, None]
        p += (0.73 * d + 0.27 * (avg @ d)) * keep[:, None]
    n, _ = normals()
    v[:, :3] = p[index]
    v[:, 3:6] = unit(v[:, 3:6] + (n - orig)[index])


def cuff(v, t):
    """Close a tiny tunnel through the leather at the inner wrist.
    Keep the two sides separate and preserve the seam winding."""
    p, first, index = np.unique(v[:, :3], axis=0, return_index=True, return_inverse=True)
    inside = np.linalg.norm(p - [-409, 1023, -6], axis=1) < 4
    select = inside[index[t]].any(1)
    part = index[t[select]]
    pairs = np.c_[part.ravel(), np.roll(part, -1, axis=1).ravel()]
    existing = set(map(tuple, pairs))
    rim = {a: b for a, b in pairs if (b, a) not in existing}
    patches = []
    while rim:
        loop = []
        key = next(iter(rim))
        while key in rim:
            loop.append(key)
            key = rim.pop(key)
        assert key == loop[0]
        # Use the narrowest span across the hole for the fan.
        x = p[loop]
        center = np.argmin(np.linalg.norm(x[:, None] - x, axis=-1).max(1))
        order = first[np.roll(loop, -center)]
        patches.extend([[order[0], a, b] for a, b in zip(order[1:-1], order[2:])])
    assert len(patches) in (3, 4)
    return np.vstack((t[~select], patches)), len(patches)


def patch_uv(v, t, w, count):
    source, ids = np.unique(t[-count:], return_inverse=True)
    patch = v[source].copy()
    center = patch[:, 6:8].mean(0)
    uv = patch[np.linalg.norm(patch[:, 6:8] - center, axis=1).argmin(), 6:8].copy()
    patch[:, 6:8] = uv + (patch[:, :2] - patch[:, :2].mean(0)) * 0.00004
    t[-count:] = len(v) + ids.reshape(-1, 3)
    return np.vstack((v, patch)), np.vstack((w, w[source]))
