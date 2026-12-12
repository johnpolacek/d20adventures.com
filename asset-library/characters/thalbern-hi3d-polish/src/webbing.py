"""Rebuild the two narrow openings between the middle and ring fingers."""

import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components


def triangulate(points, blocked):
    # Minimise total squared edge length within the 3D loop. Its two sides
    # fold over one another in projection, so a flat ear cut won't work.
    n = len(points)
    length = ((points[:, None] - points) ** 2).sum(axis=-1)
    cost = np.zeros((n, n))
    split = {}
    for span in range(2, n):
        for i in range(n - span):
            j = i + span
            k = np.arange(i + 1, j)
            scores = cost[i, k] + cost[k, j]
            best = scores.argmin()
            split[i, j] = k[best]
            cost[i, j] = np.inf if (i, j) in blocked and span < n - 1 else scores[best] + length[i, j]
    assert np.isfinite(cost[0, -1])

    def emit(i, j):
        if j <= i + 1:
            return []
        k = split[i, j]
        return [(i, k, j)] + emit(i, k) + emit(k, j)

    return np.array(emit(0, n - 1))


def repair(v, t, level, unit):
    # Both input levels contain the same double-sided fans with palm
    # weights at the centre. Keep their UV islands and the outer skin.
    weights = np.fromfile(f"work/weights{level}.f32", "f").reshape(-1, 8)
    p, index = np.unique(v[:, :3], axis=0, return_inverse=True)
    for point, count in [([-482, 898, 36], 70), ([480, 901, 34], 68)]:
        hub = np.argmin(np.linalg.norm(p - point, axis=1))
        cut = (index[t] == hub).any(1)
        assert cut.sum() == 2 * count
        patch = np.unique(t[cut])
        t = t[~cut]
        patch_vertex = {index[i]: i for i in patch if index[i] != hub}
        assert len(patch_vertex) == count
        # Follow the oriented rim in the opposite direction to the old skin.
        surface = t[np.isin(index[t], list(patch_vertex)).sum(1) >= 2]
        ids = {index[i]: i for i in surface.ravel()}
        edges = np.vstack([surface[:, [j, (j + 1) % 3]] for j in range(3)])
        links = {(a, b) for a, b in index[edges] if a in patch_vertex and b in patch_vertex}
        walk = {b: a for a, b in links if (b, a) not in links}
        assert len(walk) == count
        # Each hub also tied a tiny disconnected scan fragment to the
        # finger. Remove only the fragment exposed by this cut.
        a, b, c = index[t].T
        graph = coo_matrix((np.ones(3 * len(a)), (np.r_[a, b, c], np.r_[b, c, a])), shape=(len(p),) * 2)
        _, component = connected_components(graph, directed=False)
        while walk:
            loop = [min(walk)]
            while (nxt := walk.pop(loop[-1])) != loop[0]:
                loop.append(nxt)
            island_mask = component == component[loop[0]]
            if island_mask.sum() < 32:
                t = t[~island_mask[index[t[:, 0]]]]
                continue
            order = {a: i for i, a in enumerate(loop)}
            blocked = {
                (order[a], order[b]) for a, b in links if a in order and b in order and (b, a) in links
            }
            triangles = triangulate(p[loop], blocked)
            island = [patch_vertex[a] for a in loop]
            weights[island] = weights[[ids[a] for a in loop]]
            t = np.vstack([t, np.asarray(island)[triangles]])
        # Blend across the seam so the patch doesn't catch a separate highlight.
        rim = np.isin(index, list(patch_vertex))
        a, b, c = index[t[rim[t].any(1)]].T
        if not level:
            # Redistribute the pinched boundary before computing the normals.
            edges = np.vstack([np.c_[a, b], np.c_[b, c], np.c_[c, a]])
            u, w = np.vstack((edges, edges[:, ::-1])).T
            sites = np.unique(u)
            strength = np.where(np.isin(sites, list(patch_vertex)), 0.46, 0.04)
            for _ in range(5):
                means = np.zeros_like(p)
                np.add.at(means, u, p[w])
                p[sites] += strength[:, None] * (means[sites] / np.bincount(u)[sites, None] - p[sites])
            v[:, :3] = p[index]
            rim = np.isin(index, sites)
            a, b, c = index[t[rim[t].any(1)]].T
        normals = np.zeros_like(p)
        cross = np.cross(p[b] - p[a], p[c] - p[a])
        for j in (a, b, c):
            np.add.at(normals, j, cross)
        v[rim, 3:6] = unit(normals[index[rim]])
    weights.tofile(f"work/weights{level}.f32")
    return t
