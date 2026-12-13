"""Bake soft, short-range occlusion on the costume in local Blender.
Use one bake for all three meshes so folds hold their shade across cuts.
"""

from mathutils.bvhtree import BVHTree
import numpy as np

v = np.fromfile("work/sculpt0.f32", "f").reshape(-1, 11)
p, first, index = np.unique(v[:, :3], axis=0, return_index=True, return_inverse=True)
index = index.ravel()
faces = [index[np.fromfile(f"work/{name}0.u32", "I").reshape(-1, 3)] for name in ("body", "face")]
tree = BVHTree.FromPolygons(p.tolist(), np.concatenate(faces).tolist(), all_triangles=True)
normal = v[first, 3:6]
idx = np.unique(faces[0])
seam = np.intersect1d(idx, np.unique(faces[1]))
q = np.arange(72) + 0.5
y = 2 * q / len(q) - 1
r = np.sqrt(1 - y**2)
d = np.column_stack([r * np.cos(q * 2.399963), y, r * np.sin(q * 2.399963)])
directions = d.tolist()
ao = np.zeros(len(p))
for i in idx:
    n = normal[i]
    point = (p[i] + n * 0.75).tolist()
    weight = d @ n
    visible = 0.0
    for j in np.flatnonzero(weight > 0.05):
        hit = tree.ray_cast(point, directions[j], 76.0)[3]
        if hit is not None:
            visible += weight[j] * max(0.0, 1 - hit / 76.0)
    ao[i] = min(1.0, visible * 4 / len(d))
a, b, c = faces[0].T
i, j = np.r_[a, b, c, b, c, a], np.r_[b, c, a, a, b, c]
for _ in range(2):
    ao = ao * 0.68 + 0.32 * np.bincount(i, weights=ao[j], minlength=len(p)) / np.maximum(
        1, np.bincount(i, minlength=len(p))
    )
# Rejoin the baked portrait cleanly along the boundary.
ao[seam] = 0.0
np.column_stack((p[idx], ao[idx])).astype("f").tofile("work/occlusion.f32")
print("Costume shade", len(idx), np.percentile(ao[idx], [50, 90, 99]))
