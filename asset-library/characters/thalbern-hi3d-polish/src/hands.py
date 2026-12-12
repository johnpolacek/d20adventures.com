"""Fit hand and sleeve shapes against the final skin in Shoot."""

import json
import sys

import numpy as np
from scipy.interpolate import CubicSpline
from scipy.sparse import coo_matrix, diags
from scipy.spatial import cKDTree

from sleeve import sleeve

# Cross sections of the scanned hand in wrist space. Each row describes
# the thumb, index, middle, ring and little finger in turn.
# fmt: off
BIND_LEFT = [
    [[38,37,32],[51,63,42],[62,86,54],[75,104,65],[80,119,68]],
    [[28,93,7],[23,119,10],[24,140,15],[24,159,29],[23,181,40]],
    [[-3,100,-1],[-4,124,-1],[-5,149,-1],[-10,175,10],[-15,199,23]],
    [[-33,99,2],[-37,120,4],[-38,143,11],[-41,163,19],[-45,180,24]],
    [[-49,77,9],[-54,100,14],[-59,120,23],[-61,140,39],[-61,155,46]],
]
BIND_RIGHT = [
    [[37,37,28],[49,64,35],[60,87,52],[71,105,62],[72,121,65]],
    [[28,93,5],[23,119,9],[25,142,11],[25,162,26],[25,186,36]],
    [[-3,100,-3],[-5,124,-4],[-4,149,-5],[-9,175,5],[-15,206,17]],
    [[-33,99,0],[-37,120,0],[-39,146,4],[-40,168,13],[-43,186,18]],
    [[-49,77,7],[-54,100,10],[-57,122,19],[-59,143,36],[-59,160,44]],
]

# The wrist is the origin. First component runs across the knuckles,
# second is along the back of the hand and third faces into the palm.
LEFT = [
    [[29,36,25],[36,60,39],[36,83,56],[27,110,69],[11,133,71]],
    [[32,92,1],[32,126,0],[31,142,16],[28,140,46],[23,117,61]],
    [[10,95,-4],[9,129,-1],[9,144,20],[8,137,51],[5,104,61]],
    [[-12,92,-3],[-12,126,0],[-12,141,18],[-12,134,46],[-11,108,59]],
    [[-32,81,3],[-31,107,2],[-32,130,10],[-32,136,34],[-29,115,55]],
]
RIGHT = [
    [[26,37,20],[31,55,36],[29,73,45],[26,90,48],[23,106,45]],
    [[30,86,3],[30,113,2],[27,136,11],[24,145,33],[22,129,50]],
    [[7,89,-2],[7,115,-3],[4,143,4],[3,153,27],[2,137,47]],
    [[-14,88,1],[-14,110,1],[-15,130,9],[-16,137,33],[-16,116,47]],
    [[-32,78,7],[-32,99,8],[-33,116,15],[-33,119,34],[-32,98,41]],
]

OPEN = [
    [[27,36,19],[38,55,33],[43,76,42],[44,94,43],[43,110,40]],
    [[30,86,3],[31,110,2],[31,132,6],[32,155,13],[32,174,19]],
    [[7,89,-2],[8,114,-3],[8,141,0],[7,165,11],[7,182,24]],
    [[-14,88,1],[-15,110,0],[-17,134,6],[-18,151,19],[-19,165,31]],
    [[-32,78,7],[-35,99,9],[-37,118,16],[-39,132,26],[-39,141,39]],
]
# fmt: on


def unit(a):
    return a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-8)


def step(a, b, t):
    u = np.clip((t - a) / (b - a), 0, 1)
    return u * u * (3 - 2 * u)


def curve(points, src, dst, finger):
    source = CubicSpline(np.arange(5), src, bc_type="natural")
    target = CubicSpline(np.arange(5), dst, bc_type="natural")
    # Transfer each skin point in the local frame of the nearest section.
    ts = np.linspace(-0.5, 4.4, 95)
    t = ts[np.argmin(np.sum((points[:, None] - source(ts)) ** 2, axis=-1), axis=1)]
    for _ in range(3):
        v = source(t, 1)
        t = np.clip(t + np.sum((points - source(t)) * v, axis=1) / np.sum(v * v, axis=1), -0.55, 4.3)

    def frame(fn):
        y = unit(fn(t, 1))
        z = unit(np.cross([1, 0, 0], y))
        return np.stack([np.cross(y, z), y, z], axis=1)

    offset = np.einsum("ijk,ik->ij", frame(source), points - source(t))
    # Recover volume over the flattened ring knuckle. The radius
    # tapers past the last joint and rolls over at the nail.
    radius = np.array([14, 11.5, 12, 11.2, 10])[finger]
    girth = radius * (1 - 0.14 * step(1.2, 3.5, t)) * (1 - 0.5 * step(3.58, 4, t))
    crease = np.exp(-(((t - 1.52) / 0.24) ** 2)) + 0.82 * np.exp(-(((t - 2.82) / 0.19) ** 2))
    girth *= 0.95 + 0.15 * crease
    scale = girth / np.maximum(3, np.linalg.norm(offset, axis=1))
    offset *= np.clip(scale, 0.63, 1.57)[:, None] ** 0.75
    return target(t) + np.einsum("ijk,ij->ik", frame(target), offset), t, crease


def shape(xyz, side, labels, pose):
    x, y, z = xyz.T
    # Narrow the fan of the palm. Keep the wrist join in the bracer.
    result = xyz.copy()
    # Warm the knuckles, cool the nail beds and deepen the finger webs.
    tint = np.tile([0.74, 0.65, 0.54], (len(x), 1))
    result[:, 0] = x * 0.78 + 6
    result[:, 1] = y * 0.91
    result[:, 2] = z * 0.85 + 1.5
    for finger, (source, target) in enumerate(zip(BIND_RIGHT if side else BIND_LEFT, pose)):
        mask = labels == finger
        mapped, t, crease = curve(xyz[mask], source, target, finger)
        mix = step(-0.5, 1.22, t)[:, None]
        result[mask] += mix * (mapped - result[mask])
        tip = step(3.1, 3.65, t) * step(4.1, 3.73, t)
        nail = tip * step(-2, -7, z[mask] - CubicSpline(np.arange(5), source)(t)[:, 2])
        tint[mask] -= crease[:, None] * [0.05, 0.12, 0.10]
        tint[mask] += nail[:, None] * [0.05, 0.14, 0.17]
        tint[mask] -= np.exp(-(((t - 0.43) / 0.44) ** 2))[:, None] * [0.08, 0.11, 0.09]
    return result, tint


def correct(name):
    lod = int(name[-1])
    with open(name + ".json") as file:
        B, closed, opened, inverse = np.array(json.load(file)).reshape(4, -1, 4, 4).transpose(0, 1, 3, 2)
    v = np.fromfile(name + ".f32", "f").reshape(-1, 14).astype(float)
    rest, first, index = np.unique(v[:, :3], axis=0, return_index=True, return_inverse=True)
    tri = index[np.fromfile(name + ".u32", "I").reshape(-1, 3)]
    idx = v[first, 6:10].astype(int)
    pts = (np.c_[rest, np.ones(len(rest))] @ (B @ inverse)[0].T)[:, :3]
    edge = np.vstack((tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]))
    adj = coo_matrix((np.ones(len(edge)), edge.T), shape=(len(rest),) * 2).tocsr()
    adj = adj + adj.T
    adj = diags(1 / np.maximum(1, np.asarray(adj.sum(1)).ravel())) @ adj
    colors = np.ones_like(pts)

    def write_target(key, mask, dst, fade, pos, skin):
        # Rebuild normals at the sculpt, welding across texture seams.
        a, b, c = dst[tri].transpose(1, 0, 2)
        n = np.cross(b - a, c - a)
        normals = np.zeros_like(dst)
        for col in tri.T:
            np.add.at(normals, col, n)
        d = np.zeros_like(dst)
        d[mask] = np.linalg.solve(skin[mask], (dst[mask] - pos[mask])[:, :, None])[:, :, 0]
        dn = np.zeros_like(dst)
        wanted = unit(np.linalg.solve(skin[mask], unit(normals[mask])[:, :, None])[:, :, 0])
        dn[mask] = (wanted - v[first[mask], 3:6]) * fade
        for field, data in [("POSITION", d), ("NORMAL", dn)]:
            assert np.isfinite(data).all()
            data[index].astype("f").tofile(name + str(key) + field + ".f32")

    for key, (side, h, A, pose) in enumerate(
        [(0, 9, closed, LEFT), (1, 28, closed, RIGHT), (1, 28, opened, OPEN)]
    ):
        posed = np.einsum("ij,ijkl->ikl", v[first, 10:], (A @ inverse)[idx])
        skin = posed[:, :3, :3]
        pos = np.einsum("ijk,ik->ij", skin, rest) + posed[:, :3, 3]
        y = unit(B[h + 7, :3, 3] - B[h, :3, 3])
        z = unit(np.cross(y, B[h + 4, :3, 3] - B[h + 13, :3, 3]))
        basis = np.stack([np.cross(z, y), y, -z if side else z], axis=1)
        xyz = (pts - B[h, :3, 3]) @ basis * 1000
        # Limit the key to the hand volume, excluding nearby belt and leg surfaces.
        mask = (xyz[:, 1] > 7) & (np.abs(xyz[:, 0]) < 108) & (np.abs(xyz[:, 2]) < 100) & (xyz[:, 1] < 225)
        j = idx[mask]
        assert ((j >= h) & (j <= h + 15)).any(axis=1)[xyz[mask, 1] > 48].all()
        lab = np.where((j > h) & (j <= h + 15), (j - h - 1) // 3, -1)
        influence = np.stack([np.sum(v[first[mask], 10:] * (lab == k), axis=1) for k in range(5)], axis=1)
        labels = np.where(influence.sum(1) > 0.25, influence.argmax(1), -1)
        # Some skin between adjacent digits has no phalanx influence.
        # Project it onto the nearest centreline beyond the knuckles.
        fill = (labels < 0) & (xyz[mask, 1] > 91)
        midlines = np.array(
            [
                CubicSpline(np.arange(5), row)(np.linspace(0, 4, 41))
                for row in (BIND_RIGHT if side else BIND_LEFT)
            ]
        )
        labels[fill] = cKDTree(midlines.reshape(-1, 3)).query(xyz[mask][fill])[1] // 41
        local, tint = shape(xyz[mask], side, labels, pose)
        frame = A[h, :3, :3] @ B[h, :3, :3].T @ basis
        moved = local @ frame.T * 0.001 + A[h, :3, 3]
        dst = pos.copy()
        fade = step(7, 48, xyz[mask, 1])[:, None]
        colors[mask] = 1 + fade * (tint - 1)
        dst[mask] += fade * (moved - pos[mask])
        k = step(12, 58, xyz[mask, 1])[:, None]
        # A reduced finger may have only one ring around each joint.
        # A strong smoothing pass would flatten the whole fingertip.
        passes, amount = (4, 0.33) if lod == 0 else (1, 0.12)
        for _ in range(passes):
            dst[mask] += k * ((adj @ dst)[mask] - dst[mask]) * amount
        write_target(key, mask, dst, fade, pos, skin)
        if key == 1:  # The right elbow and closed hand use the same pose.
            area, cloth, fade, shade = sleeve(B, A, pts, pos, idx, v[first, 10:], adj, unit, step, lod)
            write_target(3, area, cloth, fade, pos, skin)
            shade[index].astype("f").tofile(name + "3COLOR_0.f32")

    np.rint(255 * colors[index]).astype("B").tofile(name + "-color.u8")


if __name__ == "__main__":
    correct(sys.argv[1])
