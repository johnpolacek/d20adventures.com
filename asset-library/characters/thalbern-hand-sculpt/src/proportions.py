"""Measure the CC0 MakeHuman base, in the plane normal to each proximal phalanx."""

from pathlib import Path
import os
import numpy as np

obj = (
    Path(os.environ.get("TMPDIR", "/tmp"))
    / "d20-mpfb-0bf1118c5918b60c6f86c7ad7f05fa3cf1012613/src/mpfb/data/3dobjs/base.obj"
)
vertices, parts, edges = [], {}, set()
for line in obj.read_text().splitlines():
    if line.startswith("v "):
        vertices.append(list(map(float, line.split()[1:4])))
    if line.startswith("g "):
        group = line.split()[1]
        parts[group] = set()
    if line.startswith("f "):
        ids = [int(k.split("/")[0]) - 1 for k in line.split()[1:]]
        parts[group].update(ids)
        if group == "body":
            edges.update(tuple(sorted(p)) for p in zip(ids, ids[1:] + ids[:1]))

v = np.array(vertices)
a, b = v[np.array(sorted(edges))].transpose(1, 0, 2)
for i in range(2, 6):
    joints = np.array([v[list(parts[f"joint-l-finger-{i}-{k}"])].mean(0) for k in range(1, 5)])
    diameters = []
    for p, q in zip(joints, joints[1:]):
        axis = (q - p) / np.linalg.norm(q - p)
        center = (q + p) / 2
        x, y = (a - center) @ axis, (b - center) @ axis
        m = x * y < 0
        section = a[m] + (b[m] - a[m]) * (x[m] / (x[m] - y[m]))[:, None]
        ring = section[np.linalg.norm(section - center, axis=1) < 0.14]
        diameters.append(round(float(np.max(np.linalg.norm(ring[:, None] - ring, axis=2))) * 100, 1))
    print(i, diameters, "mm", "length", np.linalg.norm(np.diff(joints, axis=0), axis=1).sum() * 100)
