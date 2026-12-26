# The pictures laid on each level: colour, fine shape and sheen. py bake.py
from shape import *
import trimesh
from scipy.spatial import cKDTree

from label import parts
from raster import raster, frame, to_tangent, pad, reach, unfolded
from touch import places, share, touched
from who import TINTS, draw

t0 = time.time()
K = cams()
M = trimesh.load(W + "solid.ply", process=False)
SV, SN, SF = np.array(M.vertices), np.array(M.vertex_normals), np.array(M.faces)
part = np.load(W + "label.npz")["part"]
HD = C["head"]
NEAR = HD.get("closeup", HD["bottom"])  # the row down to which the close-ups of the head are used
for v in ("front", "back", "left") if C.get("calm") else ():  # clothes painted in hard streaks: their light and dark drawn this much of the way together, with seams, edges and weave kept
    c = K[v]
    lab = cv2.cvtColor(c.img.astype(np.float32) / 255, cv2.COLOR_BGR2LAB)
    fine = cv2.GaussianBlur(lab, (0, 0), 1.6)
    s = cv2.resize(fine, None, fx=0.5, fy=0.5, interpolation=cv2.INTER_AREA)
    for _ in range(3):
        s = cv2.bilateralFilter(s, 31, 16, 11)
    rows = c.uv(np.array([[0, Yr(HD["bottom"] + k), 0.0] for k in (0, 30)]))[1]  # the head is left as it is
    lab -= (fine - cv2.resize(s, (c.w, c.h))) * (C["calm"] * st(np.arange(c.h), *rows))[:, None, None].astype(np.float32)
    c.img = (cv2.cvtColor(lab, cv2.COLOR_LAB2BGR) * 255).clip(0, 255).astype(np.uint8)
    if v == "left" and K["right"].name.endswith("*"):
        K["right"].img = c.img

# a close-up takes the whole picture's own light and tone, and keeps its fineness
for v in list(C["heads"]):
    c = K.get(v + "-head")
    if c is None:
        continue
    b = K[v]
    back = cv2.warpAffine(c.img, c.A, (b.w, b.h), flags=cv2.INTER_AREA | cv2.WARP_INVERSE_MAP).astype(np.float32)
    ok = (cv2.warpAffine(cv2.erode(c.mask.astype(np.uint8), np.ones((25, 25))), c.A, (b.w, b.h), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP) > 0) & b.mask
    w = ok.astype(np.float32)[..., None]
    bl = lambda a: cv2.GaussianBlur(a, (0, 0), 9).reshape(b.h, b.w, -1)
    gain = np.clip((bl(b.img.astype(np.float32) * w) + 1) / (bl(back * w) + 1), 0.6, 1.6)
    gain = np.where(bl(w) > 0.02, gain, 1).astype(np.float32)
    if HD.get("even"):  # one tone for the whole close-up, where the two pictures draw the hairline in different places and skin would be darkened like hair
        gain = np.broadcast_to(np.median(gain[ok], 0), gain.shape).astype(np.float32).copy()
    g = cv2.warpAffine(gain, c.A, (c.w, c.h), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    c.img = (c.img * g).clip(0, 255).astype(np.uint8)
    print(c.name, "tone against the whole picture", np.median(gain[ok], 0).round(2))
    if v == "left" and "right" not in C["heads"]:
        K["right-head"].img = c.img

SEEN = C["cloth"].get("seen", {}) if isinstance(C.get("cloth"), dict) else {}
for c in K.values():  # one cloth, painted a little brighter from one side than another: each picture's own colour of it, brought to the front's
    if c.view == "front" or c.view not in SEEN:
        continue
    own, want = np.array(SEEN[c.view], float), np.array(SEEN["front"], float)
    lab = cv2.cvtColor(c.img.astype(np.float32) / 255, cv2.COLOR_BGR2LAB)
    hue = np.degrees(np.arctan2(lab[..., 2], lab[..., 1])) - np.degrees(np.arctan2(own[2], own[1]))
    k = (1 - st(np.abs(hue), 7, 13)) * st(np.hypot(lab[..., 1], lab[..., 2]), 10, 20)
    lab *= 1 + (cv2.GaussianBlur(k.astype(np.float32), (0, 0), 1.0)[..., None] * (want / own - 1)).astype(np.float32)
    c.img = (cv2.cvtColor(lab, cv2.COLOR_LAB2BGR) * 255).clip(0, 255).astype(np.uint8)

if HD.get("light"):  # the light painted on the skin: the soft part of it drawn towards one tone, so that no picture leaves a stain beside another
    aim = None
    for name, c in sorted(K.items(), key=lambda k: k[0] != "front-head"):
        lab = cv2.cvtColor(c.img.astype(np.float32) / 255, cv2.COLOR_BGR2LAB)
        soft = lambda a, mm: cv2.GaussianBlur(a, (0, 0), mm / c.scale())
        hue = np.degrees(np.arctan2(lab[..., 2], lab[..., 1]))
        s = c.mask & (lab[..., 0] > 27) & (lab[..., 1] > 11) & (hue > 35) & (hue < 66) & (np.hypot(lab[..., 1], lab[..., 2]) > 18)
        if "head" in name:  # and where it shines
            s |= c.mask & (lab[..., 0] > 54) & (hue > 20) & (hue < 100) & (np.hypot(lab[..., 1], lab[..., 2]) > 9)
        s[max(int(c.uv(np.array([[0, Yr(NEAR + 4 if "head" in name else HD["bottom"] + 25), 0.0]]))[1][0]), 0) :] = False
        s = cv2.medianBlur(s.astype(np.uint8), 2 * int(1.2 / c.scale()) + 1)
        s = cv2.erode(s, np.ones((3, 3), np.uint8)).astype(np.float32)
        aim = np.median(lab[s > 0], 0) if aim is None else aim
        for wide_, much in ((10.0, 1.0), (4.0, 0.6)):  # the light over the whole face, then the dark rim a cheek is painted with
            w = soft(s, wide_)
            low = soft(lab * s[..., None], wide_) / (w[..., None] + 1e-3)
            lab = (lab + (aim - low) * np.array([1, 0.6, 0.6]) * HD["light"] * much * (st(w, 0.05, 0.3) * soft(s, 0.5))[..., None]).astype(np.float32)
        c.img = (cv2.cvtColor(lab, cv2.COLOR_LAB2BGR) * 255).clip(0, 255).astype(np.uint8)


def pick(a, u, v, o=cv2.INTER_LINEAR):
    n = len(u)
    if not n:
        return np.zeros((0, *a.shape[2:]), a.dtype)
    w = 4096
    q = (-n) % w
    u, v = (np.pad(k, (0, q)).reshape(-1, w).astype(np.float32) for k in (u, v))
    r = np.concatenate(
        [cv2.remap(a, u[k : k + 4000], v[k : k + 4000], o, borderMode=cv2.BORDER_REPLICATE).reshape(-1, *a.shape[2:]) for k in range(0, len(u), 4000)]
    )
    return r[:n]


arm = np.isin(part, (2, 3))
for n, c in K.items():  # what each picture could see, how far inside the outline, and the slopes turned to the world
    side = c.view in ("left", "right")
    fc = SF[~arm[SF].any(1)] if side else SF
    u, v, h = c.uv(SV)
    s_ = min(1.0, 700.0 / c.h * 2)
    Z, _ = zbuf(np.stack([u * s_, v * s_, h], 1), fc, SN, int(c.h * s_), int(c.w * s_))
    c.depth, c.ds = cv2.dilate(Z, np.ones((3, 3))), s_
    m = c.mask.copy()
    if n in ("left", "right"):
        e = C["armEnd"]
        q = np.zeros(m.shape, np.uint8)
        cv2.ellipse(q, (e[0], e[1]), (e[2] + 4, e[3] + 4), 0, 0, 360, 1, -1)
        c.hid = q.astype(np.float32)
        for q in C["views"].get(n, {}).get("hide", []):  # what this picture shows that another shows better, or in another place
            cv2.fillPoly(c.hid, [np.array(q, np.int32)], 1.0)
        rim = np.clip(cv2.distanceTransform((c.hid > 0).astype(np.uint8), cv2.DIST_L2, 5) / 24, 0, 1)
        c.hid = np.where(c.hid > 0, 0.6 + 0.4 * rim, 0).astype(np.float32)
        if "plain" not in C["views"].get(n, {}):
            m &= c.hid == 0
    if "head" in n:
        m[-12:] = m[:, :12] = m[:, -12:] = False
        for q in HD.get("hide", {}).get(c.view, []):  # an ear seen from behind, which the hair there would wear
            m &= cv2.fillPoly(np.zeros(m.shape, np.uint8), [np.array(q, np.int32)], 1) == 0
    if n == "back" and HD.get("hide", {}).get("whole") and "back-head" in K:  # and the same ear in the picture of the whole back
        for q in HD["hide"]["back"]:
            q = cv2.transform(np.array([q], np.float32), cv2.invertAffineTransform(K["back-head"].A))[0]
            m &= cv2.dilate(cv2.fillPoly(np.zeros(m.shape, np.uint8), [np.round(q).astype(np.int32)], 1), np.ones((5, 5), np.uint8)) == 0
    if "head" in n and n != "front-head" and not HD.get("grey"):  # the ground showing between knot and neck is not hair, but grey hair looks like it
        q = cv2.cvtColor(cv2.GaussianBlur(c.img, (0, 0), 1.5).astype(np.float32) / 255, cv2.COLOR_BGR2LAB)
        g_ = np.linalg.norm((q - np.median(q[:40, :200].reshape(-1, 3), 0)) * [1, 1.6, 1.6], axis=-1) < 12
        g_ = cv2.morphologyEx(g_.astype(np.uint8), cv2.MORPH_OPEN, np.ones((5, 5), np.uint8)) > 0
        g_[:, : 0 if n == "back-head" else int(c.w * 0.55)] = False
        m &= ~g_
    c.beard = None
    if HD.get("beard") and "head" not in n and n != "back":  # where the beard hangs before the chest, its paint is not the chest's
        c.beard = np.zeros((c.h, c.w), np.float32)
        for q in C["lumps"]:
            if FOUR and (q.get("with", "head") != "head" or (q.get("behind") and not side)):
                continue
            a = np.array(q["at"], float)
            r = np.interp(a[:, 0], F, c.rows)
            a, b = (a[:, 3], a[:, 4]) if side else (CX + a[:, 1] - a[:, 2], CX + a[:, 1] + a[:, 2])
            cv2.fillPoly(c.beard, [np.r_[np.c_[a - 6, r], np.c_[b + 6, r][::-1]].astype(np.int32)], 1.0)
    c.inn = cv2.distanceTransform(m.astype(np.uint8), cv2.DIST_L2, 5).astype(np.float32) * c.scale()
    if c.n is not None:
        L = cv2.cvtColor(c.img.astype(np.float32) / 255, cv2.COLOR_BGR2LAB)[..., 0]
        px = c.scale()
        bl = lambda a, s: cv2.GaussianBlur(a, (0, 0), max(s / px, 0.5))
        hgt = np.clip(bl(L, 0.6) - bl(L, 5), -9, 9) * (0.022 if "head" in n else 0.05)
        q = c.n.copy()
        q[..., 0] -= cv2.Sobel(hgt, cv2.CV_32F, 1, 0, scale=1 / 8) / px
        q[..., 1] += cv2.Sobel(hgt, cv2.CV_32F, 0, 1, scale=1 / 8) / px
        q = q - np.stack([bl(c.n[..., k], 5.0) for k in range(3)], -1)
        if C.get("calm") and "head" not in n:
            q[..., :2] *= 1 - C["calm"] / 2
        x, y, z = q[..., 0], q[..., 1], q[..., 2]
        c.wn = np.stack({"front": (x, y, z), "back": (-x, y, -z), "left": (z, y, -x), "right": (-z, y, -x)}[c.view], -1).astype(np.float32)
        if c.R is not None:
            c.wn = c.wn @ c.R.astype(np.float32)
print("pictures ready %.0f s" % (time.time() - t0), flush=True)
q = np.arange(0, len(SV), 60)
wide = cKDTree(SV[q])
WN = SN[q]
_, i = wide.query(SV[q], k=90, distance_upper_bound=60.0, workers=4)
WN = unit((np.concatenate([WN, np.zeros((1, 3))])[i]).sum(1))  # which way the cloth faces with its folds left out
CO = HD.get("collar")


def cloth(P, pt):
    """Round the sides and back of the neck: 1 skin, 2 linen, 3 bodice, 0 where the pictures are left to say. Also how far to the nearest edge."""
    out, d = np.zeros(len(P), int), np.full(len(P), 99.0)
    if CO is None:
        return out, d
    x, z = P[:, 0], P[:, 2] - CO["z"]
    a = np.degrees(np.arctan2(np.abs(x), z))
    rho = np.hypot(x, z)
    g = (a > CO["from"]) & np.isin(pt, (0, 1, 2, 3)) & (P[:, 1] < Yr(250)) & (P[:, 1] > Yr(CO["foot"]))
    e = np.array(CO["edge"], float)
    lo, hi = np.interp(a, e[:, 0], e[:, 1]), np.interp(a, e[:, 0], e[:, 2])
    low = (a > 110) & (P[:, 1] < Yr(CO["nape"]))
    out[g] = np.select([low, rho < lo, rho < hi], [3, 1, 2], 3)[g]
    g &= ~low
    d[g] = (rho - hi)[g]
    return out, d


if CO:  # what each picture shows there, judged by colour and kept clear of the edges
    for n, c in K.items():
        q = cv2.cvtColor(cv2.GaussianBlur(c.img, (0, 0), max(0.5 / c.scale(), 0.6)).astype(np.float32) / 255, cv2.COLOR_BGR2LAB)
        q = np.stack([np.linalg.norm((q - np.array(k)) * [0.6, 1.4, 1], axis=-1) for k in CO["colours"]], -1).argmin(-1) + 1
        q = cv2.medianBlur(q.astype(np.uint8), 2 * int(round(2.2 / c.scale())) + 1)
        e = max(1, int(round(0.9 / c.scale())))
        c.cloth = sum(k * cv2.erode((q == k).astype(np.uint8), np.ones((2 * e + 1,) * 2, np.uint8)) for k in (1, 2, 3)).astype(np.float32)


SEAM = np.radians(53)  # how far round from a picture's middle it is still trusted for a sleeve or a mantle


def pixels(a, u, v, what):
    return pick(a.astype(np.float32) if what != "img" else a, u, v, cv2.INTER_CUBIC if what == "img" else cv2.INTER_LINEAR).astype(np.float32)


def outward(P, q):
    """Which points lie on the side of an arm that is away from the body."""
    d = P - q.A
    d = d - (d @ q.T)[:, None] * q.T
    return d[:, 0] * np.sign(q.A[0]) > 0


def turned(P, pt, what):
    """Cloth no picture saw squarely: the front and back pictures carried on round the side, mirrored at the seam, instead of smeared."""
    out, sure = np.zeros((len(P), 3), np.float32), np.ones(len(P), np.float32)
    for k, name in ((0, "body"), (2, "armL"), (3, "armR")):
        s = np.flatnonzero(pt == k)
        if not len(s):
            continue
        q = LOFTS[name]
        i, th, _ = q.locate(P[s])
        i = i.clip(0, q.ns - 1)
        ahead = unit(DIR["front"] - DIR["front"] @ q.T * q.T)
        across = np.cross(q.T, ahead)
        d = np.cos(th)[:, None] * q.E1 + np.sin(th)[:, None] * q.E2
        round_ = np.arctan2(d @ across, d @ ahead)
        share = 1 - (st(np.abs(round_), 0.87, 1.05) if k == 0 else st(np.abs(round_), 1.48, 1.66))
        got = np.zeros(len(s), np.float32)
        plate = C["arm"].get("fold") if k else None
        if plate:  # a shoulder plate's rim and its pale edge are left out: past the second angle it turns back, and reaches the first where front meets back
            e = np.array(plate["at"], float)
            lo, hi = (np.radians(np.interp(i * q.step - C["arm"]["over"], e[:, 0], e[:, n])) for n in (1, 2))
            outer = outward(P[s], q)
            if "below" in plate:  # a cape lies over the shoulder: only the sleeve under its hem is painted so
                outer &= i * q.step - C["arm"]["over"] > plate["below"]
            past = plate["from"] + C["arm"]["over"] - i * q.step  # and at its root it is read from beyond the rim
            i = i + np.where(outer, st(np.abs(np.abs(round_) - np.pi / 2), np.pi / 2 - hi, np.pi / 2 - hi - 0.35) * np.maximum(past, 0) / q.step, 0)
        for view, w in (("front", share), ("back", 1 - share)):
            c = K[view]
            a = round_ if view == "front" else (round_ % (2 * np.pi)) - np.pi
            far = np.abs(a) > SEAM
            a2 = np.where(far, np.sign(a) * (2 * SEAM - np.abs(a)), a)
            if plate:
                far = np.where(outer, np.abs(a) > hi, far)
                a2 = np.where(outer, np.where(far, np.sign(a) * (hi - (np.abs(a) - hi) * (hi - lo) / (1.66 - hi)), a), a2)
            b = a2 if view == "front" else a2 + np.pi
            r2 = np.cos(b)[:, None] * ahead + np.sin(b)[:, None] * across
            o = q.at(i)
            P2 = (
                q.A + (i * q.step)[:, None] * q.T + o[:, :1] * q.E1 + o[:, 1:2] * q.E2 + r2 * q.look(i, np.arctan2(r2 @ q.E2, r2 @ q.E1) % (2 * np.pi))[:, None]
            )
            u, v, _ = c.uv(P2)
            val = pixels(getattr(c, what), u, v, what)
            if plate and what == "img":  # with its scars wiped off, or every one of them would show twice
                if not hasattr(c, "wiped"):
                    c.wiped = cv2.medianBlur(c.img.clip(0, 255).astype(np.uint8), plate["wipe"])
                e = (outer * st(np.abs(a), hi, hi + 0.12) * (1 - st(i * q.step - C["arm"]["over"], plate["at"][-2][0], plate["at"][-1][0])))[:, None].astype(np.float32)
                val = val * (1 - e) + pixels(c.wiped, u, v, what) * e
            if what != "img":  # the slopes turn with the cloth
                t2, t1 = np.cross(q.T, r2), np.cross(q.T, d)
                val = (val * r2).sum(1)[:, None] * d + (val * t2).sum(1)[:, None] * t1 * np.where(far, -1, 1)[:, None] + (val @ q.T)[:, None] * q.T
            w = (w + 1e-4) * (st(pick(c.inn, u, v), 1, 4) + 1e-6)  # where one picture has nothing to say the other fills in
            out[s] += (val * w[:, None]).astype(np.float32)
            got += w.astype(np.float32)
        out[s] /= got[:, None]
        sure[s] = st(got, 0, 0.02) if EVEN else 1  # where neither picture has the cloth it is left to what lies beside it
    return out, sure


def lid(P, what):
    """The top of a mantle, which no picture sees: the back picture laid flat on it, from the row lid.row."""
    c = K["back"]
    q, down = C["body"]["lid"], (P[:, 2] - P[:, 2].min()) / MM
    if "tall" in q:  # fur that is not tall enough in the picture is folded back and forth
        down = q["tall"] - np.abs(down % (2 * q["tall"]) - q["tall"])
    out = P[:, 0]
    if q.get("arms"):  # and over the shoulders it is laid along the slope, not stretched down it
        out = np.sign(out) * (np.abs(out) + np.maximum(Yr(C["body"]["top"]) - P[:, 1], 0))
    out = out / MM * q.get("in", 1)
    if "wide" in q:  # and it is folded across as well, where the picture has no more of it to either side
        out = q["wide"] - np.abs((out - q["wide"]) % (4 * q["wide"]) - 2 * q["wide"])
    if "band" in q:  # or it is taken from beside the hood that hangs down the middle, between these two distances from the middle line
        lo, wide = q["band"][0], q["band"][1] - q["band"][0]
        out = np.sign(out) * (lo + wide - np.abs(np.abs(out) % (2 * wide) - wide))
    val = pixels(getattr(c, what), c.cx - out, q["row"] + down, what)
    return val if what == "img" else np.stack([val[:, 0], -val[:, 2], -val[:, 1]], 1)


def whorl(P, what):
    """The crown of a bare head, which no picture sees: the back of the head laid flat on it, its whorl at head.whorl.z and its locks running forward."""
    c, q = K["back-head"], HD["whorl"]
    val = pixels(getattr(c, what), q["at"][0] + P[:, 0] / c.scale(), q["at"][1] + (P[:, 2] - q["z"]) / c.scale(), what)
    return val if what == "img" else np.stack([-val[:, 0], -val[:, 2], -val[:, 1]], 1)


def strapped(P, N, v):
    """Where a side picture is looked up so that a strap drawn level across it runs on from the slant it has in front and behind."""
    q = C["body"]["strap"]
    (x0, r0), (x1, r1) = q["line"]
    fall = (r1 - r0) / (x1 - x0)
    c = np.clip(v + r0 + (CX + P[:, 0] / MM - x0) * fall - (FLOOR - P[:, 1] / MM), q["at"] - 44, q["at"] + 16)  # its middle, as a row of the side picture
    half = q["wide"] / 2
    up = half * np.sqrt(1 + (fall * N[:, 2]) ** 2 / (N[:, 0] ** 2 + N[:, 2] ** 2 + 1e-6))
    top, foot = q["between"]
    return np.select(
        [(v <= top) | (v >= foot), v < c - up, v <= c + up],
        [v, top + (v - top) * (q["at"] - half - top) / np.maximum(c - up - top, 1), q["at"] + (v - c) * half / up],
        foot - (foot - v) * (foot - q["at"] - half) / np.maximum(foot - c - up, 1),
    )


def ridge(P, what):
    """The top of the shoulders, which no picture sees squarely: what the front and the back show just under their outline, carried over to meet."""
    s = (np.isin(part, (0, 2, 3)) if C["body"]["ridge"].get("arms") else part == 0) & (SV[:, 1] > Yr(C["body"]["ridge"]["foot"] + 40))
    x, y, z = SV[s].T
    at = np.arange(-240, 241, 4.0)
    i = np.round((x + 240) / 4).astype(int).clip(0, len(at) - 1)
    high = np.full(len(at), np.nan)
    for k in np.unique(i):
        high[k] = y[i == k].max()
    ok = np.isfinite(high)
    crest = np.array([np.median(z[(i == k) & (y > high[k] - 3)]) if ok[k] else np.nan for k in range(len(at))])
    high, crest = (np.interp(P[:, 0], at[ok], a[ok]) for a in (high, crest))
    q = C["body"]["ridge"]
    out, share = np.zeros((len(P), 3), np.float32), np.maximum(st(P[:, 2] - crest, -14, 14), 1 - st(np.abs(P[:, 0]), q["hair"], q["hair"] + 15))
    for view, w in (("front", share), ("back", 1 - share)):
        c = K[view]
        Q = P.copy()
        Q[:, 1] = np.minimum(P[:, 1], high - q["under"] * MM)
        if view == "front" and what == "img" and q.get("other"):  # a braid hangs over this shoulder, so it takes the front of the other one
            Q[:, 0] = np.where(np.sign(P[:, 0]) == q["other"], -P[:, 0], P[:, 0])
        u, v, _ = c.uv(Q)
        out += (pixels(getattr(c, what), u, v, what) * w[:, None]).astype(np.float32)
    return out


def look(P, N, pt, what):
    """Every picture's word on each point, a block of them at a time, since all at once they fill the memory."""
    n, own = 1 << 20, ("edge", "skin", "pull")
    if len(P) <= n or C["body"].get("lid"):  # a lid is laid from the hindmost of all its points
        return look_at(P, N, pt, what)
    acc, wt, kept = np.zeros((len(P), 3), np.float32), np.zeros(len(P), np.float32), {k: [] for k in own}
    for i in range(0, len(P), n):
        acc[i : i + n], wt[i : i + n] = look_at(P[i : i + n], N[i : i + n], pt[i : i + n], what)
        for k in own:
            if hasattr(look, k):
                kept[k].append(getattr(look, k))
    for k in own:
        if kept[k]:
            setattr(look, k, np.concatenate(kept[k]))
    return acc, wt


def look_at(P, N, pt, what):
    """Every picture's word on each point, weighed by how squarely it saw it."""
    leg = NEW & np.isin(pt, (4, 5))
    PV = P
    if NEW:  # the fringe of the hem hangs in front of the legs, so just under it the leg is looked up a little lower
        under = Yr(C["body"]["hem"] + C["body"].get("fringe", 26))
        PV = P.copy()
        PV[leg, 1] = np.minimum(P[leg, 1], 2 * under - P[leg, 1])
    best = np.zeros(len(P), np.float32)
    behind = np.zeros(len(P), bool)
    on, hair_ = lump(P), lump(P, "head")
    for q in C.get("lumps", []):  # what a beard hides is taken to go on as it does beside it
        if q.get("with", "head") != "head":
            continue
        a = np.array(q["at"], float)
        row = FLOOR - P[:, 1] / MM
        mid, half = np.interp(row, a[:, 0], a[:, 1]) * MM, np.interp(row, a[:, 0], a[:, 2]) * MM + (14 if HD.get("beard") else 5)
        s = ~on & (row > HD["neck"]) & (row < a[-1, 0]) & (np.abs(P[:, 0] - mid) < half) & np.isin(pt, (0, 1)) & (P[:, 2] > 0)
        s &= P[:, 2] < (K["left"].cx - np.interp(row, a[:, 0], a[:, 4])) * MM + 8
        PV[s, 0] = np.where(P[s, 0] > mid[s], 1, -1) * (half[s] + 0.25 * (half[s] - np.abs(P[s, 0] - mid[s]))) + mid[s]
        behind |= s
    acc, wt = np.zeros((len(P), 3), np.float32), np.zeros(len(P), np.float32)
    near_ = st(P[:, 1], Yr(NEAR + 4), Yr(NEAR - 14))
    long_ = HD.get("beard")  # a beard that hangs below the close-ups' row is still painted from them, down to this one
    if long_:
        near_ = np.where(hair_, st(P[:, 1], Yr(long_ + 4), Yr(long_ - 14)), near_)
    b = pt == 0
    Nw = N.copy()
    if EVEN:
        d_, i_ = wide.query(P[b], k=12, workers=4)
        d_ = np.exp(-((d_ / 14.0) ** 2)) + 1e-9
        Nw[b] = unit(N[b] * 0.15 + unit((WN[i_] * d_[..., None]).sum(1)))
    else:
        Nw[b] = unit(N[b] * 0.15 + WN[wide.query(P[b], workers=4)[1]])
    hd = pt == 1
    e0, e1 = HD.get("front", [[0.28, 0.48], [0.56, 0.76]])
    k = st(FLOOR - P[:, 1] / MM, HD["brow"] + 8, HD["brow"] + 34)
    lo, hi = e0[0] + (e1[0] - e0[0]) * k, e0[1] + (e1[1] - e0[1]) * k
    ahead = np.where(hd, 1 - st((N[:, 2] - lo) / (hi - lo), 0, 1) * st(P[:, 2], -40, 0), 1.0)
    s = np.flatnonzero(lump(P))  # a beard or a braid is round, and seen whole from ahead, so the side pictures only finish it
    ahead[s] = 1 - st(N[s, 2], *HD.get("beside", [0.1, 0.35]))
    hung = np.zeros(len(P))
    for q in C.get("lumps", []):
        if q.get("sides"):  # down to this row, hair that hangs behind, which only the side pictures see
            s = np.flatnonzero(np.abs(P[:, 0]) < C.get("lumpReach", 90))
            s = s[LOFTS[q["name"]].solid(P[s]) < 3] if len(s) else s
            ahead[s] = 1
            hung[s] = st(P[s, 1], Yr(q["sides"] + 55), Yr(q["sides"] - 12)) if REAL else P[s, 1] > Yr(q["sides"])
    shl = st(P[:, 1], *[Yr(NEAR - q) for q in HD.get("sides", [20, 42])])  # above which row the side close-ups are used
    if long_:
        shl = np.where(hair_, 1.0, shl)
    BN = HD.get("bun")
    inb = np.zeros(len(P), bool)
    if BN:
        bc, br = (
            np.array(
                [BN["x"], Yr(np.interp(BN["at"][1], C["views"]["left"]["rows"], C["views"]["front"]["rows"])), (C["views"]["left"]["cx"] - BN["at"][0]) * MM]
            ),
            np.array(BN["r"], float),
        )
        qb = (P - bc) / br
        inb = hd & (np.linalg.norm(qb, axis=1) < 1.09) & (P[:, 2] < bc[2] + 12)
    cl, _ = cloth(P, pt)
    caped = np.zeros(len(P), bool)
    if "below" in C["arm"].get("fold", {}):  # the cape over a shoulder, down to its hem on the sleeve, is painted from the side like the body
        for k, n in ((2, "armL"), (3, "armR")):
            s = np.flatnonzero(pt == k)
            caped[s] = LOFTS[n].locate(P[s])[0] * LOFTS[n].step - C["arm"]["over"] < C["arm"]["fold"]["below"]
    covered, PF, hooded_ = np.zeros(len(P), bool), PV, np.zeros(len(P), bool)
    if REAL and "hood" in HD:  # the head beside the edge of a hood: a picture from the side would put the hood's edge on it
        s = np.flatnonzero(hd)
        _, out, behind_ = hooded(P[s], LOFTS["head"])
        covered[s] = (out < -4) & (behind_ > -HD["hood"].get("clear", 10))
        hooded_[s] = (out > -3) & (behind_ > 2)  # its own cloth is not read near its painted outline, which is dark
        look.edge = np.ones(len(P), bool)  # what lies by the hood or under the chin
        look.edge[s] = (behind_ > -14) | (P[s, 1] < Yr(HD["chin"]))
        s = s[(cKDTree(CLOSE).query(P[s], distance_upper_bound=4.0, workers=4)[0] < 4) & (P[s, 2] > -40) & ~((out > -3) & (behind_ > 1)) & ~lining(P[s], Nw[s], out, behind_)]  # cloth that lies on a temple is cloth
        half, mid_ = np.array(HD["hood"].get("open", HD["hood"]["half"]), float), HD["brow"] + 30.0  # and from ahead, what the painted hood covers is taken from just inside its opening
        PF, k, still = PV.copy(), np.ones(len(s)), np.ones(len(s), bool)
        for t in np.arange(1, 0.4, -0.01):
            row, x = mid_ + (FLOOR - P[s, 1] / MM - mid_) * t, np.abs(P[s, 0]) / MM * t
            k[still] = t
            edge = np.interp(row, half[:, 0], half[:, 1])
            if half.shape[1] == 3:  # said as two columns of the front picture, for a hood that hangs to one side
                edge = np.where(P[s, 0] < 0, CX - edge, np.interp(row, half[:, 0], half[:, 2]) - CX)
            aside = np.array(HD["hood"].get("soft", 0), float)  # columns, or [[row, columns], ...]: few by the brows, or their ends are lost
            still &= (row < half[0, 0] + 6) | (x > edge - np.maximum(8, aside if aside.ndim < 2 else np.interp(row, aside[:, 0], aside[:, 1])))
        PF[s, 0], PF[s, 1] = P[s, 0] * k, Yr(mid_ + (FLOOR - P[s, 1] / MM - mid_) * k)
        look.skin, look.pull = np.zeros(len(P), bool), np.zeros(len(P))  # which of it is skin, and how far each place was drawn in
        look.skin[s], look.pull[s] = True, 1 - k
    rim = np.where(hd, LOFTS["head"].locate(P)[1], np.nan) if REAL and "rim" in HD else None
    for n, c in K.items():
        a_ = getattr(c, what, None)
        if a_ is None:
            continue
        big = "head" in n
        side = c.view in ("left", "right")
        share = near_ * (shl if side else 1.0) if big else (1 - near_ if n + "-head" in K else np.ones(len(P)))
        f = Nw @ c.dir
        own = leg & (pt == {"left": 4, "right": 5}.get(c.view, -1))
        inner = own & (f < 0)  # the inside of a leg is taken to look like its outside
        f = np.where(inner, -f, f)
        g = (share > 0) & (f > 0.05) & ~(side & np.isin(pt, (2, 3)) & ~caped)
        g = np.flatnonzero(g)
        if not len(g):
            continue
        u, v, h = c.uv(P[g])
        u, v = np.array(u), np.array(v)
        if NEW:
            u0, v0 = u, v
            u, v, _ = c.uv((PF if c.view == "front" else PV)[g], None if rim is None else rim[g])
            u, v = np.array(u), np.array(v)
        if inner.any() and "inside" in C["leg"]:  # and behind that it is what lies behind the plate on its outside
            s = np.flatnonzero(inner[g])
            e = np.interp(v[s], *np.array(C["leg"]["inside"]["behind"], float).T)
            u[s] = np.maximum(u[s], 2 * e - u[s])
        if n == C["body"].get("strap", {}).get("view"):
            s = np.flatnonzero(pt[g] == 0)
            v[s] = strapped(P[g[s]], Nw[g[s]], v[s])
        mend = C["views"].get(n, {}).get("plain")
        if mend:  # the body under an arm: plain cloth from elsewhere in the same picture, folded back and forth over it
            s = np.flatnonzero(((pt[g] == 0) | caped[g]) & (pick(c.hid, u0, v0) > 0.5))
            fold = lambda a, lo, hi: lo + np.abs((a - lo) % (2 * (hi - lo)) - (hi - lo))
            u[s], v[s] = fold(u0[s], mend[0], mend[2]), fold(v0[s], mend[1], mend[3])
            shade = np.ones(len(g), np.float32)
            shade[s] = 1 - 0.2 * st(pick(c.hid, u0[s], v0[s]), 0.5, 1)  # and it is darker there
        if BN and n == "back-head" and inb.any():
            s = inb[g]
            e = BN["back"]
            u0, v0 = u.copy(), v.copy()
            u[s], v[s] = e[0] - qb[g][s, 0] * e[2] * 0.82, e[1] - qb[g][s, 1] * e[3] * 0.82  # the knot as the back view draws it
        elif not NEW:
            u0, v0 = u, v
        vis = pick(c.depth, u0 * c.ds, v0 * c.ds) - h < (5 + 8 * hooded_[g] if big else C["views"].get(n, {}).get("near", 9))
        if rim is not None:  # a smooth helmet hides nothing of itself
            vis |= hd[g] & (P[g, 1] > Yr(np.array(HD["rim"]["lines"][-1]["at"], float)[:, 1].min())) & (N[g] @ c.dir > 0.2)
        vis |= inner[g] | (behind[g] & (c.view == "front"))
        if FOUR and mend:  # the plain cloth is for the body: a braid in front of a hidden place is left to the other pictures
            vis &= ~((pt[g] == 1) & (pick(c.hid, u0, v0) > 0.5))
        if C["leg"].get("clear") and side and hasattr(c, "hid"):  # nor is what hangs beside a leg painted on it
            vis &= ~(np.isin(pt[g], (4, 5)) & (pick(c.hid, u0, v0) > 0.5))
        if side:
            vis &= ~covered[g]
            if REAL and "hood" in HD:  # and the hood it shows is not the face's, though the face turns under it
                if not hasattr(c, "cowl"):
                    q = np.array(HD["hood"].get("seen", HD["hood"]["rim"]), float)
                    m = np.ones((K["left"].h, K["left"].w), np.uint8)
                    cv2.fillPoly(m, [np.round(np.r_[[[-9, q[0, 0]]], q[:, ::-1], [[-9, q[-1, 0]]]]).astype(np.int32)], 0)
                    m = cv2.dilate(m, np.ones((13, 13), np.uint8))
                    c.cowl = (m if c.A is None else cv2.warpAffine(m, c.A, (c.w, c.h), flags=cv2.INTER_NEAREST, borderMode=cv2.BORDER_REPLICATE)).astype(np.float32)
                vis &= ~((pt[g] == 1) & ~hooded_[g] & (pick(c.cowl, u, v) > 0.5))
        inn = pick(c.inn, u, v)
        best[g] = np.maximum(best[g], f[g] * vis * (inn > 3))
        w = (np.clip(f[g] - 0.05, 0, 1) ** (3.5 if side else 3)) * (0.8 if side else 1.0) * (st(inn, 1.6 if not big else 2.5, 6.0) if not (big and hooded_.any()) else np.where(hooded_[g], st(inn, 5, 20), st(inn, 2.5, 6.0))) * vis * share[g] * (
            ahead[g] if side else 1.0
        ) + 1e-6 * vis * (inn > 1.5)
        if inner.any() and "inside" in C["leg"]:  # the inside of a leg is painted by the front as far round as it sees it
            w = w * np.where(inner[g], 1 - st(Nw[g, 2], *C["leg"]["inside"]["turn"]), 1)
        if c.beard is not None:
            w = w * (on[g] | (pt[g] != 0) | (pick(c.beard, u, v) < 0.5))
        if hung.any() and c.view == "front":
            w = w * (1 - hung[g])
        w = w * ((cl[g] == 0) | (pick(c.cloth, u, v, cv2.INTER_NEAREST) == cl[g])) if CO else w
        get = lambda u: pixels(a_, u, v, what)
        val = get(u)
        if TINT and what == "img":
            val = val * 0.25 + np.array(TINTS[n], np.float32) * 0.75
        if mend and what == "img":
            val = val * shade[:, None]
        if what != "img" and inner.any():
            val = val * np.where(inner[g], [[-1], [1], [1]], 1).T.astype(np.float32)
        if n == "front-head" and HD.get("mirror") is True:  # "shape" leaves the paint as it is, for a scar on one side
            s = st(N[g][:, 0], 0.1, 0.3)[:, None].astype(np.float32)
            val = (
                val * (1 - s) + get(HD["eyes"][0][0] + HD["eyes"][1][0] - u) * ([1, 1, 1] if what == "img" else [-1, 1, 1]) * s
            )  # her right side stands for both
        acc[g] += (val * w[:, None]).astype(np.float32)
        wt[g] += w.astype(np.float32)
    acc /= np.maximum(wt, 1e-9)[:, None]
    if NEW:
        s0, s1 = np.full(len(P), 0.38, np.float32), np.full(len(P), 0.56, np.float32)
        if "fold" in C["arm"]:  # how squarely a picture must see the plate before it is taken at its word
            for k, n in ((2, "armL"), (3, "armR")):
                s = np.flatnonzero(pt == k)
                s = s[outward(P[s], LOFTS[n])]
                if "below" in C["arm"]["fold"]:
                    s = s[LOFTS[n].locate(P[s])[0] * LOFTS[n].step - C["arm"]["over"] > C["arm"]["fold"]["below"]]
                s0[s], s1[s] = C["arm"]["fold"]["seen"]
        s = np.flatnonzero(np.isin(pt, (0, 2, 3)) & (best < s1) & ~behind)
        k = (1 - st(best[s], s0[s], s1[s]))[:, None].astype(np.float32)
        if "shoulder" in C["body"]:  # above this row the side pictures show the shoulder themselves
            k *= np.where(pt[s] == 0, 1 - st(P[s, 1], Yr(C["body"]["shoulder"]), Yr(C["body"]["shoulder"] - 20)), 1)[:, None].astype(np.float32)
        val, sure = turned(P[s], pt[s], what)
        acc[s] = acc[s] * (1 - k) + val * k
        wt[s] = np.maximum(wt[s], k[:, 0] * 0.3) * (1 - k[:, 0] * (1 - sure))
        q = C["body"].get("ridge")
        if q:
            x = np.abs(P[:, 0])
            top = np.isin(pt, (0, 2, 3)) if q.get("arms") else pt == 0  # a plate's rim that runs over from the front to the back
            up = N[:, 1]
            if q.get("soft"):  # a sleeve sewn on makes a crease there: which way the shoulder faces without it, or paint changes at the seam
                s = np.flatnonzero(top & (P[:, 1] > Yr(q["foot"])) & (x > q["from"]) & (x < q["to"]))
                d_, i_ = wide.query(P[s], k=12, workers=4)
                up = up.copy()
                up[s] = np.maximum(up[s], unit((WN[i_] * (np.exp(-((d_ / 14.0) ** 2)) + 1e-9)[..., None]).sum(1))[:, 1])
            k = st(up, 0.45, 0.7) * st(P[:, 1], Yr(q["foot"]), Yr(q["foot"] - 16)) * top * st(x, q["from"], q["from"] + 10) * (1 - st(x, q["to"] - 8, q["to"]))
            if q.get("other"):  # but the braid itself, where it faces ahead, stays as the front shows it
                k = k * np.where(np.sign(P[:, 0]) == q["other"], 1 - st(N[:, 2], 0.1, 0.4), 1)
            s = np.flatnonzero(k > 0)
            if len(s):
                acc[s] = acc[s] * (1 - k[s, None]).astype(np.float32) + ridge(P[s], what) * k[s, None].astype(np.float32)
                wt[s] = np.maximum(wt[s], k[s] * 0.3)
        if "whorl" in HD:
            x, z0, z1 = HD["whorl"]["reach"]  # half its width, and where it ends behind and before
            k = 1 - st(np.hypot(P[:, 0] / x, (2 * P[:, 2] - z0 - z1) / (z1 - z0)), 0.8, 1)
            k *= (pt == 1) & ~on & (N[:, 1] > 0) & (P[:, 1] > Yr(HD["brow"]))
            s = np.flatnonzero(k > 0)
            acc[s] = acc[s] * (1 - k[s, None]).astype(np.float32) + whorl(P[s], what) * k[s, None].astype(np.float32)
            wt[s] = np.maximum(wt[s], k[s] * 0.3)
        q = C["body"].get("lid")
        if q:
            x, z = q["open"]
            up = st(N[:, 1], *q.get("up", (0.55, 0.85)))
            if "arms" in q:  # past these millimetres from the middle it comes down over the shoulder too
                k = st(np.abs(P[:, 0]), *q["arms"])
                up = up * (1 - k) + st(N[:, 1], 0.15, 0.5) * k
            k = (
                up
                * st(P[:, 1], Yr(q["down"]), Yr(q["down"] - 18))
                * (np.isin(pt, (0, 2, 3)) if q.get("arms") else pt == 0)
                * np.maximum(st(np.abs(P[:, 0]), x, x + 12), 1 - st(P[:, 2], z - 12, z))
            )
            if q.get("rest"):  # and whatever no picture shows between the mantle and the neck
                k = np.maximum(k, (wt < 0.02) * (P[:, 1] > Yr(q["down"])) * ((pt == 0) | (pt == 1) & (P[:, 1] < Yr(C["body"]["top"] + 12))) * (np.abs(P[:, 0]) > x * 0.75) * 0.01)
            s = np.flatnonzero(k > 0)
            own = np.where(FOUR & (wt[s] < 0.02), 1, k[s])[:, None]  # where no picture has it there is nothing to blend with
            acc[s] = acc[s] * (1 - own).astype(np.float32) + lid(P[s], what) * own.astype(np.float32)
            wt[s] = np.maximum(wt[s], k[s] * 0.3)
    return acc, wt


def lump(P, on=None):
    """Which points lie on a beard, a braid or anything else laid on by hand, or on those that go with the head alone."""
    out = np.zeros(len(P), bool)
    for q in C.get("lumps", []):
        if on and q.get("with", "head") != on:
            continue
        s = np.flatnonzero(np.abs(P[:, 0]) < C.get("lumpReach", 90))
        if len(s):
            out[s] |= LOFTS[q["name"]].solid(P[s]) < 3
    return out


def inside_cuff(P, pt):
    """How deep in the hollow end of a sleeve each point lies, 0 outside it and 1 well in."""
    out = np.zeros(len(P))
    if not C["arm"].get("cuff"):
        return out
    for k, n in ((2, "armL"), (3, "armR")):
        s, q = np.flatnonzero(pt == k), LOFTS[n]
        i, th, r = q.locate(P[s])
        within = r < q.look(i, th) - C["arm"]["cuff"]["wall"] * 0.55
        if "fold" in C["arm"] or FOUR:  # where a shoulder plate or a mantle sinks into the body is no cuff
            within &= i > q.ns / 2
        out[s] = within * st((q.ns - 1 - i) * q.step, -1, 16)
    return out


def dyed(lab):
    """How surely each point is the main cloth. cloth is [from, to] on the red-green scale, or {"ab": [a, b], "near": [sure, not]}."""
    k = C.get("cloth", [11, 17])
    if isinstance(k, dict):
        return 1 - st(np.linalg.norm(lab[:, 1:] - k["ab"], axis=1), *k["near"])
    return st(lab[:, 1], *k)


def stray(P, N, pt, c):
    """Paint that landed on the wrong part: a hand's skin on the sleeve's end, a sleeve's edge on the arm under it, an ear on loose hair."""
    out = np.zeros(len(P), bool)
    if not EVEN:
        return out
    lab = cv2.cvtColor((c[None] / 255).clip(0, 1).astype(np.float32), cv2.COLOR_BGR2LAB)[0]
    hue = np.degrees(np.arctan2(lab[:, 2], lab[:, 1]))
    skin = (lab[:, 0] > 34) & (lab[:, 1] > 9) & (hue > 30) & (hue < 66) & (np.hypot(lab[:, 1], lab[:, 2]) > 16)
    A = C["arm"]
    for k, n in ((2, "armL"), (3, "armR")):
        s, q = np.flatnonzero(pt == k), LOFTS[n]
        t = q.locate(P[s])[0] * q.step
        if "sleeve" in A:  # how far up from the hand the arm is surely covered, in millimetres
            out[s] |= skin[s] & (t > (q.ns - 1) * q.step - A["sleeve"])
        if "cap" in A:
            out[s] |= ~skin[s] & (t < A["cap"]["bare"]) & (N[s, 1] > 0.3)
    if "cap" in A:  # a short sleeve that ends on the shoulder: past x and above row it is all the main cloth
        s = (pt == 0) & (np.abs(P[:, 0]) > A["cap"]["x"]) & (P[:, 1] > Yr(A["cap"]["row"])) & (N[:, 1] > 0.2)
        q = s & (dyed(lab) < 0.35)
        s = np.flatnonzero(s & ~q)
        if q.any() and len(s):  # and the soft edge of what is wrong there goes with it
            q[s[cKDTree(P[q]).query(P[s], distance_upper_bound=5.0, workers=4)[0] < 5]] = True
        out |= q
    row = FLOOR - P[:, 1] / MM  # the shadow painted under a chin, on the skin that faces down there. A neck in the shade of a hood keeps its own, as does one with head.shade
    out |= (not ("hood" in HD or HD.get("shade"))) & (pt < 2) & (np.abs(row - HD["chin"] - 10) < 22) & (N[:, 1] < -0.15) & (lab[:, 0] < 46) & (P[:, 2] > 0) & ~(FOUR & lump(P))
    if "blue" in C:  # a picture set on blue ground: whatever is bluer than this is the ground
        out |= lab[:, 2] < C["blue"]
    for q in C.get("lumps", []):
        if q.get("sides") or (FOUR and q.get("behind") and q.get("with", "head") == "head"):
            s = np.flatnonzero(skin & (lab[:, 0] > 44) & (np.abs(P[:, 0]) < C.get("lumpReach", 90)))
            out[s[LOFTS[q["name"]].solid(P[s]) < 3]] = True
    return out


def lined(P):
    """The lining of a hood as the front close-up paints it round the head, with the head and the hem left out and filled in from beside them."""
    c, q = K["front-head"], np.load(W + "head.npz")
    k = 0.5  # half size is enough
    h, w = int(c.h * k), int(c.w * k)
    img = cv2.resize(c.img, (w, h), interpolation=cv2.INTER_AREA).astype(np.float32)
    u, v, _ = c.uv(q["v"])
    m = np.zeros((h, w), np.uint8)
    for t in np.stack([u, v], 1)[q["f"]] * k:
        cv2.fillConvexPoly(m, np.round(t).astype(np.int32), 1)
    lab = cv2.cvtColor(img / 255, cv2.COLOR_BGR2LAB)
    skin = np.median(lab[(m > 0) & (lab[..., 0] > 40)], 0)
    m |= ((np.hypot(lab[..., 1] - skin[1], lab[..., 2] - skin[2]) < 9) & (lab[..., 0] > 25)).astype(np.uint8)
    o = np.array(HD["hood"].get("open", HD["hood"]["half"]), float)
    a, b = (o[:, 1], o[:, 2]) if o.shape[1] == 3 else (CX - o[:, 1], CX + o[:, 1])
    y = Yr(o[:, 0])
    ring = np.concatenate([np.stack([(a - CX) * MM + 5, y, 0 * y], 1), np.stack([(b - CX) * MM - 5, y, 0 * y], 1)[::-1]])
    e = np.zeros((h, w), np.uint8)
    cv2.fillPoly(e, [np.round(np.stack(c.uv(ring)[:2], 1) * k).astype(np.int32)], 1)
    ok = ((e > 0) & (cv2.dilate(m, np.ones((5, 5), np.uint8)) == 0)).astype(np.float32)
    out, sum_ = np.zeros_like(img), np.zeros((h, w), np.float32)
    for wide in (2, 6, 18, 60):  # from as near as there is any
        g = cv2.GaussianBlur(ok, (0, 0), wide)
        by = np.clip(g * 3, 0, 1) * (1 - sum_)
        out += cv2.GaussianBlur(img * ok[..., None], (0, 0), wide) / (g[..., None] + 1e-4) * by[..., None]
        sum_ += by
    out /= sum_[..., None] + 1e-4
    u, v, _ = c.uv(P)
    return pick(out, u * k, v * k)


def bare(P, pt, c):
    """An open neck, where four pictures each paint a shadow of their own: its skin takes the tone most of what lies round it has. head.bare is [how wide, how much]."""
    wide, much = HD["bare"]
    row, turn = FLOOR - P[:, 1] / MM, np.degrees(np.abs(np.arctan2(P[:, 0], P[:, 2] + 10)))
    ear = HD["chin"] - 62 / MM  # the jaw climbs from the chin to under the ear
    jaw = np.interp(turn, [0, 28, 62, 88, 180], [HD["chin"] + 9, HD["chin"] + 4, HD["chin"] - 26 / MM, ear, ear])
    s = np.flatnonzero(np.isin(pt, (0, 1)) & (row > jaw - 4) & (row < HD["neck"] + 110) & (np.hypot(P[:, 0], P[:, 2] + 10) < 130))
    lab = cv2.cvtColor((c[s][None] / 255).clip(0, 1).astype(np.float32), cv2.COLOR_BGR2LAB)[0]
    q = (lab[:, 0] > 42) & (lab[:, 1] > 8) & (lab[:, 2] > 10) & (row[s] < HD["neck"] + 30)
    if q.sum() < 500:
        return c
    mid = np.median(lab[q], 0)
    off = np.hypot(*(lab[:, 1:] / np.maximum(lab[:, :1], 8) - mid[1:] / mid[0]).T)
    skin = st(lab[:, 0], 0.4 * mid[0], 0.52 * mid[0]) * (1 - st(off, 0.16, 0.24))
    a = np.flatnonzero(skin > 0.9)
    a = np.random.default_rng(2).choice(a, min(len(a), 40000), replace=False)
    cell, back = np.unique(np.floor(P[s] / 3).astype(int), axis=0, return_inverse=True)
    n = np.bincount(back.ravel())[:, None]
    at = np.stack([np.bincount(back.ravel(), P[s][:, k]) for k in range(3)], 1) / n
    near = cKDTree(P[s][a]).query_ball_point(at, wide, workers=4)
    tone = np.array([np.percentile(lab[a[i]], 62, axis=0) if len(i) > 12 else [np.nan] * 3 for i in near])  # a little lighter than the middle, for what is wrong there is dark
    good = np.isfinite(tone[:, 0])
    tree, said, tone = cKDTree(at[good]), tone[good], np.zeros((len(s), 3))
    for a in range(0, len(s), 1 << 18):  # a block at a time, or it fills the memory
        dd, i = tree.query(P[s[a : a + (1 << 18)]], k=16, workers=4)
        w_ = np.exp(-((dd / 6) ** 2)) + 1e-9
        tone[a : a + (1 << 18)] = (said[i] * w_[..., None]).sum(1) / w_.sum(1)[:, None]
    k = (much * skin * st(row[s], jaw[s] - 4, jaw[s] + 12) * (1 - st(row[s], HD["neck"] + 80, HD["neck"] + 110)))[:, None]
    lab = (lab * (1 - k) + tone * k).astype(np.float32)
    c = c.copy()
    c[s] = cv2.cvtColor(lab[None], cv2.COLOR_LAB2BGR)[0] * 255
    return c


def spread(P, c, Q):
    """The paint at some places carried to others so evenly that no edge shows where the nearest of them changes."""

    def cells(P, size, c=None):
        i = np.unique(np.floor(P / size).astype(int), axis=0, return_inverse=True)[1].ravel()
        n = np.bincount(i)[:, None]
        return [np.stack([np.bincount(i, a[:, k]) for k in range(3)], 1) / n for a in (P, c) if a is not None]

    A, ac = cells(P, 5.0, c)
    B = cells(Q, 4.0)[0]
    w = 1 / (np.linalg.norm(B[:, None] - A[None], axis=2) + 3) ** 4
    bc = w @ ac / w.sum(1)[:, None]
    dd, i = cKDTree(B).query(Q, k=min(12, len(B)), workers=4)
    w = np.exp(-((dd / 4) ** 2)) + 1e-9
    return (bc[i] * w[..., None]).sum(1) / w.sum(1)[:, None]


def done(names):
    """Lets go of what a level no longer needs, or two bakes do not fit in this machine's memory."""
    for n in names.split():
        globals().pop(n, None)


TINT = False  # who.py's question: which picture painted this?
LOFTS = parts()
if REAL:
    q = np.load(W + "head.npz")
    FLESH = q["v"][np.unique(np.r_[q["f"].ravel(), q["eyes"].ravel()])]
    FLESH = FLESH[FLESH[:, 1] > Yr(HD["neck"])]
    CLOSE = np.concatenate([q["v"], *(q["v"][q["f"]][:, k].mean(1) for k in ([0, 1], [1, 2], [2, 0], [0, 1, 2]))])  # the same skin with no gaps between its points
if os.environ.get("WHO"):

    def paint(P, N, pt, tinted):
        global TINT
        TINT = tinted
        c, w = look(P, N, pt, "img")
        return c, stray(P, N, pt, c) | (w < 2e-3)

    draw(os.environ["WHO"], SV, SN, SF, part, paint)
    raise SystemExit
tree = cKDTree(SV)
SIZE = [int(q) for q in os.environ.get("SIZE", "4096,2048,512").split(",")]
for lod, T in enumerate(SIZE):
    d = np.load(W + f"low{lod}.npz")
    v, n, f = unfolded(d, C["body"].get("unfold", False))
    v, n, uv, fp = v.astype(np.float32), n.astype(np.float32), d["uv"].astype(np.float32), d["part"]

    def lay(T):
        fid, ba = raster(uv.astype(np.float64), T)
        m = fid >= 0
        t = fid[m]
        b1, b2 = ba[m][:, :1], ba[m][:, 1:]
        mix = lambda a: a[f[t, 0]] * (1 - b1 - b2) + a[f[t, 1]] * b1 + a[f[t, 2]] * b2
        return m, t, mix(v), unit(mix(n)).astype(np.float32)

    m, t, P, N = lay(T)
    cl, edge = cloth(P, fp[t])
    far = (fp[t] * 9000.0 + cl * 2500.0 + lump(P) * 4000.0)[:, None]
    c, w = look(P, N, fp[t], "img")
    w[stray(P, N, fp[t], c)] = 0
    ok = w > 2e-3
    src = np.flatnonzero(ok)[:: max(1, ok.sum() // 400000)]
    bad = np.flatnonzero(~ok)
    if len(bad):
        dd, i = cKDTree(P[src] + far[src]).query(P[bad] + far[bad], k=6, workers=4)
        q = 1 / (dd + 1)
        fill = (c[src[i]] * q[..., None]).sum(1) / q.sum(1)[:, None]
        k = st(w[bad], 0, 2e-3)[:, None]
        low = np.clip(-N[bad, 1] - 0.5, 0, 0.5)[:, None]
        c[bad] = (c[bad] * k + fill * (1 - k)) * (1 - low * (0.5 if EVEN else 0.9))
    if REAL and "hood" in HD:  # what a hood hides has one soft tone from the skin or the cloth round it, with no edge or outline drawn along
        head_, value = fp[t] == 1, c.mean(1)
        by, clear = P[~head_ & (P[:, 1] > Yr(HD["bottom"] + 40))][::20], np.full(len(P), 16.0)  # how far each place is from the collar: the strip along it is as the collar is
        if len(by):
            clear[head_] = cKDTree(by).query(P[head_], distance_upper_bound=16.0, workers=4)[0].clip(0, 16)
        even = "soft" in HD["hood"]  # whether the shade beside the edge goes too, or only what no picture shows
        for kind in [look.skin] + [head_ & ~look.skin & (clear > 12) & (hooded(P, LOFTS["head"])[1] > -2.5)]:
            here = np.flatnonzero(kind & head_)
            flesh = kind is look.skin
            lost = here[(~ok[here] & look.edge[here]) | (look.pull[here] > 0)] if even or not flesh else here[~ok[here]]
            if not len(lost):
                continue
            far_ = cKDTree(P[lost[:: max(1, len(lost) // 40000)]]).query(P[here], distance_upper_bound=30.0, workers=4)[0]  # the shade painted beside an edge goes with it
            good = here[(w[here] > 0.05) & (far_ > ((10 if even else 3) if flesh else 4))]
            if len(good) < 500:
                continue
            good = good[value[good] > 0.62 * np.median(value[good])]
            good = np.random.default_rng(1).choice(good, min(len(good), 30000), replace=False)
            k = 1 - st(far_, *((2, 18) if flesh and even else (0.5, 6)))
            need, k = here[k > 0], k[k > 0, None]
            soft = spread(P[good].astype(float), c[good].astype(float), P[need].astype(float))
            c[need] = (c[need] * (1 - k) + soft * k).astype(np.float32)
    done("far dd i q fill src bad here lost far_ good need soft k")
    if REAL and "under" in HD.get("rim", {}):  # no picture sees a brim from below: it has the tone of its inside
        s = np.flatnonzero((fp[t] == 1) & (N[:, 1] < -0.2))
        th = LOFTS["head"].locate(P[s])[1] % (2 * np.pi) - np.pi
        s = s[np.abs(FLOOR - P[s, 1] / MM - np.interp(np.degrees(np.abs(th)), *np.array(HD["rim"]["lines"][-1]["at"], float).T)) < 14]
        s = s[cKDTree(CLOSE).query(P[s], distance_upper_bound=16.0, workers=4)[0] > 4]
        x, y = HD["rim"]["under"]
        k = st(-N[s, 1], 0.25, 0.5)[:, None]
        c[s] = c[s] * (1 - k) + np.median(K["front"].img[y - 5 : y + 6, x - 5 : x + 6].reshape(-1, 3), 0) * k
        done("th")
    if "bare" in HD:
        c = bare(P, fp[t], c).astype(np.float32)
    # the light painted into each picture taken off the cloth: every direction round her has the same middle tone
    th = np.arctan2(N[:, 0], N[:, 2])
    lab = cv2.cvtColor((c[None] / 255).clip(0, 1).astype(np.float32), cv2.COLOR_BGR2LAB)[0]
    red = dyed(lab) * (np.abs(N[:, 1]) < 0.8) * (P[:, 1] < Yr(HD["bottom"]))
    for g in ((2,), (3,), (0,)):
        s = np.flatnonzero(np.isin(fp[t], g) & (red > 0))
        k = (((th[s] / np.pi + 1) * 24).astype(int)) % 48
        all_ = np.median(lab[s], 0)
        mid = np.array([np.median(lab[s[k == j]], 0) if (k == j).sum() > 60 else all_ for j in range(48)])
        a = (th[s] / np.pi + 1) * 24 - 0.5
        j = np.floor(a).astype(int)
        e = (a - j)[:, None]
        off = all_ - (mid[j % 48] * (1 - e) + mid[(j + 1) % 48] * e)
        lab[s] += (off * red[s][:, None] * 0.85).astype(np.float32)
    c = cv2.cvtColor(lab[None].astype(np.float32), cv2.COLOR_LAB2BGR)[0] * 255
    c *= (1 - 0.28 * np.exp(-((edge / 1.6) ** 2)))[:, None]  # the bodice lies over the linen
    c *= (1 - 0.8 * inside_cuff(P, fp[t]))[:, None]
    done("lab th red far cl edge w off a e j mid all_ dd i fill src bad value here lost far_ good need soft k s")
    shade = np.ones(len(P), np.float32)  # how much of the light that comes from everywhere reaches each place
    hollow, HOLLOW = np.zeros(len(P), np.float32), None
    if REAL and "hood" in HD:  # inside a hood it is dark, and darker further in
        s = np.flatnonzero(fp[t] == 1)
        _, out, behind = hooded(P[s], LOFTS["head"])
        skin_ = cKDTree(CLOSE).query(P[s], distance_upper_bound=4.0, workers=4)[0] < 4
        soft = HD["hood"].get("lined")  # a lining that is seen: how dark it is far in, 1 for not at all
        neck_ = (out < -HD["hood"].get("wall", 7) - 6) & (P[s, 1] < Yr(HD["chin"] - 8))  # and the neck, which narrows into the collar
        inner = HD["hood"].get("inner")  # or a plain lining in the cloth's own tone, this light far in, with nothing drawn on it
        if soft or inner:  # but the back of the hollow stands off from it, or looks at it
            r = np.hypot(P[s, 0], P[s, 2] + 10) + 1e-6
            neck_ &= (cKDTree(CLOSE).query(P[s], distance_upper_bound=16.0, workers=4)[0] < 14) & ((N[s, 0] * P[s, 0] + N[s, 2] * (P[s, 2] + 10)) / r > -0.2)
        skin_ |= neck_
        skin_ &= ~lining(P[s], N[s], out, behind)
        cloth_ = out > -2.5
        tone_ = np.median(c[s[cloth_ & ok[s]]], 0) if (cloth_ & ok[s]).any() else np.array([40.0, 40, 40])
        top_ = Yr(float(np.interp(HD["hood"]["rim"][0][0], C["views"]["left"]["rows"], F))) if "rows" in C["views"]["left"] else Yr(HD["hood"]["rim"][0][0])
        k = (st(-out, 2.5, 5) * ~skin_ * (1 - st(P[s, 1], top_ + 8, top_ + 22)) * st(clear[s], 4, 15))[:, None]  # the crown was pressed in a little, and is no lining
        dark = tone_ * (0.16 + 0.44 * np.exp(-np.maximum(behind, 0) / 11))[:, None]
        if inner:
            dark = tone_ * (inner + (0.8 - inner) * np.exp(-np.maximum(behind, 0) / 35))[:, None]
        if soft:
            dark = lined(P[s]) * (soft + (1 - soft) * np.exp(-np.maximum(behind, 0) / 40))[:, None]
        c[s] = (c[s] * (1 - k) + dark * k).astype(np.float32)
        if inner:  # no light runs along it, and nothing of the picture's folds is left in it
            hollow[s] = k[:, 0]
            HOLLOW = cKDTree(P[s[k[:, 0] > 0.5]]) if (k > 0.5).any() else None
        if HD["hood"].get("ears") is False:  # where the ears were, there is hair
            q = np.load(W + "head.npz")
            d_ = cKDTree(q["v"][q["lab"] == 2]).query(P[s], distance_upper_bound=20.0, workers=4)[0]
            by_ = s[(d_ > 5) & (d_ < 20) & (k[:, 0] < 0.01) & (out < -2.5)]
            if len(by_) > 200:
                e = c[by_].mean(1)
                e = np.median(c[by_[e < np.percentile(e, 40)]], 0)
                d_ = ((1 - st(d_, 4, 8)) * (out < -2.5) * (1 - k[:, 0]))[:, None]
                c[s] = (c[s] * (1 - d_) + e * d_).astype(np.float32)
        dim = 1 - 0.78 * st(behind, *((-32, 6) if soft else (-20, 14))) * skin_ * st(-out, 2, 6)
        c[s] *= dim[:, None].astype(np.float32)
        shade[s] = dim * (1 - k[:, 0] * (1 - (0.62 + 0.3 * np.exp(-np.maximum(behind, 0) / 25) if soft or inner else 0.5 * np.exp(-np.maximum(behind, 0) / 9))))
    if NEW and "melt" not in C["leg"]:  # under the skirt it is dark, and no picture says what is there. leg.melt is for trousers, which have no underside
        k = st(-N[:, 1], 0.55, 0.8) * (fp[t] == 0) * st(P[:, 1], Yr(C["body"]["hem"] - 60), Yr(C["body"]["hem"] - 30))
        k = k[:, None].astype(np.float32)
        c = c * (1 - k) + np.median(c[fp[t] == 0], 0) * 0.3 * k
    if "touch" in C:
        c = touched(P, N, c, v, f, (fp[t] == 1) | lump(P), fp[t], fp)
    if REAL and "hair" in HD.get("hood", {}):  # long hair that hangs inside a hood, from so far ahead of its rim: no bare neck or ear shows behind it
        s = np.flatnonzero((fp[t] == 1) & (hollow < 0.01))
        _, out, _ = hooded(P[s], LOFTS["head"])
        l_, rim_ = C["views"]["left"], np.array(HD["hood"]["rim"], float)
        zr = np.interp(-P[s, 1], -Yr(np.interp(rim_[:, 0], l_["rows"], F)), (l_["cx"] - rim_[:, 1]) * MM)
        near = (out < -2.5) | (P[s, 2] > zr + 1.5)  # ahead of the rim there is no cloth
        s, zr = s[near], zr[near]
        x_ = np.abs(P[s, 0])
        row_ = FLOOR - P[s, 1] / MM
        a_ = st(zr + HD["hood"]["hair"] - P[s, 2], 0, 4) * st(row_, HD["brow"], HD["brow"] + 18) * np.maximum(1 - st(row_, HD["chin"] - 6, HD["chin"] + 4), st(x_, 38, 46))
        e = c[s].mean(1)
        if (a_ > 0.9).sum() > 200:
            tone = np.median(c[s[(a_ > 0.9) & (e < np.percentile(e[a_ > 0.9], 30))]], 0)
            w_ = np.arctan2(P[s, 0], P[s, 2] + 10) * 90 + 3 * np.sin(P[s, 1] / 45)  # strands
            strand = 1 + 0.16 * np.sin(w_ * 1.9 + 0.7 * np.sin(w_ * 0.43)) + 0.12 * np.sin(w_ * 4.1 + 1.3)
            a_ = (a_ * st(e, tone.mean() * 1.3 + 3, tone.mean() * 1.7 + 8))[:, None]
            c[s] = (c[s] * (1 - a_) + tone * strand[:, None] * a_).astype(np.float32)
    col = np.zeros((T, T, 3), np.uint8)
    col[m] = c.clip(0, 255)
    lab = cv2.cvtColor((c[None] / 255).clip(0, 1).astype(np.float32), cv2.COLOR_BGR2LAB)[0]
    y = P[:, 1]
    rows = FLOOR - y / MM
    skin = (rows < HD["bottom"] + 20) & (lab[:, 0] > 38) & (lab[:, 1] > 7) & (lab[:, 2] > 8) & (lab[:, 1] < 30) & ((lab[:, 0] > 52) | (rows > 150))
    hair = (rows < 236) & ~skin
    leather = ((rows > C["body"]["waist"] - 22) & (rows < C["body"]["waist"] + C["body"].get("belt", 200)) & (lab[:, 1] < 17) & (lab[:, 1] > 4) & (lab[:, 0] < 48)) | (
        rows > C["leg"]["shaft"] - 34
    )
    r = np.select([skin, hair, leather], [0.56, 0.84, 0.62], 0.90)
    metal = np.zeros(len(P))
    if C.get("steel"):  # grey plate: what it is told by, and how rough and how much of a metal it is
        k = C["steel"]
        bare_, tint = np.hypot(lab[:, 1] - k["ab"][0], lab[:, 2] - k["ab"][1]), np.hypot(lab[:, 1] - k["blue"][0], lab[:, 2] - k["blue"][1])
        plate = (rows > k["from"]) & (lab[:, 0] > 24) & ~lump(P)
        if "light" in k:  # grey wool and mail beside it are as grey, but not as light
            plate = plate * st(lab[:, 0], *k["light"])
        metal = plate * (1 - st(bare_, *k["near"]))
        r = np.where(lump(P), 0.84, r)
        r = r + (k["rough"] - r) * np.maximum(metal, (fp[t] > 1) * (fp[t] < 4) * plate * (1 - st(tint, *k["near"])) * (rows < k["to"]))
    c2 = K.get("front-head")
    if c2 is not None and "eyes" in HD:
        u, vv, _ = c2.uv(P)
        e = np.min([np.hypot((u - a) / 44, (vv - b) / 20) for a, b in HD["eyes"]], 0)
        r = np.where((e < 1) & (N[:, 2] > 0.2), 0.22 + 0.34 * st(e, 0.75, 1), r)
    r = r * (1 - hollow) + hollow
    done("c lab rows y skin hair leather plate bare_ tint u vv e s k tone tone_ strand w_ a_ x_ row_ zr near dark dim out behind skin_ neck_ cloth_ d_ by_ clear head_ P N t")
    at = reach(m)
    ro = np.full((T, T), 220, np.uint8)
    ro[m] = (r * 255).astype(np.uint8)
    ro = cv2.resize(pad(ro, m, at), (T // 4, T // 4), interpolation=cv2.INTER_AREA)
    me = np.zeros((T, T), np.uint8)
    me[m] = (metal * 255 * C.get("steel", {}).get("metal", 0)).astype(np.uint8)
    me = cv2.resize(pad(me, m, at), (T // 4, T // 4), interpolation=cv2.INTER_AREA) if C.get("steel") else np.zeros_like(ro)
    cv2.imwrite(W + f"col{lod}.png", pad(col, m, at))
    sh = np.full((T, T), 255, np.uint8)
    sh[m] = (shade * 255).astype(np.uint8)
    sh = cv2.resize(pad(sh, m, at), (T // 4, T // 4), interpolation=cv2.INTER_AREA)
    cv2.imwrite(W + f"rm{lod}.png", np.dstack([me, ro, sh]))
    done("at m col ro me sh shade hollow metal r")
    print(f"level {lod}: colour, unseen {1 - ok.mean():.2f}, {time.time() - t0:.0f} s", flush=True)
    m, t, P, N = lay(T // 2)
    dn, w = look(P, N, fp[t], "wn")
    dn *= st(w, 0, 0.02)[:, None]
    if REAL:  # the lids, the lips and the nose are there already
        dn *= 1 - 0.5 * (cKDTree(FLESH).query(P, distance_upper_bound=3.0, workers=4)[0] < 3)[:, None]
        if "soft" in HD.get("hood", {}):
            dn *= 1 - st(look.pull, 0, 0.08)[:, None]
    if HOLLOW is not None:
        dn *= HOLLOW.query(P, distance_upper_bound=2.0, workers=4)[0].clip(0, 2)[:, None] / 2
    for q in places():  # the edge painted under a chin is no ledge
        if q["name"] == "chin":
            dn *= 1 - share(q, P, N, None)[:, None]
    dd, i = tree.query(P, k=3, workers=4)
    q = 1 / (dd + 0.3)
    hi = unit((SN[i] * q[..., None]).sum(1))
    hi = np.where(((hi * N).sum(1) > 0.2)[:, None], hi, N)
    for q in places():  # a crown is where the outlines run out, so its shape is that of a smooth head
        if q["name"] == "crown":
            k = share(q, P, N, None)[:, None]
            hi, dn = unit(hi * (1 - k) + N * k), dn * (1 - k)
    G = unit(hi + dn * 1.1).astype(np.float32)
    fr = frame(v, f, uv)
    x = np.concatenate([to_tangent(G[k : k + 400000], N[k : k + 400000], fr, t[k : k + 400000]) for k in range(0, len(G), 400000)])
    nm = np.full((T // 2, T // 2, 3), (255, 128, 128), np.uint8)
    nm[m] = ((x * 0.5 + 0.5) * 255 + 0.5)[:, ::-1].clip(0, 255)
    cv2.imwrite(W + f"nrm{lod}.png", pad(nm, m))
    print(f"level {lod}: shape, {time.time() - t0:.0f} s", flush=True)
