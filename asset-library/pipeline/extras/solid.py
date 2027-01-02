# The person as one closed skin: lofts for body, arms, legs, feet, head and any lump such as a beard, melted together.
# py solid.py   writes <work>/solid.ply and <work>/parts.pkl
from shape import *
import pickle, trimesh, warnings
from skimage.measure import marching_cubes
from scipy.interpolate import LinearNDInterpolator

warnings.filterwarnings("ignore", "Mean of empty slice")
t0 = time.time()
K = cams()
f, l, b = K["front"], K["left"], K.get("back")
S = 1.6
A = C["arm"]
HD = C["head"]
BD = C["body"]
LUMPS = C.get("lumps", [])


def poly(p, h, w):
    m = np.zeros((h, w), np.uint8)
    cv2.fillPoly(m, [np.round(np.array(p, float) * 16).astype(np.int32)], 1, shift=4)
    return m > 0


# The right arm's share of the front picture. arm.cut gives it outright, for a sleeve that starts under a mantle.
g = A["gap"]
armR = A.get("cut") or [A["top"], A["armpit"], *g, [0, g[-1][1]], [0, A["top"][1]]]
armL = [[2 * CX - x, y] for x, y in armR]
pR, pL = poly(armR, f.h, f.w), poly(armL, f.h, f.w)
yy, xx = np.mgrid[0 : f.h, 0 : f.w]


def ends(m, v, lo=0, hi=9999):
    """First and last column of a mask on each row v, holding on where it has none."""
    r = np.round(v).astype(int).clip(0, len(m) - 1)
    q = m[r]
    ok = q.any(1)
    a, z = q.argmax(1) - 0.5, m.shape[1] - q[:, ::-1].argmax(1) - 0.5
    i = np.arange(len(v))
    return np.interp(i, i[ok], a[ok]), np.interp(i, i[ok], z[ok])


toside = lambda v: np.interp(v, F, l.rows) + np.minimum(v - F[0], 0) + np.maximum(v - F[-1], 0)
zed = lambda u: (l.cx - u) * MM
ex = lambda u: (u - CX) * MM


def held(v, a, first, last):
    i = (v >= first) & (v <= last)
    o = np.argsort(v[i])
    return np.interp(v, v[i][o], a[i][o])


def traced(v, z, line):
    """An edge of the side outline replaced by hand where something else hides it: [[row, column], ...] of the side picture."""
    if not line:
        return z
    line = np.array(line, float)
    r = toside(v)
    return np.where((r >= line[0, 0]) & (r <= line[-1, 0]), zed(np.interp(r, line[:, 0], line[:, 1])), z)


# What a lump covers in the front and the side picture, so its slopes are not pressed into the body behind it.
bare = {"front": np.ones((f.h, f.w), bool), "left": np.ones((l.h, l.w), bool)}
for q in LUMPS:
    p = np.array(q["at"], float)
    edge = lambda x0, x1, r: np.r_[np.c_[x0 - 5, r], np.c_[x1 + 5, r][::-1]]
    if not q.get("behind"):  # long hair and the back of a mantle are not what the front picture shows there
        bare["front"] &= ~poly(edge(CX + p[:, 1] - p[:, 2], CX + p[:, 1] + p[:, 2], p[:, 0]), f.h, f.w)
    bare["left"] &= ~poly(edge(p[:, 3], p[:, 4], toside(p[:, 0])), l.h, l.w)

P = {}
# body: skirt, bodice, shoulders and the foot of the neck
Y = np.arange(Yr(BD["hem"]), Yr(BD["top"]), S)
v = FLOOR - Y / MM
m = f.mask & ~pR & ~pL
x0, x1 = ends(m, v)
z1, z0 = ends(l.mask, toside(v))
x0, x1, z0, z1 = ex(x0), ex(x1), zed(z0), zed(z1)
z1, z0 = traced(v, z1, BD.get("ahead")), traced(v, z0, BD.get("behind"))
if "half" in BD:  # and so are the shoulders under loose hair
    a = np.array(BD["half"], float)
    w = np.interp(v, a[:, 0], a[:, 1]) * MM
    x0, x1 = np.where(v <= a[-1, 0], -w, x0), np.where(v <= a[-1, 0], w, x1)
ragged = BD.get("ragged", [38, 14])  # how far above the hem its outline can be trusted, in front and from the side
x0, x1 = (held(v, a, 0, BD["hem"] - ragged[0]) for a in (x0, x1))
z0, z1 = (held(v, a, 0, BD["hem"] - ragged[1]) for a in (z0, z1))
if "bow" in BD:
    a, e = BD["bow"]
    i = (v > a) & (v < e)
    o = np.argsort(v[~i])
    z0 = np.interp(v, v[~i][o], z0[~i][o])
x0, x1, z0, z1 = (g1(a, 3, mode="nearest") for a in (x0, x1, z0, z1))
hx, hz = (x1 - x0) / 2, (z1 - z0) / 2
bun = HD.get("bun")
P["body"] = Loft(
    "body",
    [0, Y[0], 0],
    [0, 1, 0],
    [0, 0, -1],
    S,
    -(z0 + z1) / 2,
    -(x0 + x1) / 2,
    hz,
    hz,
    hx,
    hx,
    np.interp(v, *np.array(BD.get("square", [[260, 2.0], [330, 2.4], [BD["waist"], 2.35], [700, 2.2], [1186, 2.15]]), float).T),
)
# head and neck, sliced level; the bun is left for a ball of its own, and a knot on the crown for a lump
T0 = HD.get("top", F[0])
Y = np.arange(Yr(HD["bottom"]), Yr(T0) + 0.1, 1.2)
v = FLOOR - Y / MM
x0, x1 = ends(f.mask, v)
h_ = np.minimum(CX - x0, x1 - CX) * MM
neck = HD["neck"]
if "half" in HD:  # loose hair hides the jaw and the neck from ahead, so how wide they are is said by hand: [[row, columns], ...]
    a = np.array(HD["half"], float)
    h_ = np.where(v >= a[0, 0], np.interp(v, a[:, 0], a[:, 1]) * MM, h_)
h_ = held(v, h_, 0, neck)
z1, z0 = ends(l.mask, toside(v))
z0, z1 = traced(v, zed(z0), HD.get("behind")), traced(v, zed(z1), HD.get("ahead"))
z0 = held(v, z0, 0, neck)
throat = HD.get("throat", neck)
z1 = held(v, z1, 0, throat)
prof = z1.copy()
if bun:
    a, e = HD["bunRows"]
    i = (v > a) & (v < e)
    o = np.argsort(v[~i])
    z0 = np.interp(v, v[~i][o], z0[~i][o])
za = zed(HD["axis"])
a, e = HD["nose"]
i = (v > a) & (v < e)
o = np.argsort(v[~i])
face = np.interp(v, v[~i][o], z1[~i][o])
up = v < HD["chin"] - 6
soft = lambda q, s_: np.where(up, g1(q, s_, mode="nearest"), g1(q, 2, mode="nearest"))
h_, z0, face = soft(h_, 5), soft(z0, 5), soft(face, 3)
q = np.clip((v - T0 + 0.5) / 16, 0, 1)
j = int(np.argmin(np.abs(v - T0 - 16)))
top = lambda a, m: np.where(q < 1, m + (a[j] - m) * np.sqrt(q), a)
h_, z0, face = top(h_, 0), top(z0, za), top(face, za)
cap = 2
Y = np.r_[Y, Y[-1] + 1.2 * np.arange(1, cap)]
v = FLOOR - Y / MM
h_, z0, face, prof = (np.r_[q, np.full(cap - 1, q[-1])] for q in (h_, z0, face, prof))
tip = np.sqrt(np.clip(1 - (np.clip(np.arange(len(v)) - (len(v) - 1 - cap), 0, cap) / (cap + 0.15)) ** 2, 0.02, 1))
P["head"] = Loft(
    "head",
    [0, Y[0], 0],
    [0, 1, 0],
    [0, 0, -1],
    1.2,
    np.full(len(v), -za),
    0,
    np.maximum(za - z0, 4),
    np.maximum(face - za, 4),
    h_,
    h_,
    np.interp(v, *np.array(HD.get("square", [[T0, 2.0], [T0 + 55, 2.2], [HD["chin"] - 52, 2.25], [HD["chin"] + 4, 2.1]]), float).T),
    1.2,
)
# arms. over what length from the shoulder each edge is hidden, by a mantle or by the body
NO_OUT, NO_IN = A.get("hidden", [14, 118])
for s, n, pm in ((1, "armL", pL), (-1, "armR", pR)):
    a, w = np.array(A["shoulder"], float), np.array(A["wrist"], float)
    T = np.array([s * (CX - w[0] - CX + a[0]), -(w[1] - a[1]), 0]) * MM
    L = np.linalg.norm(T) + 3
    T = unit(T)
    o = np.array([s * (CX - a[0]) * MM, Yr(a[1]), A["z"]])
    out = np.array([-T[1] * s, T[0] * s, 0])
    t = np.arange(-A["over"], L, S)
    e = []
    for sg in (1, -1):
        q = np.arange(0, A.get("widest", 110), 0.6)
        W3 = o + t[:, None, None] * T + q[None, :, None] * out * sg
        r = []
        for c in [f] + ([b] if b is not None else []):
            u, vv, _ = c.uv(W3)
            k = (c.mask & (pm if c is f else pm[:, ::-1]))[np.round(vv).astype(int).clip(0, c.h - 1), np.round(u).astype(int).clip(0, c.w - 1)]
            r.append(np.where(k[:, :6].any(1), q[len(q) - 1 - k[:, ::-1].argmax(1)], np.nan))
        r = np.nanmean(np.array(r), 0)
        r[t < (NO_IN if sg < 0 else NO_OUT)] = np.nan
        i = np.isfinite(r)
        e.append(g1(np.interp(t, t[i], r[i]), 3, mode="nearest"))
    eo, ei = e
    if isinstance(A["root"], list):  # a shoulder plate: how far in from the arm's own line it reaches, [[millimetres along it, millimetres in], ...]
        ei = np.where(t < A["root"][-1][0], np.interp(t, *np.array(A["root"], float).T), ei)
    else:
        ei = np.where(t < NO_IN, ei + (A["root"] - ei) * (1 - st(t, 0, NO_IN)), ei)
    if NO_OUT > 14:
        eo = np.where(t < NO_OUT, eo + (A["root"] - eo) * (1 - st(t, 0, NO_OUT)), eo)
    d = (eo + ei) / 2
    if "deep" in A:  # no picture sees how deep a sleeve is: [[millimetres from its end, how much deeper than it is wide], ...]
        d = d * np.interp(L - t, *np.array(A["deep"], float).T)
    if "meet" in A:  # a bare forearm: over this many millimetres it narrows to the shared hand's own wrist, which is flat
        k = st(t, L - 3 - A["meet"], L - 9)
        eo, ei, d = (q * (1 - k) + (w_ * A["hand"] + 1) * k for q, w_ in ((eo, 20), (ei, 20), (d, 32)))
    top = A.get("dome", 58)
    dome = np.sqrt(np.clip(1 - (np.clip(top - (t - t[0]), 0, top) / top) ** 2, 0.01, 1))
    P[n] = Loft(n, o + T * t[0], T, -out, S, 0, 0, ei * dome, eo * dome, d * dome * 0.98, d * dome * 0.98, np.interp(t, *np.array(A.get("square", [[0, 2.05]]), float).T))
# legs, then the feet they stand on
G = C["leg"]
beside = pR | pL  # hands that hang lower than a short hem are not the leg's, nor is a strap that hangs between them
for p in G["clear"] if isinstance(G.get("clear"), list) else []:
    beside |= poly(p, f.h, f.w)
fz1, fz0 = ends(l.mask, toside(np.arange(G["top"], F[-1] + 1.0)))
for s, n in ((1, "legL"), (-1, "legR")):
    Y = np.arange(62, Yr(G["top"]), S)
    v = FLOOR - Y / MM
    k = ~beside if G.get("clear") else True
    if min(v.max(), G["shaft"]) < BD["hem"] + 13:  # a hem down to the shoes: no picture shows the leg, which stands straight over the ankle
        (a_, _, b_), o_ = G["ankle"], np.ones(len(v))
        x0, x1, z0, z1 = (s * a_ - 42) * o_, (s * a_ + 42) * o_, (b_ - 46) * o_, (b_ + 46) * o_
    else:
        x0, x1 = ends(f.mask & k & ((xx > CX) if s > 0 else (xx < CX)) & (yy > BD["hem"] + 8), v)
        z1, z0 = ends(l.mask & (np.mgrid[0 : l.h, 0 : l.w][0] > toside(BD["hem"] + 6.0)), toside(v))
        x0, x1, z0, z1 = ex(x0), ex(x1), zed(z0), traced(v, zed(z1), G.get("ahead"))  # a sash that hangs before the thigh is not the thigh
        x0, x1, z0, z1 = (g1(held(v, a, G.get("from", BD["hem"] + 12), G["shaft"]), 2, mode="nearest") for a in (x0, x1, z0, z1))
    P[n] = Loft(n, [0, Y[0], 0], [0, 1, 0], [0, 0, -1], S, -(z0 + z1) / 2, -(x0 + x1) / 2, (z1 - z0) / 2, (z1 - z0) / 2, (x1 - x0) / 2, (x1 - x0) / 2, 2.1)
    q = C["foot"]
    hl, to = np.array(q["heel"], float), np.array(q["toe"], float)
    ZH, ZT = zed(q["side"][0]), zed(q["side"][1])
    a, z = np.array([s * (CX - hl[0]) * MM, 0, ZH]), np.array([s * (CX - to[0]) * MM, 0, ZT])
    T = unit(z - a)
    L = np.linalg.norm(z - a)
    t = np.arange(0, L, S)
    Zt = a[2] + t * T[2]
    col = np.round(l.cx - Zt / MM).astype(int)
    low = l.mask & (np.mgrid[0 : l.h, 0 : l.w][0] > q.get("under", l.rows[-1] - 110))  # `under`: the row in the side picture where a low hem ends, or the hem is taken for the shoe
    top = np.array([(l.rows[-1] - low[:, c].argmax() + 0.5) * MM if low[:, c].any() else np.nan for c in col])
    i = np.isfinite(top)
    top = g1(np.minimum(np.interp(t, t[i], top[i]), q["high"]), 2, mode="nearest")
    wd = np.interp(t / L, [0, 0.04, 0.14, 0.3, 0.5, 0.7, 0.84, 0.94, 1], np.array([0.55, 0.74, 0.82, 0.82, 0.92, 1, 0.95, 0.74, 0.42]) * q["wide"] / 2)
    P[n.replace("leg", "foot")] = Loft(n.replace("leg", "foot"), a, T, [0, 1, 0], S, top / 2, 0, top / 2, top / 2, wd, wd, 2.6)
# lumps: a beard, a braid. Each row is [row, middle off the centre line, half width, front column, back column], the columns in the side picture
for q in LUMPS:
    a = np.array(q["at"], float)[::-1]
    Y = np.arange(Yr(a[0, 0]), Yr(a[-1, 0]), 1.2)
    v = FLOOR - Y / MM
    mid, half, z1, z0 = (np.interp(v, a[::-1, 0], a[::-1, i]) for i in (1, 2, 3, 4))
    mid, half, z1, z0 = (g1(e, q.get("smooth", 2), mode="nearest") for e in (mid * MM, half * MM, zed(z1), zed(z0)))
    t = np.arange(len(v)) * 1.2
    dome = np.sqrt(np.clip(1 - (np.clip(9 - np.minimum(t, t[-1] - t), 0, 9) / 9.5) ** 2, 0.03, 1))
    P[q["name"]] = Loft(q["name"], [0, Y[0], 0], [0, 1, 0], [0, 0, -1], 1.2, -(z0 + z1) / 2, -mid, *[(z1 - z0) / 2 * dome] * 2, *[half * dome] * 2, 2.1, 1.2)
print("lofts", {n: (q.ns, q.nt) for n, q in P.items()}, "%.0f s" % (time.time() - t0), flush=True)


def both(q, pts, top, foot):
    """Points seen in the front and the side close-up alike fix where the skin lies between the two outlines."""
    from scipy.interpolate import RBFInterpolator

    a, s_ = K["front-head"], K["left-head"]
    e = HD["eyes"]
    at, val = [], []
    line = lambda c, k: [c.uv(np.array([[0, Yr(140), 0.0]]) + k * d)[0][0] for d in (0, 1)]
    (z_, zz), (_, xx_) = line(s_, np.array([0, 0, 1.0])), line(a, np.array([1.0, 0, 0]))
    mid = (e[0][0] + e[1][0]) / 2
    sx = xx_ - _
    for r, fu, su in pts:
        X, Z, i = (mid - fu) / sx, (su - z_) / (zz - z_), np.array([(Yr(r) - q.A[1]) / q.step])
        o = q.at(i)[0]
        for s in (-1, 1):
            dx, dz = s * X + o[1], Z + o[0]
            th = np.arctan2(-dx, -dz)
            at.append([Yr(r), 70 * ((th % (2 * np.pi)) - np.pi)])
            val.append(np.hypot(dx, dz) - q.look(i, np.array([th % (2 * np.pi)]))[0])
    print(q.name, "points seen twice, skin moved by", np.round(val[::2], 1))
    w = 70 * np.pi / 2
    ed = [[Yr(r), p] for r in np.arange(top, foot + 1, 6) for p in (-w, 0, w)] + [[Yr(r), p] for r in (top, foot) for p in np.linspace(-w, w, 9)]
    f_ = RBFInterpolator(np.array(at + ed), np.array(val + [0.0] * len(ed)), kernel="thin_plate_spline", smoothing=20.0)
    rows = np.flatnonzero((np.arange(q.ns) * q.step + q.A[1] > Yr(foot)) & (np.arange(q.ns) * q.step + q.A[1] < Yr(top)))
    cols = np.flatnonzero(np.abs(q.th - np.pi) < np.pi / 2)
    g = np.stack(np.meshgrid(q.A[1] + rows * q.step, 70 * (q.th[cols] - np.pi), indexing="ij"), -1)
    q.r[np.ix_(rows, cols)] += f_(g.reshape(-1, 2)).reshape(g.shape[:2]).clip(-HD.get("give", 24), 6)


# folds and features
hd = lambda v: K.get(v + "-head", K[v]) if v in K else None
ap = np.ones_like(l.mask)
a = C["armEnd"]
cv2.ellipse(e_ := np.zeros(l.mask.shape, np.uint8), (a[0], a[1]), (a[2], a[3]), 0, 0, 360, 1, -1)
ap = e_ == 0
P["body"].fit(
    [(f, m & bare["front"], 1.0), (l, l.mask & ap & bare["left"], 0.7), (K["right"], K["right"].mask & ap & bare["left"], 0.7)]
    + ([(b, b.mask & ~pR & ~pL, 1.0)] if b is not None and b.n is not None else []),
    70,
)
q = P["body"]
if NEW:
    q.hold((2, 4, 5))
R0 = q.base(np.arange(q.ns)[:, None] * 1.0, q.th[None])
q.r = R0 + (q.r - R0) * st((q.ns - 1 - np.arange(q.ns)) * S, 0, 55)[:, None]  # quiet where it meets the neck
for n, pm in (("armL", pL), ("armR", pR)):
    P[n].fit([(f, f.mask & pm, 1.0)] + ([(b, b.mask & pm[:, ::-1], 1.0)] if b is not None and b.n is not None else []), 40, 9)
for q in LUMPS:
    if q.get("behind"):
        p = np.array(q["at"], float)
        r = np.interp(p[:, 0], F, b.rows)
        P[q["name"]].fit([(b, b.mask & poly(np.r_[np.c_[b.cx - p[:, 1] - p[:, 2], r], np.c_[b.cx - p[:, 1] + p[:, 2], r][::-1]], b.h, b.w), 1.0)], 25, q.get("relief", 5))
        continue
    P[q["name"]].fit(
        [(f, f.mask & ~bare["front"], 1.0), (l, l.mask & ~bare["left"], 0.8), (K["right"], K["right"].mask & ~bare["left"], 0.8)], 25, q.get("relief", 5)
    )


def beardless(c):
    """What of a close-up of the head no lump covers."""
    m = bare.get("left" if c.view == "right" else c.view)
    if m is None or not LUMPS or c.A is None:
        return m if m is not None and c.A is None else True
    return cv2.warpAffine(m.astype(np.uint8), c.A, (c.w, c.h), flags=cv2.INTER_NEAREST, borderMode=cv2.BORDER_REPLICATE) > 0


q = P["head"]
q.fit(
    [
        (hd(v), hd(v).mask & beardless(hd(v)), w)
        for v, w in (("front", 1.4), ("left", 0.7), ("right", 0.7), ("back", 0.8))
        if hd(v) is not None and hd(v).n is not None
    ],
    *((30, 5) if REAL else (HD.get("length", 95), 22)),  # over a real head only the locks of the hair are read from the slopes
    0.38,
)
if NEW:
    q.hold((2, 4, 5))
if HD.get("mirror"):
    lt = np.flatnonzero(np.sin(q.th) < -1e-9)
    k = st(-np.sin(q.th[lt]), 0, 0.12)[None]
    q.r[:, lt] = q.r[:, lt] * (1 - k) + q.r[:, (-lt) % q.nt] * k  # her right side stands for both


class Skin:
    """The surface of the real head as many small places, each knowing which way is out."""

    def __init__(s, V, f):
        N = np.array(trimesh.Trimesh(V, f, process=False).vertex_normals)
        a, b = np.mgrid[0:5, 0:5] / 4.0
        k = (a + b) <= 1.001
        a, b = a[k][None, :, None], b[k][None, :, None]
        mix = lambda q: (q[f[:, 0]][:, None] * (1 - a - b) + q[f[:, 1]][:, None] * a + q[f[:, 2]][:, None] * b).reshape(-1, 3)
        s.p, s.n = mix(V), unit(mix(N))
        s.t = cKDTree(s.p)

    def near(s, P, most=30.0):
        d, i = s.t.query(P, distance_upper_bound=most, workers=4)
        ok = np.isfinite(d)
        i = np.where(ok, i, 0)
        return ok, i, np.where(ok, d * np.where(((P - s.p[i]) * s.n[i]).sum(-1) >= 0, 1, -1), 60.0)


HOOD = REAL and "hood" in HD
if REAL:  # the loft is left to be hair: over the skull where there is hair, and just under the skin where there is none
    from scipy.spatial import cKDTree

    hq = np.load(W + "head.npz")
    HV, lab_ = hq["v"], hq["lab"]
    bag = hq["seam"][hq["seam"][:, 0].argsort()]
    bag = np.stack([np.interp(np.linspace(0, 1, 160), np.linspace(0, 1, len(bag)), bag[:, c]) for c in range(3)], 1)
    SKIN, BALL, BAG = Skin(HV, hq["f"]), Skin(HV, hq["eyes"]), cKDTree(g1(bag, 6, axis=0, mode="nearest") - [0, 0, 2.6])  # and what fills the mouth behind closed lips
    Yg, Tg = np.arange(q.ns), q.th
    p_ = np.concatenate([Skin(HV, hq["f"][~(lab_[hq["f"]] == 2).any(1)]).p, BALL.p])
    i_, t_, r_ = q.locate(p_)
    g_ = (i_ > 0) & (i_ < q.ns - 1)
    bone, some = np.zeros((q.ns, q.nt)), np.zeros((q.ns, q.nt))
    np.maximum.at(bone, (np.round(i_[g_]).astype(int), np.round(t_[g_] / (2 * np.pi) * q.nt).astype(int) % q.nt), r_[g_])
    some = (bone > 0) * 1.0
    bone = pull(bone * some, some)
    bone = cv2.GaussianBlur(np.concatenate([bone[:, -9:], bone, bone[:, :9]], 1), (0, 0), 1.2)[:, 9:-9]
    rows_ = FLOOR - (q.A[1] + Yg * q.step) / MM
    out_ = np.cos(Tg)[:, None] * q.E1 + np.sin(Tg)[:, None] * q.E2
    keep = q.r
    q.r = bone + 2.0
    G = q.points()
    q.r = keep
    lab3 = lambda c, mm: cv2.cvtColor(cv2.GaussianBlur(c.img, (0, 0), mm / c.scale()).astype(np.float32) / 255, cv2.COLOR_BGR2LAB)
    at_ = lambda a, u, v: cv2.remap(a, np.asarray(u, np.float32), np.asarray(v, np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    front_ = lab3(hd("front"), 1.0)
    bare_ = hq["cheek"]
    if "tone" in HD:  # a full beard hides most of the face: the rows between which its skin is read
        bare_ = bare_[(bare_[:, 1] < Yr(HD["tone"][0])) & (bare_[:, 1] > Yr(HD["tone"][1]))]
    tone = [at_(front_, *[k.reshape(-1, 1) for k in hd("front").uv(q_)[:2]]).reshape(-1, 3) for q_ in (bare_, hq["scalp"])]
    if "tone" in HD:
        tone[0] = tone[0][tone[0][:, 0] > np.median(tone[0][:, 0])]
    tone = [np.median(k, 0) for k in tone]
    if "tones" in HD:  # a bald crown over grey hair at the sides: what is read there is half of each, so bare skin and hair are said, each [L, a, b]
        tone = [np.array(k, float) for k in HD["tones"]]
    gap = tone[1] - tone[0]
    print("skin", tone[0].round(), "hair", tone[1].round())
    num, den = np.zeros(q.r.shape), np.full(q.r.shape, 1e-6)
    for v_ in ("front", "left", "right", "back"):
        c = hd(v_)
        if c is None:
            continue
        w_ = np.clip((out_ @ c.dir)[None] - 0.1, 0, 1) ** 2
        u, v, _ = c.uv(G)
        a = at_(lab3(c, 1.0), u, v)
        num += w_ * st(((a - tone[0]) @ gap) / (gap @ gap), 0.35, 0.65)
        den += w_
    hair = num / den if np.linalg.norm(gap) > 12 else np.zeros(q.r.shape)
    hair = cv2.medianBlur((hair * 255).astype(np.uint8), 5) / 255.0
    LONG = HD.get("long")
    if "short" in HD or LONG:  # a pale lock this wide is hair too, in millimetres
        k_ = int((LONG["pale"] if LONG else HD["short"]) / 1.2) | 1
        hair = np.concatenate([hair[:, -k_:], hair, hair[:, :k_]], 1)
        hair = cv2.morphologyEx(hair, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_, k_)), borderType=cv2.BORDER_REPLICATE)[:, k_:-k_]
    ahead_ = np.abs((Tg - np.pi + np.pi) % (2 * np.pi) - np.pi)  # half a turn is straight ahead
    if LONG:  # and past this turn from straight ahead there is nothing else
        hair = np.maximum(hair, st(ahead_, LONG["from"], LONG["from"] + 0.25)[None])
    if "cover" in HD:  # a hat or a kerchief no darker than the skin: all above a line that runs from this row in front to that one behind
        cover = np.array(HD["cover"], float)  # or a cap whose edge is said as [[degrees from straight ahead, row], ...]
        edge_ = (np.interp(ahead_, [0, np.pi], cover) if cover.ndim == 1 else np.interp(np.degrees(ahead_), *cover.T))[None]
        capped = 1 - st(rows_[:, None], edge_ - 5, edge_ + 5)
        hair = np.maximum(hair, capped)
    core = cKDTree(HV[lab_ == 1]).query(G.reshape(-1, 3))[0].reshape(q.r.shape) < 6
    core = cv2.erode(core.astype(np.uint8), np.ones((17, 13), np.uint8)) > 0
    ear = HV[lab_ == 2]
    lobe = FLOOR - ear[:, 1].min() / MM
    hair[core | ((rows_[:, None] > lobe) & (ahead_[None] < 1.9)) | (rows_[:, None] > HD["chin"] - 6) & (ahead_[None] < 2.2)] = 0
    if "rim" in HD:  # the dark under a brim is not hair
        hair = hair * st(np.degrees(ahead_), HD["rim"].get("from", 60), HD["rim"].get("from", 60) + 12)[None]
    if "cover" in HD and cover.ndim > 1:  # a cap may come down in front of the ears
        hair = np.maximum(hair, capped)
    hair = cv2.GaussianBlur(np.concatenate([hair[:, -9:], hair, hair[:, :9]], 1), (0, 0), 3.2)[:, 9:-9]
    flat = st(q.A[1] + Yg * q.step, *[ear[:, 1].max() + k for k in HD.get("flat", (34, -14))])[:, None]  # beside the ears hair lies flat
    if "short" in HD or LONG:  # but short hair stands out behind them, down to the nape
        flat = flat * (1 - st(ahead_, 1.75, 2.3))[None]
    most = HD.get("most", 60)  # how far hair or a hat may stand out from the head, in millimetres
    full = np.maximum(np.minimum(q.r, bone + most * (1 - flat) + 7 * flat), bone + 1.0)
    if "rim" in HD:  # hair under a brim does not reach as far as the brim, and steel is smooth: two paintings of one rim press two edges into it
        full = np.minimum(full, bone + HD["rim"].get("hair", 14))
        e_ = np.interp(np.degrees(ahead_), *np.array(HD["rim"]["lines"][-1]["at"], float).T)[None]
        steel = 1 - st(rows_[:, None], e_ - 2, e_ + 2)
        q.r = q.r * (1 - steel) + q.base(Yg[:, None] * 1.0, Tg[None]) * steel
    if "cover" in HD and cover.ndim > 1:
        full = full * (1 - capped) + np.maximum(np.minimum(q.r, bone + most), bone + 3.0) * capped
    new = bone - 5.0 + hair * (full - bone + 5.0)
    ring = int(np.argmin(np.abs(rows_ - neck + 6)))
    top_ = st(q.A[1] + Yg * q.step, HV[:, 1].max() - 22, HV[:, 1].max() - 8)[:, None]
    if "dome" in HD:  # a bald crown, or one under a cap: from this many millimetres under its top the skin itself is drawn, up to its very top
        top_ = top_ * 0
        thin = st(q.A[1] + Yg * q.step, HV[:, 1].max() - 40, HV[:, 1].max() - 14)[:, None]  # and what lies on it thins out under the skin on the way, or it ends in a step
        new = new * (1 - thin) + (bone - 6.0) * thin
    q.r = np.where(top_ < 1, new * (1 - top_) + np.maximum(q.r, bone * (1 - top_)) * top_, q.r)
    if HD.get("most", 60) < 60 and "dome" not in HD:  # hair held in closer than it is painted closes over the crown as a dome, not under a ledge
        y_ = q.A[1] + Yg * q.step
        low_, high_ = HV[:, 1].max() - 52, H + 4
        base = q.r[(y_ > low_ - 2) & (y_ < low_ + 20)].max(0)
        over = np.maximum(base[None] * np.sqrt(1 - np.clip((y_ - low_) / (high_ - low_), 0, 1) ** 2)[:, None], 3)
        up_ = st(y_, low_, low_ + 12)[:, None]
        q.r = q.r * (1 - up_) + np.minimum(keep, over) * up_
    if HOOD:  # the loft is the hood itself, and the head stands in it
        q.r = np.maximum(keep, (bone + 6.0) * (1 - top_))
    q.r[:ring] = q.r[ring]  # the neck goes straight down into the collar
    THROAT, RING = np.r_[q.r[ring], q.r[ring, :1]].copy(), q.A[1] + ring * q.step
    if HOOD:
        THROAT = np.r_[bone[ring], bone[ring, :1]] + 2.0
    print("hair over %.2f of the head" % hair[rows_ < neck].mean())
i = np.arange(q.ns)
j = q.nt // 2
now = q.r[:, j]
want = prof - za
lat = np.sin(q.th)[None] * q.r
dm = np.where(FLOOR - (q.A[1] + i * 1.2) / MM < throat, np.clip(want - now, -10, 14), 0)
dm = g1(dm, 1.2)
wide = g1(dm, 14)
q.r = q.r + (not REAL) * ((dm - wide)[:, None] * np.exp(-((lat / 13.0) ** 2)) + wide[:, None] * np.exp(-((lat / 55.0) ** 2))) * st(-np.cos(q.th), 0, 0.55)[None]
print("profile set right by", np.percentile(dm, [2, 50, 98]).round(1), "mm")
if "both" in HD and not REAL:
    both(P["head"], HD["both"], *HD.get("bothRows", [78, 282]))
if "both" in BD:
    both(P["body"], BD["both"], BD["top"] + 4, BD["top"] + 76)
row = FLOOR - (q.A[1] + i * 1.2) / MM
q.r = np.maximum(q.r - HD.get("tuck", 22) * st(row, *HD.get("under", [neck, neck + 16]))[:, None], 3) * tip[:, None]
if REAL and "dome" in HD:  # over the skin's own top there is nothing
    q.r = np.where((q.A[1] + i * q.step > HV[:, 1].max() - 2)[:, None], -5.0, q.r)
q = P["body"]
q.r = np.maximum(q.r - 22 * (1 - st((q.ns - 1 - np.arange(q.ns)) * S, 0, 22))[:, None], 3)
pickle.dump(
    {n: {k: getattr(q, k) for k in ("name", "A", "T", "E1", "E2", "step", "q", "r", "ns", "nt", "th")} for n, q in P.items()}, open(W + "parts.pkl", "wb")
)


# one solid
def line(lo, hi, a, z, fine, wide):
    return np.concatenate([np.arange(a - wide, lo - wide, -wide)[::-1], np.arange(a, z, fine), np.arange(z, hi + wide, wide)])


fi = float(os.environ.get("FINE", 1.5)) * (0.85 if REAL else 1)
gx, gy, gz = (
    line(-A["reach"], A["reach"], -96, 96, fi, 2 * fi),
    line(-6, H + 8, Yr(BD["top"] + 4), H + 8, fi, 1.9 * fi),
    np.arange(min(p.points()[..., 2].min() for p in P.values()) - 12, max(p.points()[..., 2].max() for p in P.values()) + 12, (1.2 if REAL else 1.5) * fi),
)
vol = np.full((len(gy), len(gx), len(gz)), 60.0, np.float32)
print("grid", vol.shape, "%.0f million" % (vol.size / 1e6), flush=True)


def melt(a, d, k):
    h = np.maximum(k - np.abs(a - d), 0) / k
    return np.minimum(a, d) - h * h * k / 4


box = {n: (p.points().reshape(-1, 3).min(0) - 42, p.points().reshape(-1, 3).max(0) + 42) for n, p in P.items()}
ORDER = [("body", 1), ("head", 8), ("armL", A.get("melt", 24)), ("armR", A.get("melt", 24)), *((n, C["leg"].get("melt", 5)) for n in ("legL", "legR")), ("footL", 22), ("footR", 22)]
if bun:
    bc = np.array([bun["x"], Yr(np.interp(bun["at"][1], l.rows, F)), zed(bun["at"][0])])
    br = np.array(bun["r"], float)
    box["bun"] = (bc - br - 14, bc + br + 14)
    ORDER.insert(2, ("bun", 10))
ORDER += [(q["name"], q.get("melt", 8)) for q in LUMPS]
CUFF = A.get("cuff")  # {"deep", "wall"} in millimetres: the sleeve is hollow at its end and the hand comes out of it
for y0 in range(0, len(gy), 24):
    ys = gy[y0 : y0 + 24]
    for n, k in ORDER:
        lo, hi = box[n]
        iy, ix, iz = [np.flatnonzero((q >= lo[c]) & (q <= hi[c])) for q, c in ((ys, 1), (gx, 0), (gz, 2))]
        if not (len(iy) and len(ix) and len(iz)):
            continue
        Q = np.stack(np.meshgrid(ys[iy], gx[ix], gz[iz], indexing="ij"), -1)[..., [1, 0, 2]]
        e = (np.linalg.norm((Q - bc) / br, axis=-1) - 1) * br.min() if n == "bun" else hooded(Q, P[n])[0] if HOOD and n == "head" else P[n].solid(Q)
        sl = np.ix_(iy + y0, ix, iz)
        vol[sl] = melt(vol[sl], np.clip(e, -60, 60), k).astype(np.float32)
        if CUFF and n in ("armL", "armR"):
            i, th, r = P[n].locate(Q)
            hollow = np.maximum(r - (P[n].look(i, th) - CUFF["wall"]), ((P[n].ns - 1) - i) * P[n].step - CUFF["deep"])
            vol[sl] = np.maximum(vol[sl], np.where(i > P[n].ns / 2, -hollow, -60)).astype(np.float32)

def flesh(Q):
    """How far outside the real head each point lies; it goes out of sight inside the collar."""
    _, _, a = SKIN.near(Q, 8.0)
    _, _, e = BALL.near(Q, 8.0)
    m = BAG.query(Q, distance_upper_bound=8.0, workers=4)[0]
    _, th, r = P["head"].locate(Q)  # its neck widens into shoulders, which stay inside the collar
    down = RING - Q[:, 1]
    out = r - np.interp(th % (2 * np.pi), np.linspace(0, 2 * np.pi, len(THROAT)), THROAT) - 3 - np.where(down > 0, 0.1 * down, np.minimum(-2.5 * down, 200))
    return np.maximum(np.minimum(np.minimum(a, e), np.where(np.isfinite(m), m - 3.4, 60)), out) + 45 * st(FLOOR - Q[:, 1] / MM, neck, neck + 22)


if REAL:
    lo, hi = np.r_[HV.min(0) - 6], np.r_[HV.max(0) + 6]
    lo[1] = Yr(neck + 22)
    iy, ix, iz = [np.flatnonzero((a >= lo[c]) & (a <= hi[c])) for a, c in ((gy, 1), (gx, 0), (gz, 2))]
    if HOOD:
        a = np.array(trimesh.Trimesh(HV, hq["f"], process=False).vertex_normals)[:, 2] > 0.25
        FRONT = LinearNDInterpolator(HV[a][:, :2], HV[a][:, 2], fill_value=-999.0)
    for k in range(0, len(iy), 24):
        sl = np.ix_(iy[k : k + 24], ix, iz)
        Q = np.stack(np.meshgrid(gy[sl[0].ravel()], gx[ix], gz[iz], indexing="ij"), -1)[..., [1, 0, 2]]
        e = flesh(Q.reshape(-1, 3)).reshape(Q.shape[:3])
        if HOOD:  # behind the edge of a hood no temple or cheek comes through its cloth
            _, out, behind = hooded(Q, P["head"])
            e = np.minimum(e, np.maximum(Q[..., 2] - FRONT(Q[..., 0], Q[..., 1]) + 5, 1.5 * (Yr(HD["brow"] + 12) - Q[..., 1])))  # the skin is a thin shell, so the head behind the brow is filled in, or the day shows through between it and the hood
            e = np.where(Q[..., 1] > Yr(HD["chin"] - 10), np.maximum(e, np.minimum(out + 2.5, behind)), e)
        vol[sl] = melt(vol[sl], np.clip(e, -60, 60), 3).astype(np.float32)
    print("real head laid in %.0f s" % (time.time() - t0), flush=True)
v_, t_, _, _ = marching_cubes(vol, 0.0)
del vol
V = np.stack([np.interp(v_[:, 1], np.arange(len(gx)), gx), np.interp(v_[:, 0], np.arange(len(gy)), gy), np.interp(v_[:, 2], np.arange(len(gz)), gz)], 1)
M = trimesh.Trimesh(V, t_, process=False)
M = max(M.split(only_watertight=False), key=lambda q: len(q.faces)) if len(M.faces) < 3e6 else M
if M.volume < 0:
    M.invert()
V = np.array(M.vertices)
r = np.hypot(V[:, 0] / HD.get("crown", [74, 86])[0], (V[:, 2] - (Zc := float(V[V[:, 1] > V[:, 1].max() - 6][:, 2].mean()))) / HD.get("crown", [74, 86])[1])
BARE = REAL and "dome" in HD  # a bald crown is the skin's own, and is left as it is
if not BARE:
    V[:, 1] += 9 * np.clip(1 - r**2, 0, 1) * st(V[:, 1], H - 90, H - 25)
    k = H - 60
    V[:, 1] = np.where(V[:, 1] > k, k + (V[:, 1] - k) * (H - k) / (V[:, 1].max() - k), V[:, 1])
M.vertices = V  # the crown rounded off where the outline rows run out
trimesh.smoothing.filter_taubin(M, iterations=4)
if REAL:  # the grid is coarser than an eyelid, so what is skin is drawn onto the head itself
    s = np.flatnonzero((M.vertices[:, 1] > Yr(neck + 4)) & (M.vertices[:, 1] < HV[:, 1].max() + 9 * BARE))
    V = np.array(M.vertices)
    s = s[np.min([hooded(V[s], P[n])[0] if HOOD and n == "head" else P[n].solid(V[s]) for n in P if n[:3] not in ("arm", "leg", "foo")], 0) > 1.0]
    s = s[cKDTree(hq["seam"]).query(V[s])[0] > 2.4]
    for _ in range(3):
        V = np.array(M.vertices)
        a, b = SKIN.near(V[s], 4.0), BALL.near(V[s], 4.0)
        ball = np.abs(b[2]) < np.abs(a[2])
        p_, n_ = np.where(ball[:, None], BALL.p[b[1]], SKIN.p[a[1]]), np.where(ball[:, None], BALL.n[b[1]], SKIN.n[a[1]])
        d_ = ((V[s] - p_) * n_).sum(1).clip(-3, 3) * (a[0] | b[0]) * st(V[s, 1], Yr(neck + 4), Yr(neck - 6))
        V[s] -= n_ * d_[:, None]
        M.vertices = V
        if _ < 2:
            trimesh.smoothing.filter_taubin(M, iterations=2)
    near = cKDTree(hq["seam"]).query(V)[0]  # and the line between the lips is left clean
    k_ = np.exp(-((near / 2.6) ** 2)) * (near < 7)
    e_ = M.edges_unique[(k_[M.edges_unique] > 0).any(1)]
    n_ = np.maximum(np.bincount(e_.ravel(), minlength=len(V)), 1)
    for _ in range(14):
        mean = np.stack([np.bincount(e_[:, 0], V[e_[:, 1], c], len(V)) + np.bincount(e_[:, 1], V[e_[:, 0], c], len(V)) for c in range(3)], 1) / n_[:, None]
        V += (mean - V) * (0.6 * k_)[:, None]
    M.vertices = V
    print("skin drawn onto the head at", len(s), "points, by", np.percentile(np.abs(d_), [50, 95]).round(2), "mm")
if REAL and "level" in HD:  # an open neck: the head's neck and the body's meet in a crease there, smoothed away down to where cloth begins, [[degrees from straight ahead, row, row a coif or hair ends at if it hangs there], ...]
    V = np.array(M.vertices)
    row, turn = FLOOR - V[:, 1] / MM, np.degrees(np.abs(np.arctan2(V[:, 0], V[:, 2] + 10)))
    ear = HD["chin"] - 62 / MM
    jaw = np.interp(turn, [0, 28, 62, 88, 180], [HD["chin"] + 9, HD["chin"] + 5, HD["chin"] - 20 / MM, ear + 16 / MM, ear + 20 / MM])
    low, high = (np.interp(turn, [e[0] for e in HD["level"]], [(*e, 0)[c] for e in HD["level"]]) for c in (1, 2))
    k_ = st(row, np.maximum(jaw + 2, high), np.maximum(jaw + 14, high + 12)) * (1 - st(row, low - 10, low)) * (np.hypot(V[:, 0], V[:, 2] + 10) < 120)
    e_ = M.edges_unique[(k_[M.edges_unique] > 0).any(1)]
    n_ = np.maximum(np.bincount(e_.ravel(), minlength=len(V)), 1)
    for _ in range(260):
        mean = np.stack([np.bincount(e_[:, 0], V[e_[:, 1], c], len(V)) + np.bincount(e_[:, 1], V[e_[:, 0], c], len(V)) for c in range(3)], 1) / n_[:, None]
        V += (mean - V) * (0.6 * k_)[:, None]
    M.vertices = V
    print("neck levelled at", int((k_ > 0).sum()), "points")
M.export(W + "solid.ply")
print("solid", len(M.faces), "triangles, closed", M.is_watertight, "box", M.bounds.round().tolist(), "%.0f s" % (time.time() - t0))
