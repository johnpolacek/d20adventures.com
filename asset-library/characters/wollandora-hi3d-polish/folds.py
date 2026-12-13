"""Relax tight robe folds without opening seams or moving the grip."""
import sys
import numpy as np
from scipy.sparse import coo_matrix, diags
from scipy.spatial import cKDTree


def unit(v):
    return v / np.maximum(1e-9, np.linalg.norm(v, axis=1, keepdims=True))


from pathlib import Path

data = Path(sys.argv[1]).read_bytes()
n = int.from_bytes(data[:4], "little")
xyz = np.frombuffer(data, "<f4", count=n*3, offset=4).reshape(-1, 3)
triangles = np.frombuffer(data, "<u4", offset=4+n*12).reshape(-1, 3)
p, index = np.unique(xyz.astype(float)*1000, axis=0, return_inverse=True)
tri = index[triangles]
a, b, c = tri.T
edges = coo_matrix((np.ones(tri.size), (tri.ravel(), tri[:, [1, 2, 0]].ravel())), shape=(len(p),len(p))).tocsr()
edges += edges.T
avg = diags(1 / np.maximum(1, edges.sum(1).A1)) @ edges
x, y, z = p.T.copy()
fixed = (y < -975) | ((y > 640) & (abs(x) < 107) & (z > 25)) | ((x < -420) & (z > 203))
source = p.copy()

# Adapt the rolling probe from Thalbern's fair.py. Check the whole
# robe and mantle, including vertices shared by multiple UV islands.
for _ in range(6):
    normal = np.cross(p[b]-p[a], p[c]-p[a])
    vertex = np.zeros_like(p)
    for i in (a,b,c):
        np.add.at(vertex, i, normal)
    vertex, normal = unit(vertex), unit(normal)
    at = p + 2.8*vertex
    _, near = cKDTree(p[tri].mean(axis=1)).query(at, k=8)
    side = ((at[:,None]-p[a[near]])*normal[near]).sum(axis=2)
    opposed = (vertex[:,None]*normal[near]).sum(axis=2) < 0.25
    tight = ((side < 0.4) & opposed).any(axis=1).astype(float)
    tight = np.maximum(tight, 0.72*(avg @ tight))
    tight[fixed] = 0
    change = (avg @ p - p) * (0.52*tight[:,None])
    delta = p + change - source
    p = source + unit(delta)*np.minimum(3.2,np.linalg.norm(delta,axis=1,keepdims=True))

sys.stdout.buffer.write((p[index]/1000).astype("<f4").tobytes())
