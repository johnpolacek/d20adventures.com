# The mass of his hair, measured from the haired plates the same way as the head, on the same axes.
import cv2, os, time, numpy as np
from plates import *
from surf import *
t0 = time.time(); D = 4; h, w = 384, 256; vv, uu = np.mgrid[0:h, 0:w] * D + 1.5
small = lambda n: unit(cv2.resize(np.load(S + n + "-n.npy").astype(np.float32), None, fx=1 / D, fy=1 / D, interpolation=cv2.INTER_AREA))
shrink = lambda m: cv2.resize(m, None, fx=1 / D, fy=1 / D, interpolation=cv2.INTER_AREA)
hairm = {k: shrink(cv2.imread(S + k + "-hair.png", 0)) / 255. for k in ("front", "left")}
# outlines of the haired head, in millimetres
M = np.float32([[1.059, -0.012, -10.732], [-0.008, 0.995, 35.769]]); src = cv2.imread(S + "profile-left-mask.png", 0)
T0 = np.float32([[1, 0, 0], [0, 1, -80]]); M80 = np.vstack([M, [0, 0, 1]]) @ np.vstack([T0, [0, 0, 1]])
lm = cv2.warpAffine(src, M80[:2].astype(np.float32), (1024, 1616), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP) > 127   # row r is plate row r - 80
rows = np.arange(1616) - 80.; ok = lm.any(1); uF, uB = lm.argmax(1), 1023 - lm[:, ::-1].argmax(1)
yl = (VF - np.where(rows > 0, LV(np.clip(rows, 0, 1536)), -16 + (rows) * (115 / 102.))) / SF
zF, zB = (600. - uF) / SL, (600. - uB) / SL; od = np.argsort(yl[ok]); FEh = lambda y: np.interp(y, yl[ok][od], zF[ok][od]); BEh = lambda y: np.interp(y, yl[ok][od], zB[ok][od])
print("hair reaches up to y %.0f, back to z %.0f" % (yl[ok].max(), zB[ok].min()))
from skin1f import warp_front
fm = cv2.imread(S + "head-front-mask.png", 0); sf = fm > 127; ytop = lambda x: (VF - 4 - sf[:, np.clip((UF + x * SF).astype(int), 0, 1023)].argmax(0)) / SF
F = np.load(S + "front.npz"); Zb = F["Zf"]; clouds, sheets = [], []; er = lambda m, k=3: cv2.erode(m.astype(np.uint8), np.ones((k, k), np.uint8)) > 0
# ---- front
N = small("front-haired-warped"); sil = shrink(cv2.erode(fm, np.ones((5, 5), np.uint8))) > 250; m = sil & (vv < 1000) & ((vv < 560) | np.isfinite(Zb))
nz = np.clip(N[..., 2], .12, 1); Z0 = integrate(-N[..., 0] / nz * D / SF, N[..., 1] / nz * D / SF, np.clip(N[..., 2], 0, 1) ** 3 + 1e-3, m)
skin = m & np.isfinite(Zb) & (hairm["front"] < .05) & er(np.isfinite(Zb), 5); I, J = np.nonzero(skin); R = (Zb - Z0)[skin]; Wt = np.full(len(I), .05)
ys = np.arange(66, 124, 1.); zz = FEh(ys); I = np.r_[I, (VF - ys * SF) / D]; J = np.r_[J, (UF + SF * zz * s) / D]; a, b = np.clip(np.round((VF - ys * SF) / D).astype(int), 0, h - 1), np.round((UF + SF * zz * s) / D).astype(int)
r = zz * c - Z0[a, b]; g = np.isfinite(r); I, J = np.r_[I[:len(R)], I[len(R):][g]], np.r_[J[:len(R)], J[len(R):][g]]; R = np.r_[R, r[g]]; Wt = np.r_[Wt, np.full(g.sum(), .5)]
Zh = Z0 + bend((h, w), I, J, R, Wt, cell=8); xc, y = (uu - UF) / SF, (VF - vv) / SF
P = np.stack([xc * c - Zh * s, y, xc * s + Zh * c], -1); NW = np.stack([N[..., 0] * c - N[..., 2] * s, N[..., 1], N[..., 0] * s + N[..., 2] * c], -1)
g = er(m) & (N[..., 2] > .36) & (vv < 760); clouds.append((P[g], NW[g], (D / SF) ** 2 / nz[g], 1.4 * np.clip(N[..., 2], 0, 1)[g] ** 4)); sheets.append((P[g], NW[g])); np.savez(S + "hfront.npz", Z=Zh.astype(np.float32)); print("front hair stands %.0f mm ahead of the brow line at most; %.0f s" % (np.nanmax((Zh - np.nan_to_num(Zb, nan=1e3))[vv < 480]), time.time() - t0))
# ---- left, and its mirror for the right
N = small("left-haired-warped"); q = np.load(S + "left.npz"); rf = LV(vv[:, 0]); dy = np.gradient(rf) / SF; m = shrink(lm[80:80 + 1536].astype(np.uint8) * 255) > 250; m &= (rf < 1330)[:, None]
nz = np.clip(N[..., 2], .12, 1); X0 = integrate(-N[..., 0] / nz * D / SL, N[..., 1] / nz * dy[:, None], np.clip(N[..., 2], 0, 1) ** 3 + 1e-3, m); Xb = q["P"][..., 0]; z = -(uu - 600.) / SL; Y = (VF - rf)[:, None] / SF * np.ones((1, w))
skin = m & q["M"] & (hairm["left"] < .05) & np.isfinite(Xb) & (q["N"][..., 0] > .5) & er(q["M"], 5); I, J = np.nonzero(skin); R, Wt = (Xb - X0)[skin], np.full(skin.sum(), .05)
for r in range(0, h, 2):
    v = rf[r]
    if not 40 < v < 600: continue
    e = np.where(sf[int(v + 4)])[0]; half = .5 * ((e.max() - e.min()) / SF); row = np.where(z[r] < 60, X0[r], np.nan)
    if np.isfinite(row).any(): k = int(np.nanargmax(row)); I, J, R, Wt = np.r_[I, r], np.r_[J, k], np.r_[R, half - row[k]], np.r_[Wt, .8]
Xh = X0 + bend((h, w), I, J, R, Wt, cell=8); NW = np.stack([N[..., 2], N[..., 1], -N[..., 0]], -1); g = er(m) & (N[..., 2] > .2) & (rf[:, None] < 1150)
for o in (1, -1):
    k = np.array([o, 1, 1.]); clouds.append((np.stack([Xh, Y, z], -1)[g] * k, NW[g] * k, (D / SL * np.abs(dy)[:, None] / nz)[g], np.clip(N[..., 2], 0, 1)[g] ** 4)); sheets.append((np.stack([Xh, Y, z], -1)[g] * k, NW[g] * k))
np.savez(S + "hleft.npz", X=Xh.astype(np.float32)); print("side hair up to %.0f mm wide; %.0f s" % (np.nanmax(Xh), time.time() - t0))
# ---- back
N = small("back"); m = shrink(cv2.erode(cv2.imread(S + "back-mask.png", 0), np.ones((5, 5), np.uint8))) > 250; bk = cv2.GaussianBlur(cv2.cvtColor(cv2.imread(os.path.expanduser("~/Desktop/d20-asset-library/thalbern-opus/refs/back.png")), 6), (0, 0), 6); m &= (vv < 1090) & (cv2.resize(bk, (w, h), interpolation=cv2.INTER_AREA) < 85); nz = np.clip(N[..., 2], .12, 1); Z0 = integrate(-N[..., 0] / nz * D / SF, N[..., 1] / nz * D / SF, np.clip(N[..., 2], 0, 1) ** 3 + 1e-3, m)
ys = np.arange(-85, 110, 1.); a, b = np.round((VF - ys * SF) / D).astype(int), np.full(len(ys), int(511 / D)); r = -BEh(ys) - Z0[a, b]; g = np.isfinite(r); I, J, R, Wt = list(a[g]), list(b[g]), list(r[g]), [.6] * int(g.sum())
for (pp, nn_) in sheets[1:]:   # the sides, where they turn toward the back
    k = (nn_[:, 2] < -.35) & (nn_[:, 2] > -.8); a, b = np.round((VF - pp[k, 1] * SF) / D).astype(int), np.round((511 - pp[k, 0] * SF) / D).astype(int); ok2 = (a >= 0) & (a < h) & (b >= 0) & (b < w); a, b, zz = a[ok2], b[ok2], -pp[k, 2][ok2]; r = zz - Z0[a, b]; g = np.isfinite(r); I += list(a[g]); J += list(b[g]); R += list(r[g]); Wt += [.03] * int(g.sum())
Zk = Z0 + bend((h, w), np.array(I), np.array(J), np.array(R), np.array(Wt), cell=8); P = np.stack([-(uu - 511) / SF, (VF - vv) / SF, -Zk], -1); NW = np.stack([-N[..., 0], N[..., 1], -N[..., 2]], -1); g = er(m) & (N[..., 2] > .3)
clouds.append((P[g], NW[g], (D / SF) ** 2 / nz[g], np.clip(N[..., 2], 0, 1)[g] ** 4)); sheets.append((P[g], NW[g])); np.savez(S + "hback.npz", Z=Zk.astype(np.float32)); print("back %.0f s" % (time.time() - t0))
# ---- crown
SP, SN = np.concatenate([a for a, _ in sheets]), np.concatenate([b for _, b in sheets]); gx, gz = np.arange(-84, 85, 2.), np.arange(-96, 111, 2.); k, d = np.zeros((len(gz), len(gx))), np.zeros((len(gz), len(gx)))
sel = (SN[:, 1] > .35) & (SP[:, 1] > 62); i, j = np.round((SP[sel, 2] - gz[0]) / 2).astype(int), np.round((SP[sel, 0] - gx[0]) / 2).astype(int); g = (i >= 0) & (i < len(gz)) & (j >= 0) & (j < len(gx)); np.add.at(k, (i[g], j[g]), SP[sel, 1][g]); np.add.at(d, (i[g], j[g]), 1); k = np.where(d > 0, k / np.maximum(d, 1), 0); d = np.minimum(d, 1) * .03
top = {round(zz): (VF - (LV(max(r, 0)) if r > 0 else -16 + r * 115 / 102.)) / SF for zz in gz for r in [float(lm[:, int(np.clip(600 - zz * SL, 0, 1023))].argmax() - 80)]}
for a, zz in enumerate(gz):
    if top[round(zz)] > 70: k[a, len(gx) // 2] = top[round(zz)]; d[a, len(gx) // 2] = .15
a = int(round((0 - gz[0]) / 2)); yt = ytop(gx); g = yt > 80; k[a, g] = yt[g]; d[a, g] = .1
sh = thin(k, d); da, db = np.gradient(sh, 2.); A, B = np.meshgrid(gz, gx, indexing="ij"); P = np.stack([B, sh, A], -1); Q = unit(np.stack([-db, np.ones_like(sh), -da], -1)); g = (Q[..., 1] > .62) & (sh > 70)
clouds.append((P[g], Q[g], 4 / Q[..., 1][g], .35 * Q[..., 1][g] ** 4)); mesh = poisson(clouds, H=.9); print("haired head:", len(mesh.vertices), "points, box", mesh.bounds.round().tolist(), "%.0f s" % (time.time() - t0)); 
e = mesh.edges_unique; n = len(mesh.vertices); A = sp.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)).tocsr(); A = A + A.T; A = sp.diags(1 / np.asarray(A.sum(1)).ravel()) @ A; q = np.array(mesh.vertices)
for _ in range(45):
    for k in (.6, -.52): q = q + k * (A @ q - q)
mesh.vertices = q; mesh.export(S + "haired.ply")
