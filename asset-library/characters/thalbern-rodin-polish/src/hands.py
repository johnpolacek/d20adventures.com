"""Fit the shared pose shapes to the Rodin palm and finger lengths."""

import sys

sys.path.insert(0, "../thalbern-hi3d-polish/src")
import hands

# Local sections measured on the two separate hands of the Rodin bind.
# fmt: off
hands.BIND_LEFT=[
    [[34,36,27],[46,62,36],[46,86,41],[54,105,57],[65,127,74]],
    [[29,99,8],[24,126,9],[25,151,15],[21,176,32],[16,202,45]],
    [[-4,98,-1],[-9,126,0],[-14,151,6],[-23,176,21],[-32,197,38]],
    [[-33,89,0],[-40,112,3],[-53,133,11],[-63,155,30],[-68,176,45]],
    [[-51,70,6],[-63,85,12],[-72,102,20],[-84,118,36],[-90,134,49]],
]
hands.BIND_RIGHT=[
    [[35,35,27],[47,62,36],[48,85,43],[53,105,60],[62,127,75]],
    [[29,96,8],[24,125,10],[25,149,15],[19,174,29],[14,201,42]],
    [[-4,96,-2],[-6,124,-1],[-13,149,4],[-22,174,21],[-31,195,35]],
    [[-33,89,0],[-40,112,3],[-53,133,10],[-63,155,27],[-68,176,42]],
    [[-51,70,6],[-63,85,13],[-72,102,20],[-84,118,37],[-90,134,48]],
]
# fmt: on
# Rodin has thicker gathered wool. Compress the convex part only and
# preserve the width of the side folds through the bend.
import numpy as np

sleeve = hands.sleeve


def wool(bind, pose, points, pos, joints, weights, adj, unit, step, lod):
    mask, dst, fade, shade = sleeve(bind, pose, points, pos, joints, weights, adj, unit, step, lod)
    shoulder, elbow, wrist = pose[26:29, :3, 3]
    out = unit(unit(elbow - shoulder) + unit(elbow - wrist))
    d = (dst[mask] - elbow) @ out
    dst[mask] -= (0.17 * np.maximum(0, d - 0.024))[:, None] * out * fade
    hinge = unit(np.cross(elbow - shoulder, wrist - elbow))
    across = (dst[mask] - elbow) @ hinge
    dst[mask] += 0.12 * across[:, None] * hinge * fade
    return mask, dst, fade, shade


# Preserve a little of the original pinky spread on release.
for point, bias in zip(hands.OPEN[4], (0, 1, 3, 5, 7)):
    point[0] -= bias
hands.sleeve = wool
hands.correct(sys.argv[1])

# The body already carries a colour channel. Add the baked shade there,
# leaving alpha and the separate animated elbow shadow untouched.
from scipy.spatial import cKDTree

file = sys.argv[1]
p = np.fromfile(file + ".f32", "f").reshape(-1, 14)[:, :3] * 910 + [0.5654, 910, 0.4957]
cache = np.fromfile("work/occlusion.f32", "f").reshape(-1, 4)
d, j = cKDTree(cache[:, :3]).query(p, k=4)
w = 1 / (0.05 + d * d)
ao = (w * cache[j, 3]).sum(1) / w.sum(1)
x, y, z = p.T
neck = hands.step(131, 84, abs(x)) * hands.step(1462, 1518, y) * hands.step(1625, 1550, y)
shade = (1 - 0.81 * ao) * (1 - 0.24 * neck)
tint = np.fromfile(file + "-color.u8", "B").reshape(-1, 3).astype(float)
hand = hands.step(365, 436, abs(x)) * hands.step(1092, 985, y)
shade *= 1 + 0.19 * hand
# Dark umber bars in the pale feather silhouette behind his right ear.
quiver = hands.step(-100, -146, x) * hands.step(-65, -102, z) * hands.step(1516, 1565, y)
along = (y - 1560) * 0.89 - (x + 161) * 0.456
bars = np.exp(-(((along - 79) / 8) ** 2)) + 0.8 * np.exp(-(((along - 110) / 5) ** 2))
shade *= 1 - quiver * (0.29 + 0.39 * bars)
tint *= 1 - quiver[:, None] * [0.017, 0.08, 0.107]
# Keep each elbow shadow in gamut at full bend.
shadow = np.fromfile(file + "3COLOR_0.f32", "f").reshape(-1, 4)
tint = np.clip(tint * shade[:, None], 18, 255)
shadow[:, :3] *= tint / 255
shadow.tofile(file + "3COLOR_0.f32")
np.rint(tint).astype("B").tofile(file + "-color.u8")

# Relax overlong edges around the spread knuckles in pose space, including
# along duplicated UVs. Reproject only the local change into the shape.
import json


def relax_knuckles():
    bind, closed, _, inv = (
        np.array(json.load(open(file + ".json"))).reshape(4, -1, 4, 4).transpose(0, 1, 3, 2)
    )
    v = np.fromfile(file + ".f32", "f").reshape(-1, 14)
    xyz, first, index = np.unique(v[:, :3], axis=0, return_index=True, return_inverse=True)
    m = v[first]
    posed = np.einsum("ij,ijkl->ikl", m[:, 10:], (closed @ inv)[m[:, 6:10].astype(int)])
    key = file + "0POSITION.f32"
    delta = np.fromfile(key, "f").reshape(-1, 3)[first]
    live = np.any(delta != 0, axis=1)
    t = index[np.fromfile(file + ".u32", "I").reshape(-1, 3)]
    a, b, c = t[live[t].any(1)].T
    verts, pairs = np.unique(np.c_[np.r_[a, b, c], np.r_[b, c, a]], return_inverse=True)
    i, j = pairs.T
    F = posed[verts, :3, :3]
    base = np.einsum("ijk,ik->ij", F, xyz[verts] + delta[verts]) + posed[verts, :3, 3]
    lengths = np.linalg.norm(xyz[verts[i]] - xyz[verts[j]], axis=1) * 0.91
    q = base.copy()
    for _ in range(14):
        diff = q[j] - q[i]
        size = np.linalg.norm(diff, axis=1)
        err = size - np.clip(size, 0.46 * lengths, 1.65 * lengths)
        push = np.zeros_like(q)
        np.add.at(push, i, hands.unit(diff) * err[:, None])
        q += 0.52 * push / np.maximum(2, np.bincount(i, minlength=len(q)))[:, None]
    delta[verts] += np.linalg.solve(F, (q - base)[:, :, None])[:, :, 0] * live[verts, None]
    delta[index].astype("f").tofile(key)


relax_knuckles()
