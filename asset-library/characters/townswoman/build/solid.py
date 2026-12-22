# The person as one closed skin: lofts for body, arms, legs, feet and head, a ball for the bun, melted together.
# py solid.py   writes <work>/solid.ply and <work>/parts.pkl
from shape import *
import pickle, trimesh
from skimage.measure import marching_cubes
t0 = time.time(); K = cams(); f, l, b = K["front"], K["left"], K.get("back"); S = 1.6; A = C["arm"]; HD = C["head"]; BD = C["body"]
def poly(p, h, w): m = np.zeros((h, w), np.uint8); cv2.fillPoly(m, [np.round(np.array(p, float) * 16).astype(np.int32)], 1, shift=4); return m > 0
g = A["gap"]; armR = [A["top"], A["armpit"], *g, [0, g[-1][1]], [0, A["top"][1]]]; armL = [[2 * CX - x, y] for x, y in armR]; pR, pL = poly(armR, f.h, f.w), poly(armL, f.h, f.w); yy, xx = np.mgrid[0:f.h, 0:f.w]
def ends(m, v, lo=0, hi=9999):
    """First and last column of a mask on each row v, holding on where it has none."""
    r = np.round(v).astype(int).clip(0, len(m) - 1); q = m[r]; ok = q.any(1); a, z = q.argmax(1) - .5, m.shape[1] - q[:, ::-1].argmax(1) - .5; i = np.arange(len(v)); return np.interp(i, i[ok], a[ok]), np.interp(i, i[ok], z[ok])
toside = lambda v: np.interp(v, F, l.rows) + np.minimum(v - F[0], 0) + np.maximum(v - F[-1], 0)
zed = lambda u: (l.cx - u) * MM; ex = lambda u: (u - CX) * MM
def held(v, a, first, last): i = (v >= first) & (v <= last); o = np.argsort(v[i]); return np.interp(v, v[i][o], a[i][o])
P = {}
# body: skirt, bodice, shoulders and the foot of the neck
Y = np.arange(Yr(BD["hem"]), Yr(BD["top"]), S); v = FLOOR - Y / MM; m = f.mask & ~pR & ~pL; x0, x1 = ends(m, v); z1, z0 = ends(l.mask, toside(v)); x0, x1, z0, z1 = ex(x0), ex(x1), zed(z0), zed(z1)
x0, x1 = (held(v, a, 0, BD["hem"] - 38) for a in (x0, x1)); z0, z1 = (held(v, a, 0, BD["hem"] - 14) for a in (z0, z1))
if "bow" in BD: a, e = BD["bow"]; i = (v > a) & (v < e); o = np.argsort(v[~i]); z0 = np.interp(v, v[~i][o], z0[~i][o])
x0, x1, z0, z1 = (g1(a, 3, mode="nearest") for a in (x0, x1, z0, z1)); hx, hz = (x1 - x0) / 2, (z1 - z0) / 2; bun = HD.get("bun")
P["body"] = Loft("body", [0, Y[0], 0], [0, 1, 0], [0, 0, -1], S, -(z0 + z1) / 2, -(x0 + x1) / 2, hz, hz, hx, hx, np.interp(v, [260, 330, BD["waist"], 700, 1186], [2.0, 2.4, 2.35, 2.2, 2.15]))
# head and neck, sliced level; the bun is left for a ball of its own
Y = np.arange(Yr(HD["bottom"]), Yr(F[0]) + .1, 1.2); v = FLOOR - Y / MM; x0, x1 = ends(f.mask, v); h_ = np.minimum(CX - x0, x1 - CX) * MM; neck = HD["neck"]; h_ = held(v, h_, 0, neck); z1, z0 = ends(l.mask, toside(v)); z0, z1 = zed(z0), zed(z1); z0 = held(v, z0, 0, neck); throat = HD.get("throat", neck); z1 = held(v, z1, 0, throat); prof = z1.copy()
if bun: a, e = HD["bunRows"]; i = (v > a) & (v < e); o = np.argsort(v[~i]); z0 = np.interp(v, v[~i][o], z0[~i][o])
za = zed(HD["axis"]); a, e = HD["nose"]; i = (v > a) & (v < e); o = np.argsort(v[~i]); face = np.interp(v, v[~i][o], z1[~i][o]); up = v < HD["chin"] - 6; soft = lambda q, s_: np.where(up, g1(q, s_, mode="nearest"), g1(q, 2, mode="nearest")); h_, z0, face = soft(h_, 5), soft(z0, 5), soft(face, 3); q = np.clip((v - F[0] + .5) / 16, 0, 1); j = int(np.argmin(np.abs(v - F[0] - 16))); top = lambda a, m: np.where(q < 1, m + (a[j] - m) * np.sqrt(q), a); h_, z0, face = top(h_, 0), top(z0, za), top(face, za); cap = 2; Y = np.r_[Y, Y[-1] + 1.2 * np.arange(1, cap)]; v = FLOOR - Y / MM; h_, z0, face, prof = (np.r_[q, np.full(cap - 1, q[-1])] for q in (h_, z0, face, prof)); tip = np.sqrt(np.clip(1 - (np.clip(np.arange(len(v)) - (len(v) - 1 - cap), 0, cap) / (cap + .15)) ** 2, .02, 1))
P["head"] = Loft("head", [0, Y[0], 0], [0, 1, 0], [0, 0, -1], 1.2, np.full(len(v), -za), 0, np.maximum(za - z0, 4), np.maximum(face - za, 4), h_, h_, np.interp(v, [F[0], 100, 180, 236], [2.0, 2.2, 2.25, 2.1]), 1.2)
# arms
for s, n, pm in ((1, "armL", pL), (-1, "armR", pR)):
    a, w = np.array(A["shoulder"], float), np.array(A["wrist"], float); T = np.array([s * (CX - w[0] - CX + a[0]), -(w[1] - a[1]), 0]) * MM; L = np.linalg.norm(T) + 3; T = unit(T); o = np.array([s * (CX - a[0]) * MM, Yr(a[1]), A["z"]]); out = np.array([-T[1] * s, T[0] * s, 0]); t = np.arange(-A["over"], L, S); e = []
    for sg in (1, -1):
        q = np.arange(0, 110, .6); W3 = o + t[:, None, None] * T + q[None, :, None] * out * sg; r = []
        for c in [f] + ([b] if b is not None else []): u, vv, _ = c.uv(W3); k = (c.mask & (pm if c is f else pm[:, ::-1]))[np.round(vv).astype(int).clip(0, c.h - 1), np.round(u).astype(int).clip(0, c.w - 1)]; r.append(np.where(k[:, :6].any(1), q[len(q) - 1 - k[:, ::-1].argmax(1)], np.nan))
        r = np.nanmean(np.array(r), 0); r[t < (118 if sg < 0 else 14)] = np.nan; i = np.isfinite(r); e.append(g1(np.interp(t, t[i], r[i]), 3, mode="nearest"))
    eo, ei = e; ei = np.where(t < 118, ei + (A["root"] - ei) * (1 - st(t, 0, 118)), ei); d = (eo + ei) / 2; dome = np.sqrt(np.clip(1 - (np.clip(58 - (t - t[0]), 0, 58) / 58) ** 2, .01, 1)); P[n] = Loft(n, o + T * t[0], T, -out, S, 0, 0, ei * dome, eo * dome, d * dome * .98, d * dome * .98, 2.05)
# legs, then the feet they stand on
G = C["leg"]; fz1, fz0 = ends(l.mask, toside(np.arange(G["top"], F[-1] + 1.)))
for s, n in ((1, "legL"), (-1, "legR")):
    Y = np.arange(62, Yr(G["top"]), S); v = FLOOR - Y / MM; x0, x1 = ends(f.mask & ((xx > CX) if s > 0 else (xx < CX)) & (yy > BD["hem"] + 8), v); z1, z0 = ends(l.mask & (np.mgrid[0:l.h, 0:l.w][0] > toside(BD["hem"] + 6.)), toside(v)); x0, x1, z0, z1 = ex(x0), ex(x1), zed(z0), zed(z1); x0, x1, z0, z1 = (g1(held(v, a, BD["hem"] + 12, G["shaft"]), 2, mode="nearest") for a in (x0, x1, z0, z1)); P[n] = Loft(n, [0, Y[0], 0], [0, 1, 0], [0, 0, -1], S, -(z0 + z1) / 2, -(x0 + x1) / 2, (z1 - z0) / 2, (z1 - z0) / 2, (x1 - x0) / 2, (x1 - x0) / 2, 2.1)
    q = C["foot"]; hl, to = np.array(q["heel"], float), np.array(q["toe"], float); ZH, ZT = zed(q["side"][0]), zed(q["side"][1]); a, z = np.array([s * (CX - hl[0]) * MM, 0, ZH]), np.array([s * (CX - to[0]) * MM, 0, ZT]); T = unit(z - a); L = np.linalg.norm(z - a); t = np.arange(0, L, S); Zt = a[2] + t * T[2]; col = np.round(l.cx - Zt / MM).astype(int); low = l.mask & (np.mgrid[0:l.h, 0:l.w][0] > l.rows[-1] - 110); top = np.array([(l.rows[-1] - low[:, c].argmax() + .5) * MM if low[:, c].any() else np.nan for c in col]); i = np.isfinite(top); top = g1(np.minimum(np.interp(t, t[i], top[i]), q["high"]), 2, mode="nearest"); wd = np.interp(t / L, [0, .04, .14, .3, .5, .7, .84, .94, 1], np.array([.55, .74, .82, .82, .92, 1, .95, .74, .42]) * q["wide"] / 2); P[n.replace("leg", "foot")] = Loft(n.replace("leg", "foot"), a, T, [0, 1, 0], S, top / 2, 0, top / 2, top / 2, wd, wd, 2.6)
print("lofts", {n: (q.ns, q.nt) for n, q in P.items()}, "%.0f s" % (time.time() - t0), flush=True)
def both(q, pts, top, foot):
    """Points seen in the front and the side close-up alike fix where the skin lies between the two outlines."""
    from scipy.interpolate import RBFInterpolator
    a, s_ = K["front-head"], K["left-head"]; e = HD["eyes"]; at, val = [], []; line = lambda c, k: [c.uv(np.array([[0, Yr(140), 0.]]) + k * d)[0][0] for d in (0, 1)]; (z_, zz), (_, xx_) = line(s_, np.array([0, 0, 1.])), line(a, np.array([1., 0, 0])); mid = (e[0][0] + e[1][0]) / 2; sx = xx_ - _
    for r, fu, su in pts:
        X, Z, i = (mid - fu) / sx, (su - z_) / (zz - z_), np.array([(Yr(r) - q.A[1]) / q.step]); o = q.at(i)[0]
        for s in (-1, 1): dx, dz = s * X + o[1], Z + o[0]; th = np.arctan2(-dx, -dz); at.append([Yr(r), 70 * ((th % (2 * np.pi)) - np.pi)]); val.append(np.hypot(dx, dz) - q.look(i, np.array([th % (2 * np.pi)]))[0])
    print(q.name, "points seen twice, skin moved by", np.round(val[::2], 1)); w = 70 * np.pi / 2; ed = [[Yr(r), p] for r in np.arange(top, foot + 1, 6) for p in (-w, 0, w)] + [[Yr(r), p] for r in (top, foot) for p in np.linspace(-w, w, 9)]; f_ = RBFInterpolator(np.array(at + ed), np.array(val + [0.] * len(ed)), kernel="thin_plate_spline", smoothing=20.)
    rows = np.flatnonzero((np.arange(q.ns) * q.step + q.A[1] > Yr(foot)) & (np.arange(q.ns) * q.step + q.A[1] < Yr(top))); cols = np.flatnonzero(np.abs(q.th - np.pi) < np.pi / 2); g = np.stack(np.meshgrid(q.A[1] + rows * q.step, 70 * (q.th[cols] - np.pi), indexing="ij"), -1); q.r[np.ix_(rows, cols)] += f_(g.reshape(-1, 2)).reshape(g.shape[:2]).clip(-24, 6)
# folds and features
hd = lambda v: K.get(v + "-head", K[v]) if v in K else None; ap = np.ones_like(l.mask); a = C["armEnd"]; cv2.ellipse(e_ := np.zeros(l.mask.shape, np.uint8), (a[0], a[1]), (a[2], a[3]), 0, 0, 360, 1, -1); ap = e_ == 0
P["body"].fit([(f, m, 1.), (l, l.mask & ap, .7), (K["right"], l.mask & ap, .7)] + ([(b, b.mask & ~pR & ~pL, 1.)] if b is not None and b.n is not None else []), 70)
q = P["body"]; R0 = q.base(np.arange(q.ns)[:, None] * 1., q.th[None]); q.r = R0 + (q.r - R0) * st((q.ns - 1 - np.arange(q.ns)) * S, 0, 55)[:, None]      # quiet where it meets the neck
for n, pm in (("armL", pL), ("armR", pR)): P[n].fit([(f, f.mask & pm, 1.)] + ([(b, b.mask & pm[:, ::-1], 1.)] if b is not None and b.n is not None else []), 40, 9)
q = P["head"]; q.fit([(hd(v), hd(v).mask, w) for v, w in (("front", 1.4), ("left", .7), ("right", .7), ("back", .8)) if hd(v) is not None and hd(v).n is not None], HD.get("length", 95), 22, .38)
if HD.get("mirror"): lt = np.flatnonzero(np.sin(q.th) < -1e-9); k = st(-np.sin(q.th[lt]), 0, .12)[None]; q.r[:, lt] = q.r[:, lt] * (1 - k) + q.r[:, (-lt) % q.nt] * k      # her right side stands for both
i = np.arange(q.ns); j = q.nt // 2; now = q.r[:, j]; want = prof - za; lat = np.sin(q.th)[None] * q.r; dm = np.where(FLOOR - (q.A[1] + i * 1.2) / MM < throat, np.clip(want - now, -10, 14), 0); dm = g1(dm, 1.2); wide = g1(dm, 14); q.r = q.r + ((dm - wide)[:, None] * np.exp(-(lat / 13.) ** 2) + wide[:, None] * np.exp(-(lat / 55.) ** 2)) * st(-np.cos(q.th), 0, .55)[None]; print("profile set right by", np.percentile(dm, [2, 50, 98]).round(1), "mm")
if "both" in HD: both(P["head"], HD["both"], 78, 282)
if "both" in BD: both(P["body"], BD["both"], BD["top"] + 4, 330)
row = FLOOR - (q.A[1] + i * 1.2) / MM; q.r = np.maximum(q.r - 22 * st(row, neck, neck + 16)[:, None], 3) * tip[:, None]; q = P["body"]; q.r = np.maximum(q.r - 22 * (1 - st((q.ns - 1 - np.arange(q.ns)) * S, 0, 22))[:, None], 3)
pickle.dump({n: {k: getattr(q, k) for k in ("name", "A", "T", "E1", "E2", "step", "q", "r", "ns", "nt", "th")} for n, q in P.items()}, open(W + "parts.pkl", "wb"))
# one solid
def line(lo, hi, a, z, fine, wide): return np.concatenate([np.arange(a - wide, lo - wide, -wide)[::-1], np.arange(a, z, fine), np.arange(z, hi + wide, wide)])
fi = float(os.environ.get("FINE", 1.5)); gx, gy, gz = line(-A["reach"], A["reach"], -96, 96, fi, 2 * fi), line(-6, H + 8, Yr(258), H + 8, fi, 1.9 * fi), np.arange(min(p.points()[..., 2].min() for p in P.values()) - 12, max(p.points()[..., 2].max() for p in P.values()) + 12, 1.5 * fi); vol = np.full((len(gy), len(gx), len(gz)), 60., np.float32); print("grid", vol.shape, "%.0f million" % (vol.size / 1e6), flush=True)
def melt(a, d, k): h = np.maximum(k - np.abs(a - d), 0) / k; return np.minimum(a, d) - h * h * k / 4
box = {n: (p.points().reshape(-1, 3).min(0) - 42, p.points().reshape(-1, 3).max(0) + 42) for n, p in P.items()}; ORDER = [("body", 1), ("head", 8), ("armL", 24), ("armR", 24), ("legL", 5), ("legR", 5), ("footL", 22), ("footR", 22)]
if bun: bc = np.array([bun["x"], Yr(np.interp(bun["at"][1], l.rows, F)), zed(bun["at"][0])]); br = np.array(bun["r"], float); box["bun"] = (bc - br - 14, bc + br + 14); ORDER.insert(2, ("bun", 10))
for y0 in range(0, len(gy), 24):
    ys = gy[y0:y0 + 24]
    for n, k in ORDER:
        lo, hi = box[n]; iy, ix, iz = [np.flatnonzero((q >= lo[c]) & (q <= hi[c])) for q, c in ((ys, 1), (gx, 0), (gz, 2))]
        if not (len(iy) and len(ix) and len(iz)): continue
        Q = np.stack(np.meshgrid(ys[iy], gx[ix], gz[iz], indexing="ij"), -1)[..., [1, 0, 2]]; e = (np.linalg.norm((Q - bc) / br, axis=-1) - 1) * br.min() if n == "bun" else P[n].solid(Q); sl = np.ix_(iy + y0, ix, iz); vol[sl] = melt(vol[sl], np.clip(e, -60, 60), k).astype(np.float32)
v_, t_, _, _ = marching_cubes(vol, 0.); del vol; V = np.stack([np.interp(v_[:, 1], np.arange(len(gx)), gx), np.interp(v_[:, 0], np.arange(len(gy)), gy), np.interp(v_[:, 2], np.arange(len(gz)), gz)], 1); M = trimesh.Trimesh(V, t_, process=False); M = max(M.split(only_watertight=False), key=lambda q: len(q.faces)) if len(M.faces) < 3e6 else M
if M.volume < 0: M.invert()
V = np.array(M.vertices); r = np.hypot(V[:, 0] / HD.get("crown", [74, 86])[0], (V[:, 2] - (Zc := float(V[V[:, 1] > V[:, 1].max() - 6][:, 2].mean()))) / HD.get("crown", [74, 86])[1]); V[:, 1] += 9 * np.clip(1 - r ** 2, 0, 1) * st(V[:, 1], H - 90, H - 25); k = H - 60; V[:, 1] = np.where(V[:, 1] > k, k + (V[:, 1] - k) * (H - k) / (V[:, 1].max() - k), V[:, 1]); M.vertices = V      # the crown rounded off where the outline rows run out
trimesh.smoothing.filter_taubin(M, iterations=4); M.export(W + "solid.ply"); print("solid", len(M.faces), "triangles, closed", M.is_watertight, "box", M.bounds.round().tolist(), "%.0f s" % (time.time() - t0))
