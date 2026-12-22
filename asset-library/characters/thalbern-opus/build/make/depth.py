# Height maps of a mesh as each plate's camera sees it, on the plates' 4 px grid.
import numba as nb, numpy as np
from plates import *
@nb.njit(cache=True)
def zbuf(Q, F, h, w):
    Z = np.full((h, w), -1e9)
    for t in range(len(F)):
        a, b, c_ = Q[F[t, 0]], Q[F[t, 1]], Q[F[t, 2]]; d = (b[0] - a[0]) * (c_[1] - a[1]) - (b[1] - a[1]) * (c_[0] - a[0])
        if abs(d) < 1e-9: continue
        i0, i1 = max(0, int(np.ceil(min(a[0], b[0], c_[0])))), min(h - 1, int(np.floor(max(a[0], b[0], c_[0])))); j0, j1 = max(0, int(np.ceil(min(a[1], b[1], c_[1])))), min(w - 1, int(np.floor(max(a[1], b[1], c_[1]))))
        for i in range(i0, i1 + 1):
            for j in range(j0, j1 + 1):
                u = ((i - a[0]) * (c_[1] - a[1]) - (j - a[1]) * (c_[0] - a[0])) / d; v = ((b[0] - a[0]) * (j - a[1]) - (b[1] - a[1]) * (i - a[0])) / d
                if u >= -1e-6 and v >= -1e-6 and u + v <= 1 + 1e-6:
                    z = a[2] + u * (b[2] - a[2]) + v * (c_[2] - a[2])
                    if z > Z[i, j]: Z[i, j] = z
    return Z
def heights(V, F, name, shape=(384, 256)):
    X, Y, Z = np.asarray(V, float).T; vf = VF - Y * SF
    if name == "front": i, j, z = vf, (X * c + Z * s) * SF + UF, -X * s + Z * c
    elif name == "top": i, j, z = VT + Z * ST, UT + X * ST, Y
    elif name == "back": i, j, z = vf, 511 - X * SF, -Z
    else: r = np.arange(-200, 1737.); i, j, z = np.interp(vf, LV(r), r), 600 - Z * SL, X * (1 if name == "left" else -1)
    H = zbuf(np.stack([(i - 1.5) / 4, (j - 1.5) / 4, z], 1), np.asarray(F), *shape); H[H < -1e8] = np.nan; return H
