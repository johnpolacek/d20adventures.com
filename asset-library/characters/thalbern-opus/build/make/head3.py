# The head from its plates, second way: each plate's surface is integrated freely, then only bent (never creased)
# to meet the profile outline, and all are fused by a Poisson solve, which closes what no plate saw.
import cv2, warnings, time, numpy as np
import scipy.sparse as sp, scipy.sparse.linalg as sla
from scipy.ndimage import map_coordinates, gaussian_filter
from scipy.interpolate import PchipInterpolator
from skimage.measure import marching_cubes
import scipy.fft as fft, trimesh
warnings.filterwarnings("ignore")
S = (__import__("os").environ["THALBERN_WORK"] + "/")
SF, SL, YAW, UF, VF, D = 5.2, 4.65, np.radians(3.0), 511.0, 687.0, 4
c, s = np.cos(YAW), np.sin(YAW)
LV = PchipInterpolator([0, 102, 622, 848, 950, 1186, 1536], [-16, 99, 687, 945, 1065, 1304, 1694])
RV = PchipInterpolator([0, 96, 622, 842, 947, 1164, 1536], [-10, 99, 687, 945, 1065, 1304, 1712])
SIDE = {"left": (600.0, -1, LV, 1), "right": (415.0, 1, RV, -1)}
O = np.load(S + "outline.npz"); FE, BE = O["FE"], O["BE"]
unit = lambda v: v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-9)
load = lambda n: unit(cv2.resize(np.load(S + n + "-n.npy").astype(np.float32), None, fx=1 / D, fy=1 / D, interpolation=cv2.INTER_AREA))
lmask = lambda n: cv2.resize(cv2.imread(S + n + "-mask.png", 0), None, fx=1 / D, fy=1 / D, interpolation=cv2.INTER_AREA) > 250
t0 = time.time()

def integrate(p, q, w, mask):
    h, wd = mask.shape; idx = -np.ones((h, wd), int); idx[mask] = np.arange(mask.sum()); n = mask.sum()
    R, C, Vv, b, k = [], [], [], [], 0
    for dy, dx, g in ((0, 1, p), (1, 0, q)):
        a, e = idx[: h - dy, : wd - dx], idx[dy:, dx:]; ok = (a >= 0) & (e >= 0)
        ww = np.sqrt(np.minimum(w[: h - dy, : wd - dx], w[dy:, dx:])[ok]); gg = .5 * (g[: h - dy, : wd - dx] + g[dy:, dx:])[ok]
        r = np.arange(k, k + ok.sum()); R += [r, r]; C += [a[ok], e[ok]]; Vv += [-ww, ww]; b.append(gg * ww); k += ok.sum()
    A = sp.csr_matrix((np.concatenate(Vv), (np.concatenate(R), np.concatenate(C))), (k, n)); b = np.concatenate(b)
    x = sla.spsolve((A.T @ A + 1e-8 * sp.eye(n)).tocsc(), A.T @ b, permc_spec="MMD_AT_PLUS_A")
    out = np.full((h, wd), np.nan, np.float32); out[mask] = x; return out

def thin(known, kw):
    h, w = known.shape
    d2 = lambda n: sp.diags([1., -2., 1.], [0, 1, 2], (n - 2, n)); d1 = lambda n: sp.diags([-1., 1.], [0, 1], (n - 1, n))
    A = sp.kron(sp.eye(h), d2(w).T @ d2(w)) + sp.kron(d2(h).T @ d2(h), sp.eye(w)) + 2 * sp.kron(d1(h).T @ d1(h), d1(w).T @ d1(w))
    A = A + sp.diags(kw.ravel()) + 1e-8 * sp.eye(h * w)
    return sla.spsolve(A.tocsc(), (kw * known).ravel()).reshape(h, w)

def bend(shape, i, j, r, w, cell=6):
    """A smooth sheet through the amounts r by which points (i, j) are off."""
    H, W = shape[0] // cell + 2, shape[1] // cell + 2
    num, den = np.zeros((H, W)), np.zeros((H, W)); a, b = np.round(i / cell).astype(int), np.round(j / cell).astype(int)
    np.add.at(num, (a, b), r * w); np.add.at(den, (a, b), w)
    sh = thin(np.where(den > 0, num / np.maximum(den, 1e-9), 0), np.minimum(den, 1.5))
    yy, xx = np.mgrid[0:shape[0], 0:shape[1]] / cell
    return map_coordinates(sh, [yy, xx], order=3, mode="nearest").astype(np.float32)

h, w = 384, 256
vv, uu = np.mgrid[0:h, 0:w] * D + 1.5
clouds = []  # points, normals, area, weight

# ---- front: the head down to the jaw, and the neck by itself
N = load("shaved-front"); M = lmask("shaved-front")
lm = np.load(S + "shaved-front-lm.npy")[:, :2]
oval = [454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234]
jaw = np.zeros((1536, 1024), np.uint8)
pts = lm[oval].copy(); pts[:, 1] += 6
cv2.fillPoly(jaw, [np.round(np.concatenate([pts, [[150, pts[-1, 1]], [150, 0], [900, 0], [900, pts[0, 1]]]])).astype(int)], 1)
jaw = jaw[1::D, 1::D] > 0
ears = ((uu < 194) | (uu > 862)) & (vv > 590)
nz = np.clip(N[..., 2], .1, 1); p, q = -N[..., 0] / nz * D / SF, N[..., 1] / nz * D / SF
wt = np.clip(N[..., 2], 0, 1) ** 3 + 1e-3
xc, yy = (uu - UF) / SF, (VF - vv) / SF
def anchors(rows, extra=()):
    A = []
    for r in rows:
        z = FE[r]
        if np.isfinite(z) and abs(FE[min(r + 6, 1535)] - FE[r - 6]) < 5: A.append((r, UF + SF * z * s, z * c, .4))
    for u, v, z, k in extra: A.append((v, u, z * c - ((u - UF) / SF - z * s) / c * s, k))
    return np.array(A)
Zf = np.full((h, w), np.nan, np.float32)
for name, m, A in (("head", M & jaw & ~ears, anchors(range(112, 1290, 4), [(285, 703, 71.6, 2), (762, 700, 71.4, 2), (440, 915, 92, 2), (634, 915, 92, 2), (412, 1072, 87.5, 2), (664, 1070, 87, 2)])),
                  ("neck", M & ~jaw & ~ears & (vv > 1000) & (vv < 1440), anchors(range(1330, 1436, 4)))):
    lab, dummy = cv2.connectedComponents(m.astype(np.uint8))[::-1], None
    Z0 = integrate(p, q, wt, m)
    i, j = np.round((A[:, 0] - 1.5) / D).astype(int), np.round((A[:, 1] - 1.5) / D).astype(int)
    ok = np.isfinite(Z0[i, j]); i, j, A = i[ok], j[ok], A[ok]
    r = A[:, 2] - Z0[i, j]
    sh = bend((h, w), i, j, r, A[:, 3], cell=8)
    Z1 = Z0 + sh; e = A[:, 2] - Z1[i, j]
    print("front", name, "bend %.0f..%.0f, then off the outline by median %.2f, 90%% %.2f mm" % (np.ptp(sh[m]) * 0 + sh[m].min(), sh[m].max(), np.median(abs(e)), np.percentile(abs(e), 90)))
    Zf[m] = Z1[m]
FM = np.isfinite(Zf)
P = np.stack([xc * c - Zf * s, yy, xc * s + Zf * c], -1); NW = np.stack([N[..., 0] * c - N[..., 2] * s, N[..., 1], N[..., 0] * s + N[..., 2] * c], -1)
er = cv2.erode(FM.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0
g = er & (N[..., 2] > .15)
clouds.append((P[g], NW[g], (D / SF) ** 2 / nz[g], 1.6 * np.clip(N[..., 2], 0, 1)[g] ** 4))
np.savez(S + "front.npz", P=P.astype(np.float32), N=NW.astype(np.float32), M=FM, Zf=Zf)
FP, FN = P, NW
sil = cv2.imread(S + "shaved-front-mask.png", 0) > 127

EAR = {"left": [(598, 690), (600, 640), (608, 600), (630, 565), (672, 548), (722, 568), (757, 625), (755, 700), (727, 765), (690, 815), (650, 860), (612, 872), (572, 862), (556, 830), (560, 790), (580, 755)],
       "right": [(418, 690), (416, 640), (408, 600), (386, 565), (335, 545), (285, 568), (246, 625), (248, 700), (275, 760), (312, 812), (352, 850), (395, 862), (436, 850), (446, 820), (444, 785), (430, 755)]}
RIM = {"left": [(672, 566, 915), (715, 588, 943), (741, 640, 956), (733, 700, 950), (705, 758, 940), (668, 806, 925), (625, 850, 890)],
       "right": [(335, 562, 118), (290, 585, 92), (263, 640, 80), (272, 700, 86), (302, 758, 98), (340, 806, 115), (388, 842, 150)]}
sheetpts = []
for n, (u0, sg, V, out) in SIDE.items():
    N = load(f"profile-{n}-shaved"); M = lmask(f"profile-{n}-shaved")
    rf = V(vv[:, 0]); M &= (rf < 1440)[:, None]; dy = np.gradient(rf) / SF
    ear = np.zeros((h, w), np.uint8); cv2.fillPoly(ear, [np.round(np.array(EAR[n]) / D).astype(int)], 1); ear = ear > 0
    nz = np.clip(N[..., 2], .1, 1); p, q = -N[..., 0] / nz * D / SL, N[..., 1] / nz * dy[:, None]
    wt = np.clip(N[..., 2], 0, 1) ** 3 + 1e-3
    z = (uu - u0) * sg / SL; Y = (VF - rf)[:, None] / SF * np.ones((1, w))
    X0 = integrate(p, q, wt, M & ~ear)
    # the front's surface seen from here
    t = FN[..., 0] * out; sel = FM & er & (t > .35) & (t < .85) & (FP[..., 1] > -112)
    fi = np.interp(VF - FP[..., 1][sel] * SF, rf, np.arange(h)); fj = (u0 + sg * FP[..., 2][sel] * SL - 1.5) / D
    a, b = np.round(fi).astype(int), np.round(fj).astype(int); ok = (a >= 0) & (a < h) & (b >= 0) & (b < w); a, b = a[ok], b[ok]
    fx = (FP[..., 0][sel] * out)[ok]; ok = np.isfinite(X0[a, b]); a, b, fx = a[ok], b[ok], fx[ok]
    I, J, R, W = [a], [b], [fx - X0[a, b]], [np.full(len(a), .05)]
    # the width of the skull and neck, row by row, from the front's outline
    for r in range(0, h, 2):
        v = rf[r]
        if not (130 < v < 580 or 985 < v < 1280): continue
        cols = np.where(sil[int(v)])[0]; edge = (cols.max() if out > 0 else cols.min())
        half = abs((edge - UF) / SF) ; row = np.where(z[r] < 45, X0[r], np.nan)
        if not np.isfinite(row).any(): continue
        k = int(np.nanargmax(row)); I.append([r]); J.append([k]); R.append([half + (-out) * z[r, k] * s * -1 * 0 - row[k]]); W.append([.6])
    I, J, R, W = map(np.concatenate, (I, J, R, W))
    X = X0 + bend((h, w), I, J, R, W, cell=8)
    e = fx - X[a, b]; print(n, "off the front plate by median %.2f, 90%% %.2f mm" % (np.median(abs(e)), np.percentile(abs(e), 90)))
    # skull under the ear
    i0, i1 = 112, 240; j0, j1 = (118, 212) if n == "left" else (40, 134)
    sub = X[i0:i1, j0:j1]; good = np.isfinite(sub); fill = thin(np.where(good, sub, 0), np.where(good, 1., 0.))
    skull = X.copy(); skull[i0:i1, j0:j1] = np.where(good, sub, fill)
    # the ear's own surface, bent to its rim and its root
    big = cv2.dilate(ear.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
    E0 = integrate(p, q, wt, big & M)
    root = np.array(EAR[n]); root = root[[0, 1, 2, 13, 14, 15]] / D
    A = [(q0[1], q0[0], skull[int(q0[1]), int(q0[0])] + .5, .4) for q0 in root]
    for u, v, uf in RIM[n]:
        zz = (u - u0) * sg / SL; A.append((v / D, u / D, ((uf - UF) / SF - zz * s) / c * out - 1.0, .4))
    A = np.array(A); a, b = np.round(A[:, 0]).astype(int), np.round(A[:, 1]).astype(int)
    E = E0 + bend((h, w), A[:, 0], A[:, 1], A[:, 2] - E0[a, b], A[:, 3], cell=8)
    print(n, "ear stands off by up to %.1f mm, rim off by %s" % (np.nanmax((E - skull)[ear]), np.round(A[:, 2] - E[a, b], 1)))
    # Where the ear grows from the cheek it is one surface with it.
    line = np.ones((h, w), np.uint8); cv2.polylines(line, [np.round(np.array([EAR[n][k] for k in (12, 13, 14, 15, 0, 1, 2, 3)]) / D).astype(int)], False, 0, 1)
    far_in = cv2.distanceTransform(line, cv2.DIST_L2, 5) * D / SL
    al = np.clip((far_in - 1.5) / 5, 0, 1); al = al * al * (3 - 2 * al)
    E = np.where(np.isfinite(E), skull + al * np.maximum(E - skull, .0), E)
    NW = np.stack([N[..., 2] * out, N[..., 1], N[..., 0] * sg], -1)
    g = (cv2.erode((M & ~ear & np.isfinite(X)).astype(np.uint8), np.ones((3, 3), np.uint8)) > 0) & (N[..., 2] > .2)
    area = D / SL * np.abs(dy)[:, None] / nz
    clouds.append((np.stack([X * out, Y, z], -1)[g], NW[g], area[g], np.clip(N[..., 2], 0, 1)[g] ** 4))
    ge = ear & M & np.isfinite(E); Pe = np.stack([E * out, Y, z], -1)
    clear = ge & ((E > skull + .8) | (far_in < 7))
    clouds.append(("ear", Pe[clear], NW[clear], area[clear]))
    # Its back: a smooth sheet a little under the lowest of the front.
    low = cv2.erode(np.where(ge, E, 99).astype(np.float32), np.ones((5, 5), np.uint8)); low = np.where(ge, low, 0)
    ww = cv2.GaussianBlur(ge.astype(np.float32), (0, 0), 2.5); B = cv2.GaussianBlur(low.astype(np.float32), (0, 0), 2.5) / np.maximum(ww, 1e-3) - 2.4
    back = ge & (B > skull + 4)
    flat = D / SL * np.abs(dy)[:, None] * np.ones((h, w))
    gy, gx = np.gradient(np.where(ww > 1e-2, B, 0))
    nb = unit(np.stack([-np.ones_like(E) * out, gy / -np.maximum(np.abs(dy), .1)[:, None], gx * sg / (D / SL)], -1))
    core = cv2.erode(back.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0
    clouds.append(("ear", np.stack([B * out, Y, z], -1)[core], nb[core], flat[core]))
    under = ear & np.isfinite(skull) & ~(cv2.dilate(clear.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(bool) & ~back)
    gy, gx = np.gradient(np.where(np.isfinite(skull), skull, 0))
    ns = unit(np.stack([np.ones_like(E) * out, gy / np.maximum(np.abs(dy), .1)[:, None], -gx * sg / (D / SL)], -1))
    clouds.append(("ear", np.stack([skull * out, Y, z], -1)[under], ns[under], (D / SL * np.abs(dy)[:, None] * np.ones((h, w)))[under]))
    far = M & ~big & np.isfinite(X) & (N[..., 2] > .25) & (N[..., 2] < .97)
    sheetpts.append((np.stack([X * out, Y, z], -1)[far], NW[far]))
    np.savez(S + n + ".npz", P=np.stack([np.where(ear, E, X) * out, Y, z], -1).astype(np.float32), N=NW.astype(np.float32), M=M, ear=ear, skull=skull)

SP, SN = np.concatenate([a for a, _ in sheetpts]), np.concatenate([b for _, b in sheetpts])
gx = np.arange(-80, 81, 2.); gy = np.arange(-130, 116, 2.); gz = np.arange(-90, 101, 2.)
def sheet(sel, a, b, ga, gb, val, sign, lines):
    P = SP[sel]; k, d = np.zeros((len(ga), len(gb))), np.zeros((len(ga), len(gb)))
    i, j = np.round((P[:, a] - ga[0]) / 2).astype(int), np.round((P[:, b] - gb[0]) / 2).astype(int)
    ok = (i >= 0) & (i < len(ga)) & (j >= 0) & (j < len(gb)); np.add.at(k, (i[ok], j[ok]), P[ok, val]); np.add.at(d, (i[ok], j[ok]), 1)
    k = np.where(d > 0, k / np.maximum(d, 1), 0); d = np.minimum(d, 1) * .03
    for ii, jj, zz, ww in lines:
        i, j = int(round((ii - ga[0]) / 2)), int(round((jj - gb[0]) / 2))
        if 0 <= i < len(ga) and 0 <= j < len(gb) and np.isfinite(zz): k[i, j] = zz; d[i, j] = ww
    sh = thin(k, d); da, db = np.gradient(sh, 2.)
    A, B = np.meshgrid(ga, gb, indexing="ij"); P = np.zeros((*sh.shape, 3)); Q = np.zeros_like(P)
    P[..., a], P[..., b], P[..., val] = A, B, sh; Q[..., a], Q[..., b], Q[..., val] = -da * sign, -db * sign, sign
    return P, unit(Q), 4 * np.sqrt(1 + da ** 2 + db ** 2)
bl = [(y, 0, np.interp(VF - y * SF, np.arange(1536), BE), .1) for y in gy if y > -90]
P, Q, A = sheet((SN[:, 2] < -.3) & (SP[:, 2] < -15), 1, 0, gy, gx, 2, -1, bl)
g = (Q[..., 2] < -.45) & (P[..., 2] < -25)
clouds.append((P[g], Q[g], A[g], .5 * np.clip(-Q[..., 2], 0, 1)[g] ** 4))
tl = []
for zz in gz:
    ys = []
    for n, (u0, sg, V, out) in SIDE.items():
        m = cv2.imread(S + f"profile-{n}-shaved-mask.png", 0) > 127; u = int(np.clip(u0 + sg * zz * SL, 0, 1023)); ys.append((VF - V(m[:, u].argmax())) / SF)
    if np.mean(ys) > 60: tl.append((zz, 0, np.mean(ys), .1))
for x in gx:
    u = int(UF + x * SF); y = (VF - sil[:, u].argmax()) / SF
    if y > 75: tl.append((-8, x, y, .1))
P, Q, A = sheet((SN[:, 1] > .3) & (SP[:, 1] > 40), 2, 0, gz, gx, 1, 1, tl)
g = (Q[..., 1] > .5) & (P[..., 1] > 55)
clouds.append((P[g], Q[g], A[g], .5 * np.clip(Q[..., 1], 0, 1)[g] ** 4))
print("surfaces ready %.0f s" % (time.time() - t0), [len(c[1]) for c in clouds])

# ---- Poisson
H = .8; lo = np.array([-100., -150., -100.]); nn = np.array([fft.next_fast_len(int(k / H), True) for k in (200, 280, 240)])
def splat(P, val):
    """Each value shared among the eight cells round its point."""
    g = np.zeros(nn, np.float32); f = (P - lo) / H; i = np.floor(f).astype(int); f = f - i
    for a in (0, 1):
        for b in (0, 1):
            for e in (0, 1):
                ww = np.abs(1 - a - f[:, 0]) * np.abs(1 - b - f[:, 1]) * np.abs(1 - e - f[:, 2])
                ix = np.ravel_multi_index(((i[:, 0] + a), (i[:, 1] + b), (i[:, 2] + e)), nn)
                g += np.bincount(ix, ww * val, minlength=nn.prod()).reshape(nn).astype(np.float32)
    return g
def trim(cl):
    k = 1 if isinstance(cl[0], str) else 0
    q = cl[k]; g = np.isfinite(q).all(1) & (q > lo + 6).all(1) & (q < lo + (nn - 8) * H).all(1) & (q[:, 1] > -132)
    return (*cl[:k], *[x[g] for x in cl[k:]])
clouds = [trim(c_) for c_ in clouds]
views = [c for c in clouds if len(c) == 4 and not isinstance(c[0], str)]
solid = [c[1:] for c in clouds if isinstance(c[0], str)]
views = [tuple(np.asarray(x, np.float64) for x in v) for v in views]
allp = [v[0] for v in views]; W = [np.zeros(len(p)) for p in allp]
for v in views:   # what each view's weight comes to at every other view's points
    d, g = gaussian_filter(splat(v[0], v[2]), 2.0), gaussian_filter(splat(v[0], v[2] * v[3]), 2.0)
    for k, p in enumerate(allp):
        co = ((p - lo) / H).T; dd = map_coordinates(d, co, order=1); W[k] += np.where(dd > .06 * H * H * 0 + .02, map_coordinates(g, co, order=1) / np.maximum(dd, 1e-6), 0)
P = np.concatenate(allp + [s_[0] for s_ in solid]); Q = np.concatenate([v[1] for v in views] + [s_[1] for s_ in solid])
A = np.concatenate([v[2] * v[3] / np.maximum(w_, v[3]) for v, w_ in zip(views, W)] + [s_[2] for s_ in solid])
K = [2 * np.pi * fft.fftfreq(k, H).astype(np.float32) for k in nn[:2]] + [2 * np.pi * fft.rfftfreq(nn[2], H).astype(np.float32)]
K = np.meshgrid(*K, indexing="ij", sparse=True); k2 = K[0] ** 2 + K[1] ** 2 + K[2] ** 2; k2[0, 0, 0] = 1
acc = 0
for a in range(3):
    acc = acc + 1j * K[a] * fft.rfftn(splat(P, Q[:, a] * A) / H ** 3, workers=4)
chi = fft.irfftn((acc / k2 * np.exp(-k2 * (.55 * H) ** 2 / 2)).astype(np.complex64), nn, workers=4).astype(np.float32); del acc
iso = np.average(map_coordinates(chi, ((P - lo) / H).T, order=1), weights=A)
print("iso %.3f, inside %.2f, outside %.2f; %.0f s" % (iso, chi[tuple(((np.array([0, 20, 20]) - lo) / H).astype(int))], chi[2, 2, 2], time.time() - t0))
v, t, _, _ = marching_cubes(chi, iso, spacing=(H, H, H)); v += lo
m = trimesh.Trimesh(v, t, process=False); m = max(m.split(only_watertight=False), key=lambda k: len(k.faces))
if m.volume < 0: m.invert()
print("points", len(m.vertices), "closed", m.is_watertight, "box", m.bounds.round(1).tolist())
m.export(S + "head-raw.ply"); print("%.0f s" % (time.time() - t0))
