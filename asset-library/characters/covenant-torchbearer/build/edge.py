"""Evens the hood's edge on the lightened shape, before the bake.   PERSON=.. PERSON_WORK=.. PERSON_REFS=.. edge.py

solid.py lays its grid twice as coarse further than 96 mm from the middle. The edge of this hood lies just there, and comes out saw-toothed.
"""

import pickle
import sys

import pathlib

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[3] / "pipeline/extras"))
from shape import *  # noqa: E402

q = object.__new__(Loft)
q.__dict__.update(pickle.load(open(W + "parts.pkl", "rb"))["head"])
for lod in range(3):
    if not os.path.exists(W + f"low{lod}.npz"):
        continue
    d = dict(np.load(W + f"low{lod}.npz"))
    v, f = d["v"].astype(float), d["f"]
    _, one, back = np.unique(v.round(3), axis=0, return_index=True, return_inverse=True)
    back = back.ravel()
    x, t = v[one], back[f]
    near = np.flatnonzero((x[:, 1] > Yr(250)) & (x[:, 2] > 0))
    _, out, behind = hooded(x[near], q)
    k = np.zeros(len(x))
    k[near] = (1 - st(np.abs(behind), 9, 17)) * (1 - st(np.abs(out + 4), 14, 22)) * st(x[near, 1], Yr(250), Yr(225))
    e = np.unique(np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1), axis=0)
    e = e[e[:, 0] != e[:, 1]]
    many = np.maximum(np.bincount(e.ravel(), minlength=len(x)), 1)[:, None]
    y = x.copy()
    for i in range((44, 26, 3)[lod]):
        mean = np.stack([np.bincount(e[:, 0], y[e[:, 1], c], len(x)) + np.bincount(e[:, 1], y[e[:, 0], c], len(x)) for c in range(3)], 1) / many
        y += (mean - y) * (0.6 if i % 2 == 0 else -0.52) * k[:, None]
    d_ = y - x
    y = x + d_ * np.minimum(1, 16 / np.maximum(np.linalg.norm(d_, axis=1, keepdims=True), 1e-6))  # no point goes further than 16 mm
    w = np.cross(y[t[:, 1]] - y[t[:, 0]], y[t[:, 2]] - y[t[:, 0]])
    n = np.stack([sum(np.bincount(t[:, c], w[:, a], len(x)) for c in range(3)) for a in range(3)], 1)
    n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9
    m = d["n"].astype(float)
    on = k[back] > 0.02
    m[on] = n[back][on]
    print(f"level {lod}: hood's edge evened over {int((k > 0.5).sum())} points, moved by up to {np.linalg.norm(y - x, axis=1).max():.1f} mm")
    np.savez(W + f"low{lod}.npz", **{**d, "v": y[back].astype(d["v"].dtype), "n": m.astype(d["n"].dtype)})
