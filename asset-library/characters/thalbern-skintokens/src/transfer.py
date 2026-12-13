"""Transfer a single take to the polished figure, limiting edits to test areas."""

import json
import sys
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

from contacts import radii
from copies import top
from raw import Source


def blend(x, y):
    u = np.clip((x - y[0]) / (y[1] - y[0]), 0, 1)
    return u * u * (3 - 2 * u)


def trial(tag):
    s = Source()
    field = np.load(f"work/runs/skin{tag}.npz")
    tree = cKDTree(field["verts"])
    w = field["weights"]
    meters = 1.82 / np.ptp(s.v[:, 1])
    for i in range(3):
        path = f"work/body{i}"
        rig = json.loads(Path(path + ".json").read_text())
        assert [n for n, _ in rig[:52]] == s.names and len(rig) == 59
        b = np.linalg.inv(np.array([row for n, row in rig[:52]]).reshape(-1, 4, 4).transpose(0, 2, 1))[
            :, :3, 3
        ]
        scale = ((b - b.mean(0)) * (s.joint - s.joint.mean(0))).sum() / np.square(b - b.mean(0)).sum()
        t = s.joint.mean(0) - scale * b.mean(0)
        assert abs(b * scale + t - s.joint).max() < 1e-6
        pts = np.fromfile(path + ".xyz", "f").reshape(-1, 3) * scale + t
        ids = np.fromfile(path + ".JOINTS_0", "u1").reshape(-1, 4)
        quant = np.fromfile(path + ".WEIGHTS_0", "<u2").reshape(-1, 4)
        amount = np.zeros(len(pts))
        for bone, site in [
            (7, "shoulder"),
            (26, "shoulder"),
            (8, "elbow"),
            (27, "elbow"),
            (44, "hip"),
            (48, "hip"),
            (45, "knee"),
            (49, "knee"),
        ]:
            distance = np.linalg.norm(pts - s.joint[bone], axis=1) * meters
            edge = radii[site]
            amount = np.maximum(amount, 1 - blend(distance, [edge, edge + 0.085]))
        # The 52-bone inference has no eyelids, and its head and hands are
        # outside this test. Protect the portrait, hands and wrist transitions.
        amount *= 1 - blend(pts[:, 1], [0.326, 0.352])
        for wrist in [9, 28]:
            amount *= blend(np.linalg.norm(pts - s.joint[wrist], axis=1) * meters, [0.083, 0.132])
        chosen = np.flatnonzero(amount > 0)
        for j in range(0, len(chosen), 4096):
            rows = chosen[j : j + 4096]
            d, neighbours = tree.query(pts[rows], k=4)
            assert d[:, 0].max() * meters < 0.015
            # Squared inverse distance, almost exact at matching vertices.
            a = 1 / (d * d + 1e-12)
            a /= a.sum(1, keepdims=True)
            nearest = np.einsum("ij,ijk->ik", a, w[neighbours])
            new = np.zeros((len(rows), 59))
            new[:, :52] = nearest / nearest.sum(1, keepdims=True)
            old = np.zeros_like(new)
            np.add.at(old, (np.arange(len(rows))[:, None], ids[rows]), quant[rows] / 65535.0)
            u = amount[rows, None]
            index, val = top(new * u + old * (1 - u), 4)
            q = np.round(val * 65535).astype(int)
            q[:, 0] += 65535 - q.sum(1)
            assert q.min() >= 0 and q.max() <= 65535
            ids[rows] = index
            quant[rows] = q
        print(i, len(chosen), len(pts), int((amount > 0.999).sum()), "full", flush=True)
        ids.tofile(path + "." + tag + ".JOINTS_0")
        quant.tofile(path + "." + tag + ".WEIGHTS_0")


if __name__ == "__main__":
    trial(sys.argv[1])
