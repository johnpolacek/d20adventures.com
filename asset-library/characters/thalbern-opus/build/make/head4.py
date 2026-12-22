# Smooths the bare skull, makes the face finer, and lifts the plates' wrinkles, lids and scars into the surface.
import numpy as np, trimesh, scipy.sparse as sp, scipy.sparse.linalg as sla, time
from scipy.spatial import cKDTree
from plates import *

t0 = time.time()
st = lambda x, a, b: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))


def lap(m):
    e, n = m.edges_unique, len(m.vertices)
    A = sp.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)).tocsr()
    A = A + A.T
    return sp.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A


def split(v, f, pick):
    """Halves every edge of the picked triangles, and closes up against their neighbours."""
    e = np.sort(np.stack([f, np.roll(f, -1, 1)], -1).reshape(-1, 2), 1)
    u, inv = np.unique(e, axis=0, return_inverse=True)
    inv = inv.reshape(-1, 3)
    cut = np.zeros(len(u), bool)
    cut[inv[pick].ravel()] = True
    new = np.full(len(u), -1)
    new[cut] = len(v) + np.arange(cut.sum())
    v = np.concatenate([v, v[u[cut]].mean(1)])
    k = new[inv]
    n = (k >= 0).sum(1)
    out = [f[n == 0]]
    a, q = f[n == 3], k[n == 3]
    out += [np.stack([a[:, 0], q[:, 0], q[:, 2]], 1), np.stack([q[:, 0], a[:, 1], q[:, 1]], 1), np.stack([q[:, 2], q[:, 1], a[:, 2]], 1), q]
    for r in range(3):
        a, q = np.roll(f, -r, 1), np.roll(k, -r, 1)
        g = (n == 1) & (q[:, 0] >= 0)
        out += [np.stack([a[g, 0], q[g, 0], a[g, 2]], 1), np.stack([q[g, 0], a[g, 1], a[g, 2]], 1)]
        g = (n == 2) & (q[:, 2] < 0)
        out += [np.stack([q[g, 0], a[g, 1], q[g, 1]], 1), np.stack([a[g, 0], q[g, 0], q[g, 1]], 1), np.stack([a[g, 0], q[g, 1], a[g, 2]], 1)]
    return v, np.concatenate(out)


m = trimesh.load(S + "head-raw.ply", process=False)
v = np.array(m.vertices)
near_ear = (np.abs(v[:, 0]) > 62) & (v[:, 1] < 32) & (v[:, 1] > -45) & (v[:, 2] > -45) & (v[:, 2] < 14)
bald = np.maximum(st(v[:, 1], 62, 82), st(-v[:, 2], 5, 30)) * (~near_ear)
L = lap(m)
bs = bald[:, None].copy()
for _ in range(6):
    bs = L @ bs
for _ in range(220):
    v = v + .6 * bs * (L @ v - v)
for _ in range(14):  # the grid's ripples, without shrinking
    for k in (.5, -.53):
        v = v + k * (1 - bs) * (L @ v - v)
# Burrs where the ear and the jaw meet what is behind them.
for _ in range(40):
    d = np.linalg.norm(L @ v - v, axis=1)
    k = np.clip((d - .10) / .15, 0, 1) * (v[:, 2] < 62)
    for _ in range(3):
        k = np.maximum(k, L @ k * 1.2)
    v = v + (np.clip(k, 0, 1) * .6)[:, None] * (L @ v - v)
f = np.array(m.faces)
cen = v[f].mean(1)
pick = (cen[:, 2] > 20) & (cen[:, 1] > -92) & (cen[:, 1] < 62) & (np.abs(cen[:, 0]) < 72)
v, f = split(v, f, pick)
m = trimesh.Trimesh(v, f, process=False)
L = lap(m)
soft = st(v[:, 2], 12, 24)[:, None]
for _ in range(8):
    for k in (.5, -.53):
        v = v + k * soft * (L @ v - v)
# The ring round each ear, where it was laid on the skull.
EAR = {"left": [(598, 690), (600, 640), (608, 600), (630, 565), (672, 548), (722, 568), (757, 625), (755, 700), (727, 765), (690, 815), (650, 860), (612, 872), (572, 862), (556, 830), (560, 790), (580, 755)],
       "right": [(418, 690), (416, 640), (408, 600), (386, 565), (335, 545), (285, 568), (246, 625), (248, 700), (275, 760), (312, 812), (352, 850), (395, 862), (436, 850), (446, 820), (444, 785), (430, 755)]}
ring = np.zeros(len(v))
for k, (u0, sg, V, o) in SIDE.items():
    i, j, x = side_uv(v, k)
    P = np.array(EAR[k], float)
    P = np.concatenate([np.linspace(P[a], P[(a + 1) % len(P)], 30, endpoint=False) for a in range(len(P))])
    d, _ = cKDTree(P).query(np.stack([j, i], 1))
    ring = np.maximum(ring, np.where(x > 40, 1 - st(d / SL, 1.0, 3.2), 0))
    # and the corner of the jaw, where the neck was carried in behind it
    q = np.linalg.norm(v - [o * 56, -93, 27], axis=1)
    ring = np.maximum(ring, np.where(x > 20, 1 - st(q, 9, 18), 0))
for _ in range(60):
    v = v + (.6 * ring)[:, None] * (L @ v - v)
m = trimesh.Trimesh(v, f, process=False)
print("finer:", len(m.vertices), "closed", m.is_watertight, "%.0f s" % (time.time() - t0))
v = np.array(m.vertices)
e = m.edges_unique
a, b = e[:, 0], e[:, 1]
for rnd in range(2):
    n = np.array(trimesh.Trimesh(v, m.faces, process=False).vertex_normals)
    vs = views(v, n)
    w = sum(q for _, q in vs)
    T = unit(sum(p * q[:, None] for p, q in vs) + n * .02)
    # A plate's normal far off the surface's own is a hidden edge, not a wrinkle.
    ok = np.sum(T * n, 1) > .55
    T[~ok] = n[~ok]
    T = unit(.4 * T + .6 * (L @ T))
    w = np.clip(w, 0, 1) * ok * (1 - ring) * (1 - np.clip(st(v[:, 1], 70, 85) + st(-v[:, 2], 10, 30), 0, 1))
    ne = unit(T[a] + T[b])
    W = np.sqrt(np.minimum(w[a], w[b]) + 1e-3) / (np.linalg.norm(v[a] - v[b], axis=1) + .05)
    k = np.arange(len(e))
    A = sp.csr_matrix((np.concatenate([W * np.sum(ne * n[a], 1), -W * np.sum(ne * n[b], 1)]), (np.concatenate([k, k]), np.concatenate([a, b]))), (len(e), len(v)))
    rhs = -W * np.sum(ne * (v[a] - v[b]), 1)
    G = (A.T @ A + sp.diags(.012 + .4 * (w < .02))).tocsr()
    d, info = sla.cg(G, A.T @ rhs, rtol=1e-4, maxiter=300, M=sp.diags(1 / G.diagonal()))
    d = np.clip(d, -2.5, 2.5)
    print("round", rnd, "moved by median %.2f, 99%% %.2f mm" % (np.median(abs(d)), np.percentile(abs(d), 99)), info, "%.0f s" % (time.time() - t0))
    v = v + n * d[:, None]
for _ in range(25):
    d = np.linalg.norm(L @ v - v, axis=1)
    k = np.clip((d - .07) / .08, 0, 1)
    for _ in range(2):
        k = np.maximum(k, L @ k * 1.2)
    v = v + (np.clip(k, 0, 1) * .6)[:, None] * (L @ v - v)
trimesh.Trimesh(v, m.faces, process=False).export(S + "head-fine.ply")
print(len(v), "points %.0f s" % (time.time() - t0))
