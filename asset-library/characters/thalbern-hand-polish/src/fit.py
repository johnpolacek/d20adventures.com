"""Relax distorted joints in posed millimetres. Write only the affected curl rows."""
import json
import sys
from pathlib import Path

import numpy as np
from scipy.sparse import coo_matrix, diags

sys.path.insert(0, str(Path("../thalbern-hi3d-polish/src").resolve()))
from hands import BIND_LEFT, BIND_RIGHT, step, unit


def relax(rest, posed, tri, reach, lod):
    # An edge spring engages outside a band of natural compression/extension.
    # Diffuse the correction into its neighbourhood, keeping the wrist fixed.
    a, b = np.unique(np.sort(np.vstack([tri[:, [i, (i + 1) % 3]] for i in range(3)]), axis=1), axis=0).T
    adj = coo_matrix((np.ones(len(a)), (a, b)), shape=(len(posed),) * 2).tocsr()
    adj = adj + adj.T
    degree = np.maximum(1, np.asarray(adj.sum(axis=1)).ravel())
    avg = diags(1 / degree) @ adj
    length = np.linalg.norm(rest[b] - rest[a], axis=1)
    ratio = np.linalg.norm(posed[b] - posed[a], axis=1) / np.maximum(length, 0.01)
    stress = np.zeros(len(posed))
    for ids in [a, b]:
        np.maximum.at(stress, ids, np.maximum(step(1.32, 2, ratio), step(0.72, 0.32, ratio)))
    for _ in range(2 if lod == 0 else 1):
        stress = np.maximum(stress, 0.8 * (avg @ stress))
    weight = (step(53, 88, reach) * stress)[:, None]
    x = posed.copy()
    for _ in range(22 if not lod else 10):
        edge = x[b] - x[a]
        distance = np.linalg.norm(edge, axis=1)
        force = unit(edge) * (distance - np.clip(distance, 0.7 * length, 1.28 * length))[:, None]
        drift = np.zeros_like(x)
        np.add.at(drift, a, force)
        np.add.at(drift, b, -force)
        smooth = avg @ x - x
        # Smooth along the surface. A small normal component rounds sharp folds.
        normal = normals(x, tri)
        smooth -= 0.8 * normal * (smooth * normal).sum(axis=1, keepdims=True)
        delta = x - posed
        drift = drift / degree[:, None] + smooth * (0.28 if not lod else 0.045)
        delta += weight * drift - 0.12 * delta
        x = posed + unit(delta) * np.minimum(np.linalg.norm(delta, axis=1, keepdims=True), 3.5 if not lod else 3)
    return x


def normals(x, tri):
    a, b, c = x[tri].transpose(1, 0, 2)
    n = np.cross(b - a, c - a)
    total = np.zeros_like(x)
    for ids in tri.T:
        np.add.at(total, ids, n)
    return unit(total)


def fit(lod, maps):
    path = f"work/{lod}"
    def read(name, cols, dtype="f"):
        return np.fromfile(path + name, dtype).reshape(-1, cols)

    B, A, inverse = np.array(json.loads(Path(path + ".json").read_text())).reshape(3, -1, 4, 4).transpose(0, 1, 3, 2)
    positions = read("POSITION", 3).astype(float)
    triangles = read("index", 3, "I")
    weights = read("WEIGHTS_0", 4)
    joints = read("JOINTS_0", 4).astype(int)
    surface = read("NORMAL", 3)
    rest = (np.c_[positions, np.ones(len(positions))] @ (B @ inverse)[0].T)[:, :3]
    cut = np.zeros(len(triangles), bool)
    local = np.zeros_like(rest)
    side_id = np.full(len(rest), -1)
    for side, h in enumerate([9, 28]):
        y = unit(B[h+7, :3, 3] - B[h, :3, 3])
        z = unit(np.cross(y, B[h+4, :3, 3] - B[h+13, :3, 3]))
        basis = np.stack([np.cross(z, y), y, -z if side else z], axis=1)
        xyz = (rest - B[h, :3, 3]) @ basis * 1000
        mask = (xyz[:, 1] > 12) & (np.linalg.norm(xyz, axis=1) < 225)
        mask &= np.any((joints >= h) & (joints <= h+15) & (weights > 0), axis=1)
        # Keep an underpainted band of original skin above the leather.
        cut |= (mask & (xyz[:, 1] > 43))[triangles].all(axis=1)
        local[mask] = xyz[mask]
        side_id[mask] = side
        ids = np.flatnonzero(mask)
        points, first, inv = np.unique(positions[ids], axis=0, return_index=True, return_inverse=True)
        remap = np.full(len(rest), -1)
        remap[ids] = inv
        tri = remap[triangles[mask[triangles].all(axis=1)]]
        src = ids[first]
        curl = read("curl" + str(side), 3, "h")[src] / 32767.
        skin = np.einsum("ij,ijkl->ikl", weights[src], (A @ inverse)[joints[src]])
        linear = skin[:, :3, :3]
        p = (np.einsum("ijk,ik->ij", linear, points + curl) + skin[:, :3, 3]) * 1000
        dst = relax(xyz[src], p, tri, xyz[src, 1], lod)
        # Keep the close web between the index and middle finger out of
        # the relaxation. Both surfaces already touch here in Bow Idle.
        if side and not lod:
            d = np.linalg.norm(xyz[src] - [8, 118, 5], axis=1)
            dst = p + (dst - p) * step(5, 11, d)[:, None]
        if not side:
            grip = json.loads(Path(path + "grip.json").read_text())
            seat = A[h] @ np.array(grip["matrix"]).reshape(4, 4).T
            def gap(points):
                q = (points - seat[:3, 3]*1000) @ seat[:3, :3]
                profile = np.interp(q[:, 1], *np.array(grip["rings"]).T)
                return np.linalg.norm(q[:, [0, 2]], axis=1) - profile
            # The original fingers run through the grip in a few places.
            # Move them to its surface, easing the displacement out laterally.
            q = (dst - seat[:3, 3]*1000) @ seat[:3, :3]
            radial = unit(q * [1, 0, 1]) @ seat[:3, :3].T
            push = np.maximum(0, 0.10 - gap(dst))
            for _ in range(3):
                neighbour = np.zeros_like(push)
                for i in range(3):
                    np.maximum.at(neighbour, tri[:, i], push[tri].max(1))
                push = np.maximum(push, 0.60 * neighbour)
            if lod:
                # Coarse joints share whole facets. Pin the original contact
                # band since projecting them increases finger intersections.
                dst = p + (dst - p) * step(1, 5, gap(p))[:, None]
            else:
                dst += radial * push[:, None]
            assert np.all(gap(dst) >= np.minimum(0, gap(p)) - 0.01)
            print("contact mm", gap(p).min(), gap(dst).min(), (gap(p)<0).sum(), (gap(dst)<0).sum())
        moved = np.linalg.norm(dst - p, axis=1)
        active = moved > 0.015
        delta = np.linalg.solve(linear, ((dst - p) / 1000)[:, :, None])[:, :, 0]
        wanted = unit(np.linalg.solve(linear, normals(dst, tri)[:, :, None])[:, :, 0])
        key = path + "edit" + str(side)
        select = active[inv]
        ids[select].astype("I").tofile(key)
        (curl + delta)[inv[select]].astype("f").tofile(path + "POSITION" + str(side))
        (wanted[inv[select]] - surface[ids[select]]).astype("f").tofile(path + "NORMAL" + str(side))
        print(lod, side, "edited", active.sum(), "peak mm", round(moved.max(), 2))
    if maps:
        from atlas import bake
        cut.astype("B").tofile(path + "cut")
        bake(path, lod, triangles[cut], positions, surface, read("TEXCOORD_0", 2), local, side_id, [BIND_LEFT, BIND_RIGHT])


if __name__ == "__main__":
    fit(int(sys.argv[1]), sys.argv[2] == "maps")
