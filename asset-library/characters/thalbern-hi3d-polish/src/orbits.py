import mapbox_earcut as earcut
import numpy as np


def edges(idx):
    e, c = np.unique(
        np.sort(np.vstack([idx[:, [k, (k + 1) % 3]] for k in range(3)]), axis=1), axis=0, return_counts=True
    )
    return e[c == 1]


def loop(e):
    ring = [*e[0]]
    for _ in range(len(e)):
        walk = e[np.any(e == ring[-1], axis=1)].flatten()
        assert len(walk) == 4, "branched eye boundary"
        next_id = walk[(walk != ring[-1]) & (walk != ring[-2])][0]
        if next_id == ring[0]:
            break
        ring.append(next_id)
    assert len(e) == len(ring), "extra islands in eye"
    return ring


def orbit(v, t, side, l, eye, lid, unit, seat):
    # Rebuild the orbital opening with a nested series of lid loops. All
    # seam vertices are welded in space, even across material boundaries.
    x, y, z = v[:, :3].T
    a = ((x - 2.55) * side - 31) / 18.4
    b = (y - 1681 - a * 1.6) / 8.4
    selected = (a * a + b * b < 1) & (z > 65)
    cut = selected[t].any(axis=1)
    _, first, idx = np.unique(v[:, :3], axis=0, return_index=True, return_inverse=True)
    ring = v[first[loop(edges(idx[t[cut]]))]]
    assert np.min(ring[:, -1]) > 0.998
    count = 25 if not l else 15
    q, tau = np.meshgrid(np.linspace(-0.999, 0.999, count), np.linspace(0, 1, 8 if not l else 5))
    w = (1 - q * q) ** 0.71
    top = 1.34 * q + (2.8 + 0.08 * side - 0.72 * q) * w - 0.22
    base = 1.34 * q - 3.58 * w - 0.22

    def xyz(q, h, extra):
        return np.stack((2.55 + side * (31 + 13.8 * q), 1681 + h, seat(q, h) + extra), axis=-1)

    def uv(q, h):
        return np.stack((0.493 + side * (0.148 + 0.059 * q), 0.378 - 0.00323 * h), axis=-1)

    def weights(dy, dz):
        return np.stack((dy / 22, np.maximum(dz, 0) / 22, np.maximum(-dz, 0) / 22), axis=-1)

    def curve(q, h):
        return 0.19 + 1.19 * (1 - q * q) - 0.025 * (h - 1.34 * q) ** 2

    h = top * (1 - tau) + base * tau
    down = (top - base) * (1 - tau) * 0.993
    dz = curve(q, h - down) - curve(q, h)
    normals = unit(np.stack((side * (0.09 + 0.58 * q), 0.054 * (h - 1.34 * q), np.ones_like(q)), axis=-1))
    eye.grid(xyz(q, h, curve(q, h)), normals, uv(q, h - 0.08), weights(down, dz))
    # A wet edge, lash line and crease. The upper lid unfurls in the blink,
    # the aperture compresses underneath it.
    Q = np.array([q[0], q[0, ::-1]]).flatten()
    H = np.array([top[0], base[0, ::-1]]).flatten()
    A = np.repeat([1, -1], count)
    W = (1 - Q * Q) ** 0.55
    close = np.maximum(A, 0) * np.r_[down[0], down[0, ::-1]]
    P, N, U, M = [], [], [], []
    for j, (dist, bump, travel) in enumerate(
        [(0, 0, 1), (0.29, 0.25, 1), (0.78, 0.44, 0.94), (1.94, 0.24, 0.5), (3.6, 0, 0)]
    ):
        s = Q * (1 + 0.039 * dist)
        h = H + A * dist * (0.22 + 0.78 * W)
        # The upper lid continues into the hood of the brow. The lower
        # rim rolls out gradually to meet the cheek rather than standing
        # proud as a second concentric ridge.
        roll = np.where(A > 0, [0, 0, 0, 0.26, 1.11][j], [0, 0, 0, -0.23, -0.74][j])
        extra = (curve(Q, H) + bump + roll) * (0.78 + 0.22 * W) if j else curve(Q, H)
        P.append(xyz(s, h, extra))
        N.append(
            unit(
                np.stack(
                    [
                        side * (0.25 + 0.59 * Q),
                        np.where(
                            A > 0, [-0.62, -0.49, -0.13, 0.04, -0.41][j], [0.39, 0.16, -0.14, -0.33, -0.23][j]
                        )
                        * W
                        - 0.09,
                        np.ones_like(h),
                    ],
                    axis=-1,
                )
            )
        )
        # The lower rim follows the portrait. Give the upper lid a
        # separate band in the iris atlas so the blink unfolds skin
        # all the way from the brow to the lash line.
        U.append(uv(s, h + W * [-1.02, -1.07, -0.85, -0.91, -1.2][j]))
        U[-1][:count, 1] = 0.27 + 0.19 * (6 + 9 * j) / 262
        dz = (curve(Q, H - close) - curve(Q, H)) * travel + W * 0.65 * (A > 0) * np.sin(np.pi * travel)
        M.append(weights(close * travel, dz))
    lid.grid(*[np.concatenate((arr, arr[:, :1]), axis=1) for arr in map(np.asarray, (P, N, U, M))])
    # Fill the annulus to the original topology. Constrained triangulation,
    # using the seam as a hole. Keep weights continuous at the boundary.
    # Resume the portrait above the fold without sampling across the iris.
    U[-1][:count, 1] = 0.37967 - (P[-1][:count, 1] - 1681) * 0.003935
    p = np.vstack((ring[:, :3], P[-1]))
    n = np.vstack((ring[:, 3:6], N[-1]))
    tx = np.vstack(
        (
            np.stack(
                (0.49162 + (ring[:, 0] - 2.55) * 0.004804, 0.37967 - (ring[:, 1] - 1681) * 0.003935), axis=1
            ),
            U[-1],
        )
    )
    tri = earcut.triangulate_float64(p[:, :2].astype(float), np.array([len(ring), len(p)], "I")).reshape(
        -1, 3
    )
    if len(tri) != len(p):
        print("eye seam", l, side, len(tri), len(p))
    lid.t.append(tri + lid.size)
    lid.v.append(np.hstack((p, n, tx, np.zeros_like(p))))
    lid.size += len(p)
    return t[~cut]
