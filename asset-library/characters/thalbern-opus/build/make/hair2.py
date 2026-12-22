# hair2.py : the mass of the hair cut from the haired head, and the locks over it; beard, brows and lashes with them.
import trimesh, scipy.sparse as sp, time
from strands import *
t0 = time.time(); eyes = json.load(open(S + "eyes.json"))
# ---- the picture of one card: a lock of single hairs, solid at the root and parting toward the tip
def lock_sheet(name, cols, hairs, W=1024, H=1024, base=(34, 31, 33), grey=.10, thick=(1.1, 2.4), spread=.42, solid=.0):
    k = 2; im = np.zeros((H * k, W * k, 4), np.float32); cw = W * k / cols
    for q in range(cols):
        for n in range(hairs):
            r = rng.beta(1.6, 1.6); x0 = (r - .5) * 2 * spread; x1 = x0 * rng.uniform(.2, 1.0) + rng.normal(0, .08); top = rng.uniform(0, .30) if rng.random() < .75 else rng.uniform(.3, .6); wav, ph = rng.normal(0, .035), rng.uniform(0, 6.28); t = np.linspace(0, 1, 40); y = 1 - t * (1 - top)
            x = x0 + (x1 - x0) * t ** 1.5 + wav * np.sin(ph + t * 5) * t; px = ((q + .5 + np.clip(x, -.47, .47)) * cw); py = y * H * k; sh = rng.uniform(.62, 1.5); col = np.array(base, float) * sh
            if rng.random() < grey: col = np.array([150, 150, 154.]) * rng.uniform(.6, 1.1)
            wd = rng.uniform(*thick) * k
            for a in range(39): cv2.line(im, (int(px[a] * 8), int(py[a] * 8)), (int(px[a + 1] * 8), int(py[a + 1] * 8)), (*col, 255.), max(1, int(round(wd * (1 - .7 * t[a] ** 2)))), cv2.LINE_AA, 3)
    im = cv2.resize(im, (W, H), interpolation=cv2.INTER_AREA); ends = lambda far, w: np.clip(far / w - .08 + .9 * cv2.GaussianBlur(rng.normal(0, 1, (1, W)).astype(np.float32), (0, 0), 2), 0, 1); row = (np.arange(H)[:, None] + .5) / H; im[..., 3:] *= (ends(row, .34) * ends(1 - row, .20))[..., None]; a = im[..., 3:] / 255; rgb = im[..., :3] / np.maximum(a, .02)
    m = a[..., 0] > .1; from raster import pad; rgb = pad(rgb, m); out = np.concatenate([rgb.clip(0, 255), (a * 255 * 1.15).clip(0, 255)], -1).astype(np.uint8); cv2.imwrite(S + name, out)
lock_sheet("hair-colour.png", 8, 34, base=(120, 114, 118), grey=.05, thick=(1.3, 2.8)); lock_sheet("beard-colour.png", 8, 9, W=512, H=512, base=(120, 114, 118), grey=.07, thick=(1.2, 2.2), spread=.40)
print("sheets %.0f s" % (time.time() - t0))
lum = lambda im: cv2.cvtColor(im, 6).astype(np.float32); rd = cv2.imread
fh, lh, bk = rd(S + "front-haired-warped.png"), rd(S + "left-haired-warped.png"), rd(__import__("os").path.expanduser("~/Desktop/d20-asset-library/thalbern-opus/refs/back.png"))
from depth import heights; bm = trimesh.load(S + "both.ply", process=False); Hf, Hl, Hb = [heights(bm.vertices, bm.faces, q) for q in ("front", "left", "back")]; Hr = heights(bm.vertices, bm.faces, "right"); Zb = np.load(S + "front.npz")["Zf"]; Xb = np.load(S + "left.npz")["P"][..., 0]
def pr_front(i, j):   # up and away from the brow, out to the sides
    x = (j - 520) / 330.; return unit(np.stack([-1 + .9 * np.abs(x) ** 2 + st(i, 330, 620) * 1.4, x * 1.3], -1))
def pr_left(i, j): return unit(np.stack([.25 + st(i, 300, 900) * .9 - .5 * (1 - st(i, 0, 260)) * (j < 420), np.full(len(i), 1.) - st(i, 620, 900) * .8], -1))
def pr_back(i, j): d = np.stack([i - 340., (j - 560.)], -1); return unit(d / 260 + np.stack([.35 + 0 * i, 0 * i], -1))
hm = {k: rd(S + k + "-hair.png", 0).astype(np.float32) / 255 for k in ("front", "left")}
dark = lambda im, lo, hi: 1 - st(cv2.GaussianBlur(lum(im), (0, 0), 6), lo, hi)
yy, xx = np.mgrid[0:1536, 0:1024].astype(np.float32); sil = cv2.erode(rd(S + "head-front-mask.png", 0), np.ones((9, 9), np.uint8)) > 127
Mf = dark(fh, 60, 95) * sil * (yy < 700) * (1 - ((yy > 470) & (xx > 250) & (xx < 800))); Mb = dark(bk, 60, 95) * (cv2.erode(rd(S + "back-mask.png", 0), np.ones((9, 9), np.uint8)) > 127) * (yy < 1090)
ears = np.zeros((1536, 1024), np.float32); cv2.fillPoly(ears, [np.array([(560, 700), (600, 560), (680, 540), (760, 600), (760, 720), (660, 870), (560, 870)])], 1.); cv2.fillPoly(ears, [np.array([(80, 540), (420, 540), (420, 660), (80, 660)])], 1.)
Ml = dark(lh, 60, 100) * (np.isfinite(cv2.resize(Hl, (1024, 1536), interpolation=cv2.INTER_NEAREST))) * (1 - ears) * ((xx > 330) | (yy < 420)) * (yy < 1120) * (1 - ((xx < 545) & (yy > 640)))
VF_ = {"front": View("front", fh, Hf, pr_front), "left": View("left", lh, Hl, pr_left), "right": View("right", lh, Hr, pr_left), "back": View("back", bk, Hb, pr_back)}
def facing(V, ij):
    p, n = V.world(ij[:, 0], ij[:, 1], np.zeros(len(ij))); v = {"top": [0, 1, 0], "front": [-s, 0, c], "back": [0, 0, -1], "left": [1, 0, 0], "right": [-1, 0, 0]}[V.name]; return n @ np.array(v)
up_ = lambda V, ij: V.world(ij[:, 0], ij[:, 1], np.zeros(len(ij)))[1][:, 1]
tp = rd(__import__("os").path.expanduser("~/Desktop/d20-asset-library/thalbern-opus/refs/hair-top.png")); Ht = heights(bm.vertices, bm.faces, "top"); Lt = lum(tp); Mt = (cv2.GaussianBlur((tp.max(-1).astype(int) - tp.min(-1) < 45).astype(np.float32) * (Lt < 105), (0, 0), 5) > .6).astype(np.float32); Mt = cv2.erode(Mt, np.ones((25, 25), np.uint8))
def pr_top(i, j):   # out of the whorl, turning as it goes
    d = np.stack([i - 548., j - 510.], -1); r_ = np.linalg.norm(d, axis=1, keepdims=True) + 1; d = d / r_; return unit(d + np.stack([d[:, 1], -d[:, 0]], -1) * .5 * np.exp(-r_ / 220))
g_ = lambda a, s_: cv2.GaussianBlur(a, (0, 0), s_); rel = np.clip((g_(np.minimum(Lt, 90), 9) - g_(np.minimum(Lt, 90), 60)) * .17, -3.2, 3.6); np.save(S + "top-relief.npy", rel.astype(np.float32)); Ht = Ht + cv2.resize(rel, (256, 384), interpolation=cv2.INTER_AREA); VF_["top"] = View("top", tp, Ht, pr_top)
bell = lambda peak, tip: (lambda t: peak * np.sin(np.pi * min(t * 1.25, 1) * .5) * (1 - t) ** .3 + tip * t)
from scipy.spatial import cKDTree as KD
near = KD(np.array(bm.vertices)); sh = trimesh.load(S + "shell.ply", process=False); edge = np.unique(sh.edges[trimesh.grouping.group_rows(sh.edges_sorted, require_count=1)]); rimp = np.array(sh.vertices)[edge]; rimp = rimp[(rimp[:, 2] > 8) & (rimp[:, 1] > 24)]
def clear(P):   # nothing lies over an ear, on a cheek or down the neck
    X, Y, Z = P[..., 0], P[..., 1], P[..., 2]; ey, ez = Y + 10, Z + 11; e = (np.abs(X) > 45) & (((ey * .97 + ez * .24) / 41) ** 2 + ((ez * .97 - ey * .24) / 28) ** 2 < 1); far = near.query(P)[0] > 6.5; return ~(far | e | (Y < -64) | (Z > -8) & (Y < 18) | (Z > 34) & (Y < 40)).any(1)
def tone(d, top):   # where the picture shows skin or a painted glint, the strand keeps the colour of hair
    l = d["c"] @ np.array([.3, .59, .11]); k = np.minimum(1, top * (1 + .25 * np.tanh((l - top) / 80)) / np.maximum(l, 1)); g = d["c"] * k[:, None]; m_ = g.mean(1, keepdims=True); w_ = np.clip((l - top * .7) / top, 0, .8)[:, None]; d["c"] = g * (1 - w_) + m_ * np.array([1.06, 1, .95]) * w_; return d
parts = []
for name, M in (("back", Mb), ("left", Ml), ("right", Ml), ("front", Mf), ("top", Mt)):
    V = VF_[name]
    for gap, ln, wd, lift, n in ((26, (20, 38), (5, 9), bell(1.0, .8), 8), (30, (24, 46), (4, 8), bell(2.4, 2.2), 9), (40, (14, 30), (1.0, 2.0), bell(3.0, 3.6), 8)):
        ij = scatter(M, gap); ij = ij[facing(V, ij) > .42]; ij = ij[(up_(V, ij) < .66) if name != "top" else (up_(V, ij) > .55)]; short = np.zeros(len(ij)) if name == "top" else st(ij[:, 0], 560, 860) if name != "back" else st(ij[:, 0], 640, 1000); L = rng.uniform(*ln, len(ij)) * (1 - .55 * short)
        parts.append(ribbons(V, ij, L, n, rng.uniform(*wd, len(ij)), (lambda f, q=lift: q(f)), SF, 8, sink=1.5, keep=clear, most=84))
        if name in ("back", "left", "right"): tone(parts[-1], 46. if gap < 40 else 34.)
# the hairline: fine short hairs that start on the skin and sweep back into the mass
V = VF_["front"]; q = rimp[rng.integers(0, len(rimp), 2600)] + rng.normal(0, 1.0, (2600, 3)) * [1.5, 1.6, 0]; ij = np.stack([VF - q[:, 1] * SF, (q[:, 0] * c + q[:, 2] * s) * SF + UF], 1); ij = ij[facing(V, ij) > .35]
V.follow = .1; line = [ribbons(V, ij, rng.uniform(8, 17, len(ij)), 6, rng.uniform(1.0, 2.0, len(ij)), bell(1.0, 1.3), SF, 8, sink=.5, keep=lambda P: near.query(P)[0].max(1) < 6)]; V.follow = 1.
# temples and sideburns: short hairs lying down and back over the painted ones
tm = dark(lh, 62, 92) * (xx > 340) * (xx < 640) * (yy > 400) * (yy < 860) * (1 - ears); pt = lambda i, j: unit(np.stack([np.full(len(i), 1.), .55 - .5 * st(i, 560, 700)], -1))
for V in (View("left", lh, Xb, pt, 4), View("right", lh, Xb, pt, 4)):
    for gap, ln, wd, lf in ((15, (7, 13), (2.2, 3.8), 1.2), (17, (7, 14), (1.6, 3.0), 2.2), (24, (6, 12), (.8, 1.4), 2.9)):
        ij = scatter(tm, gap); parts.append(ribbons(V, ij, rng.uniform(*ln, len(ij)) * (1 - .45 * st(ij[:, 0], 620, 840)), 5, rng.uniform(*wd, len(ij)), (lambda t, q=lf: q * (.35 + .65 * t ** .8)), SF, 8, sink=1.2, keep=lambda P: ~(((np.abs(P[..., 0]) > 45) & ((((P[..., 1] + 10) * .97 + (P[..., 2] + 11) * .24) / 41) ** 2 + (((P[..., 2] + 11) * .97 - (P[..., 1] + 10) * .24) / 28) ** 2 < 1)).any(1))))
hair = tone(join(parts), 76.); l_ = hair["c"] @ np.array([.3, .59, .11]); hair["c"] = hair["c"] * (.80 * (np.maximum(l_, 4) / 44) ** .35)[:, None]; print("hair ribbons", sum(len(p["v"]) for p in parts), "points", len(hair["f"]), "triangles %.0f s" % (time.time() - t0))
# ---- beard: down and out from the skin, thick on the chin
Bf = hm["front"] * (yy > 900) * (yy < 1300); Bl = hm["left"] * (yy > 640) * (yy < 1200) * (xx < 640) * (1 - ears)
pb = lambda i, j: unit(np.stack([np.full(len(i), 1.), (j - 543) / 700.], -1)); pbl = lambda i, j: unit(np.stack([np.full(len(i), 1.), np.full(len(i), .1)], -1)); parts = []
Vf, Vl, Vr = View("front", fh, Zb, pb, 5), View("left", lh, Xb, pbl, 5), View("right", lh, Xb, pbl, 5)
for V, M, lo in ((Vf, Bf, .45), (Vl, Bl, .30), (Vr, Bl, .30)):
    for gap, ln, wd, lf in ((12, (4, 7), (1.8, 3.0), 1.3), (17, (5, 9), (1.2, 2.2), 2.3)):
        ij = scatter(M, gap); fc = facing(V, ij); wp = V.world(ij[:, 0], ij[:, 1], np.zeros(len(ij)))[0]; ij = ij[~((wp[:, 1] < -62) & (wp[:, 2] < 26 - .5 * (wp[:, 1] + 62)) | (wp[:, 1] < -114)) & (fc > lo) & ((V.name == "front") | (V.world(ij[:, 0], ij[:, 1], np.zeros(len(ij)))[1][:, 2] < .62))]; chin = st(ij[:, 0], 1080, 1250) if V.name == "front" else st(ij[:, 0], 960, 1130)
        parts.append(ribbons(V, ij, rng.uniform(*ln, len(ij)) * (.75 + .35 * chin), 4, rng.uniform(*wd, len(ij)), (lambda t, q=lf * (1 if V.name == "front" else .7): q * t ** 1.3), SF, 8, sink=.5))
ln_ = tone(line[0], 40.); ln_["c"] = ln_["c"] * .62; beard = join(parts + [ln_]); print("beard", len(beard["f"]), "triangles")
# ---- brows
Br = hm["front"] * (yy > 575) * (yy < 690) * (((xx > 240) & (xx < 510)) | ((xx > 555) & (xx < 830))); ij = scatter(Br ** 2, 15.); pw = lambda i, j: unit(np.stack([-.35 + .5 * st(np.abs(j - 535), 60, 220), np.sign(j - 535)], -1))
brows = join([ribbons(View("front", fh, Zb, pw, 4), ij, rng.uniform(5, 9, len(ij)), 4, rng.uniform(1.0, 1.9, len(ij)), lambda t: .2 + 1.1 * t ** 1.2, SF, 8, sink=.4)]); print("brows", len(brows["f"]), "triangles")
# ---- lashes: hairs along each lid's edge, up and forward from the upper, down from the lower
parts = []
for k in "RL":
    C = np.load(S + f"lid-{k}.npy"); ex = eyes[k]["cam"]; o = np.argsort(C[:, 0]); mid = np.interp(C[:, 0], [C[:, 0].min(), C[:, 0].max()], [C[C[:, 0].argmin(), 1], C[C[:, 0].argmax(), 1]]); outer = 1 if k == "L" else -1
    for up, cnt in ((True, 150), (False, 80)):
        q = C[(C[:, 1] > mid) == up]; q = q[np.argsort(q[:, 0])]; u = rng.uniform(.06, .94, cnt); a = np.linspace(0, 1, len(q)); base = np.stack([np.interp(u, a, q[:, e]) for e in range(3)], 1); base[:, 2] -= .3; side = (base[:, 0] - ex[0]) / 13; ln = (rng.uniform(5, 8, cnt) if up else rng.uniform(3, 5, cnt)) * (.75 + .35 * np.clip(side * outer, -1, 1)); d0 = unit(np.stack([side * .7 + rng.normal(0, .12, cnt), np.full(cnt, -.15 if up else -.35), np.full(cnt, 1.)], 1)); d1 = unit(np.stack([side * 1.0, np.full(cnt, .85 if up else -.7), np.full(cnt, .55)], 1)); n = 4; pts = [base]
        for e in range(n - 1): f_ = (e + .5) / (n - 1); pts.append(pts[-1] + unit(d0 * (1 - f_) + d1 * f_) * (ln / (n - 1))[:, None])
        P = np.stack(pts, 1); P = np.stack([P[..., 0] * c - P[..., 2] * s, P[..., 1], P[..., 0] * s + P[..., 2] * c], -1); T = unit(np.gradient(P, axis=1)); W = unit(np.cross(T, np.array([0, 0, 1.]))); w = np.array([.14, .12, .08, .02])[None, :, None] * (1.15 if up else .8); m = cnt; v = np.stack([P - W * w, P + W * w], 2).reshape(-1, 3); b = (np.arange(m) * 2 * n)[:, None] + np.arange(n - 1)[None] * 2; f = np.stack([b, b + 1, b + 3, b, b + 3, b + 2], -1).reshape(-1, 3)
        parts.append(dict(v=v, f=f, uv=np.full((len(v), 2), .5), n=np.tile([0, .3, .95], (len(v), 1)), c=np.full((len(v), 3), 14.), t=np.repeat(T[:, :, None], 2, 2).reshape(-1, 3)))
lash = join(parts); print("lashes", len(lash["f"]), "triangles"); cv2.imwrite(S + "lashes-colour.png", np.dstack([np.full((8, 8, 3), (16, 15, 18), np.uint8), np.full((8, 8), 255, np.uint8)]))
for n, d in (("hair", hair), ("beard", beard), ("brows", brows), ("lashes", lash)): np.savez(S + n + ".npz", **d)
cv2.imwrite(S + "brows-colour.png", rd(S + "beard-colour.png", -1)); print("done %.0f s" % (time.time() - t0))
