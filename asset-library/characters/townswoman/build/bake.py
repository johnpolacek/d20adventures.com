# The pictures laid on each level: colour, fine shape and sheen. py bake.py
from shape import *
import trimesh
from scipy.spatial import cKDTree
sys.path.insert(0, HERE + "../../thalbern-opus/build/make"); from raster import raster, frame, to_tangent, pad
t0 = time.time(); K = cams(); M = trimesh.load(W + "solid.ply", process=False); SV, SN, SF = np.array(M.vertices), np.array(M.vertex_normals), np.array(M.faces); part = np.load(W + "label.npz")["part"]; HD = C["head"]
# a close-up takes the whole picture's own light and tone, and keeps its fineness
for v in list(C["heads"]):
    c = K.get(v + "-head")
    if c is None: continue
    b = K[v]; back = cv2.warpAffine(c.img, c.A, (b.w, b.h), flags=cv2.INTER_AREA | cv2.WARP_INVERSE_MAP).astype(np.float32); ok = (cv2.warpAffine(cv2.erode(c.mask.astype(np.uint8), np.ones((25, 25))), c.A, (b.w, b.h), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP) > 0) & b.mask; w = ok.astype(np.float32)[..., None]; bl = lambda a: cv2.GaussianBlur(a, (0, 0), 9).reshape(b.h, b.w, -1); gain = np.clip((bl(b.img.astype(np.float32) * w) + 1) / (bl(back * w) + 1), .6, 1.6); gain = np.where(bl(w) > .02, gain, 1).astype(np.float32); g = cv2.warpAffine(gain, c.A, (c.w, c.h), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE); c.img = (c.img * g).clip(0, 255).astype(np.uint8); print(c.name, "tone against the whole picture", np.median(gain[ok], 0).round(2))
    if v == "left": K["right-head"].img = c.img
def pick(a, u, v, o=cv2.INTER_LINEAR):
    n = len(u); w = 4096; q = (-n) % w; u, v = (np.pad(k, (0, q)).reshape(-1, w).astype(np.float32) for k in (u, v)); r = np.concatenate([cv2.remap(a, u[k:k + 4000], v[k:k + 4000], o, borderMode=cv2.BORDER_REPLICATE).reshape(-1, *a.shape[2:]) for k in range(0, len(u), 4000)]); return r[:n]
arm = np.isin(part, (2, 3))
for n, c in K.items():      # what each picture could see, how far inside the outline, and the slopes turned to the world
    side = c.view in ("left", "right"); fc = SF[~arm[SF].any(1)] if side else SF; u, v, h = c.uv(SV); s_ = min(1., 700. / c.h * 2); Z, _ = zbuf(np.stack([u * s_, v * s_, h], 1), fc, SN, int(c.h * s_), int(c.w * s_)); c.depth, c.ds = cv2.dilate(Z, np.ones((3, 3))), s_; m = c.mask.copy()
    if n in ("left", "right"): e = C["armEnd"]; q = np.zeros(m.shape, np.uint8); cv2.ellipse(q, (e[0], e[1]), (e[2] + 4, e[3] + 4), 0, 0, 360, 1, -1); m &= q == 0
    if "head" in n: m[-12:] = m[:, :12] = m[:, -12:] = False
    if "head" in n and n != "front-head":      # the ground showing between knot and neck is not hair
        q = cv2.cvtColor(cv2.GaussianBlur(c.img, (0, 0), 1.5).astype(np.float32) / 255, cv2.COLOR_BGR2LAB); g_ = np.linalg.norm((q - np.median(q[:40, :200].reshape(-1, 3), 0)) * [1, 1.6, 1.6], axis=-1) < 12; g_ = cv2.morphologyEx(g_.astype(np.uint8), cv2.MORPH_OPEN, np.ones((5, 5), np.uint8)) > 0; g_[:, :0 if n == "back-head" else int(c.w * .55)] = False; m &= ~g_
    c.inn = cv2.distanceTransform(m.astype(np.uint8), cv2.DIST_L2, 5).astype(np.float32) * c.scale()
    if c.n is not None:
        L = cv2.cvtColor(c.img.astype(np.float32) / 255, cv2.COLOR_BGR2LAB)[..., 0]; px = c.scale(); bl = lambda a, s: cv2.GaussianBlur(a, (0, 0), max(s / px, .5)); hgt = np.clip(bl(L, .6) - bl(L, 5), -9, 9) * (.022 if "head" in n else .05); q = c.n.copy(); q[..., 0] -= cv2.Sobel(hgt, cv2.CV_32F, 1, 0, scale=1 / 8) / px; q[..., 1] += cv2.Sobel(hgt, cv2.CV_32F, 0, 1, scale=1 / 8) / px; q = q - np.stack([bl(c.n[..., k], 5.) for k in range(3)], -1); x, y, z = q[..., 0], q[..., 1], q[..., 2]; c.wn = np.stack({"front": (x, y, z), "back": (-x, y, -z), "left": (z, y, -x), "right": (-z, y, -x)}[c.view], -1).astype(np.float32)
print("pictures ready %.0f s" % (time.time() - t0), flush=True)
q = np.arange(0, len(SV), 60); wide = cKDTree(SV[q]); WN = SN[q]; _, i = wide.query(SV[q], k=90, distance_upper_bound=60., workers=4); WN = unit((np.concatenate([WN, np.zeros((1, 3))])[i]).sum(1))      # which way the cloth faces with its folds left out
CO = HD.get("collar")
def cloth(P, pt):
    """Round the sides and back of the neck: 1 skin, 2 linen, 3 bodice, 0 where the pictures are left to say. Also how far to the nearest edge."""
    out, d = np.zeros(len(P), int), np.full(len(P), 99.)
    if CO is None: return out, d
    x, z = P[:, 0], P[:, 2] - CO["z"]; a = np.degrees(np.arctan2(np.abs(x), z)); rho = np.hypot(x, z); g = (a > CO["from"]) & np.isin(pt, (0, 1, 2, 3)) & (P[:, 1] < Yr(250)) & (P[:, 1] > Yr(CO["foot"])); e = np.array(CO["edge"], float); lo, hi = np.interp(a, e[:, 0], e[:, 1]), np.interp(a, e[:, 0], e[:, 2]); low = (a > 110) & (P[:, 1] < Yr(CO["nape"])); out[g] = np.select([low, rho < lo, rho < hi], [3, 1, 2], 3)[g]; g &= ~low; d[g] = (rho - hi)[g]; return out, d
if CO:      # what each picture shows there, judged by colour and kept clear of the edges
    for n, c in K.items(): q = cv2.cvtColor(cv2.GaussianBlur(c.img, (0, 0), max(.5 / c.scale(), .6)).astype(np.float32) / 255, cv2.COLOR_BGR2LAB); q = np.stack([np.linalg.norm((q - np.array(k)) * [.6, 1.4, 1], axis=-1) for k in CO["colours"]], -1).argmin(-1) + 1; q = cv2.medianBlur(q.astype(np.uint8), 2 * int(round(2.2 / c.scale())) + 1); e = max(1, int(round(.9 / c.scale()))); c.cloth = sum(k * cv2.erode((q == k).astype(np.uint8), np.ones((2 * e + 1,) * 2, np.uint8)) for k in (1, 2, 3)).astype(np.float32)
def look(P, N, pt, what):
    """Every picture's word on each point, weighed by how squarely it saw it."""
    acc, wt = np.zeros((len(P), 3), np.float32), np.zeros(len(P), np.float32); near_ = st(P[:, 1], Yr(HD["bottom"] + 4), Yr(HD["bottom"] - 14)); b = pt == 0; Nw = N.copy(); Nw[b] = unit(N[b] * .15 + WN[wide.query(P[b], workers=4)[1]]); hd = pt == 1; e0, e1 = HD.get("front", [[.28, .48], [.56, .76]]); k = st(FLOOR - P[:, 1] / MM, HD["brow"] + 8, HD["brow"] + 34); lo, hi = e0[0] + (e1[0] - e0[0]) * k, e0[1] + (e1[1] - e0[1]) * k; ahead = np.where(hd, 1 - st((N[:, 2] - lo) / (hi - lo), 0, 1) * st(P[:, 2], -40, 0), 1.); shl = st(P[:, 1], Yr(HD["bottom"] - 20), Yr(HD["bottom"] - 42)); BN = HD.get("bun"); inb = np.zeros(len(P), bool)
    if BN: bc, br = np.array([BN["x"], Yr(np.interp(BN["at"][1], C["views"]["left"]["rows"], C["views"]["front"]["rows"])), (C["views"]["left"]["cx"] - BN["at"][0]) * MM]), np.array(BN["r"], float); qb = (P - bc) / br; inb = hd & (np.linalg.norm(qb, axis=1) < 1.09) & (P[:, 2] < bc[2] + 12)
    cl, _ = cloth(P, pt)
    for n, c in K.items():
        a_ = getattr(c, what, None)
        if a_ is None: continue
        big = "head" in n; side = c.view in ("left", "right"); share = near_ * (shl if side else 1.) if big else (1 - near_ if n + "-head" in K else np.ones(len(P))); f = Nw @ DIR[c.view]; g = (share > 0) & (f > .05) & ~(side & np.isin(pt, (2, 3))); g = np.flatnonzero(g)
        if not len(g): continue
        u, v, h = c.uv(P[g]); u, v = np.array(u), np.array(v)
        if BN and n == "back-head" and inb.any(): s = inb[g]; e = BN["back"]; u0, v0 = u.copy(), v.copy(); u[s], v[s] = e[0] - qb[g][s, 0] * e[2] * .82, e[1] - qb[g][s, 1] * e[3] * .82      # the knot as the back view draws it
        else: u0, v0 = u, v
        vis = pick(c.depth, u0 * c.ds, v0 * c.ds) - h < (5 if big else 9); inn = pick(c.inn, u, v); w = (np.clip(f[g] - .05, 0, 1) ** (3.5 if side else 3)) * (.8 if side else 1.) * st(inn, 1.6 if not big else 2.5, 6.) * vis * share[g] * (ahead[g] if side else 1.) + 1e-6 * vis * (inn > 1.5); w = w * ((cl[g] == 0) | (pick(c.cloth, u, v, cv2.INTER_NEAREST) == cl[g])) if CO else w; get = lambda u: pick(a_.astype(np.float32) if what != "img" else a_, u, v, cv2.INTER_CUBIC if what == "img" else cv2.INTER_LINEAR).astype(np.float32); val = get(u)
        if n == "front-head" and HD.get("mirror"): s = st(N[g][:, 0], .1, .3)[:, None].astype(np.float32); val = val * (1 - s) + get(HD["eyes"][0][0] + HD["eyes"][1][0] - u) * ([1, 1, 1] if what == "img" else [-1, 1, 1]) * s      # her right side stands for both
        acc[g] += (val * w[:, None]).astype(np.float32); wt[g] += w.astype(np.float32)
    return acc / np.maximum(wt, 1e-9)[:, None], wt
tree = cKDTree(SV); SIZE = [int(q) for q in os.environ.get("SIZE", "4096,2048,512").split(",")]
for lod, T in enumerate(SIZE):
    d = np.load(W + f"low{lod}.npz"); v, n, f, uv, fp = d["v"].astype(np.float32), d["n"].astype(np.float32), d["f"], d["uv"].astype(np.float32), d["part"]
    def lay(T):
        fid, ba = raster(uv.astype(np.float64), T); m = fid >= 0; t = fid[m]; b1, b2 = ba[m][:, :1], ba[m][:, 1:]; mix = lambda a: a[f[t, 0]] * (1 - b1 - b2) + a[f[t, 1]] * b1 + a[f[t, 2]] * b2; return m, t, mix(v), unit(mix(n)).astype(np.float32)
    m, t, P, N = lay(T); cl, edge = cloth(P, fp[t]); far = (fp[t] * 9000. + cl * 2500.)[:, None]; c, w = look(P, N, fp[t], "img"); ok = w > 2e-3; src = np.flatnonzero(ok)[:: max(1, ok.sum() // 400000)]; bad = np.flatnonzero(~ok)
    if len(bad): dd, i = cKDTree(P[src] + far[src]).query(P[bad] + far[bad], k=6, workers=4); q = 1 / (dd + 1); fill = (c[src[i]] * q[..., None]).sum(1) / q.sum(1)[:, None]; k = st(w[bad], 0, 2e-3)[:, None]; low = np.clip(-N[bad, 1] - .5, 0, .5)[:, None]; c[bad] = (c[bad] * k + fill * (1 - k)) * (1 - low * .9)
    # the light painted into each picture taken off the cloth: every direction round her has the same middle tone
    th = np.arctan2(N[:, 0], N[:, 2]); lab = cv2.cvtColor((c[None] / 255).clip(0, 1).astype(np.float32), cv2.COLOR_BGR2LAB)[0]; red = st(lab[:, 1], *C.get("cloth", [11, 17])) * (np.abs(N[:, 1]) < .8) * (P[:, 1] < Yr(HD["bottom"])); 
    for g in ((2,), (3,), (0,)):
        s = np.flatnonzero(np.isin(fp[t], g) & (red > 0)); k = (((th[s] / np.pi + 1) * 24).astype(int)) % 48; all_ = np.median(lab[s], 0); mid = np.array([np.median(lab[s[k == j]], 0) if (k == j).sum() > 60 else all_ for j in range(48)]); a = (th[s] / np.pi + 1) * 24 - .5; j = np.floor(a).astype(int); e = (a - j)[:, None]; off = all_ - (mid[j % 48] * (1 - e) + mid[(j + 1) % 48] * e); lab[s] += (off * red[s][:, None] * .85).astype(np.float32)
    c = cv2.cvtColor(lab[None].astype(np.float32), cv2.COLOR_LAB2BGR)[0] * 255
    c *= (1 - .28 * np.exp(-(edge / 1.6) ** 2))[:, None]      # the bodice lies over the linen
    col = np.zeros((T, T, 3), np.uint8); col[m] = c.clip(0, 255); lab = cv2.cvtColor((c[None] / 255).clip(0, 1).astype(np.float32), cv2.COLOR_BGR2LAB)[0]; y = P[:, 1]; rows = FLOOR - y / MM
    skin = (rows < HD["bottom"] + 20) & (lab[:, 0] > 38) & (lab[:, 1] > 7) & (lab[:, 2] > 8) & (lab[:, 1] < 30) & ((lab[:, 0] > 52) | (rows > 150)); hair = (rows < 236) & ~skin; leather = ((rows > C["body"]["waist"] - 22) & (rows < C["body"]["waist"] + 200) & (lab[:, 1] < 17) & (lab[:, 1] > 4) & (lab[:, 0] < 48)) | (rows > C["leg"]["shaft"] - 34); r = np.select([skin, hair, leather], [.56, .84, .62], .90); c2 = K.get("front-head")
    if c2 is not None and "eyes" in HD: u, vv, _ = c2.uv(P); e = np.min([np.hypot((u - a) / 44, (vv - b) / 20) for a, b in HD["eyes"]], 0); r = np.where((e < 1) & (N[:, 2] > .2), .22 + .34 * st(e, .75, 1), r)
    ro = np.full((T, T), 220, np.uint8); ro[m] = (r * 255).astype(np.uint8); ro = cv2.resize(pad(ro, m), (T // 4, T // 4), interpolation=cv2.INTER_AREA); cv2.imwrite(W + f"col{lod}.png", pad(col, m)); cv2.imwrite(W + f"rm{lod}.png", np.dstack([np.zeros_like(ro), ro, np.full_like(ro, 255)])); print(f"level {lod}: colour, unseen {1 - ok.mean():.2f}, {time.time() - t0:.0f} s", flush=True)
    m, t, P, N = lay(T // 2); dn, w = look(P, N, fp[t], "wn"); dn *= st(w, 0, .02)[:, None]; dd, i = tree.query(P, k=3, workers=4); q = 1 / (dd + .3); hi = unit((SN[i] * q[..., None]).sum(1)); hi = np.where(((hi * N).sum(1) > .2)[:, None], hi, N); G = unit(hi + dn * 1.1).astype(np.float32); fr = frame(v, f, uv); x = np.concatenate([to_tangent(G[k:k + 400000], N[k:k + 400000], fr, t[k:k + 400000]) for k in range(0, len(G), 400000)]); nm = np.full((T // 2, T // 2, 3), (255, 128, 128), np.uint8); nm[m] = ((x * .5 + .5) * 255 + .5)[:, ::-1].clip(0, 255); cv2.imwrite(W + f"nrm{lod}.png", pad(nm, m)); print(f"level {lod}: shape, {time.time() - t0:.0f} s", flush=True)
