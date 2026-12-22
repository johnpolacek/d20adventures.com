import cv2, sys, time, json, numpy as np, scipy.sparse as sp, trimesh
from scipy.spatial import cKDTree
from plates import *
from raster import *
T = int(sys.argv[1]) if len(sys.argv) > 1 else 4096; t0 = time.time()
d = np.load(S + "head-low.npz"); v, f, uv, n = d["v"].astype(np.float32), d["f"], d["uv"].astype(np.float32), d["n"].astype(np.float32)
fid, ba = raster(uv.astype(np.float64), T); mask = fid >= 0; print("texels %.2f" % mask.mean(), "%.0f s" % (time.time() - t0))
F = np.load(S + "front.npz"); Zf = np.nan_to_num(F["Zf"], nan=-999).astype(np.float32); eyes = json.load(open(S + "eyes.json"))
img = {k: cv2.imread(S + k + "-colour.png").astype(np.float32) for k in ("front", "left", "right")}; hair = {k: cv2.imread(S + k + "-hair.png", 0).astype(np.float32) / 255 for k in img}
nor = {k: np.load(S + (f"profile-{k}-shaved" if k != "front" else "shaved-front") + "-n.npy").astype(np.float32) for k in img}
for k in ("left", "right"):
    m = cv2.imread(S + k + "-scar.png", 0).astype(np.float32)[..., None] / 255; nor[k] = nor[k] * (1 - m) + cv2.GaussianBlur(nor[k], (0, 0), 14) * m
from depth import heights
Zf = np.nan_to_num(heights(v, f, "front"), nan=-999).astype(np.float32); hei = {"front": Zf}; inside = {}
for k, g in (("front", "head-front-mask.png"), ("left", "profile-left-shaved-mask.png"), ("right", "profile-right-shaved-mask.png")): inside[k] = cv2.distanceTransform((cv2.imread(S + g, 0) > 127).astype(np.uint8), cv2.DIST_L2, 5)   # how far in from the outline
for k in ("left", "right"): q = np.load(S + k + ".npz"); hei[k] = np.nan_to_num(q["P"][..., 0] * SIDE[k][3], nan=-999).astype(np.float32)
rel = {}
for k, im in img.items():   # pores, hairs and creases, told from their darkness
    L = cv2.cvtColor((im / 255).astype(np.float32), cv2.COLOR_BGR2LAB)[..., 0]; h = np.clip(cv2.GaussianBlur(L, (0, 0), .7) - cv2.GaussianBlur(L, (0, 0), 3.5), -8, 8)
    rel[k] = np.stack([cv2.Sobel(h, cv2.CV_32F, 1, 0, scale=1 / 8), cv2.Sobel(h, cv2.CV_32F, 0, 1, scale=1 / 8)], -1)
def pick(a, i, j, o=cv2.INTER_LINEAR):
    n = len(i); r = -(-n // 4096) * 4096; q = lambda x: np.resize(x.astype(np.float32), r).reshape(-1, 4096)
    return cv2.remap(a, q(j), q(i), o, borderMode=cv2.BORDER_REPLICATE).reshape(r, -1)[:n]
rows = np.arange(1536); INV = {k: np.interp(np.linspace(-20, 1720, 8000), SIDE[k][2](rows), rows) for k in ("left", "right")}
st = lambda x, a, b: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))
def look(p, m, normals=True):
    out = {}; fz = m[:, 2] * c - m[:, 0] * s
    i, j, z = front_uv(p); h = pick(Zf, (i - 1.5) / 4, (j - 1.5) / 4)[:, 0]
    w = np.where(np.abs(h - z) < 5, 1.5 * np.clip((fz - .12) / .8, 0, 1) ** 1.2, 0); w = w * st(pick(inside["front"], i, j)[:, 0], 2, 10); e_ = (np.abs(p[:, 0]) > 60) & (p[:, 2] < 22); w = np.where(e_, 0, w); fr = np.where(e_, 0, st(fz, .24, .5)) * (w > 0); acc = {"front": (i, j, w)}
    for k, (u0, sg, V, o) in SIDE.items():
        i = np.interp(VF - p[:, 1] * SF, np.linspace(-20, 1720, 8000), INV[k]); j = u0 + sg * p[:, 2] * SL; h = pick(hei[k], (i - 1.5) / 4, (j - 1.5) / 4)[:, 0]
        acc[k] = (i, j, np.where((np.abs(h - p[:, 0] * o) < 5) & (j > 2) & (j < 1021), np.clip(m[:, 0] * o, 0, 1) ** 3, 0) * (1 - fr) * st(pick(inside[k], i, j)[:, 0], 4, 16))
    C = np.zeros((len(p), 3), np.float32); W = np.zeros(len(p), np.float32); N = np.zeros((len(p), 3), np.float32); HA = np.zeros(len(p), np.float32)
    for k, (i, j, w) in acc.items():
        w = w.astype(np.float32); g = w > 1e-4
        if not g.any(): continue
        i, j, w = i[g], j[g], w[g]; C[g] += pick(img[k], i, j, cv2.INTER_CUBIC) * w[:, None]; W[g] += w; hh = pick(hair[k], i, j)[:, 0]; HA[g] += hh * w
        if normals:
            q = unit(pick(nor[k], i, j)); r = pick(rel[k], i, j); a = (.007 + .070 * hh)[:, None]   # darker is deeper
            q = q + np.concatenate([-r[:, :1] * a * 6, r[:, 1:] * a * 6, np.zeros_like(r[:, :1])], 1) ; q = unit(q)
            if k == "front": q = np.stack([q[:, 0] * c - q[:, 2] * s, q[:, 1], q[:, 0] * s + q[:, 2] * c], -1)
            else: sg, o = SIDE[k][1], SIDE[k][3]; q = np.stack([q[:, 2] * o, q[:, 1], q[:, 0] * sg], -1)
            N[g] += q * w[:, None]
    return C, W, N, HA
# what no plate sees takes its colour from its neighbours on the skin
C, W, _, HA = look(v, n, False); e = np.unique(np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1), axis=0)
A = sp.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (len(v), len(v))).tocsr(); A = A + A.T; A = (sp.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A).astype(np.float32)
known = W > .06; base = np.where(known[:, None], C / np.maximum(W, 1e-4)[:, None], 0); hv = np.where(known, HA / np.maximum(W, 1e-4), 0); vis = known.astype(np.float32)
scalp = (v[:, 1] > 66) | ((v[:, 2] < -36) & (v[:, 1] > -58)); dark = np.array([27, 25, 28], np.float32)
base[scalp & ~known] = dark; hv[scalp & ~known] = 1; vis[scalp & ~known] = 1; fix = vis.copy()
cur = base * vis[:, None]
for _ in range(400):
    nxt = A @ cur; nv = A @ vis; g = fix < .5; cur[g] = nxt[g]; vis[g] = nv[g]; hv[g] = (A @ hv)[g]
base = cur / np.maximum(vis, 1e-3)[:, None]
base[scalp] = base[scalp] * .55 + dark * .45
np.save(S + "head-hv.npy", hv)
hi = trimesh.load(S + "head-cut.ply", process=False); tree = cKDTree(hi.vertices); hn = np.array(hi.vertex_normals, np.float32); _, at = tree.query(v, k=4); vn = unit(hn[at].mean(1)); print("vertex pass %.0f s" % (time.time() - t0))
fr = frame(v, f, uv); col = np.zeros((T, T, 3), np.uint8); nmap = np.zeros((T, T, 3), np.uint8); rgh = np.zeros((T, T), np.uint8); hm = np.zeros((T, T), np.uint8)
no = [np.array([-6.9, -45, 100.]), np.array([15.0, -45, 99.])]; B = 256
for y in range(0, T, B):
    yy, xx = np.nonzero(mask[y:y + B]); yy += y
    if not len(yy): continue
    t = fid[yy, xx]; b1, b2 = ba[yy, xx, 0], ba[yy, xx, 1]; b0 = 1 - b1 - b2; mix = lambda a: a[f[t, 0]] * b0[:, None] + a[f[t, 1]] * b1[:, None] + a[f[t, 2]] * b2[:, None]
    p, m = mix(v), unit(mix(n)); hvn = unit(mix(vn)); C, W, N, HA = look(p, m); w = st(W, .02, .14)[:, None]
    q = C / np.maximum(W, 1e-4)[:, None] * w + mix(base) * (1 - w); ha = HA / np.maximum(W, 1e-4) * w[:, 0] + mix(hv[:, None])[:, 0] * (1 - w[:, 0])
    tn = unit(N); agree = st((tn * hvn).sum(1), .45, .75)[:, None] * w; tn = unit(tn * agree + hvn * (1 - agree))
    x = to_tangent(tn, m, fr, t); col[yy, xx] = q.clip(0, 255); nmap[yy, xx] = ((x * .5 + .5) * 255 + .5)[:, ::-1].clip(0, 255); hm[yy, xx] = (ha * 255).clip(0, 255)
    lum = cv2.cvtColor((q / 255).clip(0, 1).astype(np.float32)[None], cv2.COLOR_BGR2LAB)[0]
    oil = st(-((p - [3, -10, 112]) ** 2 * [.004, .0008, .002]).sum(1), -1, -.1) + .7 * st(-((p - [2, 45, 95]) ** 2 * [.0008, .003, .002]).sum(1), -1, -.1); lip = st(-((p - [2, -73, 106]) ** 2 * [.0022, .012, .006]).sum(1), -1, -.3) * (1 - ha)
    r = .60 - .10 * np.clip(oil, 0, 1) - .10 * lip + .10 * ha - .012 * (lum[:, 1] - 14).clip(0, 12); rgh[yy, xx] = (r.clip(.3, .85) * 255)
print("baked %.0f s" % (time.time() - t0)); mk = mask
col, nmap, rgh = pad(col, mk), pad(nmap, mk), pad(rgh, mk); cv2.imwrite(S + "head-colour.png", col); cv2.imwrite(S + "head-normal.png", nmap); cv2.imwrite(S + "head-rough.png", rgh); cv2.imwrite(S + "head-hairmask.png", hm); print("done %.0f s" % (time.time() - t0))
cv2.imwrite(S + "s1.png", np.hstack([cv2.resize(col, (1000, 1000), interpolation=cv2.INTER_AREA), cv2.resize(nmap, (1000, 1000), interpolation=cv2.INTER_AREA)]))
