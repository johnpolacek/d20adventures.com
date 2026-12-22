# Locks, beard, brows and lashes: ribbons that follow the hair as the plates show it lying, laid on the measured surface.
import cv2, sys, json, numpy as np
from scipy.ndimage import map_coordinates
from scipy.spatial import cKDTree
from plates import *
rng = np.random.default_rng(11); st = lambda x, a, b: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))
def flow(im, sig):
    """The way the hairs run at each pixel, as twice the angle so that it can be averaged."""
    L = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY).astype(np.float32); L = L - cv2.GaussianBlur(L, (0, 0), 6); gx, gy = cv2.Sobel(L, cv2.CV_32F, 1, 0), cv2.Sobel(L, cv2.CV_32F, 0, 1); b = lambda a: cv2.GaussianBlur(a, (0, 0), sig)
    J = b(gx * gx - gy * gy), b(2 * gx * gy); return -J[0], -J[1]        # along the hair, not across it
at = lambda a, i, j, o=1: map_coordinates(a, [i, j], order=o, mode="nearest")
class View:
    def __init__(s_, name, im, height, prior, sig=4.):
        s_.name, s_.im, s_.prior, s_.follow = name, im, prior, 1.; s_.c2, s_.s2 = flow(im, sig); H = height.copy(); bad = ~np.isfinite(H)
        if bad.any(): _, ij = __import__("scipy.ndimage", fromlist=["x"]).distance_transform_edt(bad, return_indices=True); H = H[ij[0], ij[1]]
        s_.H = cv2.GaussianBlur(H.astype(np.float32), (0, 0), .8); s_.ok = ~bad; s_.jump = np.hypot(*np.gradient(s_.H)); s_.col = cv2.GaussianBlur(im.astype(np.float32), (0, 0), 1.2)
    def world(s_, i, j, lift):
        """Plate pixel to space, raised by so many millimetres off the surface."""
        a, b = (i - 1.5) / 4, (j - 1.5) / 4; z = at(s_.H, a, b); g = .5
        def P(i, j, z):
            if s_.name == "front": xc = (j - UF) / SF; return np.stack([xc * c - z * s, (VF - i) / SF, xc * s + z * c], -1)
            if s_.name == "top": return np.stack([(j - UT) / ST, z, (i - VT) / ST], -1)
            if s_.name == "back": return np.stack([-(j - 511) / SF, (VF - i) / SF, -z], -1)
            o = 1 if s_.name == "left" else -1; return np.stack([z * o, (VF - LV(i)) / SF, -(j - 600.) / SL], -1)
        e = 6.; p = P(i, j, z); du = P(i, j + e, at(s_.H, a, b + e / 4)) - P(i, j - e, at(s_.H, a, b - e / 4)); dv = P(i + e, j, at(s_.H, a + e / 4, b)) - P(i - e, j, at(s_.H, a - e / 4, b)); n = unit(np.cross(dv, du)); view = {"top": [0, 1, 0], "front": [-s, 0, c], "back": [0, 0, -1], "left": [1, 0, 0], "right": [-1, 0, 0]}[s_.name]
        n = np.where((n @ np.array(view))[:, None] < 0, -n, n); return p + n * np.asarray(lift)[:, None], n
    def trace(s_, i, j, length, n, px):
        """Follows the hair from each root; n points over so many millimetres."""
        I, J = [i], [j]; d = s_.prior(i, j); step = length / (n - 1) * px
        for k in range(n - 1):
            for _ in range(3):
                a = .5 * np.arctan2(at(s_.s2, i, j), at(s_.c2, i, j)); q = np.stack([np.sin(a), np.cos(a)], -1); q = np.where((q * d).sum(1)[:, None] < 0, -q, q); pr = s_.prior(i, j); d = unit(d * .45 + q * .5 * s_.follow + pr * (.12 + .7 * (1 - s_.follow))); i, j = i + d[:, 0] * step / 3, j + d[:, 1] * step / 3
            I.append(i); J.append(j)
        return np.stack(I, 1), np.stack(J, 1)
def ribbons(V, ij, length, n, width, lift, px, tex, roll=.35, sink=1.0, dark=1.0, keep=None, most=None):
    """Ribbons rooted at pixels ij. lift(t) gives the height off the surface along the ribbon."""
    i, j = ij[:, 0].astype(float), ij[:, 1].astype(float); m = len(i); length = np.broadcast_to(length, (m,)); I, J = V.trace(i, j, length, n, px); t = np.linspace(0, 1, n)
    P, N = V.world(I.ravel(), J.ravel(), (np.array([lift(q) for q in t])[None] * rng.uniform(.6, 1.35, (m, 1)) - sink * (t < .01)).ravel()); P, N = P.reshape(m, n, 3), N.reshape(m, n, 3)
    seg = np.linalg.norm(np.diff(P, axis=1), axis=2); good = (seg.max(1) < 3.2 * np.maximum(length, 4) / (n - 1)) & np.isfinite(P).all((1, 2)) & (at(V.ok.astype(np.float32), (I - 1.5) / 4, (J - 1.5) / 4) > .6).all(1)
    if keep is not None: good &= keep(P)
    if most is not None: good &= (at(V.col.mean(-1), I, J) > most).mean(1) < .3      # the plate's grey ground is no hair
    P, N = P[good], N[good]; m = len(P)
    for _ in range(2): P[:, 1:-1] = .5 * P[:, 1:-1] + .25 * (P[:, :-2] + P[:, 2:])
    T = unit(np.gradient(P, axis=1)); W = unit(np.cross(N, T)); a = rng.normal(0, roll, (m, 1, 1)); W = W * np.cos(a) + N * np.sin(a); w = (np.broadcast_to(width, (len(good),))[good])[:, None, None] * .5 * (1 - .55 * t[None, :, None] ** 2.5)
    L, R = P - W * w, P + W * w; v = np.stack([L, R], 2).reshape(-1, 3); nn = np.stack([unit(N * .85 - W * .5), unit(N * .85 + W * .5)], 2).reshape(-1, 3); k = rng.integers(0, tex, m); cx = np.stack([k / tex + .004, (k + 1) / tex - .004], 1); uv = np.stack([np.stack([np.repeat(cx[:, None, e], n, 1), np.broadcast_to(1 - t, (m, n))], -1) for e in (0, 1)], 2).reshape(-1, 2)
    b = (np.arange(m) * 2 * n)[:, None] + np.arange(n - 1)[None] * 2; f = np.stack([b, b + 1, b + 3, b, b + 3, b + 2], -1).reshape(-1, 3); ii, jj = I[good], J[good]; col = np.stack([at(V.col[..., q], ii, jj) for q in (2, 1, 0)], -1) * dark; col = np.repeat(col[:, :, None], 2, 2).reshape(-1, 3)
    return dict(v=v, f=f, uv=uv, n=nn, c=col, t=np.repeat(T[:, :, None], 2, 2).reshape(-1, 3))
def join(parts):
    o = {k: [] for k in ("v", "f", "uv", "n", "c", "t")}; b = 0
    for p in parts:
        for k in o: o[k].append(p[k] + b if k == "f" else p[k])
        b += len(p["v"])
    r = {k: np.concatenate(a) for k, a in o.items()}; v, f = r["v"], r["f"]; g = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); back = (g * r["n"][f].sum(1)).sum(1) < 0; f[back] = f[back][:, ::-1]; return r   # every face looks the way its normal does
def scatter(mask, gap):
    """Points spread evenly over a mask, about so many pixels apart."""
    h, w = mask.shape; out = []; y, x = np.mgrid[gap / 2:h:gap, gap / 2:w:gap]; y, x = y + rng.uniform(-.5, .5, y.shape) * gap, x + rng.uniform(-.5, .5, x.shape) * gap; y, x = y.ravel().clip(0, h - 1), x.ravel().clip(0, w - 1); k = mask[y.astype(int), x.astype(int)] > rng.uniform(.15, .85, len(y)); return np.stack([y[k], x[k]], 1)
