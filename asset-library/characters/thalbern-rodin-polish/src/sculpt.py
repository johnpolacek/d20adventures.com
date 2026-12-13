"""Thalbern, Rodin study. Reference space uses millimetres above the soles."""

import sys
import json
from pathlib import Path
import numpy as np
from scipy.interpolate import PchipInterpolator
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix, diags

sys.path.insert(0, "../thalbern-hi3d-polish/src")
from model import Part, unit, ramp, gaussian, seat
from orbits import edges, orbit
from fit import fit
from clearance import ease, cuff, patch_uv


def weld(v):
    return np.unique(v[:, :3], axis=0, return_index=True, return_inverse=True)


def refine(v, t, w, select):
    """Split shared edges once. Interpolate normals in welded bind space."""
    e, ids = np.unique(
        np.sort(np.stack((t, np.roll(t, -1, 1)), axis=-1), axis=-1).reshape(-1, 2),
        axis=0,
        return_inverse=True,
    )
    split = select(v[e, :3].mean(1))
    i, j = e[split].T
    a, b = v[i], v[j]
    m = (a + b) * 0.5
    _, first, index = weld(v)
    n = v[first, 3:6][index]
    delta = b[:, :3] - a[:, :3]
    dot = lambda x: np.sum(x * delta, axis=1, keepdims=True) * x
    m[:, :3] += (dot(n[j]) - dot(n[i])) * 0.125
    m[:, 3:6] = unit(m[:, 3:6])
    weights = np.zeros((len(i), 56), dtype="f")
    for at in (i, j):
        for k in range(4):
            weights[np.arange(len(i)), w[at, k].astype(int)] += w[at, k + 4] * 0.5
    bones = np.argsort(-weights, axis=1)[:, :4]
    amount = np.take_along_axis(weights, bones, axis=1)
    mw = np.column_stack([bones, amount / amount.sum(1, keepdims=True)])
    idx = np.where(split, np.cumsum(split) + len(v) - 1, -1)[ids.reshape(t.shape)]
    count = np.sum(idx >= 0, axis=1)
    polys = [t[count == 0]]
    for k in range(3):
        a, b, c = np.roll(t, -k, axis=1).T
        p, q, r = np.roll(idx, -k, axis=1).T

        def add(mask, *tri):
            polys.extend(np.stack(row, axis=1)[mask] for row in tri)

        add((count == 1) & (p >= 0), [a, p, c], [p, b, c])
        add((count == 2) & (r < 0), [a, p, c], [p, q, c], [p, b, q])
        add(count == 3, [a, p, r])
    polys.append(idx[count == 3])
    return np.vstack([v, m]), np.vstack(polys), np.vstack([w, mw])


def sculpt(v, t):
    p, first, index = weld(v)
    a, b, c = index[t].T
    i, j = np.r_[a, b, c], np.r_[b, c, a]
    adj = coo_matrix((np.ones(len(i)), (i, j)), shape=(len(p), len(p))).tocsr()
    adj += adj.T
    avg = diags(1 / np.maximum(1, adj.sum(1).A1)) @ adj
    X, Y, Z = p.copy().T
    x = np.abs(X - 2.55)
    h = Y - 1681
    q = (x - 31) / 15
    # Remove the knife-edge ridge of the scan. Keep the temples and the hairline.
    socket = ramp(27, 7, abs(h - 4)) * ramp(62, 36, x) * ramp(54, 79, Z)
    face = ramp(80, 52, x) * ramp(48, 90, Z) * ramp(1545, 1585, Y) * ramp(1754, 1728, Y)
    # The brow overhang had a second, inward-facing ridge at each end.
    ends = gaussian((x - 54) / 8, (h - 15) / 8) * ramp(55, 75, Z)
    for _ in range(12):
        p += (avg @ p - p) * (0.62 * ends)[:, None]
    for _ in range(6):
        p += (avg @ p - p) * np.maximum(0.09 * face, 0.44 * socket)[:, None]
    x = np.abs(p[:, 0] - 2.55)
    h = p[:, 1] - 1681
    q = (x - 31) / 15
    z = p[:, 2]
    # Ease the arch, project the cheek planes and define the corners of the mouth.
    g = gaussian
    dz = -7.8 * g((x - 26) / 35, (h - 14) / 11) - 4.2 * g(x / 19, (h - 1) / 15)
    dz += 3.9 * g((x - 42) / 18, (h + 18) / 10) - 2.7 * g(x / 11, (h + 23) / 16)
    dz -= 2.8 * g((x - 30) / 13, (h + 70) / 9) + 2.2 * g(x / 27, (h + 111) / 13)
    dz -= 1.8 * g(x / 18, (h + 73) / 1.7)
    dz += 1.3 * g(x / 15, (h + 79) / 3)
    z += dz * ramp(61, 92, z)
    mask = ramp(1.69, 1.02, abs(q)) * ramp(19, 6.6, abs(h - 1.6 * q)) * ramp(62, 80, z)
    # Curves across the arch and bridge in head space. The scan had an
    # undercut over the eyes and an abrupt step on either side of the nose.
    levels = [1648, 1658, 1667, 1673, 1680, 1687, 1693, 1704, 1716]
    widths = [0, 6, 12, 18, 25, 31, 40, 48, 54, 61, 67]
    sections = [
        [136, 133, 124, 117, 111, 106, 104, 101, 95, 86, 73],
        [129, 126, 117, 110, 106, 105, 104, 101, 96, 87, 73],
        [123, 119, 111, 106, 105, 104, 101, 97, 94, 86, 73],
        [119, 116, 110, 106, 105, 104, 100, 96, 93, 86, 74],
        [117, 115, 112, 109, 108, 107, 103, 98, 95, 88, 75],
        [118, 118, 116, 114, 113, 112, 109, 104, 99, 89, 74],
        [120, 120, 118, 116, 114, 113, 110, 105, 99, 87, 72],
        [117, 117, 116, 115, 112, 110, 106, 101, 95, 84, 71],
        [113, 113, 112, 111, 109, 107, 103, 98, 91, 79, 65],
    ]
    region = ramp(67, 54, x) * ramp(1649, 1661, h + 1673) * ramp(1716, 1701, h + 1673) * ramp(59, 83, z)
    valid = np.flatnonzero(region)
    cross = PchipInterpolator(widths, np.array(sections), axis=1)(x[valid]) - 6
    curves = PchipInterpolator(levels, cross)
    row = np.clip(np.searchsorted(levels, h[valid] + 1673) - 1, 0, len(levels) - 2)
    dy = h[valid] + 1673 - np.array(levels)[row]
    u, b0, c1, d0 = curves.c[:, row, np.arange(len(row))]
    target = ((u * dy + b0) * dy + c1) * dy + d0
    z[valid] += region[valid] * (target - z[valid])
    influence = ramp(1.58, 1.02, abs(q)) * ramp(14, 6.6, abs(h - 1.6 * q)) * ramp(61, 82, z)
    z += (seat(q, h) - z) * influence
    # Round off the upper rim of the nostril and the cavern under the tip.
    nasal = ramp(26, 14, x) * ramp(20, 6, abs(h + 43)) * ramp(91, 110, z)
    for _ in range(5):
        p += (avg @ p - p) * (0.38 * nasal[:, None])
    z -= 1.7 * g((x - 9) / 5, (h + 44) / 3) * ramp(95, 115, z)
    n = np.zeros_like(p)
    d = np.cross(p[b] - p[a], p[c] - p[a])
    for j in [a, b, c]:
        np.add.at(n, j, d)
    n = unit(n)
    v[:, :3] = p[index]
    old = v[:, 3:6]
    blend = np.maximum(face, mask)[index, None]
    old[:] = unit(old * (1 - blend) + n[index] * blend)


# Bring the new sockets into the eye workshop and undo the offset on export.
SHIFT = np.array([2.55, 8.0, -6.0])


def improve_ring(lid):
    """Flip long diagonals inside the stitched eyelid band. Keep both rims fixed."""
    pts = lid.v[-1][:, :2]
    start = lid.size - len(pts)
    tri = lid.t[-1].astype(int) - start

    def cross(i, j, k):
        a, b, c = pts[[i, j, k]]
        u = b - a
        v = c - a
        return u[0] * v[1] - u[1] * v[0]

    def angle(i, j, k):
        a, b, c = pts[[i, j, k]]
        return np.arctan2(abs(cross(i, j, k)), (a - c) @ (b - c))

    for _ in range(30):
        edges = {}
        for i, (a, b, c) in enumerate(tri):
            for j, k, l in ((a, b, c), (b, c, a), (c, a, b)):
                edges[j, k] = (l, i)
        used = set()
        for (a, b), (c, u) in edges.items():
            if a >= b or (b, a) not in edges:
                continue
            d, v = edges[b, a]
            if u in used or v in used:
                continue
            if cross(c, d, b) < 1e-7 or cross(d, c, a) < 1e-7:
                continue
            if angle(a, b, c) + angle(a, b, d) > np.pi + 1e-5:
                tri[u] = [c, d, b]
                tri[v] = [d, c, a]
                used.update([u, v])
        if not used:
            break
    lid.t[-1] = tri + start


def build(l):
    path = f"work/base{l}0"
    v = np.fromfile(path + ".f32", "f").reshape(-1, 11).astype(float)
    t = np.fromfile(path + ".u32", "I").reshape(-1, 3)
    tri = weld(v)[2][t]
    t = t[~np.any(tri == np.roll(tri, -1, axis=1), axis=1)]
    t, count = cuff(v, t)
    ease(v, t, unit, ramp)
    p, first, index = weld(v)
    fit(p, first, index, index[t].T, l)
    w = np.fromfile(f"work/weights{l}.f32", "f").reshape(-1, 8)
    v, w = patch_uv(v, t, w, count)
    for k in range(2 if l else 3):

        def select(mid):
            x, y, z = mid.T
            if not l and k == 0:
                return (y > 851) & ((z > -100) | (y < 1410))
            r = k if l else k - 1
            return (y > 1542 + r * 68) & (y < 1770 - r * 64) & (abs(x) < 78 - r * 22) & (z > 36 + r * 22)

        v, t, w = refine(v, t, w, select)
    v[:, :3] += SHIFT
    sculpt(v, t)
    head = (v[:, 1] > 1626) & (abs(v[:, 0]) < 87) & (v[:, 2] > 38)
    w[head] = [5, 0, 0, 0, 1, 0, 0, 0]
    v[head, 10] = 1
    w.astype("f").tofile(f"work/weights{l}.f32")
    eye, lid = Part(), Part()
    rings = []
    for side in (-1, 1):
        rings.append([lid.size, 15 if l else 25])
        t = orbit(v, t, side, l, eye, lid, unit, seat)
        improve_ring(lid)
    Path(f"work/rings{l}.json").write_text(json.dumps(rings))
    x, y, z = v[:, :3].T
    dx = x - 2.55
    u = 0.5 + (0.58 * dx + 53 * np.arctan2(dx, z - 20)) / 253
    f = (1772 - y) / 231
    mask = (
        (z > 26)
        & (abs(dx) < 78)
        & (y > 1553)
        & ((y > 1615) | (z > 54))
        & (y < 1757)
        & (abs(u - 0.5) < 0.49)
    )
    face = np.all(mask[t], axis=1) & ((v[t, 5].mean(axis=1) > -0.19) | (z[t].min(axis=1) > 82))
    t0, t1 = t[~face], t[face]
    _, first, index = weld(v)
    seam = first[edges(index[t1]).flatten()]
    seam = seam[~((abs(abs(dx[seam]) - 31) < 26) & (abs(y[seam] - 1681) < 17) & (z[seam] > 70))]
    dist = cKDTree(v[seam, :3]).query(v[:, :3])[0]
    fade = ramp(0.75, 13, dist) * ramp(35, 69, z) * ramp(1555, 1571, y) * ramp(1756, 1734, y)
    v[:, 8] = np.clip(u, 0, 1)
    v[:, 9] = np.clip(f, 0, 1)
    # Roll the beard around the cheek, keeping the painted ear and
    # sideburn outside the map. Expose the native hairline at the temple.
    temple = ramp(1628, 1662, y)
    fade *= 1 - temple * ramp(49, 68, abs(dx))
    X = abs(dx)
    curved = np.minimum(50, X) + np.maximum(X - 50, 0) * (0.6 - 0.38 * temple)
    tx = 0.49162 + np.sign(dx) * curved * 0.004804
    ty = np.interp(
        y,
        [1540, 1562, 1608, 1634, 1661, 1681, 1701, 1745, 1770],
        [0.94, 0.844, 0.671, 0.589, 0.45837, 0.37967, 0.30097, 0.172, 0.087],
    )
    np.column_stack((v[:, 6:10], tx, ty, fade)).astype("f").tofile(f"work/wrap{l}.f32")
    t0.astype("I").tofile(f"work/body{l}.u32")
    t1.astype("I").tofile(f"work/face{l}.u32")
    v[:, :3] -= SHIFT
    v.astype("f").tofile(f"work/sculpt{l}.f32")
    parts = [eye.save("eye" + str(l)), lid.save("lid" + str(l))]
    Path(f"work/layers{l}.json").write_text(json.dumps(parts))
    Path("work/origin.json").write_text(json.dumps((SHIFT + [0.5654, 910, 0.4957]).tolist()))
    print(l, len(t0), len(t1), eye.size, lid.size)


for l in (0, 1):
    build(l)
