"""Local corrective sculpt in mm. Keep the original UV seams and skeleton."""

import json
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

from fair import refine
from orbits import edges, orbit
from webbing import repair


def unit(v):
    return v / np.maximum(1e-9, np.linalg.norm(v, axis=-1, keepdims=True))


def ramp(a, b, x):
    u = np.clip((x - a) / (b - a), 0, 1)
    return u * u * (3 - 2 * u)


def gaussian(x, y):
    return np.exp(-x * x - y * y)


def seat(q, h):
    return 97.6 - 4.7 * q - 2.55 * q * q + 0.095 * h


def sculpt(p, t):
    x, y, z = p[:, :3].copy().T
    x = np.abs(x - 2.55 - 0.02 * (y - 1681))
    q = (x - 31) / 15
    h = y - 1681
    mask = ramp(1.55, 1.02, abs(q)) * ramp(14, 5.6, abs(h - 1.7 * q)) * ramp(62, 80, z)
    # Blend the recessed socket into the orbital rim. Ease the brow and
    # narrow the bridge without losing its characteristic hooked profile.
    dz = -4.8 * gaussian((x - 21) / 33, (y - 1696) / 11)
    dz -= 4.6 * gaussian(x / 13, (y - 1645) / 24)
    dz += 2.7 * gaussian((x - 37) / 13, (y - 1660) / 11)
    dz -= 2.0 * gaussian(x / 27, (y - 1580) / 11)
    dz *= ramp(72, 98, z)
    dz = dz * (1 - mask) + (seat(q, h) - z) * mask
    V = p[:, :3]

    def sum_normals():
        a, b, c = V[t].transpose(1, 0, 2)
        n = np.cross(b - a, c - a)
        out = np.zeros_like(V)
        for i in t.T:
            np.add.at(out, i, n)
        return unit(out)

    n0 = sum_normals()
    V[:, 2] += dz
    n = sum_normals()
    old = p[:, 3:6]
    k = np.maximum(mask, ramp(0.05, 1, abs(dz)))[:, None]
    p[:, 3:6] = unit(old + (n - n0) * (1 - k) + k * (n - old))
    # Normalize against tiny degenerate seam triangles.
    invalid = np.linalg.norm(p[:, 3:6], axis=1) < 0.1
    p[invalid, 3:6] = n0[invalid]
    return p


class Part:
    def __init__(self):
        self.v = []
        self.t = []
        self.size = 0

    def grid(self, P, N, T, W=None):
        h, w, _ = P.shape
        I = np.arange(h * w).reshape(h, w)
        a, b, c, d = [i.ravel() for i in (I[:-1, :-1], I[:-1, 1:], I[1:, 1:], I[1:, :-1])]
        t = np.array([[a, b, c], [a, c, d]]).transpose(0, 2, 1).reshape(-1, 3)
        f, g, j = P.reshape(-1, 3)[t].transpose(1, 0, 2)
        if np.sum(np.cross(g - f, j - f) * N.reshape(-1, 3)[t[:, 0]]) < 0:
            t = t[:, ::-1]
        if W is None:
            W = np.zeros_like(P)
        self.v.append(np.concatenate((P, N, T, W), axis=-1).reshape(-1, 11))
        self.t.append(t + self.size)
        self.size += w * h

    def save(self, name):
        if not self.size:
            return
        np.concatenate(self.v).astype("f").tofile("work/" + name + ".f32")
        np.concatenate(self.t).astype("I").tofile("work/" + name + ".u32")
        return name


def build(l):
    sections = {}
    V, T = [], []
    for k, path in enumerate(json.loads(Path(f"work/base{l}.json").read_text())):
        a = np.fromfile(path + ".f32", "f").reshape(-1, 11)
        T.append(np.fromfile(path + ".u32", "I").reshape(-1, 3) + sum(map(len, V)))
        V.append(a)
    v, t = np.vstack(V), np.vstack(T)
    if l < 2:
        refine(v, t, l, unit, ramp)
        v = sculpt(v, t)
        eye, lid = Part(), Part()
        rings = []
        for side in (-1, 1):
            rings.append([lid.size, 25 if not l else 15])
            t = orbit(v, t, side, l, eye, lid, unit, seat)
        Path(f"work/rings{l}.json").write_text(json.dumps(rings))
        sections.update(eye=eye, lid=lid)
        # Unwrap the temples on a cylinder. UV0 supplies the real diffuse
        # underpainting at the edges, so the ears and neck match at grazing angles.
        x, y, z = v[:, :3].T
        dx = x - 2.55
        u = 0.5 + (0.58 * dx + 53 * np.arctan2(dx, z - 20)) / 253
        f = (1772 - y) / 231
        mask = (
            (z > 23)
            & (abs(dx) < 79)
            & (y > 1554)
            & ((y > 1615) | (z > 54))
            & (y < 1761)
            & (abs(u - 0.5) < 0.49)
        )
        face = np.all(mask[t], axis=1) & (v[t, 5].mean(axis=1) > -0.19)
        t0, t1 = repair(v, t[~face], l, unit), t[face]
        _, first, idx = np.unique(v[:, :3], axis=0, return_index=True, return_inverse=True)
        seam = first[edges(idx[t1]).flatten()]
        # Distance to the material boundary, excluding the new eye loops.
        seam = seam[~((abs(abs(dx[seam]) - 31) < 26) & (abs(y[seam] - 1681) < 15) & (z[seam] > 75))]
        dist = cKDTree(v[seam, :3]).query(v[:, :3])[0]
        fade = ramp(1, 13, dist) * ramp(35, 68, z) * ramp(1555, 1566, y) * ramp(1760, 1740, y)
        v[:, 8] = np.clip(u, 0, 1)
        v[:, 9] = np.clip(f, 0, 1)
        np.column_stack((v[:, 6:10], 0.49162 + dx * 0.004804, 0.37967 - (y - 1681) * 0.003935, fade)).astype(
            "f"
        ).tofile(f"work/wrap{l}.f32")
        t0.astype("I").tofile(f"work/body{l}.u32")
        t1.astype("I").tofile(f"work/face{l}.u32")
    v.astype("f").tofile(f"work/sculpt{l}.f32")
    names = [x.save(name + str(l)) for name, x in sections.items() if x.size]
    Path(f"work/layers{l}.json").write_text(json.dumps(names))


if __name__ == "__main__":
    for l in range(2):
        build(l)
