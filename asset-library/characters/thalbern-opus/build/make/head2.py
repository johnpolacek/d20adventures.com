# The three measured surfaces, a back and a crown carried on from them, and the ears, fused into one closed skin.
import cv2, numpy as np
import scipy.sparse as sp, scipy.sparse.linalg as sla
from scipy.ndimage import map_coordinates, gaussian_filter, distance_transform_edt
from skimage.measure import marching_cubes
import importlib.util, sys
S = (__import__("os").environ["THALBERN_WORK"] + "/")
from scipy.interpolate import PchipInterpolator
SF, SL, YAW, UF, VF, D = 5.2, 4.65, np.radians(3.0), 511.0, 687.0, 4
c, s = np.cos(YAW), np.sin(YAW)
LV = PchipInterpolator([0, 102, 622, 848, 950, 1186, 1536], [-16, 99, 687, 945, 1065, 1304, 1694])
RV = PchipInterpolator([0, 96, 622, 842, 947, 1164, 1536], [-10, 99, 687, 945, 1065, 1304, 1712])
SIDE = {"left": (600.0, -1, LV, 1), "right": (415.0, 1, RV, -1)}
O = np.load(S + "outline.npz")

def thin(shape, known, kw, mask):
    """The smoothest sheet (least bending) through soft points."""
    h, w = shape; n = h * w
    L = sp.lil_matrix((n, n)); idx = np.arange(n).reshape(h, w)
    D1 = sp.kron(sp.eye(h), sp.diags([1, -2, 1], [0, 1, 2], (w - 2, w)))
    D2 = sp.kron(sp.diags([1, -2, 1], [0, 1, 2], (h - 2, h)), sp.eye(w))
    a = sp.kron(sp.eye(h), sp.diags([-1, 1], [0, 1], (w - 1, w))); b = sp.kron(sp.diags([-1, 1], [0, 1], (h - 1, h)), sp.eye(w))
    D3 = sp.kron(sp.diags([-1, 1], [0, 1], (h - 1, h)), sp.diags([-1, 1], [0, 1], (w - 1, w)))
    W = sp.diags(kw.ravel())
    A = D1.T @ D1 + D2.T @ D2 + 2 * D3.T @ D3 + W + 1e-8 * sp.eye(n)
    return sla.spsolve(A.tocsc(), kw.ravel() * known.ravel()).reshape(h, w)

side = {}
for n, (u0, sg, V, out) in SIDE.items():
    f = np.load(S + n + ".npz"); P, N, M = f["P"], f["N"], f["M"]
    side[n] = dict(P=P, N=N, M=M)
    h, w = M.shape
    # The skull under the ear, carried across from around it.
    ear = {"left": [(598, 690), (600, 640), (608, 600), (630, 565), (672, 548), (722, 568), (757, 625), (755, 700), (727, 765), (690, 815), (650, 860), (612, 872), (572, 862), (556, 830), (560, 790), (580, 755)],
           "right": [(418, 690), (416, 640), (408, 600), (386, 565), (335, 545), (285, 568), (246, 625), (248, 700), (275, 760), (312, 812), (352, 850), (395, 862), (436, 850), (446, 820), (444, 785), (430, 755)]}[n]
    m = np.zeros((h, w), np.uint8); cv2.fillPoly(m, [np.round(np.array(ear) / D).astype(int)], 1); m = m > 0
    X = P[..., 0] * out
    i0, i1, j0, j1 = 120, 232, *( (120, 210) if n == "left" else (42, 132))
    sub = X[i0:i1, j0:j1].copy(); mm = m[i0:i1, j0:j1]; good = ~mm & np.isfinite(sub)
    sub[~good] = 0
    flat = thin(sub.shape, sub, np.where(good, 1.0, 0.0), None)
    skull = X.copy(); skull[i0:i1, j0:j1] = np.where(mm, np.minimum(flat, 74), X[i0:i1, j0:j1])
    side[n].update(ear=m, X=X, skull=skull)
    print(n, "ear stands off the skull by up to %.1f mm" % np.nanmax((X - skull)[m]))

F = np.load(S + "front.npz"); FP, FN, FM = F["P"], F["N"], F["M"]
Zf = FP[..., 2] * c - FP[..., 0] * s

# ---- back and crown, as sheets on a 2 mm grid
def gather(axis_n, sign, lo, hi):
    pts = []
    for q in (side["left"], side["right"]):
        t = q["N"][..., axis_n] * sign
        sel = q["M"] & (t > lo) & (t < hi) & ~cv2.dilate(q["ear"].astype(np.uint8), np.ones((5, 5), np.uint8)).astype(bool) & np.isfinite(q["X"])
        pts.append(q["P"][sel])
    return np.concatenate(pts)
gx = np.arange(-86, 87, 2.0); gy = np.arange(-146, 121, 2.0); gz = np.arange(-96, 131, 2.0)
def sheet(pts, a, b, ga, gb, val, line):
    known, kw = np.zeros((len(ga), len(gb))), np.zeros((len(ga), len(gb)))
    i, j = np.round((pts[:, a] - ga[0]) / 2).astype(int), np.round((pts[:, b] - gb[0]) / 2).astype(int)
    ok = (i >= 0) & (i < len(ga)) & (j >= 0) & (j < len(gb))
    np.add.at(known, (i[ok], j[ok]), pts[ok, val]); np.add.at(kw, (i[ok], j[ok]), 1)
    known = np.where(kw > 0, known / np.maximum(kw, 1), 0); kw = np.minimum(kw, 1) * 0.02
    mid = int(round((0 - gb[0]) / 2))
    for k, z in enumerate(line):
        if np.isfinite(z): known[k, mid] = z; kw[k, mid] = 0.5
    return thin(known.shape, known, kw, None)
back_line = np.interp(VF - gy * SF, np.arange(1536), O["BE"])
back_line[gy < -95] = np.nan
back = sheet(gather(2, -1, 0.25, 0.9), 1, 0, gy, gx, 2, back_line)
# The crown's outline as height over Z, from both profiles.
tops = []
for n, (u0, sg, V, out) in SIDE.items():
    m = cv2.imread(S + f"profile-{n}-shaved-mask.png", 0) > 127
    u = u0 + sg * gz * SL; ok = (u > 1) & (u < 1022)
    first = np.array([m[:, int(np.clip(x, 0, 1023))].argmax() for x in u]).astype(float)
    y = (VF - V(first)) / SF; y[~ok | (y < 30)] = np.nan; tops.append(y)
crown = sheet(gather(1, 1, 0.25, 0.9), 2, 0, gz, gx, 1, np.nanmean(tops, 0))

# ---- one field over the head: above nought inside
H = 0.8
X = np.arange(-94, 94, H, np.float32); Y = np.arange(-138, 121, H, np.float32); Z = np.arange(-90, 131, H, np.float32)
num = np.zeros((len(X), len(Y), len(Z)), np.float32); den = np.zeros_like(num); outside = np.zeros(num.shape, bool)
T = 3.0
samp = lambda img, i, j, o=1, cv=np.nan: map_coordinates(np.where(np.isfinite(img), img, -999), [i, j], order=o, mode="constant", cval=-999)
def view(d, facing, valid, power=3, cut=0.3, weight=1.0):
    """d: how far under this view's surface a cell lies, along the view."""
    global num, den, outside
    f = d * np.maximum(facing, 0.2)
    use = valid & (facing > 0.12) & (np.abs(f) < T)
    w = weight * np.clip(facing, 0, 1) ** power
    num[use] += (f * w)[use]; den[use] += w[use]
    outside |= (valid & (d < -T) & (facing > cut)) | ~valid
YY, ZZ = np.meshgrid(Y, Z, indexing="ij")
for k, x in enumerate(X):
    slab = np.s_[k]
    n_, d_, o_ = np.zeros(YY.shape, np.float32), np.zeros(YY.shape, np.float32), np.zeros(YY.shape, bool)
    def add(d, facing, valid, silhouette, power=3, cut=0.3, weight=1.0):
        f = d * np.maximum(facing, 0.2)
        use = valid & (facing > 0.12) & (np.abs(f) < T)
        w = weight * np.clip(facing, 0, 1) ** power
        n_[use] += (f * w)[use]; d_[use] += w[use]
        o_[valid & (d < -T) & (facing > cut)] = True
        if silhouette is not None: o_[~silhouette] = True
    xc, zc = x * c + ZZ * s, ZZ * c - x * s
    i, j = (VF - YY * SF - 1.5) / D, (UF + xc * SF - 1.5) / D
    hgt = samp(Zf, i, j); fac = samp(FN[..., 2] * c - FN[..., 0] * s, i, j)
    val = (samp(FM.astype(np.float32), i, j) > 0.99) & (hgt > -900)
    add(hgt - zc, fac, val, None, weight=1.6)
    for n, (u0, sg, V, out) in SIDE.items():
        q = side[n]; vv = np.arange(384) * D + 1.5
        i = np.interp(VF - YY * SF, V(vv), np.arange(384)); j = (u0 + sg * ZZ * SL - 1.5) / D
        hgt = samp(q["skull"], i, j); fac = samp(q["N"][..., 0] * out, i, j)
        ear = samp(q["ear"].astype(np.float32), i, j) > 0.02
        fac = np.where(ear, np.maximum(fac, 0.9), fac)
        val = (samp(q["M"].astype(np.float32), i, j) > 0.99) & (hgt > -900)
        sil = samp(q["M"].astype(np.float32), i, j) > 0.5
        add(hgt - x * out, fac, val, sil)
    fb = -samp(back, (YY + 146) / 2, np.full_like(YY, (x + 86) / 2)) + ZZ
    add(fb, np.full_like(fb, 0.75), (ZZ < -20) & (YY > -130) & (abs(x) < 70), None, cut=9, weight=.8 * np.clip((-ZZ - 20) / 30, 0, 1) * np.clip(1.3 - abs(x) / 45, 0, 1))
    ft = samp(crown, (ZZ + 96) / 2, np.full_like(YY, (x + 86) / 2)) - YY
    add(ft, np.full_like(ft, 0.75), (YY > 50) & (abs(x) < 70), None, cut=9, weight=.8 * np.clip((YY - 50) / 30, 0, 1) * np.clip(1.3 - abs(x) / 45, 0, 1))
    num[k], den[k], outside[k] = n_, d_, o_
field = np.where(den > 1e-3, num / np.maximum(den, 1e-3), T).astype(np.float32)
field[outside & (den <= 1e-3)] = -T
field[outside & (field > 0)] = -0.5
del num, den, outside
# Loose crumbs out in the air go, and holes within fill.
from scipy.ndimage import label
lab, n = label(field > 0); big = np.argmax(np.bincount(lab.ravel())[1:]) + 1; field[(field > 0) & (lab != big)] = -1
lab, n = label(field <= 0); air = lab[0, 0, 0]; field[(field <= 0) & (lab != air)] = 1
del lab
field = gaussian_filter(field, 0.8)
np.save(S + "field-skull.npy", field.astype(np.float16))
# ---- the ears: a leaf as thick as an ear, its outer face as measured
for n, (u0, sg, V, out) in SIDE.items():
    q = side[n]; vv = np.arange(384) * D + 1.5
    i = np.interp(VF - YY * SF, V(vv), np.arange(384)); j = (u0 + sg * ZZ * SL - 1.5) / D
    raw = samp(q["X"], i, j); sk = samp(q["skull"], i, j)
    inside = distance_transform_edt(q["ear"]) ; edge = samp(inside.astype(np.float32), i, j)
    on = samp((q["M"] & q["ear"]).astype(np.float32), i, j)
    for k, x in enumerate(X):
        d = raw - x * out                          # under the outer face
        t = 4.2
        leaf = np.minimum(d, t - d)
        leaf = np.where((on > .5) & (raw > sk + .6), leaf, -T)
        a = field[k]; r = 1.2                      # joined with a small fillet
        e = np.clip(0.5 + 0.5 * (leaf - a) / r, 0, 1)
        field[k] = np.where(leaf > -T, a * (1 - e) + leaf * e + r * e * (1 - e), a)
field = gaussian_filter(field, 0.6)
field[:, 0, :] = -T
v, t, nrm, _ = marching_cubes(field, 0.0, spacing=(H, H, H), gradient_direction="ascent")
v += [X[0], Y[0], Z[0]]
print("skin", len(v), "points", len(t), "triangles; box", v.min(0).round(1), v.max(0).round(1))
import trimesh
m = trimesh.Trimesh(v, t, process=False); parts = m.split(only_watertight=False); m = max(parts, key=lambda p: len(p.faces))
print("kept", len(m.vertices), "closed", m.is_watertight, "volume cm3 %.0f" % (abs(m.volume) / 1000))
if m.volume < 0: m.invert()
m.export(S + "head-raw.ply")
