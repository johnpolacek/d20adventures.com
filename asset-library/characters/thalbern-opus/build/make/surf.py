# Surfaces from slopes, sheets through points, and many surfaces fused into one closed skin.
import cv2, warnings, numpy as np, scipy.sparse as sp, scipy.sparse.linalg as sla, scipy.fft as fft, trimesh
from scipy.ndimage import map_coordinates, gaussian_filter
from skimage.measure import marching_cubes
warnings.filterwarnings("ignore")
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


def poisson(clouds, solid=(), H=.8, lo=(-100., -150., -100.), size=(200, 290, 240), blur=.55):
    """clouds: (points, normals, area, weight) of views that may see the same skin; solid: (points, normals, area) of those that do not share."""
    lo = np.array(lo); nn = np.array([fft.next_fast_len(int(k / H), True) for k in size])
    def splat(P, val):
        g = np.zeros(nn.prod(), np.float32); f = (P - lo) / H; i = np.floor(f).astype(int); f = f - i
        for a in (0, 1):
            for b in (0, 1):
                for e in (0, 1):
                    ww = np.abs(1 - a - f[:, 0]) * np.abs(1 - b - f[:, 1]) * np.abs(1 - e - f[:, 2])
                    g += np.bincount(np.ravel_multi_index((i[:, 0] + a, i[:, 1] + b, i[:, 2] + e), nn), ww * val, minlength=nn.prod()).astype(np.float32)
        return g.reshape(nn)
    def trim(cl):
        q = cl[0]; g = np.isfinite(q).all(1) & (q > lo + 6).all(1) & (q < lo + (nn - 8) * H).all(1); return tuple(np.asarray(x, np.float64)[g] for x in cl)
    views, solid = [trim(c) for c in clouds], [trim(c) for c in solid]
    W = [np.zeros(len(v[0])) for v in views]
    for v in views:
        d, g = gaussian_filter(splat(v[0], v[2]), 2.0), gaussian_filter(splat(v[0], v[2] * v[3]), 2.0)
        for k, u in enumerate(views):
            co = ((u[0] - lo) / H).T; dd = map_coordinates(d, co, order=1); W[k] += np.where(dd > .02, map_coordinates(g, co, order=1) / np.maximum(dd, 1e-6), 0)
    P = np.concatenate([v[0] for v in views] + [q[0] for q in solid]); Q = np.concatenate([v[1] for v in views] + [q[1] for q in solid])
    A = np.concatenate([v[2] * v[3] / np.maximum(k, v[3]) for v, k in zip(views, W)] + [q[2] for q in solid])
    K = [2 * np.pi * fft.fftfreq(k, H).astype(np.float32) for k in nn[:2]] + [2 * np.pi * fft.rfftfreq(nn[2], H).astype(np.float32)]
    K = np.meshgrid(*K, indexing="ij", sparse=True); k2 = K[0] ** 2 + K[1] ** 2 + K[2] ** 2; k2[0, 0, 0] = 1; acc = 0
    for a in range(3): acc = acc + 1j * K[a] * fft.rfftn(splat(P, Q[:, a] * A) / H ** 3, workers=4)
    chi = fft.irfftn((acc / k2 * np.exp(-k2 * (blur * H) ** 2 / 2)).astype(np.complex64), nn, workers=4).astype(np.float32)
    iso = np.average(map_coordinates(chi, ((P - lo) / H).T, order=1), weights=A)
    v, t, _, _ = marching_cubes(chi, iso, spacing=(H, H, H)); v += lo
    m = trimesh.Trimesh(v, t, process=False); m = max(m.split(only_watertight=False), key=lambda k: len(k.faces))
    if m.volume < 0: m.invert()
    return m
