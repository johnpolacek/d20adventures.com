# The shape of the head from three measured plates: front, left and right. Units are millimetres.
# X is his left, Y is up, Z is ahead. Z = 0 is the ear canal, Y = 0 the pupils, X = 0 the middle of the skull.
import cv2, sys
import numpy as np
import scipy.sparse as sp
import scipy.sparse.linalg as sla
from scipy.interpolate import PchipInterpolator

S = (__import__("os").environ["THALBERN_WORK"] + "/")
SF, SL = 5.2, 4.65            # pixels to a millimetre: front, and the sides across
YAW = np.radians(3.0)         # the front plate's head is turned this far to his left
UF, VF = 511.0, 687.0
c, s = np.cos(YAW), np.sin(YAW)
# Heights on the side plates against the front's, by features seen on both.
LV = PchipInterpolator([0, 102, 622, 848, 950, 1186, 1536], [-16, 99, 687, 945, 1065, 1304, 1694])
RV = PchipInterpolator([0, 96, 622, 842, 947, 1164, 1536], [-10, 99, 687, 945, 1065, 1304, 1712])
SIDE = {"left": (600.0, -1, LV), "right": (415.0, 1, RV)}


def solve(p, q, w, known, kw, mask, smooth=0.0):
    """Heights whose slopes are p along columns and q along rows, held to `known` where kw > 0."""
    h, wd = mask.shape
    idx = -np.ones((h, wd), int)
    idx[mask] = np.arange(mask.sum())
    n = mask.sum()
    rows, cols, vals, rhs = [], [], [], []
    k = 0
    for dy, dx, g in ((0, 1, p), (1, 0, q)):
        a = idx[: h - dy, : wd - dx]
        b = idx[dy:, dx:]
        ok = (a >= 0) & (b >= 0)
        ww = np.sqrt(np.minimum(w[: h - dy, : wd - dx], w[dy:, dx:])[ok])
        gg = 0.5 * (g[: h - dy, : wd - dx] + g[dy:, dx:])[ok]
        m = ok.sum()
        r = np.arange(k, k + m)
        rows += [r, r]
        cols += [a[ok], b[ok]]
        vals += [-ww, ww]
        rhs.append(gg * ww)
        k += m
    ok = (kw > 0) & mask
    m = ok.sum()
    ww = np.sqrt(kw[ok])
    rows.append(np.arange(k, k + m)); cols.append(idx[ok]); vals.append(ww); rhs.append(known[ok] * ww)
    k += m
    A = sp.csr_matrix((np.concatenate(vals), (np.concatenate(rows), np.concatenate(cols))), (k, n))
    b = np.concatenate(rhs)
    N = (A.T @ A + 1e-9 * sp.eye(n)).tocsc()
    x = sla.spsolve(N, A.T @ b, permc_spec="COLAMD" if n < 1000 else "MMD_AT_PLUS_A")
    out = np.full((h, wd), np.nan, np.float32)
    out[mask] = x
    return out


D = 4  # one unknown to this many plate pixels
load = lambda n: cv2.resize(np.load(S + n + "-n.npy").astype(np.float32), None, fx=1 / D, fy=1 / D, interpolation=cv2.INTER_AREA)
lmask = lambda n: cv2.resize(cv2.imread(S + n + "-mask.png", 0), None, fx=1 / D, fy=1 / D, interpolation=cv2.INTER_AREA) > 250
unit = lambda v: v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-9)

# The outline of the profile, front edge and back edge, by the front's rows. Both sides' mean.
rowsF = np.arange(0, 1536)
front_edge, back_edge = [], []
for n, (u0, sg, V) in (("profile-left-shaved", SIDE["left"]), ("profile-right-shaved", SIDE["right"])):
    m = cv2.imread(S + n + "-mask.png", 0) > 127
    v = np.arange(1536)
    first = np.where(m.any(1), m.argmax(1), -1).astype(float)
    last = np.where(m.any(1), 1023 - m[:, ::-1].argmax(1), -1).astype(float)
    good = first >= 0
    zf = (first - u0) * sg / SL if sg > 0 else (u0 - first) / SL
    zl = (last - u0) * sg / SL if sg > 0 else (u0 - last) / SL
    a, b = (zl, zf) if sg > 0 else (zf, zl)
    front_edge.append(np.interp(rowsF, V(v[good]), a[good], left=np.nan))
    back_edge.append(np.interp(rowsF, V(v[good]), b[good], left=np.nan))
FE, BE = np.mean(front_edge, 0), np.mean(back_edge, 0)
print("nose tip Z %.1f, back of skull %.1f, sides differ by at most %.1f mm on the face" % (np.nanmax(FE[600:1300]), np.nanmin(BE[200:900]), np.nanmax(np.abs(front_edge[0] - front_edge[1])[150:1250])))
np.savez(S + "outline.npz", FE=FE, BE=BE)

# ---- front
N = unit(load("shaved-front"))
M = lmask("shaved-front")
h, w = M.shape
vv, uu = np.mgrid[0:h, 0:w] * D + (D - 1) / 2
M[int(1420 / D):] = False
ears = ((uu < 196) | (uu > 860)) & (vv > 600) & (vv < 960)
M &= ~ears
nz = np.clip(N[..., 2], 0.12, 1)
step = D / SF
p, q = -N[..., 0] / nz * step, N[..., 1] / nz * step   # rows run down, so up is minus
wt = np.clip(N[..., 2], 0, 1) ** 3 + 1e-4
known, kw = np.zeros((h, w), np.float32), np.zeros((h, w), np.float32)


def pin(u, v, z, weight, r=1):
    i, j = int(round((v - 1.5) / D)), int(round((u - 1.5) / D))
    known[i, j] = z
    kw[i, j] = weight


for r in range(110, 1410, D):
    z = FE[r]
    if np.isfinite(z):
        # In the plane X = 0: a turned head shows it aside by its depth.
        pin(UF + SF * z * s, r, z * c, 0.6)
# Points seen on the front and on a side: outer corners of the eyes, wings of the nose, corners of the mouth.
for u, v, z in ((285, 703, 71.6), (762, 700, 71.4), (440, 915, 92), (634, 915, 92), (412, 1072, 87.5), (664, 1070, 87)):
    X = ((u - UF) / SF - z * s) / c
    pin(u, v, z * c - X * s, 0.5)
Zf = solve(p, q, wt, known, kw, M)
print("front solved", np.nanmin(Zf), np.nanmax(Zf))
xc, yy = (uu - UF) / SF, (VF - vv) / SF
P = np.stack([xc * c - Zf * s * -1 * -1, yy, Zf * c + xc * s], -1)
# xc = X c + Z s, zc = Z c - X s, so X = xc c - zc s and Z = xc s + zc c.
P[..., 0] = xc * c - Zf * s
P[..., 2] = xc * s + Zf * c
NW = np.stack([N[..., 0] * c - N[..., 2] * s, N[..., 1], N[..., 0] * s + N[..., 2] * c], -1)
np.savez(S + "front.npz", P=P.astype(np.float32), N=NW.astype(np.float32), M=M)

# ---- sides
for side, (u0, sg, V) in SIDE.items():
    nme = f"profile-{side}-shaved"
    N = unit(load(nme))
    M = lmask(nme)
    out = 1 if side == "left" else -1
    # Down the page the side plates are squeezed against the front's rows, row by row.
    rf = V(vv[:, 0])
    dy = np.gradient(rf) / SF
    M &= (rf < 1420)[:, None]
    nz = np.clip(N[..., 2], 0.12, 1)
    p = -N[..., 0] / nz * (D / SL)
    q = N[..., 1] / nz * dy[:, None]
    wt = np.clip(N[..., 2], 0, 1) ** 3 + 1e-4
    known, kw = np.zeros((h, w), np.float32), np.zeros((h, w), np.float32)
    # The outline lies in the middle plane.
    edge = M & ~(cv2.erode(M.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0)
    edge[rf > 1330] = False
    known[edge] = 0; kw[edge] = 0.02
    # The face as the front plate has it, wherever it is turned enough toward this side to be seen from it.
    F = np.load(S + "front.npz")
    PF, NF, MF = F["P"], F["N"], F["M"]
    t = NF[..., 0] * out
    sel = MF & (t > 0.3) & (t < 0.9) & np.isfinite(PF[..., 0]) & (PF[..., 1] > -112)
    X, Y, Z, T = PF[sel][:, 0] * out, PF[sel][:, 1], PF[sel][:, 2], t[sel]
    rows = np.interp(VF - Y * SF, rf, np.arange(h))
    cols = ((u0 + sg * Z * SL) - 1.5) / D
    acc, cnt = np.zeros((h, w)), np.zeros((h, w))
    i, j = np.round(rows).astype(int), np.round(cols).astype(int)
    ok = (i >= 0) & (i < h) & (j >= 0) & (j < w)
    np.add.at(acc, (i[ok], j[ok]), X[ok] * T[ok]); np.add.at(cnt, (i[ok], j[ok]), T[ok])
    g = (cnt > 0) & M
    known[g] = (acc[g] / cnt[g]); kw[g] = 0.05
    # The rim of the ear stands out as far as the front plate shows it.
    rim = {"left": [(672, 566, 915), (715, 588, 943), (741, 640, 956), (733, 700, 950), (705, 758, 940), (668, 806, 925), (625, 850, 890)],
           "right": [(335, 562, 118), (290, 585, 92), (263, 640, 80), (272, 700, 86), (302, 758, 98), (340, 806, 115), (388, 842, 150)]}[side]
    for u, v, uf in rim:
        i, j = int(v / D), int(u / D)
        z = (u - u0) * sg / SL
        X = ((uf - UF) / SF - z * s) / c * out
        known[i - 1:i + 2, j - 1:j + 2] = X; kw[i - 1:i + 2, j - 1:j + 2] = 0.3
    Xs = solve(p, q, wt, known, kw, M)
    z = (uu - u0) * sg / SL
    Y = (VF - rf)[:, None] / SF * np.ones((1, w))
    P = np.stack([Xs * out, Y, z], -1)
    NW = np.stack([N[..., 2] * out, N[..., 1], N[..., 0] * sg], -1)
    d = np.abs(Xs - known)[g]
    print(side, "widest %.1f" % np.nanmax(Xs), "off the front plate by median %.2f, 90%% %.2f mm" % (np.median(d), np.percentile(d, 90)))
    np.savez(S + side + ".npz", P=P.astype(np.float32), N=NW.astype(np.float32), M=M)
