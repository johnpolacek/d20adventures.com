# The hair's mass as a cap round the skull: one distance from the middle of the head per direction, fitted to all plates, so it cannot tear.
import cv2, os, json, trimesh, numpy as np, scipy.sparse as sp, scipy.sparse.linalg as sla
from scipy.spatial import cKDTree
from plates import *
D = 4; O = np.array([0., 24., 6.]); st = lambda x, a, b: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))
vv, uu = np.mgrid[0:384, 0:256] * D + 1.5; R_ = os.path.expanduser("~/Desktop/d20-asset-library/thalbern-opus/refs/")
sm = lambda a, i=cv2.INTER_AREA: cv2.resize(a, (256, 384), interpolation=i)
dk = lambda im, k: sm(cv2.GaussianBlur(cv2.cvtColor(im, 6), (0, 0), 5)) < k
fh, lh, bk = cv2.imread(S + "front-haired-warped.png"), cv2.imread(S + "left-haired-warped.png"), cv2.imread(R_ + "back.png")
Zh, Xh, Zk = np.load(S + "hfront.npz")["Z"], np.load(S + "hleft.npz")["X"], np.load(S + "hback.npz")["Z"]
er = lambda m, k: cv2.erode(m.astype(np.uint8), np.ones((k, k), np.uint8)) > 0
nz = lambda n: unit(sm(np.load(S + n + "-n.npy").astype(np.float32)))[..., 2]
pts, wts = [], []
xc = (uu - UF) / SF; P = np.stack([xc * c - Zh * s, (VF - vv) / SF, xc * s + Zh * c], -1); g = er(dk(fh, 85) & (sm(cv2.imread(S + "head-front-mask.png", 0)) > 250) & (vv < 640) & ~((vv > 440) & (uu > 262) & (uu < 806)), 3) & (nz("front-haired-warped") > .4) & np.isfinite(Zh); pts.append(P[g]); wts.append(np.full(g.sum(), 1.))
rf = LV(vv[:, 0]); g = dk(lh, 85) & np.isfinite(Xh) & (rf[:, None] < 1120) & ((uu > 545) | (vv < 640)) & ((uu > 340) | (vv < 400)) & (nz("left-haired-warped") > .35); ear = np.zeros((384, 256), np.uint8); cv2.fillPoly(ear, [(np.array([(560, 700), (596, 560), (680, 535), (765, 600), (765, 720), (660, 880), (550, 880)]) / 4).astype(int)], 1); g = er(g & (ear == 0), 3)
for o in (1, -1): pts.append(np.stack([Xh * o, (VF - rf)[:, None] / SF * np.ones((1, 256)), -(uu - 600.) / SL], -1)[g]); wts.append(np.full(g.sum(), 1.))
P = np.stack([-(uu - 511) / SF, (VF - vv) / SF, -Zk], -1); g = er(dk(bk, 85) & (vv < 660), 5) & (nz("back") > .5) & np.isfinite(Zk) & (np.abs(uu - 511) < 260 - 150 * st(vv, 560, 1000)); pts.append(P[g]); wts.append(np.full(g.sum(), .7))
# outlines seen in the plates: they fix the outermost
M80 = np.vstack([np.float32([[1.059, -0.012, -10.732], [-0.008, 0.995, 35.769]]), [0, 0, 1]]) @ np.array([[1, 0, 0], [0, 1, -80], [0, 0, 1.]]); lm = cv2.warpAffine(cv2.imread(S + "profile-left-mask.png", 0), M80[:2].astype(np.float32), (1024, 1616), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP) > 127
ct, _ = cv2.findContours(lm.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE); q = max(ct, key=len)[:, 0].astype(float); r = q[:, 1] - 80; y = (VF - np.where(r > 0, LV(np.clip(r, 0, 1536)), -16 + r * 115 / 102.)) / SF; z = -(q[:, 0] - 600) / SL; g = (y > 62) | ((z < -40) & (y > -56)); g &= (q[:, 0] > 2) & (q[:, 0] < 1021); pts.append(np.stack([0 * y, y, z], 1)[g]); wts.append(np.full(g.sum(), 1.5))
ct, _ = cv2.findContours((cv2.imread(S + "head-front-mask.png", 0) > 127).astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE); q = max(ct, key=len)[:, 0].astype(float); y, x = (VF + 4 - q[:, 1]) / SF, (q[:, 0] - UF - 6) / SF; g = y > 30; pts.append(np.stack([x, y, np.full(len(x), 4.)], 1)[g]); wts.append(np.full(g.sum(), 1.5))
plate = np.concatenate([np.full(len(q_), i < len(pts) - 2) for i, q_ in enumerate(pts)]); P, W = np.concatenate(pts), np.concatenate(wts); d = P - O; r = np.linalg.norm(d, axis=1); d = d / r[:, None]
ico = trimesh.creation.icosphere(subdivisions=6, radius=1.0); U, F = np.array(ico.vertices), np.array(ico.faces); n = len(U); _, at = cKDTree(U).query(d, k=3)
A = sp.csr_matrix((np.full(len(P) * 3, 1 / 3.), (np.repeat(np.arange(len(P)), 3), at.ravel())), (len(P), n)); e = ico.edges_unique; G = sp.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)).tocsr(); G = G + G.T; L = sp.eye(n) - sp.diags(1 / np.asarray(G.sum(1)).ravel()) @ G
hd = np.load(S + "head-low.npz"); bald = trimesh.Trimesh(hd["v"], hd["f"], process=False)
bd = hd["v"] - O; br = np.linalg.norm(bd, axis=1); hits, ri, _ = bald.ray.intersects_location(np.tile(O, (n, 1)), U, multiple_hits=False) if False else (None, None, None)
_, k = cKDTree(bd / br[:, None]).query(U, k=4); RB = np.max(br[k], 1); lowpart = U[:, 1] < -.75; RB = np.where(lowpart, 90, RB)
h = np.ones(len(P)); LL = (L.T @ L); GN = sp.diags(1 / np.asarray(G.sum(1)).ravel()) @ G
# first the broad mass, stiff enough to bridge the plates; then the locks on it, never more than a few millimetres
for it in range(6):
    w = W * h; x0 = sla.spsolve((A.T @ sp.diags(w) @ A + 4000. * LL + 1e-3 * sp.eye(n)).tocsc(), A.T @ (w * r) + 1e-3 * RB); res = r - A @ x0; h = 1 / (1 + (res / 5.0) ** 2)
fine = np.clip(res, -5, 5) * plate; w = W * plate / (1 + (res / 6.0) ** 2); x1 = sla.spsolve((A.T @ sp.diags(w) @ A + 12. * LL + .03 * sp.eye(n)).tocsc(), A.T @ (w * fine)); x = x0 + np.clip(x1, -4, 4)
print("cap: broad mass within %.1f mm median, 90%% %.1f; locks up to %.1f mm" % (np.median(abs(res)), np.percentile(abs(res), 90), np.percentile(abs(x1), 99)))
F_ = O + U * RB[:, None]; X_, Y_, Z_ = F_.T; hv = np.load(S + "head-hv.npy"); on = hv[cKDTree(hd["v"]).query(F_)[1]] > .5; on |= (Y_ > 30) & (Z_ < 0) | (Y_ > -40) & (Z_ < -45)
ey, ez = Y_ + 10, Z_ + 11; ear = (np.abs(X_) > 45) & (((ey * .97 + ez * .24) / 40) ** 2 + ((ez * .97 - ey * .24) / 27) ** 2 < 1)
on &= ~ear & ~((Z_ > -12) & (Y_ < 27 + 25 * st(Z_, 10, 46))) & (Y_ > -56 + 12 * (X_ / 48) ** 2)
s_ = on.astype(float)
for _ in range(14): s_ = GN @ s_
on = s_ > .5; rim = on & ((GN @ on.astype(float)) < .999); dd = cKDTree(F_[rim]).query(F_)[0] * np.where(on, 1, -1)
for _ in range(6): dd = .4 * dd + .6 * (GN @ dd)
on = dd > 0; keep = (dd > -4)[F].all(1); quiff = st(Z_, 22, 44) * st(Y_, 36, 52); dp = np.maximum(dd, 0); rise = (.42 + .75 * quiff) * dp + .9 * (1 - np.exp(-dp / 1.5))
least = 6.0 * st(dp, 1, 24) * (1 - .45 * st(-Y_, -10, 45)); gap = np.clip(least - (x - RB), 0, 12) * st(dd, 2, 16); sinkto = RB - gap
for _ in range(4): sinkto = np.where(on, .5 * sinkto + .5 * (GN @ sinkto), RB)
t_ = np.minimum(np.maximum(x - sinkto, least * .9), rise); t_ = np.where(on, t_, np.maximum(dd * .6, -1.8)); mesh = trimesh.Trimesh(O + U * (sinkto + t_)[:, None], F[keep], process=False)
# the skull itself, drawn in under the hair
q = hd["v"].copy(); qd = q - O; qr = np.linalg.norm(qd, axis=1); w_, k_ = cKDTree(U).query(qd / qr[:, None], k=3); drop = (RB - sinkto)[k_].mean(1); far = (qr > RB[k_].mean(1) - 12) & on[k_].all(1); q = np.where((far & (drop > 0))[:, None], q - qd / qr[:, None] * (drop + .0)[:, None], q); np.save(S + "head-sunk.npy", q); print("skull drawn in by up to %.1f mm" % drop.max()); bald = trimesh.Trimesh(q, hd["f"], process=False); thick = t_
mesh.remove_unreferenced_vertices(); mesh = max(mesh.split(only_watertight=False), key=lambda m: len(m.faces)); print("shell", len(mesh.faces), "triangles, thickest %.0f mm" % thick[on].max()); mesh.export(S + "shell.ply")
np.savez(S + "cap.npz", U=U, x=O * 0 + 0 if False else x, RB=RB, sink=sinkto, dist=dd, O=O, on=on, F=F); trimesh.util.concatenate([mesh, bald]).export(S + "both.ply")
