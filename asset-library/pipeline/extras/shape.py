# One closed skin for a clothed person, from a front, a back and a left-side picture.
# Lofts round straight lines give the broad form, the pictures' slopes give the folds, and all are melted into one solid.
# Millimetres: X the person's left, Y up from the floor, Z ahead.
import cv2, json, os, sys, time, numpy as np, numba as nb
from scipy.ndimage import gaussian_filter1d as g1

from cut import outline

W = os.environ["PERSON_WORK"] + "/"
R = os.environ["PERSON_REFS"] + "/"
HERE = os.path.dirname(os.path.abspath(__file__)) + "/"
C = json.load(open(os.environ["PERSON"]))
H = C["height"]
unit = lambda v: v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-9)
st = lambda x, a, b: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))
F = C["views"]["front"]["rows"]
MM = H / (F[-1] - F[0])
FLOOR = F[-1]
CX = C["views"]["front"]["cx"]
DIR = {"front": np.array([0, 0, 1.0]), "back": np.array([0, 0, -1.0]), "left": np.array([1.0, 0, 0]), "right": np.array([-1.0, 0, 0])}
NEW = C.get("recipe", 1) >= 2  # 1 is how the Townswoman was made, kept so that she can be made again
EVEN = C.get("recipe", 1) >= 3  # 3 blends the pictures over soft edges, 2 is how the Oak-Warden was made
FOUR = C.get("recipe", 1) >= 4  # 4 knows a lump on the body or behind it from a beard, 3 is how Larya and Barok were made
Yr = lambda v: (FLOOR - np.asarray(v, float)) * MM  # a row of the front picture as a height


class Cam:
    """An upright picture taken from far off. rows ties its landmarks to the front picture's."""

    def __init__(s, view, name, img, nrm=None):
        s.view, s.name, s.img = view, name, img
        s.h, s.w = img.shape[:2]
        s.mask = outline(img, C["views"].get(view, {}).get("patch", 900))
        if view == name:  # what is painted in the ground's own grey, such as the edge of a steel plate
            for q in C["views"].get(view, {}).get("fill", []):
                s.mask |= cv2.fillPoly(np.zeros((s.h, s.w), np.uint8), [np.array(q, np.int32)], 1) > 0
        s.n = nrm
        v = C["views"][view if view != "right" else "left"]
        s.rows, s.cx = np.array(v["rows"], float), v["cx"]
        s.A = None
        s.R, s.off, s.slide, s.dir = None, None, None, DIR[view]

    def turned(s, R, off):
        """A picture that is not taken from straight ahead: how it is turned, and [scale, pivot, shift, then where the face
        gives way to the hair behind and over it, which was measured square on]."""
        s.R, s.off = R, off
        s.dir = R.T @ DIR[s.view]

    def uv(s, P, rim=None):
        """rim: how far round the head each point lies, for a helmet whose edge is looked up where this picture draws it, and not a number for the rest."""
        deep, own = P @ s.dir, P
        if s.R is not None:
            a, b, c, d = s.off[7:]
            k = (st(P[..., 2], a, b) * (1 - st(P[..., 1], c, d)))[..., None]
            P = P * (1 - k) + ((P - s.off[1:4]) @ s.R.T * s.off[0] + s.off[1:4] + s.off[4:7]) * k
        if rim is not None:
            at, cap = rimmed(own, P, np.nan_to_num(rim), s)
            P, cap = np.where(np.isfinite(rim)[:, None], at, P), cap & np.isfinite(rim)
        X, Y, Z = P[..., 0], P[..., 1], P[..., 2]
        r = FLOOR - Y / MM
        a, b = np.array(F, float), s.rows
        v = np.interp(r, a, b) + np.minimum(r - a[0], 0) + np.maximum(r - a[-1], 0)
        u = s.cx + {"front": X, "back": -X, "left": -Z, "right": -Z}[s.view] / MM
        if s.A is not None:
            u, v = s.A[0, 0] * u + s.A[0, 1] * v + s.A[0, 2], s.A[1, 0] * u + s.A[1, 1] * v + s.A[1, 2]
        if s.slide is not None:
            q = [np.pad(np.ravel(k) / 12, (0, -np.size(k) % 1024)).reshape(-1, 1024).astype(np.float32) for k in (u, v)]
            d = np.concatenate([cv2.remap(s.slide, q[0][k : k + 8000], q[1][k : k + 8000], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE) for k in range(0, len(q[0]), 8000)])
            d = d.reshape(-1, 2)[: np.size(u)].reshape(*np.shape(u), 2)
            if rim is not None:  # how the face was slid to fit says nothing of the steel over it
                d = d * ~cap[..., None]
            u, v = u + d[..., 0], v + d[..., 1]
        return u, v, deep

    def scale(s):
        return MM / (1 if s.A is None else np.hypot(s.A[0, 0], s.A[1, 0]))


def straight(a, view):
    """A picture put right before it is used, by what person.json says of the view.

    straighten: [[row, columns], ...] slides rows sideways, so the person stands on one middle line.
    sag: [[row, rows, half width], ...] levels a hem painted as a curve: how far it has risen at its two ends, and how far out those are.
    slant: [top, foot, [[column, row, row wanted], ...]] moves a line that another picture draws at another height, such as the ridge of a
        breastplate, and what lies above and below it as far as the rows top and foot.
    """
    v = C["views"].get(view, {})
    if a is None or not (v.get("straighten") or v.get("sag") or v.get("slant")):
        return a
    h, w = a.shape[:2]
    r = np.arange(h)
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    if v.get("sag"):
        q = np.array(v["sag"], float)
        rise, half = np.interp(r, q[:, 0], q[:, 1])[:, None], np.interp(r, q[:, 0], q[:, 2])[:, None]
        out = np.abs(x - v["cx"])
        y = (y - rise * np.minimum(out / half, 1) ** 2 * (1 - st(out, half + 4, half + 40))).astype(np.float32)
    if v.get("slant"):
        top, foot, q = v["slant"]
        own, want = (np.interp(np.arange(w), *np.array(q, float).T[[0, k]])[None] for k in (1, 2))
        over, below = top + (y - top) * (own - top) / (want - top), foot - (foot - y) * (foot - own) / (foot - want)
        y = np.where((y <= top) | (y >= foot), y, np.where(y < want, over, below)).astype(np.float32)
    if v.get("straighten"):
        x -= np.interp(r, *np.array(v["straighten"], float).T).astype(np.float32)[:, None]
    return cv2.remap(a, x, y, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)


def picture(name):
    return cv2.imread(R + name + ".png")


def slopes(name):
    if not os.path.exists(W + name + "-n.npy"):
        return None
    n = np.load(W + name + "-n.npy").astype(np.float32)
    for x, y, rx, ry, share in C["views"].get(name, {}).get("ease", []):  # a dent read so deep that it breaks the outline
        far = np.hypot((np.arange(n.shape[1])[None] - x) / rx, (np.arange(n.shape[0])[:, None] - y) / ry)
        k = (share * (1 - st(far, 0.8, 1.3)))[..., None].astype(np.float32)
        n = n * (1 - k) + cv2.GaussianBlur(n, (0, 0), 0.6 * max(rx, ry)) * k
        n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-6)
    return n


def place(view, big, whole):
    """Where a close-up of the head lies in the whole picture: the 2x3 matrix from whole to close-up."""
    grey = lambda a: cv2.GaussianBlur(cv2.cvtColor(a, cv2.COLOR_BGR2GRAY).astype(np.float32) / 255, (0, 0), 1.0)
    low = int(C["head"]["bottom"])
    T, cut = grey(whole.img), outline(big)
    square = C.get("crop", {}).get(view)
    if square:  # painted from a square cut out of the whole picture, so its place is known
        scale, corner, match = square[2] / big.shape[0], square[:2], 1.0
    else:
        match = -9
        for s in [300 / 1254.0] if view != "front" else np.linspace(*C["head"].get("scale", [0.18, 0.26]), 17):
            t = cv2.resize(cv2.cvtColor(big, cv2.COLOR_BGR2GRAY), None, fx=s, fy=s, interpolation=cv2.INTER_AREA).astype(np.float32) / 255
            m = np.zeros_like(t)
            m[int(0.02 * len(t)) : int(0.80 * len(t)), int(0.12 * t.shape[1]) : int(0.88 * t.shape[1])] = 1
            m *= cv2.resize(cut.astype(np.float32), t.shape[::-1])
            z = cv2.matchTemplate(T[: max(low + 114, len(t) + 8) if "scale" in C["head"] else low + 114], t, cv2.TM_CCOEFF_NORMED, mask=m)
            z[~np.isfinite(z)] = -1
            _, a, _, p = cv2.minMaxLoc(z)
            if a > match:
                match, scale, corner = a, s, p
    inv = cv2.invertAffineTransform(np.array([[scale, 0, corner[0]], [0, scale, corner[1]]], np.float32)).astype(np.float32)
    print("close-up laid on", view, "at 1:%.2f, match %.3f" % (1 / scale, match))
    if NEW:  # slid, turned and stretched a little until the two pictures agree
        stop = (cv2.TERM_CRITERIA_COUNT | cv2.TERM_CRITERIA_EPS, 200, 1e-6)
        end = int(C["head"]["neck"])
        try:
            finer, new = cv2.findTransformECC(
                T[:end], cv2.GaussianBlur(grey(big), (0, 0), 2), inv.copy(), cv2.MOTION_AFFINE, stop, (cut * 255).astype(np.uint8), 5
            )
            at = np.array([[whole.cx, 40, 1], [whole.cx, end, 1], [whole.cx - 60, 110, 1], [whole.cx + 60, 110, 1]], float).T
            moved = np.linalg.norm(new @ at - inv @ at, axis=0).max() * scale
            print("  settled, match %.3f, moved %.1f pixels" % (finer, moved))
            if moved < 12:
                inv = new.astype(np.float32)
        except cv2.error as e:
            print("  could not settle:", str(e).splitlines()[0][:120])
    return inv


REAL = bool(C["head"].get("real"))  # a head of skin and bone from skull.py under the painted one


def cams(real=REAL):
    """Every picture of the person: front, back, left, right, and the close-ups as front-head, left-head, back-head."""
    out = {}
    for v in ("front", "back", "left", "right"):
        if not os.path.exists(R + v + ".png"):
            continue
        c = Cam(v, v, straight(picture(v), v), straight(slopes(v), v))
        q = np.flatnonzero(c.mask.any(1))
        d = np.array([q[0], q[-1]]) - c.rows[[0, -1]]
        c.rows = np.interp(c.rows, c.rows[[0, -1]], [q[0], q[-1]])
        print(v, "rows", q[0], q[-1], "landmarks moved", d)
        out[v] = c
    for v, c in list(out.items()):  # what one picture shows and should not, painted over with what another has in the same place
        for x, y, r, other in C["views"].get(v, {}).get("over", []):
            o, k = out[other], np.zeros((c.h, c.w), np.float32)
            cv2.circle(k, (int(x), int(y)), int(r), 1.0, -1)
            k, by = cv2.GaussianBlur(k, (0, 0), 3)[..., None], int(round(o.cx - c.cx))
            c.img = (c.img * (1 - k) + np.roll(o.img, -by, 1) * k).round().astype(np.uint8)
            if c.n is not None and o.n is not None:
                c.n = c.n * (1 - k) + np.roll(o.n, -by, 1) * k
    for v, n in C["heads"].items():
        if v not in out or not os.path.exists(R + n + ".png"):
            continue
        big, whole = picture(n), out[v]
        c = Cam(v, n, big, slopes(n))
        c.rows, c.cx, c.A = whole.rows, whole.cx, place(v, big, whole)
        out[v + "-head"] = c
    for k, other in (("left", "right"), ("left-head", "right-head")):
        if k in out and other not in out:  # the right side is the left, seen in a mirror
            c, o = out[k], object.__new__(Cam)
            o.__dict__.update(c.__dict__)
            o.view, o.dir = "right", DIR["right"]
            o.name = c.name + "*"
            out[other] = o
    if real:  # how each close-up lies on the real head
        q = np.load(W + "head.npz")
        for v in ("front", "left", "right"):
            c = out[v + "-head"]
            if v != "front":
                c.turned(q["turn-" + v], q["shift"])
            c.slide = q["slide-" + v]
    return out


@nb.njit(cache=True)
def zbuf(Q, F_, N, h, w):
    Z = np.full((h, w), -1e9, np.float32)
    I = np.zeros((h, w, 3), np.float32)
    for t in range(len(F_)):
        a, b, c = Q[F_[t, 0]], Q[F_[t, 1]], Q[F_[t, 2]]
        d = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        if abs(d) < 1e-9:
            continue
        x0, x1 = max(0, int(np.ceil(min(a[0], b[0], c[0])))), min(w - 1, int(np.floor(max(a[0], b[0], c[0]))))
        y0, y1 = max(0, int(np.ceil(min(a[1], b[1], c[1])))), min(h - 1, int(np.floor(max(a[1], b[1], c[1]))))
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                p = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / d
                q = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / d
                if p >= -1e-6 and q >= -1e-6 and p + q <= 1 + 1e-6:
                    z = a[2] + p * (b[2] - a[2]) + q * (c[2] - a[2])
                    if z > Z[y, x]:
                        Z[y, x] = z
                        I[y, x] = N[F_[t, 0]] * (1 - p - q) + N[F_[t, 1]] * p + N[F_[t, 2]] * q
    return Z, I


def screened(gx, gy, lam):
    """The height whose slopes are nearest (gx, gy), kept near nothing over lengths beyond 1/sqrt(lam) pixels."""
    h, w = gx.shape
    A, B = cv2.getOptimalDFTSize(h + 80), cv2.getOptimalDFTSize(w + 80)
    pad = lambda a: cv2.copyMakeBorder(a.astype(np.float32), 40, A - h - 40, 40, B - w - 40, cv2.BORDER_CONSTANT)
    gx, gy = np.fft.rfft2(pad(gx)), np.fft.rfft2(pad(gy))
    wx = 2 * np.pi * np.fft.rfftfreq(B)[None]
    wy = 2 * np.pi * np.fft.fftfreq(A)[:, None]
    return np.fft.irfft2((np.conj(1j * np.sin(wx)) * gx + np.conj(1j * np.sin(wy)) * gy) / (2 - 2 * np.cos(wx) + 2 - 2 * np.cos(wy) + lam), (A, B))[
        40 : 40 + h, 40 : 40 + w
    ].astype(np.float32)


def pull(num, den):
    """Fills a sparse field smoothly, coarse to fine; the second axis runs round."""
    if min(num.shape) < 8:
        return np.where(den > 1e-3, num / np.maximum(den, 1e-3), num.sum() / max(den.sum(), 1e-6))
    h, w = num.shape
    h2, w2 = -(-h // 2), -(-w // 2)
    red = lambda a: (
        cv2.resize(cv2.copyMakeBorder(a, 0, h2 * 2 - h, 0, w2 * 2 - w, cv2.BORDER_REPLICATE).astype(np.float32), (w2, h2), interpolation=cv2.INTER_AREA) * 4
    )
    lo = pull(red(num), red(den))
    P = 4
    up = cv2.resize(np.concatenate([lo[:, -P:], lo, lo[:, :P]], 1).astype(np.float32), None, fx=2, fy=2, interpolation=cv2.INTER_LINEAR)[:h, 2 * P : 2 * P + w]
    a = np.clip(den / (den + 0.35), 0, 1)
    return np.where(den > 1e-3, num / np.maximum(den, 1e-3), 0) * a + up * (1 - a)


class Loft:
    """Loops round a straight line from A along T: half widths p, m along E1 and across, middle (ox, oy)."""

    def __init__(s, name, A, T, E1, step, ox, oy, xp, xm, yp, ym, power, cell=1.6):
        s.name, s.A, s.T, s.step = name, np.array(A, float), unit(np.array(T, float)), step
        E1 = np.array(E1, float)
        s.E1 = unit(E1 - E1 @ s.T * s.T)
        s.E2 = np.cross(s.T, s.E1)
        s.q = np.stack(np.broadcast_arrays(ox, oy, xp, xm, yp, ym, power), 1).astype(float)
        s.ns = len(s.q)
        s.nt = int(np.median(np.pi * (s.q[:, 2:6].mean(1) * 2)) / cell / 8 + 1) * 8
        s.th = np.arange(s.nt) * 2 * np.pi / s.nt
        s.r = s.base(np.arange(s.ns)[:, None] * 1.0, s.th[None])
        s.F = s.faces()

    def faces(s):
        i, j = np.mgrid[0 : s.ns - 1, 0 : s.nt]
        a, b = i * s.nt + j, i * s.nt + (j + 1) % s.nt
        return np.concatenate([np.stack([a, a + s.nt, b], -1).reshape(-1, 3), np.stack([b, a + s.nt, b + s.nt], -1).reshape(-1, 3)])

    def at(s, i):
        i = np.clip(i, 0, s.ns - 1)
        a = np.minimum(i.astype(int), s.ns - 2)
        f = (i - a)[..., None]
        return s.q[a] * (1 - f) + s.q[a + 1] * f

    def base(s, i, th):
        q = s.at(i)
        c, z = np.cos(th), np.sin(th)
        X = np.where(c > 0, q[..., 2], q[..., 3])
        Y = np.where(z > 0, q[..., 4], q[..., 5])
        p = q[..., 6]
        return (np.abs(c / X) ** p + np.abs(z / Y) ** p) ** (-1 / p)

    def points(s):
        d = np.cos(s.th)[None, :, None] * s.E1 + np.sin(s.th)[None, :, None] * s.E2
        return s.A + (np.arange(s.ns) * s.step)[:, None, None] * s.T + s.q[:, 0][:, None, None] * s.E1 + s.q[:, 1][:, None, None] * s.E2 + d * s.r[..., None]

    def normals(s, P):
        n = unit(np.cross(np.gradient(P, axis=0), np.roll(P, -1, 1) - np.roll(P, 1, 1)))
        c = P.mean(1, keepdims=True)
        return n if (n * (P - c)).sum(-1).mean() > 0 else -n

    def locate(s, P):
        d = P - s.A
        i = d @ s.T / s.step
        q = s.at(i)
        x, y = d @ s.E1 - q[..., 0], d @ s.E2 - q[..., 1]
        return i, np.arctan2(y, x) % (2 * np.pi), np.hypot(x, y)

    def look(s, i, th):
        m = np.concatenate([s.r[:, -2:], s.r, s.r[:, :3]], 1).astype(np.float32)
        sh = i.shape
        n = i.size
        w = 4096
        pad = (-n) % w
        a = np.pad(th.ravel() / (2 * np.pi) * s.nt + 2, (0, pad)).reshape(-1, w).astype(np.float32)
        b = np.pad(np.clip(i.ravel(), 0, s.ns - 1), (0, pad)).reshape(-1, w).astype(np.float32)
        return np.concatenate([cv2.remap(m, a[k : k + 8000], b[k : k + 8000], cv2.INTER_LINEAR).ravel() for k in range(0, len(a), 8000)])[:n].reshape(sh)

    def fit(s, looks, length=60.0, most=25.0, square=0.12):
        """looks: (camera, mask, weight). The slopes in the pictures laid on the loft, read back as radius."""
        P = s.points()
        N = s.normals(P)
        num, den = np.zeros((s.ns, s.nt)), np.zeros((s.ns, s.nt))
        for cam, mask, wt in looks:
            u, v, h = cam.uv(P.reshape(-1, 3))
            Z, I = zbuf(np.stack([u, v, h], 1), s.F, N.reshape(-1, 3), cam.h, cam.w)
            m = mask & (Z > -1e8)
            ys, xs = np.nonzero(m)
            if len(ys) < 50:
                print(s.name, cam.name, "sees nothing")
                continue
            y0, y1, x0, x1 = max(ys.min() - 4, 0), ys.max() + 5, max(xs.min() - 4, 0), xs.max() + 5
            q = lambda a: a[y0:y1, x0:x1]
            Zc, mc, nc = q(Z), q(m), q(cam.n)
            px = cam.scale()
            Zf = np.where(Zc > -1e8, Zc, 0)
            ok = lambda k, ax: mc & np.roll(mc, 1, ax) & np.roll(mc, -1, ax)
            bx = np.where(ok(1, 1), (np.roll(Zf, -1, 1) - np.roll(Zf, 1, 1)) / 2, 0)
            by = np.where(ok(1, 0), (np.roll(Zf, -1, 0) - np.roll(Zf, 1, 0)) / 2, 0)
            nz = np.maximum(nc[..., 2], 0.22)
            gx, gy = np.clip(-nc[..., 0] / nz, -3, 3) * px, np.clip(nc[..., 1] / nz, -3, 3) * px
            fc = np.clip(q(I) @ cam.dir, 0, 1)
            e = max(2, int(3 / px))
            inn = cv2.GaussianBlur(cv2.erode(mc.astype(np.uint8), np.ones((2 * e + 1,) * 2, np.uint8)).astype(np.float32), (0, 0), e) * mc
            sq = square if cam.view in ("left", "right") else 0.12
            k = inn * st(fc, sq, sq + 0.33)
            D = np.clip(screened((gx - bx) * k, (gy - by) * k, (px / length) ** 2), -most, most)
            yy, xx = np.nonzero(mc & (fc > sq + 0.03))
            t = max(1, len(yy) // 1500000)
            yy, xx = yy[::t], xx[::t]
            # the pixel's place on the loft, moved toward the camera by the relief
            idx = None
            Pw = np.zeros((len(yy), 3))
            IP = zbuf(np.stack([u, v, h], 1), s.F, P.reshape(-1, 3), cam.h, cam.w)[1][y0:y1, x0:x1][yy, xx]
            Pw = IP + D[yy, xx][:, None] * cam.dir
            i, th, r = s.locate(Pw)
            w = fc[yy, xx] ** 2 * st(fc[yy, xx], sq, sq + 0.33) * inn[yy, xx] * wt * px**2
            g = (i > -0.5) & (i < s.ns - 0.5) & (w > 1e-4)
            i, th, r, w = i[g].clip(0, s.ns - 1.001), th[g] / (2 * np.pi) * s.nt, r[g], w[g]
            er = r - s.base(i, th / s.nt * 2 * np.pi)
            a, b = i.astype(int), th.astype(int)
            f, c = i - a, th - b
            for da, wa in ((0, 1 - f), (1, f)):
                for db, wb in ((0, 1 - c), (1, c)):
                    j = (a + da) * s.nt + (b + db) % s.nt
                    num += np.bincount(j, w * wa * wb * er, num.size).reshape(num.shape)
                    den += np.bincount(j, w * wa * wb, num.size).reshape(num.shape)
            print(f"  {s.name} {cam.name}: relief {np.percentile(D[yy, xx], 2):.1f} to {np.percentile(D[yy, xx], 98):.1f} mm")
        s.r = s.r + pull(num, den)
        s.r = cv2.GaussianBlur(np.concatenate([s.r[:, -9:], s.r, s.r[:, :9]], 1), (0, 0), 1.3)[:, 9:-9]
        return s

    def hold(s, sides):
        """Brings the loft back out to the outlines it was drawn from, where its slopes pulled it off them. sides: columns of q, 2 to 5."""
        c, z = np.cos(s.th), np.sin(s.th)
        for _ in range(3):
            for col, d in ((2, c), (3, -c), (4, z), (5, -z)):
                if col in sides:
                    k = g1(np.clip(s.q[:, col] / np.maximum((s.r * d).max(1), 1), 0.7, 1.4), 14 / s.step, mode="nearest")
                    s.r = s.r * (1 + (k - 1)[:, None] * np.clip(d, 0, 1) ** 1.5)

    def solid(s, P):
        """Roughly how far outside the loft each point lies."""
        i, th, r = s.locate(P)
        R_ = s.look(i, th)
        g = np.gradient(cv2.GaussianBlur(s.r.astype(np.float32), (0, 0), 1.5), s.step, axis=0)
        k = s.r
        s.r = np.abs(g)
        sl = s.look(i, th)
        s.r = k
        d = (r - R_) / np.sqrt(1 + np.minimum(sl, 6) ** 2)
        return np.maximum(d, np.maximum(-i, i - (s.ns - 1)) * s.step)


def rimmed(Q, P, th, c):
    """Where a helmet or a hat is looked up in one picture. Painters draw its edge at another height from every side, so the paint is drawn up or down until each painted line falls on the real one.

    head.rim:
      top           the row of the front picture above which nothing moves
      lines         from the top down, the last one its lower edge: {"at": [[degrees from straight ahead, row of the front picture], ...],
                    "front": [[column, row], ...], "left": ..., "back": ...}, where it is and where each picture draws it, in that picture's own rows
      hair, from    how far hair may stand out under the edge, in millimetres, and how many degrees from straight ahead it starts
      under         a place on the front picture that shows the inside of a brim, for its tone
    """
    k = C["head"]["rim"]
    F = np.array(C["views"]["front"]["rows"], float)
    r = FLOOR - Q[:, 1] / MM  # P is the same places as this picture sees them, turned a little
    turn = np.degrees(np.abs(th % (2 * np.pi) - np.pi))
    u = c.cx + {"front": P[:, 0], "back": -P[:, 0], "left": -P[:, 2], "right": -P[:, 2]}[c.view] / MM
    out, over, own = r.copy(), np.full(len(P), float(k["top"])), np.full(len(P), float(k["top"]))
    for q in k["lines"]:
        real = np.interp(turn, *np.array(q["at"], float).T)
        drawn = np.interp(np.interp(u, *np.array(q["left" if c.view == "right" else c.view], float).T), c.rows, F)
        out = np.where((r > over) & (r <= real), own + (r - over) * (drawn - own) / (real - over), out)
        over, own = real, drawn
    low = 30.0  # under the edge the picture is left as it is, but where the painted edge hangs lower it would show there again
    seen = FLOOR - P[:, 1] / MM
    foot = over + low + seen - r
    under = (own > over + seen - r) & (r > over) & (r < over + low)
    P = P.copy()
    P[:, 1] = Yr(np.where(under, own + (r - over) * (foot - own) / low, np.where(r <= over, out, seen)))
    return P, r <= over


def lining(P, N, out, behind):
    """Which points lie on the inside of a hood's cloth, though a temple is as near: they face the middle of the head."""
    r = np.hypot(P[:, 0], P[:, 2] + 10) + 1e-6
    return (behind > 1) & (out > -11) & ((N[:, 0] * P[:, 0] + N[:, 2] * (P[:, 2] + 10)) / r < -0.2)


def hooded(P, q):
    """A hood round a real head. How far outside its cloth each point lies, how far outside the whole of it, and how far behind its rim, below 0 out in its opening.

    head.hood in person.json:
      rim    the edge of its opening in the side picture, from the brow down to the throat: [[row, column], ...]
      half   how far that edge is from the middle in the front picture: [[row, columns], ...]
      wall   how thick the cloth is, 7 millimetres if not said
      deep   how far the hollow goes back behind the rim, 30 millimetres if not said, or [[row, millimetres], ...]: near none over the ears where hair fills the hood
      open   the opening as the front picture shows it, from the brow down to the throat: [[row, first column, last column], ...] or [[row, half its width], ...].
             Over the brow and under the chin, where the side picture shows only the outline of the cloth, the opening is cut by this
      foot   where a cap ends above the neck, from the rim's last place back to the nape, in the side picture: [[row, column], ...]
    """
    n = 1 << 19
    if P.ndim == 2 and len(P) > n:  # a block of points at a time, since all at once they fill the memory
        return tuple(np.concatenate(a) for a in zip(*(hooded(P[a : a + n], q) for a in range(0, len(P), n))))
    k, l = C["head"]["hood"], C["views"]["left"]
    rim, e = np.array(k["rim"], float), 0.5
    y, z = Yr(np.interp(rim[:, 0], l["rows"], F)), (l["cx"] - rim[:, 1]) * MM
    if not hasattr(q, "open_"):  # the opening, seen from the side, as a map of how far each place is from its edge
        y0, z0, h, w = y.min() - 260, -260.0, int((y.max() - y.min() + 520) / e), int(620 / e)
        m = np.zeros((h, w), np.uint8)
        if "foot" in k:  # all under it is open too
            r_ = np.array(k["foot"], float)
            fy, fz = Yr(np.interp(r_[:, 0], l["rows"], F)), (l["cx"] - r_[:, 1]) * MM
            pts = np.c_[np.r_[600, z, fz, -400, -400, 600] - z0, np.r_[y[0], y, fy, fy[-1], y0 - 9, y0 - 9] - y0] / e
        else:
            pts = np.c_[np.r_[600, z, 600] - z0, np.r_[y[0], y, y[-1]] - y0] / e
        cv2.fillPoly(m, [np.round(pts).astype(np.int32)], 1)
        d = cv2.distanceTransform(1 - m, cv2.DIST_L2, 5) - cv2.distanceTransform(m, cv2.DIST_L2, 5)
        q.open_ = (cv2.GaussianBlur(d, (0, 0), 1.5) * e, y0, z0)
    d, y0, z0 = q.open_
    look = lambda a, u, v: a[np.clip(np.round(v).astype(int), 0, a.shape[0] - 1), np.clip(np.round(u).astype(int), 0, a.shape[1] - 1)]
    py = P[..., 1]
    behind = look(d, (P[..., 2] - z0) / e, (py - y0) / e)
    if "open" in k and "foot" not in k:
        if not hasattr(q, "ahead_"):  # the opening seen from ahead, the same way
            o_ = np.array(k["open"], float)
            r_, h_ = o_[:, 0], (o_[:, 2] - o_[:, 1]) / 2 if o_.shape[1] == 3 else o_[:, 1]
            r_, h_ = np.r_[r_[0] - 2, r_, max(r_[-1] + 1, C["body"]["top"] + 14, C["head"]["bottom"] + 6)], np.r_[0, h_, h_[-1]]
            y1, x1 = Yr(r_[-1]) - 60, -260.0
            m = np.zeros((int((Yr(r_[0]) - y1 + 160) / e), int(520 / e)), np.uint8)
            cv2.fillPoly(m, [np.round(np.c_[np.r_[h_, -h_[::-1]] * MM - x1, np.r_[Yr(r_), Yr(r_[::-1])] - y1] / e).astype(np.int32)], 1)
            d = cv2.distanceTransform(1 - m, cv2.DIST_L2, 5) - cv2.distanceTransform(m, cv2.DIST_L2, 5)
            q.ahead_ = (cv2.GaussianBlur(d, (0, 0), 3) * e, y1, x1)
        d, y1, x1 = q.ahead_
        row = FLOOR - py / MM
        loose = np.maximum(1 - st(row, C["head"]["brow"] - 5, C["head"]["brow"] + 35), st(row, C["head"]["chin"] - 5, C["head"]["chin"] + 25))
        far = z.min() - 4  # only the front of the hood is cut so
        behind = np.minimum(behind + 80 * loose, look(d, (P[..., 0] - x1) / e, (py - y1) / e) + 120 * (1 - st(P[..., 2], far - 14, far)))
    out = q.solid(P)
    a = np.array(k["half"], float)
    o = np.argsort(y)
    i = q.locate(P)[0]
    j = q.at(i)
    mid, wide = -j[..., 0], (j[..., 4] + j[..., 5]) / 2
    zr = np.interp(P[..., 1], y[o], z[o])
    xr = np.interp(FLOOR - P[..., 1] / MM, a[:, 0], a[:, 1]) * MM
    t = np.clip((P[..., 2] - mid) / np.maximum(zr - mid, 12), 0, 1.5)
    low = 1 - st(P[..., 1], Yr(a[0, 0]) - 95, Yr(a[0, 0]) - 5)  # round over the brow, where the hood is one cloth, and straight beside the face
    lean = low + (1 - low) * np.minimum(t / np.sqrt(np.maximum(1 - t**2, 1e-6)), 6)  # how fast it comes in, so that the cloth is as thick there as anywhere
    t = t * low + (1 - np.sqrt(1 - np.minimum(t, 1) ** 2) + 6 * np.maximum(t - 1, 0)) * (1 - low)
    on = st(P[..., 1], Yr(a[-1, 0]) - 6, Yr(a[-1, 0]) + 6) * (1 - st(P[..., 1], Yr(a[0, 0]) - 34, Yr(a[0, 0]) + 14))  # it comes in to that width little by little under the brow, or the edge has a corner there
    x = wide - np.maximum(wide - xr, 0) * t * on
    out = np.maximum(out, np.where(on > 0, (np.abs(P[..., 0]) - x) / np.sqrt(1 + (lean * np.maximum(wide - xr, 0) * on / np.maximum(zr - mid, 12)) ** 2), -99))
    deep = k.get("deep", 30)
    if isinstance(deep, list):
        deep = np.interp(FLOOR - P[..., 1] / MM, *np.array(deep, float).T)
    inside = np.maximum(out + k.get("wall", 7), behind - deep)
    hollow = np.minimum(behind, inside) - np.maximum(8 - np.abs(behind - inside), 0) ** 2 / 32  # its edge is rounded: a knife's edge comes out as a saw
    return np.maximum(out, -hollow), out, behind
