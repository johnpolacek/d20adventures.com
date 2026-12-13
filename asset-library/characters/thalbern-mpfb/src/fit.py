"""Fit the MPFB skin to the game bind pose. Write two replacement streams per LOD."""

import json
from pathlib import Path

import numpy as np
from scipy.interpolate import RBFInterpolator
from scipy.spatial import cKDTree


def ramp(x, low, high):
    u = np.clip((x - low) / (high - low), 0, 1)
    return u * u * (3 - 2 * u)


def fitted(donor, names, joints):
    # Fit all digit chains, wrists, elbows and the torso together. A single
    # scale or shoulder rotation leaves the palms facing the wrong way.
    order = [list(donor["names"]).index(n) for n in names[:52]]
    source = donor["joints"][order]
    weights = donor["weights"][:, order]
    # Depth anchors keep the RBF from flattening the torso into the
    # plane of the collarbones. Match the volume inside the outer coat.
    torso = [2, 3, 6, 7, 8, 25, 26, 27]
    src, dst = [source], [joints[:52]]
    for sign in (-1, 1):
        src.append(source[torso] + [0, 0, sign * 0.08])
        dst.append(joints[torso] + [0, 0, sign * 0.115])
    fit = RBFInterpolator(np.vstack(src), np.vstack(dst), smoothing=0.000005)
    assert np.linalg.norm(fit(source) - joints[:52], axis=1).max() < 0.002
    return fit(donor["pos"]), weights


def sample(pos, weights, points, sigma):
    # A continuous falloff avoids hard nearest-vertex boundaries across
    # the dense triangles of the jacket and the backs of the hands.
    dist, nearest = cKDTree(pos).query(points, k=24 if sigma < 0.02 else 128)
    d2 = dist**2 - dist[:, :1] ** 2
    a = np.exp(-d2 / (2 * sigma**2))
    a *= np.maximum(0, 1 - d2 / d2[:, -1:]) ** 2
    a /= a.sum(axis=1, keepdims=True)
    return np.einsum("ij,ijk->ik", a, weights[nearest]), dist[:, 0]


def transfer(lod, donor):
    path = f"work/body{lod}"
    names, matrices = zip(*json.loads(Path(path + ".json").read_text()))
    scale = 1.82 / 2
    joints = np.linalg.inv(np.array(matrices).reshape(-1, 4, 4).transpose(0, 2, 1))[:, :3, 3] * scale
    pos, weights = fitted(donor, names, joints)
    pts = np.fromfile(path + ".xyz", "f").reshape(-1, 3) * scale
    ids = np.fromfile(path + ".JOINTS_0", "u1").reshape(-1, 4)
    quant = np.fromfile(path + ".WEIGHTS_0", "<u2").reshape(-1, 4)
    changed = np.zeros(len(pts), bool)
    for side in ("Left", "Right"):
        wrist = names.index(side + "Hand")
        shoulder = names.index(side + "Arm")
        for hand in (True, False):
            if hand:
                # Only the hand side of the cuff. Leave wrist roll alone.
                axis = joints[names.index(side + "HandMiddle1")] - joints[wrist]
                reach = (pts - joints[wrist]) @ (axis / np.linalg.norm(axis))
                mask = np.any((ids >= wrist) & (ids < wrist + 16) & (quant > 0), axis=1)
                amount = mask * ramp(reach, 0.008, 0.055) * ramp(reach, 0.225, 0.210)
                allowed = np.arange(wrist, wrist + 16)
            else:
                radius = np.linalg.norm(pts - joints[shoulder], axis=1)
                amount = ramp(radius, 0.17, 0.065) * ramp(pts[:, 1], 0.640, 0.590)
                # Protect the quiver and collar. Fade back to the original
                # weights away from the shoulder, including toward the spine.
                amount *= ramp(abs(pts[:, 0]), 0.08, 0.145) * ramp(pts[:, 2], -0.145, -0.095)
                allowed = [names.index(n) for n in ("Spine1", "Spine2", side + "Shoulder", side + "Arm")]

            rows = np.flatnonzero(amount > 0)
            source = weights[:, allowed].sum(1) > 0.01
            values, gap = sample(
                pos[source], weights[source][:, allowed], pts[rows], 0.010 if hand else 0.066
            )
            old = np.zeros((len(rows), len(names)))
            np.add.at(old, (np.arange(len(rows))[:, None], ids[rows]), quant[rows] / 65535)
            new = np.zeros_like(old)
            new[:, allowed] = values / values.sum(1, keepdims=True)
            if hand:
                # Do not borrow the flexion of the neighbour across a finger gap.
                digits = old[:, wrist + 1 : wrist + 16].reshape(-1, 5, 3).sum(2)
                support = ramp(digits, 0, 0.12) + (1 - ramp(digits.sum(1), 0.1, 0.45))[:, None]
                new[:, wrist + 1 : wrist + 16] *= np.repeat(np.minimum(1, support), 3, axis=1)
                new += old * (1 - new.sum(1, keepdims=True))
            u = amount[rows] * ramp(gap, 0.035 if hand else 0.115, 0.010 if hand else 0.055)
            u *= 0.60 if hand else 0.55
            mixed = old + u[:, None] * (new - old)
            index = np.argsort(-mixed, axis=1, kind="stable")[:, :4]
            val = np.take_along_axis(mixed, index, axis=1)
            q = np.rint(val / val.sum(1, keepdims=True) * 65535).astype(int)
            q[:, 0] += 65535 - q.sum(1)
            assert q.min() >= 0 and q.max() <= 65535
            keep = np.max(abs(mixed - old), axis=1) > 1 / 65535
            selected = rows[keep]
            assert len(selected) and not changed[selected].any()
            changed[selected] = True
            ids[selected] = index[keep]
            quant[selected] = q[keep]
            print(
                lod,
                side,
                "hand" if hand else "shoulder",
                len(selected),
                "rows, median gap (mm)",
                round(np.median(gap[keep]) * 1000, 1),
            )
    ids.tofile(path + ".mpfb.JOINTS_0")
    quant.tofile(path + ".mpfb.WEIGHTS_0")


if __name__ == "__main__":
    with np.load("work/donor.npz") as data:
        for level in range(3):
            transfer(level, data)
