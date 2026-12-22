# The outfit at game weight: loops thinned, skirt cut into its panels and lined, everything painted from the sheets on one 4096 atlas.
import trimesh, time
from tube import *; from raster import *
import body1_masks as BM
T = 4096; RHO = 2.3; t0 = time.time()
PLACE = {"legL": (0, 0, 490, 1050), "legR": (490, 0, 490, 1050), "armL": (980, 0, 398, 643), "armR": (1380, 0, 398, 643), "cowl": (980, 645, 798, 270), "torso": (0, 1052, 1130, 726), "pelvis": (1132, 917, 646, 200)}     # x, y, width, height in millimetres
STEP = {"torso": (5, 5), "armL": (5, 4), "armR": (5, 4), "legL": (5, 5), "legR": (5, 5), "cowl": (6, 6), "pelvis": (8, 10)}
sheet = {v: cv2.imread(S + f"sheet-{v}.png").astype(np.float32) for v in ("front", "back", "left", "right", "outL", "outR")}
def pick(a, x, y, o=cv2.INTER_LINEAR): return cv2.remap(a, x.astype(np.float32), y.astype(np.float32), o, borderMode=cv2.BORDER_REPLICATE)
def field(a, h, w): return cv2.resize(np.concatenate([a[:, -4:], a, a[:, :4]], 1).astype(np.float32), None, fx=1, fy=1) if False else cv2.remap(np.concatenate([a[:, -4:], a, a[:, :4]], 1).astype(np.float32), np.tile(((np.arange(w) + .5) / w * a.shape[1] + 4).astype(np.float32)[None], (h, 1)), np.tile(((np.arange(h) + .5) / h * (a.shape[0] - 1)).astype(np.float32)[:, None], (1, w)), cv2.INTER_CUBIC)
colour, world, rough, metal, cover = np.zeros((T, T, 3), np.uint8), np.zeros((T, T, 3), np.float16), np.zeros((T, T), np.uint8), np.zeros((T, T), np.uint8), np.zeros((T, T), bool)
def light(img, N, m):
    """The studio light in a plate, told from how brightness follows direction; most of it taken out."""
    l = np.log(np.maximum(cv2.cvtColor(img, 6), 6)); X = np.stack([np.ones(m.sum()), N[..., 0][m], N[..., 1][m], N[..., 2][m], N[..., 0][m] * N[..., 1][m], N[..., 1][m] ** 2, N[..., 2][m] ** 2], 1); y = l[m]; w = np.ones(len(y)); k = slice(None, None, 7)
    for _ in range(4): b = np.linalg.lstsq(X[k] * w[k, None], y[k] * w[k], rcond=None)[0]; r = y - X @ b; w = 1 / (1 + (r / .4) ** 2)
    out = np.zeros(l.shape, np.float32); out[m] = X @ b - np.median(X @ b); return out
parts = {}
for name, (x0, y0, wm, hm) in PLACE.items():
    d = np.load(S + name + ".npz"); r = d["R0"] + d["dr"]; C, E1, E2, th = d["C"], d["E1"], d["E2"], d["th"]; ns, nt = r.shape; X0, Y0, W, H = [int(round(q * RHO)) for q in (x0, y0, wm, hm)]; W -= 12; H -= 12; X0 += 6; Y0 += 6
    rr = field(r, H, W); i = (np.arange(H) + .5) / H * (ns - 1); tt = (np.arange(W) + .5) / W * 2 * np.pi; g = lambda a: np.stack([np.interp(i, np.arange(ns), a[:, k]) for k in range(3)], 1)[:, None]
    P = (g(C) + (np.cos(tt)[None, :, None] * g(E1) + np.sin(tt)[None, :, None] * g(E2)) * rr[..., None]).astype(np.float32); du = np.roll(P, -1, 1) - np.roll(P, 1, 1); dv = np.gradient(P, axis=0); mu, mv = np.linalg.norm(du, axis=-1) / 2, np.linalg.norm(dv, axis=-1); N = unit(np.cross(dv, du)).astype(np.float32); s_ = -1 if ((N * (P - g(C))).sum(-1).mean() < 0) else 1; N *= s_
    acc, wt = np.zeros((H, W, 3), np.float32), np.zeros((H, W), np.float32); best = np.zeros((H, W), np.float32)
    broad = np.stack([cv2.GaussianBlur(N[..., k], (0, 0), 9) for k in range(3)], -1)
    for view, m in BM.P[name].items():
        u, v, h = project(P, view); u = (warp(d["reg_" + view], ((u + .5) * G - .5).ravel(), ((v + .5) * G - .5).ravel()).reshape(u.shape) + .5) / G - .5; f = (broad @ VIEW[view].astype(np.float32)); inn = cv2.distanceTransform(m.astype(np.uint8), cv2.DIST_L2, 5).astype(np.float32); a = st(pick(inn, u, v), 2.5, 7.0) * np.clip(f - .04, 0, 1) ** 3 * (.55 if view in ("left", "right") else 1.) + 1e-6 * (f > .02) * (pick(inn, u, v) > 2.2); q = pick(sheet[view], (u + .5) * 3 - .5, (v + .5) * 3 - .5, cv2.INTER_CUBIC); g_ = a > 1e-7
        q = q * np.exp(-.55 * light(q, N, a > .02).clip(-.7, .7))[..., None] if (a > .02).sum() > 5000 else q; acc += q * a[..., None]; wt += a
    seen_ = wt > 1e-7; c = acc / np.maximum(wt, 1e-9)[..., None]; miss = 1 - seen_.mean(); num = [pull(np.concatenate([c[..., k] * seen_] * 1, 1).astype(np.float64), seen_.astype(np.float64)) for k in range(3)]; fill = np.stack(num, -1)
    hf = c - cv2.GaussianBlur(c, (0, 0), 14); donor = np.where(seen_[..., None], hf, 0); roll = np.roll(donor, W // 4, 1); c = np.where(seen_[..., None], c, fill + roll * .8).clip(0, 255).astype(np.float32)
    if name == "torso":      # where no plate looks, or only along the surface: plain leather off his own back, laid edge to mirrored edge
        L_ = cv2.cvtColor(c / 255, cv2.COLOR_BGR2LAB)[..., 0]; sure = cv2.erode((wt > .006).astype(np.uint8), np.ones((9, 9), np.uint8)); q_ = 150; rough_ = np.abs(L_ - cv2.GaussianBlur(L_, (0, 0), 25)); best_ = min(((cv2.GaussianBlur(L_[y:y + q_, x:x + q_], (0, 0), 6).std() + 9 * (rough_[y:y + q_, x:x + q_] > 14).mean() * 10 + abs(np.median(L_[y:y + q_, x:x + q_]) - 27) * .3, y, x) for y in range(int(H * .10), int(H * .55), 25) for x in range(0, W - q_, 25) if sure[y:y + q_, x:x + q_].mean() > .999)); _, y_, x_ = best_; pt = c[y_:y_ + q_, x_:x_ + q_]; pt = pt - cv2.GaussianBlur(pt, (0, 0), 30) + pt.mean((0, 1)); tl = np.concatenate([np.concatenate([pt, pt[:, ::-1]], 1), np.concatenate([pt[::-1], pt[::-1, ::-1]], 1)], 0); tl = np.tile(tl, (H // tl.shape[0] + 1, W // tl.shape[1] + 1, 1))[:H, :W]; k_ = cv2.GaussianBlur(np.concatenate([sure[:, -40:], sure, sure[:, :40]], 1).astype(np.float32), (0, 0), 5)[:, 40:-40]; k_ = st(k_, .45, .95)[..., None]; c = (c * k_ + tl * (1 - k_)).astype(np.float32); print("torso leather from", best_, "laid over %.2f" % (1 - k_.mean()))
    if name[:3] == "leg":      # under the skirt no plate shows the trousers: the cloth just below, turned over
        s_seen = wt > 2e-3; top = np.where(s_seen[: H // 3].any(0), s_seen[: H // 3].argmax(0), H // 8).astype(np.float32); top = cv2.dilate(np.tile(top.astype(np.float32), 3)[None], np.ones((1, 61), np.uint8)); top = cv2.GaussianBlur(top, (0, 0), 25)[0, W:2 * W] + 10; yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); turned = cv2.remap(c, xx, np.where(yy < top[None], 2 * top[None] - yy, yy).astype(np.float32), cv2.INTER_LINEAR); k_ = st(top[None] - yy, -14, 10)[..., None]; c = (turned * k_ + c * (1 - k_)).astype(np.float32)
    lab = cv2.cvtColor(c / 255, cv2.COLOR_BGR2LAB); L = lab[..., 0]; wool = st(-lab[..., 1], -4.5, -1.5) * st(lab[..., 2], 3, 7)      # green cloth
    wr_ = lambda a: np.concatenate([a[:, -40:], a, a[:, :40]], 1); Lw = wr_(L); hgt = np.clip(cv2.GaussianBlur(Lw, (0, 0), .7) - cv2.GaussianBlur(Lw, (0, 0), 6), -9, 9) * (.045 - .012 * wr_(wool)); hx, hy = cv2.Sobel(hgt, cv2.CV_32F, 1, 0, scale=1 / 8)[:, 40:-40], cv2.Sobel(hgt, cv2.CV_32F, 0, 1, scale=1 / 8)[:, 40:-40]; hgt = hgt[:, 40:-40]; N2 = unit(N - (hx / np.maximum(mu, .15))[..., None] * unit(du) - (hy / np.maximum(mv, .15))[..., None] * unit(dv))
    iron = np.zeros((H, W), np.float32)
    for view, pl in BM.IRON.items():
        if view in BM.P[name]: u, v, h = project(P, view); u = (warp(d["reg_" + view], ((u + .5) * G - .5).ravel(), ((v + .5) * G - .5).ravel()).reshape(u.shape) + .5) / G - .5; f = broad @ VIEW[view].astype(np.float32); iron = np.maximum(iron, pick(pl.astype(np.float32), (u + .5) * 3 - .5, (v + .5) * 3 - .5) * st(f, .15, .3) * st(pick(BM.P[name][view].astype(np.float32), u, v), .4, .8))
    iron = iron * st(L, 24, 34) * st(-np.hypot(lab[..., 1], lab[..., 2]), -13, -8); ro = .62 + .30 * wool - .07 * st(L - cv2.GaussianBlur(L, (0, 0), 12), 2, 12) * (1 - wool); ro = ro * (1 - iron) + .5 * iron
    sl = np.s_[Y0:Y0 + H, X0:X0 + W]; colour[sl] = (c * (1 - .18 * iron[..., None])).clip(0, 255); world[sl] = N2; rough[sl] = (ro * 255).clip(0, 255); metal[sl] = (iron * 170).clip(0, 255); cover[sl] = True
    # the loops, thinned
    a, b = STEP[name]; si = np.unique(np.r_[np.arange(0, ns - 1, a), ns - 1]); ti = np.arange(0, nt + 1, b); ti = ti if ti[-1] == nt else np.r_[ti[:-1], nt]; R_ = cv2.GaussianBlur(np.concatenate([r[:, -8:], r, r[:, :8]], 1), (0, 0), 1.0)[:, 8:-8]; dirs = np.cos(th[ti % nt])[None, :, None] * E1[si][:, None] + np.sin(th[ti % nt])[None, :, None] * E2[si][:, None]; V = C[si][:, None] + dirs * R_[np.ix_(si, ti % nt)][..., None]
    dd = np.concatenate([V[:, -2:-1], V, V[:, 1:2]], 1); n = unit(np.cross(np.gradient(V, axis=0), dd[:, 2:] - dd[:, :-2])) * s_; uv = np.stack(np.broadcast_arrays((X0 + ti[None] / nt * W) / T, 1 - (Y0 + (si[:, None] / (ns - 1)) * H) / T), -1); F = grid_faces(len(si), len(ti), wrap=False); fn = np.cross(V.reshape(-1, 3)[F[:, 1]] - V.reshape(-1, 3)[F[:, 0]], V.reshape(-1, 3)[F[:, 2]] - V.reshape(-1, 3)[F[:, 0]]); F = F if (fn * n.reshape(-1, 3)[F[:, 0]]).sum(1).mean() > 0 else F[:, ::-1]
    if name[:3] == 'leg': n[-1] = unit(d['T'][-1]); n[-2] = unit(n[-2] + n[-1]); V[-1] = V[-1].mean(0)
    s01 = np.broadcast_to(si[:, None] / (ns - 1), V.shape[:2]); parts[name] = dict(v=V.reshape(-1, 3), n=n.reshape(-1, 3), uv=uv.reshape(-1, 2), s=s01.reshape(-1).copy(), f=F); print(f"{name}: {H}x{W} texels, unseen {miss:.2f}, {len(F)} triangles, {time.time() - t0:.0f} s", flush=True)
def cut(p, d):
    """Keeps the side where d > 0, splitting the triangles the line crosses."""
    keys = ["v", "n", "uv", "s"]; V = {k: list(p[k]) for k in keys}; F = []; cache = {}; d = list(d)
    def mid(a, b):
        k = (min(a, b), max(a, b))
        if k not in cache:
            t = d[k[0]] / (d[k[0]] - d[k[1]]); t = min(max(t, .001), .999); cache[k] = len(V["v"]); d.append(0.)
            for q in keys: V[q].append(V[q][k[0]] * (1 - t) + V[q][k[1]] * t)
        return cache[k]
    for f in p["f"]:
        s_ = [d[i] > 0 for i in f]; k = sum(s_)
        if k == 3: F.append(tuple(f))
        elif k == 1: i = s_.index(True); a, b, c = f[i], f[(i + 1) % 3], f[(i + 2) % 3]; F.append((a, mid(a, b), mid(a, c)))
        elif k == 2: i = s_.index(False); a, b, c = f[i], f[(i + 1) % 3], f[(i + 2) % 3]; x, y = mid(a, b), mid(a, c); F += [(x, b, c), (x, c, y)]
    o = {q: np.array(V[q]) for q in keys}; o["n"] = unit(o["n"]); o["f"] = np.array(F); return tidy(o)
def tidy(p): u, inv = np.unique(p["f"], return_inverse=True); q = {k: p[k][u] for k in p if k != "f"}; q["f"] = inv.reshape(-1, 3); return q
def rim(p):
    """Open edges as pairs in the winding of their triangle, seams in the texture not counted."""
    f = p["f"]; key = np.unique(np.round(p["v"], 3), axis=0, return_inverse=True)[1].ravel(); e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); k = np.sort(key[e], 1); _, inv, cnt = np.unique(k, axis=0, return_inverse=True, return_counts=True); return e[cnt[inv.ravel()] == 1]
def line(p, thick, where=None):
    """An inner skin, so that a cut edge has a thickness and an inside."""
    q = {k: p[k].copy() for k in p}; m = np.ones(len(p["v"]), bool) if where is None else where; fk = m[p["f"]].all(1); n0 = len(p["v"]); e = rim(p); e = e[m[e].all(1)]; inner = p["v"] - p["n"] * thick; f2 = p["f"][fk][:, ::-1] + n0; b = 2 * n0; w0 = np.arange(len(e)) * 4 + b; edge = np.concatenate([p["v"][e[:, 0]], p["v"][e[:, 1]], inner[e[:, 0]], inner[e[:, 1]]]).reshape(4, -1, 3).transpose(1, 0, 2).reshape(-1, 3); fn = unit(np.cross(p["v"][e[:, 1]] - p["v"][e[:, 0]], p["n"][e[:, 0]])); T4 = lambda a: np.stack([a[e[:, 0]], a[e[:, 1]], a[e[:, 0]], a[e[:, 1]]], 1).reshape(len(e) * 4, *a.shape[1:]); f3 = np.concatenate([np.stack([w0, w0 + 2, w0 + 1], 1), np.stack([w0 + 1, w0 + 2, w0 + 3], 1)])
    o = dict(v=np.concatenate([p["v"], inner, edge]), n=np.concatenate([p["n"], -p["n"], np.repeat(fn, 4, 0)]), uv=np.concatenate([p["uv"], p["uv"], T4(p["uv"])]), s=np.concatenate([p["s"], p["s"], T4(p["s"])]), f=np.concatenate([p["f"], f2, f3])); return tidy(o)
for nm in ("armL", "armR"):      # the cuff turns in on itself round the wrist, with no skin painted on it
    p = parts[nm]; keep = p["s"] < .972; g = keep[p["f"]].all(1); p["f"] = p["f"][g]; p = tidy(p); d = np.load(S + nm + ".npz"); s1 = p["s"].max(); lo = np.flatnonzero(p["s"] > s1 - 1e-6); C = d["C"]; c = np.array([np.interp(s1 * (len(C) - 1), np.arange(len(C)), C[:, k]) for k in range(3)]); ax = d["T"][-1]; out = p["v"][lo] - c; out -= (out @ ax)[:, None] * ax; r = np.linalg.norm(out, axis=1, keepdims=True); o = out / r; th_ = np.arctan2(o @ d["E2"][-1], o @ d["E1"][-1]); n0 = len(p["v"]); m = len(lo)
    rings = [(p["v"][lo], o * .3 + ax * .95), (p["v"][lo] - o * 5 + ax * 1.5, -o * .3 + ax * .95), (p["v"][lo] - o * 5 + ax * 1.5, -o), (p["v"][lo] - o * 7 - ax * 26, -o)]
    for v_, n_ in rings: p["v"] = np.concatenate([p["v"], v_]); p["n"] = np.concatenate([p["n"], unit(n_)]); p["uv"] = np.concatenate([p["uv"], p["uv"][lo] + [0, 6. / T]]); p["s"] = np.concatenate([p["s"], np.full(m, s1)])
    q = np.arange(m - 1); F2 = np.concatenate([np.concatenate([np.stack([a + q, a + q + 1, a + m + q], 1), np.stack([a + q + 1, a + m + q + 1, a + m + q], 1)]) for a in (n0, n0 + 2 * m)]); fn = np.cross(p["v"][F2[:, 1]] - p["v"][F2[:, 0]], p["v"][F2[:, 2]] - p["v"][F2[:, 0]]); w_ = (fn * p["n"][F2[:, 0]]).sum(1) < 0; F2[w_] = F2[w_][:, ::-1]; p["f"] = np.concatenate([p["f"], F2]); parts[nm] = p; print(nm, "cuff at", c.round(), "radius %.0f to %.0f" % (r.min(), r.max()))
p = parts["torso"]; d = BM.skirt(p["v"]); p = cut(p, d); p = line(p, 4.0, p["v"][:, 1] < 975); parts["torso"] = p; print("torso cut and lined:", len(p["f"]), "triangles")
np.savez(S + "atlas.npz", world=world, cover=cover); cv2.imwrite(S + "outfit-colour.png", pad(colour, cover)); cv2.imwrite(S + "outfit-rm.png", pad(np.dstack([metal, rough, np.full_like(rough, 255)]), cover))      # blue metal, green rough, as glTF has it
import pickle; pickle.dump(parts, open(S + "parts.pkl", "wb")); print("done %.0f s" % (time.time() - t0))
