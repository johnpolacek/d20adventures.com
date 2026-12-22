# The eyeballs: a ball with a cornea raised on it, and a texture with the iris, veins and the lids' shadow.
import json, os, cv2, numpy as np
from scipy.spatial import cKDTree
from plates import *
E = json.load(open(S + "eyes.json")); ir = cv2.imread(os.path.expanduser("~/Desktop/d20-asset-library/thalbern-opus/refs/iris.png")).astype(np.float32); T = 1024
g = cv2.cvtColor(ir.astype(np.uint8), 6); h, w = g.shape; print("iris plate", g.shape, "row brightness", g[h // 2, ::80].tolist())
RI = 5.75; rng = np.random.default_rng(3); st = lambda x, a, b: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))
IR = float(os.environ.get("IRPX", .35 * w)); vs, fs, us, ns, tex, base = [], [], [], [], [], 0
for n, k in enumerate("RL"):
    ex = E[k]; R = ex["R"]; cx, cy, cz = ex["cam"]; rings, seg = 40, 64
    lid = np.load(S + f"lid-{k}.npy"); half = R * .985
    r = np.concatenate([[0], np.linspace(.6, RI, 14), np.linspace(RI + .35, half, 22)]); a = np.arange(seg) / seg * 2 * np.pi
    X = np.concatenate([[0], np.outer(r[1:], np.cos(a)).ravel()]); Y = np.concatenate([[0], np.outer(r[1:], np.sin(a)).ravel()]); rr = np.hypot(X, Y)
    Z = np.sqrt(np.maximum(R * R - rr * rr, 0)) + .85 * (1 - st(rr, 1.5, RI + .5)) ** .8
    q = np.stack([X + cx, Y + cy, Z + cz], 1); P = np.stack([q[:, 0] * c - q[:, 2] * s, q[:, 1], q[:, 0] * s + q[:, 2] * c], 1)
    F = [[0, 1 + i, 1 + (i + 1) % seg] for i in range(seg)]
    for m in range(len(r) - 2):
        for i in range(seg): p0, p1 = 1 + m * seg + i, 1 + m * seg + (i + 1) % seg; F += [[p0, p0 + seg, p1 + seg], [p0, p1 + seg, p1]]
    F = np.array(F); uv = np.stack([(X / R * .49 + .5 + n) / 2, Y / R * .49 + .5], 1)
    fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); N = np.zeros_like(P)
    for j in range(3): np.add.at(N, F[:, j], fn)
    vs.append(P); fs.append(F + base); us.append(uv); ns.append(unit(N)); base += len(P)
    # texture
    yy, xx = np.mgrid[0:T, 0:T]; x = ((xx + .5) / T - .5) / .49 * R; y = -((yy + .5) / T - .5) / .49 * R; d = np.hypot(x, y)
    m1 = (x / RI * IR + w / 2).astype(np.float32); m2 = (-y / RI * IR + h / 2).astype(np.float32); I = cv2.remap(ir, m1, m2, cv2.INTER_AREA if False else cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    scl = np.array([176, 190, 206], np.float32) * np.ones((T, T, 3), np.float32)          # warm, never white
    red = st(d, 7, 13)[..., None]; scl = scl * (1 - red * np.array([.22, .20, .04]))
    vein = np.zeros((T, T), np.float32)
    for _ in range(70):
        an = rng.uniform(0, 2 * np.pi); rad = 13.; pts = []
        while rad > rng.uniform(6.6, 9): pts.append((rad * np.cos(an), rad * np.sin(an))); rad -= .35; an += rng.normal(0, .045)
        pp = np.array([((q0 / R * .49 + .5) * T, (.5 - q1 / R * .49) * T) for q0, q1 in pts]); cv2.polylines(vein, [np.round(pp * 8).astype(int)], False, float(rng.uniform(.15, .5)), 1, cv2.LINE_AA, 3)
    vein = cv2.GaussianBlur(vein, (0, 0), .9)[..., None]; scl = scl * (1 - vein * np.array([.55, .5, .12]))
    e = (1 - st(d, RI - .45, RI + .30))[..., None]; limb = np.exp(-((d - RI) / .55) ** 2)[..., None]
    out = scl * (1 - e) + I * 1.0 * e; out = out * (1 - .45 * limb)
    L = lid[:, :2] - [cx, cy]; mask = np.zeros((T, T), np.uint8); cv2.fillPoly(mask, [np.round(np.stack([(L[:, 0] / R * .49 + .5) * T, (.5 - L[:, 1] / R * .49) * T], 1)).astype(int)], 1)
    dist = cv2.distanceTransform(mask, cv2.DIST_L2, 5) / T / .49 * R; top = np.interp(x[0], *(lambda u: (u[:, 0], u[:, 1]))(L[np.argsort(L[:, 0])][L[np.argsort(L[:, 0])][:, 1] > np.interp(np.sort(L[:, 0]), [L[:, 0].min(), L[:, 0].max()], [L[L[:, 0].argmin(), 1], L[L[:, 0].argmax(), 1]])]))
    shade = 1 - .62 * np.exp(-np.maximum(top[None] - y, 0) / 1.5) - .22 * np.exp(-dist / .8); out = out * np.clip(shade, .2, 1)[..., None]
    tex.append(out.clip(0, 255).astype(np.uint8))
np.savez(S + "eyes.npz", v=np.concatenate(vs), f=np.concatenate(fs), uv=np.concatenate(us), n=np.concatenate(ns)); cv2.imwrite(S + "eyes-colour.png", np.hstack(tex)); print("eyes", base, "points")

im = cv2.imread(S + "eyes-colour.png").astype(np.float32) / 255; q = cv2.cvtColor(im, cv2.COLOR_BGR2LAB); k = np.clip((q[..., 1] - 6) / 10, 0, 1) * np.clip((62 - q[..., 0]) / 20, 0, 1); q[..., 1] *= 1 - .45 * k; q[..., 2] *= 1 - .12 * k; cv2.imwrite(S + "eyes-colour.png", (cv2.cvtColor(q, cv2.COLOR_LAB2BGR) * 255).clip(0, 255).astype(np.uint8))   # brown, not red
