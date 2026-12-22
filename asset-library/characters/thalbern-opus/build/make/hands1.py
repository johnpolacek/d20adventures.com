# The left hand from its two plates: round fingers from the outline, relief from the plates, one closed skin.
import trimesh
from scipy.interpolate import RBFInterpolator
import scipy.sparse as sp, scipy.sparse.linalg as sla
from tube import *; from surf import poisson
K_ = 195. / 685      # millimetres to a pixel: wrist crease to the middle finger's tip
im = cv2.imread(R + "hands.png"); nn = np.load(S + "hands-n.npy").astype(np.float32); H, W = 1024, 768
back, bn = im[:, :W], nn[:, :W]; palm, pn = im[:, ::-1][:, :W], nn[:, ::-1][:, :W] * np.array([-1, 1, 1], np.float32)
def mask(a): l = cv2.cvtColor(a.astype(np.float32) / 255, cv2.COLOR_BGR2LAB); m = (cv2.GaussianBlur(np.hypot(l[..., 1], l[..., 2]), (0, 0), 1.2) > 9).astype(np.uint8); m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((9, 9), np.uint8)); k, lb, s, _ = cv2.connectedComponentsWithStats(m); m = (lb == 1 + s[1:, 4].argmax()).astype(np.uint8); f = cv2.floodFill(cv2.copyMakeBorder(m, 1, 1, 1, 1, cv2.BORDER_CONSTANT), None, (0, 0), 1)[1][1:-1, 1:-1]; return (m | (1 - f)).astype(np.uint8)
mb, mp = mask(back), mask(palm)
# finger tips, webs and wrist, matched, then the outline itself drawn onto its fellow
A = np.array([(362, 11), (252, 48), (470, 66), (130, 162), (694, 378), (208, 366), (301, 322), (388, 322), (500, 478), (212, 700), (437, 700), (200, 1000), (437, 1000)], float); B = np.array([(356, 12), (244, 52), (464, 64), (136, 157), (700, 372), (205, 363), (295, 318), (377, 319), (492, 480), (223, 700), (449, 700), (209, 1000), (455, 1000)], float)
ys, xs = np.mgrid[0:H:8, 0:W:8]; q = np.stack([xs.ravel(), ys.ravel()], 1).astype(float); mapp = RBFInterpolator(A, B, kernel="thin_plate_spline", smoothing=1.)(q).reshape(*ys.shape, 2)
big = lambda m: cv2.resize(m.astype(np.float32), (W, H), interpolation=cv2.INTER_CUBIC)
for _ in range(3):
    mx, my = big(mapp[..., 0]), big(mapp[..., 1]); w = cv2.remap(mp, mx, my, cv2.INTER_LINEAR); d = lambda m: cv2.GaussianBlur(cv2.distanceTransform(m, cv2.DIST_L2, 5) - cv2.distanceTransform(1 - m, cv2.DIST_L2, 5), (0, 0), 2); db, dw = d(mb), d((w > 0).astype(np.uint8)); gx, gy = cv2.Sobel(dw, 5, 1, 0, scale=1 / 8), cv2.Sobel(dw, 5, 0, 1, scale=1 / 8); near = np.exp(-(db / 14) ** 2); num = np.stack([cv2.GaussianBlur((dw - db) * -gx * near, (0, 0), 9), cv2.GaussianBlur((dw - db) * -gy * near, (0, 0), 9)], -1) / (cv2.GaussianBlur(near, (0, 0), 9) + .05)[..., None]; mapp = mapp + num[ys, xs]
mx, my = big(mapp[..., 0]), big(mapp[..., 1]); palm = cv2.remap(palm, mx, my, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE); pn = unit(cv2.remap(pn, mx, my, cv2.INTER_LINEAR)); w = cv2.remap(mp, mx, my, cv2.INTER_NEAREST); print("outlines agree on %.3f" % ((w & mb).sum() / (w | mb).sum()))
np.savez(S + "hand-maps.npz", mx=mx, my=my, mb=mb); cv2.imwrite(S + "hand-back.png", back); cv2.imwrite(S + "hand-palm.png", palm); cv2.imwrite(S + "s1.png", np.hstack([back, palm, cv2.merge([mb * 255, w * 255, mb * 0])]))
# round form: half the width at the middle of each finger, flattened across the palm
D = 2; h, w_ = H // D, W // D; m = cv2.resize(mb, (w_, h), interpolation=cv2.INTER_AREA) > 0; m[-1] = False; ij = np.flatnonzero(m); idx = -np.ones(h * w_, int); idx[ij] = np.arange(len(ij)); I = np.arange(len(ij)); rr, cc, vv = [I], [I], [np.full(len(ij), 4.)]
for o in (1, -1, w_, -w_): k = idx[ij + o]; g = k >= 0; rr.append(I[g]); cc.append(k[g]); vv.append(np.full(g.sum(), -1.))
low = ij // w_ >= h - 2; Am = sp.csr_matrix((np.concatenate(vv), (np.concatenate(rr), np.concatenate(cc))), (len(ij),) * 2).tocsc(); Am = Am - sp.diags(low * 1.); px = K_ * D; u = sla.spsolve(Am, np.full(len(ij), 2 * px * px)); U = np.zeros(h * w_); U[ij] = u; hh = np.sqrt(np.maximum(U.reshape(h, w_), 0)); yy, xx = np.mgrid[0:h, 0:w_] * D
T = 16.5 + 4 * st(yy, 640, 760) ; hh = hh / (1 + (hh / T) ** 3) ** (1 / 3); print("half thickness: finger %.1f, palm %.1f, wrist %.1f mm" % (hh[60, 181], hh[250, 160], hh[370, 163]))
clouds = []
for n_, sg, kz in ((bn, 1, .92), (pn, -1, 1.04)):
    q = cv2.resize(n_, (w_, h), interpolation=cv2.INTER_AREA); Z = hh * kz; bx, by = np.gradient(Z, axis=1), np.gradient(Z, axis=0); nz = np.maximum(q[..., 2], .25); inn = cv2.GaussianBlur(cv2.erode(m.astype(np.uint8), np.ones((5, 5), np.uint8)).astype(np.float32), (0, 0), 1.5) * m * st(np.exp(-np.hypot(bx, by) / px), .25, .6); gx, gy = np.clip(-q[..., 0] / nz, -2.5, 2.5) * px, np.clip(q[..., 1] / nz, -2.5, 2.5) * px; rel = screened((gx - bx) * inn, (gy - by) * inn, (px / 13.) ** 2); Z = Z + rel; print("relief %.1f to %.1f mm" % tuple(np.percentile(rel[m], [2, 98])))
    gx, gy = np.gradient(Z, axis=1) / px, np.gradient(Z, axis=0) / px; N = unit(np.stack([-gx, gy, np.ones_like(gx)], -1)) * [1, 1, sg]; e = cv2.erode(m.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0; P = np.stack([(xx - 325) * K_, (700 - yy) * K_, Z * sg], -1); clouds.append((P[e], N[e], np.clip(np.abs(N[e][:, 2]), .1, 1)))
ct = max(cv2.findContours(mb, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0], key=len)[:, 0].astype(float); ct = np.stack([g for g in (np.apply_along_axis(lambda a: np.convolve(np.r_[a[-4:], a, a[:4]], np.ones(9) / 9, "valid"), 0, ct)).T], 1); tn = np.roll(ct, -2, 0) - np.roll(ct, 2, 0); on = unit(np.stack([tn[:, 1], tn[:, 0], 0 * tn[:, 0]], 1)); c0 = np.stack([(ct[:, 0] - 325) * K_, (700 - ct[:, 1]) * K_, 0 * ct[:, 0]], 1); test = np.round(ct + on[:, :2] * [1, -1] * 4).astype(int).clip(0, [W - 1, H - 1]); s_ = np.where(mb[test[:, 1], test[:, 0]].mean() > .5, -1, 1); g = ct[:, 1] < H - 6
for dz in (-1.2, 0, 1.2): clouds.append((c0[g] + [0, 0, dz], on[g] * s_, np.full(g.sum(), .6)))
np.savez(S + "hand-pts.npz", **{f"{k}{i}": a for i, cl in enumerate(clouds) for k, a in zip("PNW", cl)})
print([a.shape for a in clouds[0]])
