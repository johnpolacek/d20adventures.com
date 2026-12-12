"""Ruled surfaces in millimetres, +Y up, +Z forward. Atlas coordinates start at top left."""

import numpy as np
from numpy import sin, cos, pi, abs
from scipy.interpolate import PchipInterpolator
import pickle
from collections import defaultdict

parts = defaultdict(list)
bones = {}
V = lambda *p: np.stack(np.broadcast_arrays(*p), axis=-1)
norm = lambda p: p / np.maximum(np.linalg.norm(p, axis=-1, keepdims=True), 1e-10)
sat = lambda x: np.clip(x, 0, 1)


def ramp(a, b, x):
    x = sat((x - a) / (b - a))
    return x * x * (3 - 2 * x)


def curve(t, rows):
    return (
        PchipInterpolator(np.asarray(rows)[:, 0], np.asarray(rows)[:, 1:], axis=0)(t).T
        if np.ndim(t) == 1
        else np.moveaxis(PchipInterpolator(np.asarray(rows)[:, 0], np.asarray(rows)[:, 1:], axis=0)(t), -1, 0)
    )


def grid(n, m):
    return np.meshgrid(np.linspace(0, 1, n + 1), np.linspace(0, 1, m + 1))


def uv(u, v, rect):
    x, y, a, b = rect
    return V(x + (a - x) * u, y + (b - y) * v)


def bone(n, pos, parent=None):
    bones[n] = (np.array(pos, dtype=float), parent)


def pos(n):
    return bones[n][0]


def mix(a, b, f):
    return {a: 1 - f, b: f}


def surface(name, mat, P, T, W, flip=True):
    # +u to the right, +v down, glTF front faces counterclockwise.
    shape = P.shape[:-1]
    idx = np.arange(np.prod(shape), dtype=np.int32).reshape(shape)
    F = V(idx[..., :-1, :-1], idx[..., :-1, 1:], idx[..., 1:, 1:], idx[..., 1:, :-1]).reshape(-1, 4)
    if flip:
        F = F[:, ::-1]
    if isinstance(W, str):
        W = {W: 1.0}
    weights = {j: np.broadcast_to(w, shape).ravel().astype("f") for j, w in W.items()}
    parts[name, mat].append(
        (P.reshape(-1, 3).astype("f"), F, np.broadcast_to(T, (*shape, 2)).reshape(-1, 2).astype("f"), weights)
    )


def tube(name, mat, path, radius, tex, weights, n=10, ref=(0, 0, 1), depth=None):
    # Meridian starts at ref, parallel to +Z by default.
    path = np.asarray(path)
    d = norm(np.gradient(path, axis=0))
    if np.linalg.norm(path[-1] - path[0]) < 1e-4:
        d[0] = d[-1] = norm(path[1] - path[-2])
    if np.max(abs(d @ ref)) > 0.995:
        ref = np.eye(3)[np.argmin(np.max(abs(d), axis=0))]
    x = norm(np.cross(ref, d))
    z = np.cross(d, x)
    u, v = grid(n, len(path) - 1)
    a = u * 2 * pi
    r = np.broadcast_to(radius, (len(path),))[:, None, None]
    b = r if depth is None else np.broadcast_to(depth, (len(path),))[:, None, None]
    p = path[:, None] + x[:, None] * sin(a)[..., None] * r + z[:, None] * cos(a)[..., None] * b
    t = uv(u, v, tex) if len(tex) == 4 and np.ndim(tex) == 1 else tex
    surface(name, mat, p, t, weights)


def bead(name, mat, c, r, tex, w, n=10, axes=np.eye(3)):
    u, v = grid(n, max(5, n // 2))
    a, b = 2 * pi * u, (v - 0.5) * 3.116
    p = V(sin(a) * cos(b), -sin(b), cos(a) * cos(b)) * r
    surface(name, mat, c + p @ axes, uv(u, v, tex), w)


def finish():
    peak = max(p[:, 1].max() for group in parts.values() for p, *_ in group)
    print("Height before calibration", peak)
    scale = 1820 / peak
    for b in bones.values():
        b[0][:] *= scale
    out = []
    for (name, mat), lst in parts.items():
        pp = []
        ff = []
        tt = []
        ww = []
        i = 0
        keys = list(dict.fromkeys(k for item in lst for k in item[3]))
        for p, f, t, w in lst:
            pp.append(p)
            ff.append(f + i)
            tt.append(t)
            ww.append(np.stack([w.get(k, np.zeros(len(p), dtype="f")) for k in keys], 1))
            i += len(p)
        p, f, t, w = map(np.concatenate, (pp, ff, tt, ww))
        assert (
            np.isfinite(p).all()
            and np.isfinite(t).all()
            and (w.sum(1) > 0.99).all()
            and (w >= -1e-6).all()
            and ((w > 1e-5).sum(1) <= 4).all()
        ), name
        print(name, len(f) * 2)
        out.append((name, mat, p * scale, f, t, {k: v for k, v in zip(keys, w.T)}))
    pickle.dump((bones, out), open("work/mesh.pkl", "wb"), protocol=4)
