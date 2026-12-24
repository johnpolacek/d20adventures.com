# Which triangle, and where on it, lies under each texel. Shared by every bake.
import numpy as np, numba as nb


@nb.njit(cache=True)
def raster(uv, T):
    fid = np.full((T, T), -1, np.int32)
    ba = np.zeros((T, T, 2), np.float32)
    for t in range(len(uv)):
        x0, y0 = uv[t, 0, 0] * T - 0.5, (1 - uv[t, 0, 1]) * T - 0.5
        x1, y1 = uv[t, 1, 0] * T - 0.5, (1 - uv[t, 1, 1]) * T - 0.5
        x2, y2 = uv[t, 2, 0] * T - 0.5, (1 - uv[t, 2, 1]) * T - 0.5
        d = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
        if abs(d) < 1e-9:
            continue
        for y in range(max(0, int(np.floor(min(y0, y1, y2)))), min(T - 1, int(np.ceil(max(y0, y1, y2)))) + 1):
            for x in range(max(0, int(np.floor(min(x0, x1, x2)))), min(T - 1, int(np.ceil(max(x0, x1, x2)))) + 1):
                b1 = ((x - x0) * (y2 - y0) - (x2 - x0) * (y - y0)) / d
                b2 = ((x1 - x0) * (y - y0) - (x - x0) * (y1 - y0)) / d
                e = 1e-4
                if b1 >= -e and b2 >= -e and b1 + b2 <= 1 + e:
                    fid[y, x] = t
                    ba[y, x, 0] = b1
                    ba[y, x, 1] = b2
    return fid, ba


def frame(v, f, uv):
    """How position changes across each triangle's texture: the frame three.js derives in its shader."""
    e1, e2 = v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]
    d1, d2 = uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]
    return e1.astype(np.float32), e2.astype(np.float32), d1.astype(np.float32), d2.astype(np.float32)


def to_tangent(target, n, fr, fid):
    e1, e2, d1, d2 = (a[fid] for a in fr)
    c1, c2 = np.cross(e2, n), np.cross(n, e1)  # as perturbNormal2Arb has it
    T = c1 * d1[:, :1] + c2 * d2[:, :1]
    B = c1 * d1[:, 1:] + c2 * d2[:, 1:]
    s = 1 / np.sqrt(np.maximum(np.maximum((T * T).sum(1), (B * B).sum(1)), 1e-20))[:, None]
    T, B = T * s, B * s
    M = np.stack([T, B, n], -1)
    M += np.eye(3, dtype=M.dtype) * 1e-7
    x = np.linalg.solve(M, target[..., None])[..., 0]
    x[:, 2] = np.maximum(x[:, 2], 0.15)
    return x / np.linalg.norm(x, axis=1, keepdims=True)


def reach(mask):
    """For every texel, the nearest one that a chart covers."""
    from scipy.ndimage import distance_transform_edt

    return tuple(distance_transform_edt(~mask, return_distances=False, return_indices=True))


def pad(img, mask, at=None):
    """Runs the charts' edges out past themselves, so nothing foreign bleeds in as the texture shrinks. at is reach(mask), when several pictures share it."""
    return img[at if at is not None else reach(mask)]


def unfolded(d, want=True):
    """A level of the person with its folded triangles laid flat. Making it light can leave one doubled over, and that shows as a dark speck."""
    if not want:
        return d["v"], d["n"], d["f"]
    v, n, f = d["v"].astype(float), d["n"].copy(), d["f"]
    edge = np.sort(f[:, [0, 1, 1, 2, 2, 0]].reshape(-1, 2), axis=1)
    _, e = np.unique(edge, axis=0, return_inverse=True)
    e, order = e.ravel(), np.argsort(e.ravel(), kind="stable")
    two = np.flatnonzero(e[order][1:] == e[order][:-1])
    a, b = order[two] // 3, order[two + 1] // 3  # the triangles on either side of every edge
    moved = np.zeros(len(v), bool)
    for _ in range(30):
        c = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
        size = np.linalg.norm(c, axis=1)
        way = c / (size[:, None] + 1e-12)
        against = (way[a] * way[b]).sum(1) < -0.1
        turned = np.bincount(a[against], minlength=len(f)) + np.bincount(b[against], minlength=len(f))
        beside = lambda on: np.bincount(a[on[b]], minlength=len(f)) + np.bincount(b[on[a]], minlength=len(f)) > 0
        under = way[:, 1] < -0.6
        under &= beside(under)  # the rim of a hem turns under, one triangle after another, and is left alone
        rim = under | beside(under)
        bad = (turned >= 2) & (d["part"] == 0) & ~rim  # doubled over from two sides or more
        if not bad.any():
            break
        hit = np.unique(f[bad])
        total, count = np.zeros_like(v), np.zeros(len(v))
        for k in range(3):
            for o in (1, 2):
                np.add.at(total, f[:, k], v[f[:, (k + o) % 3]])
                np.add.at(count, f[:, k], 1)
        v[hit] = 0.5 * v[hit] + 0.5 * total[hit] / count[hit][:, None]
        moved[hit] = True
    if moved.any():
        N = np.zeros_like(v)
        for k in range(3):
            np.add.at(N, f[:, k], c)
        near = np.unique(f[moved[f].any(1)])
        n[near] = N[near] / (np.linalg.norm(N[near], axis=1, keepdims=True) + 1e-12)
    return v, n, f
