# A garment as a tube of loops round an axis: its radius fitted to the plates. World: millimetres, X his left, Y up from the floor, Z ahead.
import cv2, os, numpy as np, numba as nb
from scipy.interpolate import PchipInterpolator as Pchip
S = (__import__("os").environ["THALBERN_WORK"] + "/"); R = os.path.expanduser("~/Desktop/d20-asset-library/thalbern-opus/refs/")
MM = 1820 / 1505.; FLOOR = 1512.; FX, BX, LZ = 503., 505.5, 488.; RZ = 1024 - LZ - 31     # millimetres to a plate pixel; the figure's middle in each plate
unit = lambda v: v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-9)
st = lambda x, a, b: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))
_l = np.array([-60, 8, 305, 575, 612, 817, 1125, 1210, 1512, 1580.]); _f = np.array([-61, 7, 309, 581, 616, 826, 1144, 1233, 1512, 1580.]); L2F, F2L = Pchip(_l, _f), Pchip(_f, _l)     # rows of the side plate against rows of the front
lean = lambda Y: .10 * np.clip(1 - Y / 1130., 0, 1)          # the camera stood at the height of the belt, so near things sit a little lower
VIEW = {"front": np.array([0, 0, 1.]), "back": np.array([0, 0, -1.]), "left": np.array([1., 0, 0]), "right": np.array([-1., 0, 0])}
# the arms seen from outside: down the picture runs the arm, across it the depth
ARM = {"outL": (1, np.array([2, 207, 255, 307, 352, 483, 895.]) * 1536 / 900, np.array([6, 163, 192, 221, 246, 340, 535.])), "outR": (-1, np.array([2, 160, 298, 455, 895.]) * 1536 / 900, np.array([5, 108, 237, 340, 535.]))}; DX, DY = 271 / 532.17, 458 / 532.17; PXO = .3825
VIEW["outL"], VIEW["outR"] = np.array([DY, DX, 0]), np.array([-DY, DX, 0])
def _ext(x, a, b): return np.interp(x, np.r_[a[0] - 100, a, a[-1] + 100], np.r_[b[0] - 100 * (b[1] - b[0]) / (a[1] - a[0]), b, b[-1] + 100 * (b[-1] - b[-2]) / (a[-1] - a[-2])])
def project(P, view):
    """World to plate: column, row, height toward the camera."""
    X, Y, Z = P[..., 0], P[..., 1], P[..., 2]
    if view in ARM: s, rw, sp = ARM[view]; x, y = X * s - (627 - FX) * MM, Y - (FLOOR - 280) * MM; a = x * DX - y * DY; return 512 - s * (Z - (-18 + 14 * np.clip(a / 643.4, 0, 1))) / PXO, _ext(a / MM, sp, rw), x * DY + y * DX
    if view == "front": return FX + X / MM, FLOOR - Y / MM + Z * lean(Y) / MM, Z
    if view == "back": return BX - X / MM, FLOOR - Y / MM - Z * lean(Y) / MM, -Z
    if view == "left": return LZ - Z / MM, F2L(np.clip(FLOOR - Y / MM, -61, 1580)), X
    return RZ + Z / MM, F2L(np.clip(FLOOR - Y / MM, -61, 1580)), -X
def lift(u, v, h, view):
    """Plate pixel with a height back to the world."""
    if view in ARM: s, rw, sp = ARM[view]; a = _ext(v, rw, sp) * MM; Z = -s * (u - 512) * PXO + (-18 + 14 * np.clip(a / 643.4, 0, 1)); x, y = a * DX + h * DY, -a * DY + h * DX; return np.stack([s * (x + (627 - FX) * MM), y + (FLOOR - 280) * MM, Z], -1)
    if view in ("front", "back"):
        s = 1 if view == "front" else -1; Y = (FLOOR - v) * MM
        for _ in range(4): Y = (FLOOR - v) * MM + h * lean(Y)
        return np.stack([(u - FX) * MM if s > 0 else (BX - u) * MM, Y, h * s], -1)
    s = 1 if view == "left" else -1; return np.stack([h * s, (FLOOR - L2F(np.clip(v, -60, 1580))) * MM, (LZ - u) * MM if s > 0 else (u - RZ) * MM], -1)
@nb.njit(cache=True)
def zbuf(Q, F, N, h, w):
    Z = np.full((h, w), -1e9); I = np.zeros((h, w, 3))
    for t in range(len(F)):
        a, b, c = Q[F[t, 0]], Q[F[t, 1]], Q[F[t, 2]]; d = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        if abs(d) < 1e-9: continue
        x0, x1 = max(0, int(np.ceil(min(a[0], b[0], c[0])))), min(w - 1, int(np.floor(max(a[0], b[0], c[0])))); y0, y1 = max(0, int(np.ceil(min(a[1], b[1], c[1])))), min(h - 1, int(np.floor(max(a[1], b[1], c[1]))))
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                p = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / d; q = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / d
                if p >= -1e-6 and q >= -1e-6 and p + q <= 1 + 1e-6:
                    z = a[2] + p * (b[2] - a[2]) + q * (c[2] - a[2])
                    if z > Z[y, x]: Z[y, x] = z; I[y, x] = N[F[t, 0]] * (1 - p - q) + N[F[t, 1]] * p + N[F[t, 2]] * q
    return Z, I
G = 1.5     # working grid: pixels to each of the plate's
def seen(V, F, N, view, shape=(2304, 1536)):
    u, v, h = project(V, view); return zbuf(np.stack([(u + .5) * G - .5, (v + .5) * G - .5, h], 1), F, N, *shape)
def grid_faces(ns, nt, wrap=True):
    i, j = np.mgrid[0:ns - 1, 0:nt if wrap else nt - 1]; a = i * nt + j; b = i * nt + (j + 1) % nt; c, d = a + nt, b + nt; return np.concatenate([np.stack([a, c, b], -1).reshape(-1, 3), np.stack([b, c, d], -1).reshape(-1, 3)])
def register(form, mask, mode):
    """Row by row, how a plate's outline of a part must be stretched to lie on the form's: x in the plate = b + (x - a) * k."""
    from scipy.ndimage import gaussian_filter1d as g1
    h = form.shape[0]; ends = lambda m: (lambda any_: (np.where(any_, m.argmax(1), -1), np.where(any_, m.shape[1] - 1 - m[:, ::-1].argmax(1), -1)))(m.any(1)); f0, f1 = ends(form); m0, m1 = ends(mask > .5); ok = (f0 >= 0) & (m0 >= 0) & (f1 - f0 > 24) & (m1 - m0 > 24); y = np.arange(h); out = np.stack([np.zeros(h), np.zeros(h), np.ones(h)], 1)
    if mode == "none" or ok.sum() < 30: return out
    k = np.where(ok, (m1 - m0) / np.maximum(f1 - f0, 1), 1); a, b = (f0 + f1) / 2., (m0 + m1) / 2.
    if mode in ("right", "left"): up = y < 470 * G; e = (f1, m1) if mode == "right" else (f0, m0); k = np.where(up, 1, k); a = np.where(up, e[0], a); b = np.where(up, e[1], b)
    k = np.clip(k, .78, 1.28); d = b - a * k; i = np.flatnonzero(ok); k, d = np.interp(y, i, k[i]), np.interp(y, i, d[i]); return np.stack([np.zeros(h), g1(d, 7), g1(k, 7)], 1)
def warp(reg, x, y): r = lambda c: np.interp(y, np.arange(len(reg)), reg[:, c]); return r(1) + (x - r(0)) * r(2)
def screened(gx, gy, lam):
    """The height whose slopes are nearest (gx, gy), kept near zero over lengths beyond 1/sqrt(lam) pixels."""
    h, w = gx.shape; H, W = cv2.getOptimalDFTSize(h + 80), cv2.getOptimalDFTSize(w + 80); pad = lambda a: cv2.copyMakeBorder(a.astype(np.float32), 40, H - h - 40, 40, W - w - 40, cv2.BORDER_CONSTANT)
    gx, gy = np.fft.rfft2(pad(gx)), np.fft.rfft2(pad(gy)); wx = 2 * np.pi * np.fft.rfftfreq(W)[None]; wy = 2 * np.pi * np.fft.fftfreq(H)[:, None]; dx, dy = 1j * np.sin(wx), 1j * np.sin(wy); den = 2 - 2 * np.cos(wx) + 2 - 2 * np.cos(wy) + lam
    return np.fft.irfft2((np.conj(dx) * gx + np.conj(dy) * gy) / den, (H, W))[40:40 + h, 40:40 + w].astype(np.float32)
def pull(num, den, wrap=True, floor=1e-3):
    """Fills a sparse field smoothly, coarse to fine; the second axis may run round."""
    if min(num.shape) < 8: return np.where(den > floor, num / np.maximum(den, floor), (num.sum() / max(den.sum(), 1e-6)))
    h, w = num.shape; h2, w2 = -(-h // 2), -(-w // 2); red = lambda a: cv2.resize(cv2.copyMakeBorder(a, 0, h2 * 2 - h, 0, w2 * 2 - w, cv2.BORDER_WRAP if False else cv2.BORDER_REPLICATE).astype(np.float32), (w2, h2), interpolation=cv2.INTER_AREA) * 4
    lo = pull(red(num), red(den), wrap, floor); P = 4; lo = np.concatenate([lo[:, -P:], lo, lo[:, :P]], 1) if wrap else np.pad(lo, ((0, 0), (P, P)), "edge"); up = cv2.resize(lo.astype(np.float32), None, fx=2, fy=2, interpolation=cv2.INTER_LINEAR)[:h, 2 * P:2 * P + w]; a = np.clip(den / (den + .35), 0, 1); return np.where(den > floor, num / np.maximum(den, floor), 0) * a + up * (1 - a)
class Tube:
    def __init__(s, name, C, T, E1, rx, ry, power, pitch=(1.6, 1.6)):
        """C: axis points, T: axis directions, E1: the direction of angle 0; rx, ry: half widths along E1 and across, each for the plus and the minus side; all (n, ...)"""
        s.name, s.C, s.T = name, C, unit(T); s.mode, s.reg = {}, {}; s.E1 = unit(E1 - (E1 * s.T).sum(1, keepdims=True) * s.T); s.E2 = np.cross(s.T, s.E1); s.rx, s.ry, s.power = rx, ry, power
        s.ns = len(C); per = np.median(np.pi * (rx.mean(1) + ry.mean(1))); s.nt = int(round(per / pitch[1] / 8) * 8); s.th = np.arange(s.nt) * 2 * np.pi / s.nt; s.R0 = s.base(np.arange(s.ns)[:, None] * 1., s.th[None]); s.dr = np.zeros_like(s.R0); s.F = grid_faces(s.ns, s.nt)
    def base(s, i, th):
        i = np.clip(i, 0, s.ns - 1); a = i.astype(int).clip(0, s.ns - 2); f = i - a; g = lambda q: q[a] * (1 - f) + q[a + 1] * f; c, z = np.cos(th), np.sin(th); X = np.where(c > 0, g(s.rx[:, 0]), g(s.rx[:, 1])); Y = np.where(z > 0, g(s.ry[:, 0]), g(s.ry[:, 1])); p = g(s.power); return (np.abs(c / X) ** p + np.abs(z / Y) ** p) ** (-1 / p)
    def points(s, r=None):
        r = s.R0 + s.dr if r is None else r; d = np.cos(s.th)[None, :, None] * s.E1[:, None] + np.sin(s.th)[None, :, None] * s.E2[:, None]; return s.C[:, None] + d * r[..., None]
    def normals(s, P):
        du = np.roll(P, -1, 1) - np.roll(P, 1, 1); dv = np.gradient(P, axis=0); n = unit(np.cross(dv, du)); out = P - s.C[:, None]; return np.where((n * out).sum(-1, keepdims=True).mean() < 0, -n, n)
    def locate(s, P):
        """Station, angle and radius of points in space."""
        P = P.reshape(-1, 3); n = len(P); lo, hi = np.zeros(n, int), np.full(n, s.ns - 1); d = lambda k: ((P - s.C[k]) * s.T[k]).sum(1)
        for _ in range(12): mid = (lo + hi) // 2; up = d(mid) > 0; lo, hi = np.where(up, mid, lo), np.where(up, hi, mid)
        lo = np.minimum(lo, s.ns - 2); a, b = d(lo), d(lo + 1); f = np.clip(a / np.where(np.abs(a - b) < 1e-6, 1e-6, a - b), -.5, 1.5); w = np.clip(f, 0, 1)[:, None]; q = P - (s.C[lo] * (1 - w) + s.C[lo + 1] * w); x = (q * (s.E1[lo] * (1 - w) + s.E1[lo + 1] * w)).sum(1); y = (q * (s.E2[lo] * (1 - w) + s.E2[lo + 1] * w)).sum(1); return lo + f, np.arctan2(y, x) % (2 * np.pi), np.hypot(x, y)
    def fit(s, looks, length=60., passes=1, soft=.6):
        """looks: (view, mask in the working grid, weight, normals). The plates' slopes laid on the base form, then read back as radius."""
        for _ in range(passes):
            P = s.points(); N = s.normals(P); num, den = np.zeros((s.ns, s.nt)), np.zeros((s.ns, s.nt))
            for view, mask, wt, nn in looks:
                Z, I = seen(P.reshape(-1, 3), s.F, N.reshape(-1, 3), view, mask.shape); reg = register(Z > -1e8, mask, s.mode.get(view, "none")); s.reg[view] = reg; yy, xx = np.mgrid[0:mask.shape[0], 0:mask.shape[1]]; mx = warp(reg, xx.ravel(), yy.ravel()).reshape(mask.shape).astype(np.float32); mask = cv2.remap(mask, mx, yy.astype(np.float32), cv2.INTER_LINEAR); nn = cv2.remap(nn, mx, yy.astype(np.float32), cv2.INTER_LINEAR); m = (mask > .5) & (Z > -1e8) & (np.abs(nn).sum(-1) > .1); ys, xs = np.nonzero(m)
                if not len(ys): print(s.name, view, "sees nothing"); continue
                y0, y1, x0, x1 = max(ys.min() - 4, 0), ys.max() + 5, max(xs.min() - 4, 0), xs.max() + 5; q = lambda a: a[y0:y1, x0:x1]; Zc, mc, nc = q(Z), q(m), q(nn).astype(np.float32); px = MM / G; Zf = np.where(Zc > -1e8, Zc, 0)
                bx = np.where(mc & np.roll(mc, 1, 1) & np.roll(mc, -1, 1), (np.roll(Zf, -1, 1) - np.roll(Zf, 1, 1)) / 2, 0); by = np.where(mc & np.roll(mc, 1, 0) & np.roll(mc, -1, 0), (np.roll(Zf, -1, 0) - np.roll(Zf, 1, 0)) / 2, 0)
                nz = np.maximum(nc[..., 2], .22); gx, gy = np.clip(-nc[..., 0] / nz, -3, 3) * px, np.clip(nc[..., 1] / nz, -3, 3) * px; fc = np.clip(q(I) @ VIEW[view], 0, 1); inn = cv2.GaussianBlur(cv2.erode(mc.astype(np.uint8), np.ones((5, 5), np.uint8)).astype(np.float32), (0, 0), 2) * mc; k = inn * st(fc, .12, .45)
                H = screened((gx - bx) * k, (gy - by) * k, (px / length) ** 2); yy, xx = np.nonzero(mc & (fc > .15)); h = Zf[yy, xx] + H[yy, xx]; W3 = lift((xx + x0 + .5) / G - .5, (yy + y0 + .5) / G - .5, h, view); i, th, r = s.locate(W3); w = fc[yy, xx] ** 2 * inn[yy, xx] * wt; ok = (i > -.5) & (i < s.ns - .5) & (w > 1e-3)
                i, th, r, w = i[ok].clip(0, s.ns - 1.001), th[ok] / (2 * np.pi) * s.nt, r[ok], w[ok]; e = r - s.base(i, th / s.nt * 2 * np.pi); a, b = i.astype(int), th.astype(int); f, g = i - a, th - b
                for da, wa in ((0, 1 - f), (1, f)):
                    for db, wb in ((0, 1 - g), (1, g)): idx = (a + da) * s.nt + (b + db) % s.nt; num += np.bincount(idx, w * wa * wb * e, s.ns * s.nt).reshape(num.shape); den += np.bincount(idx, w * wa * wb, s.ns * s.nt).reshape(num.shape)
                print(f"{s.name} {view}: {len(yy)} pixels, relief {np.percentile(H[yy, xx], 2):.1f} to {np.percentile(H[yy, xx], 98):.1f} mm")
            s.conf = den; s.dr = pull(num * soft + 0, den * soft + 0).astype(np.float64)
        return s
