"""Correct pinched folds and redistribute weight over the rigid shoulder caps."""

import numpy as np
from scipy.sparse import coo_matrix, diags
from scipy.spatial import cKDTree


def refine(v, t, l, unit, ramp):
    P, first, index = np.unique(v[:, :3], axis=0, return_index=True, return_inverse=True)
    a, b, c = tri = index[t].T
    a0, b0 = np.r_[a, b, c], np.r_[b, c, a]
    mat = coo_matrix((np.ones(len(a0)), (a0, b0)), shape=(len(P), len(P))).tocsr()
    mat = mat + mat.T
    mat = diags(1 / np.maximum(1, np.asarray(mat.sum(1)).ravel())) @ mat
    x, y, z = P.T
    from fit import fit

    if l:
        return fit(P, first, index, tri, l)

    # A small rolling clearance around folds. Smooth locally only where
    # the outward side runs into another face of the same scan.
    def normals():
        tri_n = np.cross(P[b] - P[a], P[c] - P[a])
        n = np.zeros_like(P)
        for i in tri:
            np.add.at(n, i, tri_n)
        return unit(n), unit(tri_n)

    N0, _ = normals()
    mask = (
        ramp(8, 28, y)
        * np.maximum(ramp(1590, 1515, y), ramp(-60, -105, z) * ramp(1680, 1620, y))
        * ramp(478, 422, abs(x))
    )
    for _ in range(4):
        N, M = normals()
        probe = P + N * 2.68
        tree = cKDTree((P[a] + P[b] + P[c]) / 3)
        ids = np.where(mask > 0)[0]
        _, j = tree.query(probe[ids], k=7)
        delta = probe[ids, None] - P[a[j]]
        side = (M[j] * delta).sum(axis=2)
        opposed = (N[ids, None] * M[j]).sum(axis=2) < 0.3
        inside = (side < 0.28) & opposed
        flagged = np.zeros(len(P))
        flagged[ids] = inside.any(axis=1)
        strength = flagged.copy()
        for i in range(2):
            strength = np.maximum(strength, 0.84 * (mat @ strength))
        change = mat @ P - P
        P += change * (mask * strength * ramp(7, 2, np.linalg.norm(change, axis=1)) * 0.55)[:, None]
    # Separate surfaces facing into the same narrow gap. Spread the
    # displacement to their one-ring so a cuff keeps its curved edge.
    for _ in range(6):
        N, _ = normals()
        near = cKDTree(P).query_pairs(4.3, output_type="ndarray")
        i, j = near.T
        d = P[j] - P[i]
        n = unit(N[i] - N[j])
        select = ((N[i] * N[j]).sum(axis=1) < -0.32) & ((unit(d) * n).sum(axis=1) > 0.18)
        i, j, d, n = i[select], j[select], d[select], n[select]
        move = n * (4.3 - np.linalg.norm(d, axis=1))[:, None] * 0.32
        out = np.zeros_like(P)
        np.add.at(out, i, -move)
        np.add.at(out, j, move)
        out /= np.maximum(1, np.bincount(np.r_[i, j], minlength=len(P)))[:, None]
        P += (0.65 * out + 0.35 * (mat @ out)) * mask[:, None]
    # Open up the leather cuff where the two layers come together. From
    # the arm tangent, displace the inner lip toward the sleeve and roll the
    # outer lip forward. Work in local space on both sides of the UV seams.
    along = unit(np.array([0.63, 0.78, 0]))
    radial = unit(np.array([0.76, -0.61, 0.21]))
    local = P - [-351, 1084, 35]
    fall = ramp(24, 7, np.linalg.norm(local, axis=1))
    N, _ = normals()
    for _ in range(3):
        opening = np.maximum(0, (P - [-351, 1084, 35]) @ radial)
        bias = np.tanh((opening - 1.25) * 1.65)
        delta = bias[:, None] * radial + 0.6 * np.tanh((local @ along) * 0.35)[:, None] * along
        P += (0.58 * delta + 0.12 * (mat @ P - P)) * fall[:, None]
    N, _ = normals()
    fit(P, first, index, tri, l)
    v[:, :3] = P[index]
    v[:, 3:6] = unit(v[:, 3:6] + (N - N0)[index])
