"""Mends what no picture shows, such as the top of a shoulder. The finished paint is looked at from there, painted again, and laid back.

py touch.py places            prints "touch" with the middles of her shoulders filled in from <work>/low0.npz, to be put in person.json
py touch.py ask [name ...]    writes <refs>/touch-<name>-asked.png from <work>/col0.png, for paint.ts to paint again as touch-<name>.png

"touch" in person.json lists the looks, and bake.py lays on every one whose picture is there:
  name   "left" and "right" are the tops of her own shoulders. "skirt-front", "skirt-back", "skirt-left" and "skirt-right" are a long skirt or robe from the waist down, seen level and without the arms. "nape" is the hair behind her neck, from behind. "neck-left" and "neck-right" are the jaw, the neck and the collar from beside them
  at     the middle of the place, in mm: her left, up, ahead. "places" finds it for those two
  turn   how far round toward her left the eye is, and up, how far above, in degrees. 48 and 46 unless told
  wide   how much the picture shows across, in mm
  r      how far from "at" the new paint reaches: [whole, gone], in mm
  all    with a "skirt" name: how far above and below "at" the paint reaches, [whole, gone], on the legs too. For a short torn hem over trousers
  lie    only what lies this flat, [none, all], 0 upright and 1 level. All of it unless told
  solid  true finds her outline from the shape, not from the grey of the ground. For a bare grey patch that runs out to her edge, which is else taken for ground. "fill" also carries the nearest paint out to her edge, where the painter drew her slimmer than she is
  head   true lets a look of any other name paint the face and the hair too, such as a long ear. They are else left as they were
"""

import sys

from shape import *


SKIRT = {"skirt-front": 0, "skirt-back": 180, "skirt-left": 90, "skirt-right": -90}
NECK = {"neck-left": 1, "neck-right": -1}


def zed_behind():
    """How far back her hair or neck reaches at the chin."""
    v = C["views"]["left"]
    b = next((q for q in C.get("lumps", []) if q.get("behind")), None)
    at = np.interp(C["head"]["chin"], np.array(b["at"], float)[:, 0], np.array(b["at"], float)[:, 4]) if b else v["cx"] + 0.045 * H / MM
    return float((v["cx"] - at) * MM)


def places():
    out = []
    for q in C.get("touch", []):
        if q["name"] in SKIRT:
            top, foot = Yr(C["body"]["waist"]), Yr(C["body"]["hem"])
            out.append({"at": [0, (top + foot) / 2, 0], "turn": SKIRT[q["name"]], "up": 3, "wide": 1.16 * (top - foot), **q})
            continue
        if q["name"] == "nape":
            at = Yr(C["head"]["chin"] - 20)
            out.append({"at": [0, at, zed_behind()], "turn": 180, "up": 6, "wide": 0.24 * H, "r": [0.075 * H, 0.105 * H], **q})
            continue
        if q["name"] in NECK:
            hood = "hood" in C["head"]  # the edge of a hood is mended too, up to the brow
            at = [NECK[q["name"]] * 0.02 * H, Yr(C["head"]["chin"] + (-30 if hood else 14)), 0]
            out.append({"at": at, "turn": 72 * NECK[q["name"]], "up": 4, "wide": 0.24 * H, "r": [0.075 * H, 0.1 * H] if hood else [0.06 * H, 0.088 * H], **q})
            continue
        if q["name"] == "chin":
            out.append({"at": [0, Yr(C["head"]["chin"]), 0.05 * H], "turn": 0, "up": -14, "wide": 0.2 * H, "r": [0.034 * H, 0.05 * H], **q})
            continue
        if q["name"] == "crown":
            out.append({"at": [0, H - 0.03 * H, -0.006 * H], "turn": 0, "up": 74, "wide": 0.2 * H, "r": [0.046 * H, 0.066 * H], **q})
            continue
        side = {"left": 1, "right": -1}.get(q["name"], 0)
        out.append({"turn": 48 * side, "up": 46, "wide": 0.29 * H, "r": [0.1 * H, 0.145 * H], **q})
    return out


def eye(q):
    a, b = np.radians([q["turn"], q["up"]])
    to = np.array([np.sin(a) * np.cos(b), np.sin(b), np.cos(a) * np.cos(b)])
    side = np.array([np.cos(a), 0, -np.sin(a)])
    return np.stack([side, np.cross(to, side), to])


T = 1254  # as large as the painter gives


def seen(q, P):
    p = (P - np.array(q["at"], float)) @ eye(q).T
    s = T / q["wide"]
    return np.stack([T / 2 + p[..., 0] * s, T / 2 - p[..., 1] * s, p[..., 2]], -1)


def deep(q, v, f):
    Q = seen(q, v.astype(float))
    return zbuf(Q, f, np.zeros((len(v), 3), np.float32), T, T)[0]


def pick(img, p, how=cv2.INTER_LINEAR):
    """The picture at each place, in rows, since OpenCV reads no list longer than 32767."""
    q = np.full((-(-len(p) // 4096), 4096, 2), -9, np.float32)
    q.reshape(-1, 2)[: len(p)] = p[:, :2]
    got = cv2.remap(img, q[..., 0], q[..., 1], how)
    return got.reshape(-1, *got.shape[2:])[: len(p)]


def figure(a):
    """What is not the plain ground: grey cloth is as grey, but the ground is all one piece and reaches the picture's edge."""
    _, k = cv2.connectedComponents((np.abs(a.astype(int) - 112).max(2) <= 7).astype(np.uint8), connectivity=4)
    rim = np.unique(np.r_[k[0], k[-1], k[:, 0], k[:, -1]])
    return ~np.isin(k, rim[rim > 0])


def bare(q, part):
    """The arms hang before a skirt, and are left out of its picture."""
    return ~np.isin(part, (2, 3)) if q["name"] in SKIRT else np.ones(len(part), bool)


def share(q, P, N, head, part=None):
    if q["name"] in SKIRT:  # the front and the back are laid first, and the sides over them where they face the eye
        if "all" in q:
            return (1 - st(np.abs(P[:, 1] - q["at"][1]), *np.array(q["all"], float))) * ~np.isin(part, (2, 3))
        top, foot = Yr(C["body"]["waist"]), Yr(C["body"]["hem"])
        return (1 - st(P[:, 1], top - 0.09 * (top - foot), top - 0.03 * (top - foot))) * (part == 0) * st(P[:, 1], foot - 25, foot - 5)
    d = np.linalg.norm(P - np.array(q["at"], float), axis=1)
    k = 1 - st(d, *q["r"])
    if q["name"] in NECK:  # the face from the mouth up stays as it was, but for the edge of a hood
        if "hood" not in C["head"]:
            k = k * (1 - st(P[:, 1], Yr(C["head"]["chin"]) + 0.022 * H, Yr(C["head"]["chin"]) + 0.04 * H))
        k = k * st(P[:, 0] * NECK[q["name"]], -6, 8)
    elif q["name"] == "chin":  # under the lower lip, and never the mouth
        k = 1 - st(np.abs(P[:, 0]), *q["r"])
        k = k * (1 - st(P[:, 1], Yr(C["head"]["chin"]) + 0.01 * H - q.get("soft", 0), Yr(C["head"]["chin"]) + 0.017 * H)) * st(P[:, 1], Yr(C["head"]["chin"]) - 0.055 * H, Yr(C["head"]["chin"]) - 0.03 * H)
    elif q["name"] == "crown":  # the top of the hair, and never the brow
        k = (1 - st(np.hypot(P[:, 0] - q["at"][0], P[:, 2] - q["at"][2]), *q["r"])) * st(P[:, 1], H - 0.075 * H, H - 0.045 * H)
    elif q["name"] != "nape" and not q.get("head"):
        k = k * (1 - head * st(P[:, 1], Yr(C["head"]["chin"] + 16), Yr(C["head"]["chin"] + 2)))  # the face and the hair stay as they were, a high collar does not
    if q["name"] in ("left", "right"):  # each keeps to its own side, and they meet down the middle
        k = k * st(P[:, 0] * (1 if q["name"] == "left" else -1), -10, 10)
    if "lie" in q:
        k = k * st(N[:, 1], *q["lie"])
    return k


def touched(P, N, c, v, f, head, part, whole):
    """part is whose each place is, and whole the same of each triangle."""
    for q in places():
        new, old = (cv2.imread(R + f"touch-{q['name']}{k}.png") for k in ("", "-asked"))
        if new is None or old is None:
            continue
        new = cv2.resize(new, (T, T), interpolation=cv2.INTER_AREA)
        # the painter moves things a little: the old picture found in the new one
        g = [cv2.GaussianBlur(cv2.cvtColor(a, cv2.COLOR_BGR2GRAY), (0, 0), 3) for a in (old, new)]
        A = np.eye(2, 3, dtype=np.float32)
        try:
            _, A = cv2.findTransformECC(g[0], g[1], A, cv2.MOTION_AFFINE, (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 200, 1e-6), None, 5)
        except cv2.error:
            print("touch", q["name"], "could not be matched to what was asked, laid as it is")
        new = cv2.warpAffine(new, A, (T, T), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REPLICATE)
        Z = deep(q, v, f[bare(q, whole)])
        there = (Z > -1e8 if q.get("solid") else figure(old)) & figure(new)
        if q.get("solid") == "fill" and there.any():  # the painter drew her slimmer than she is: the nearest paint, from well inside the edge, goes on to hers
            _, near = cv2.distanceTransformWithLabels((~cv2.erode(there.astype(np.uint8), np.ones((9, 9))).astype(bool)).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
            at = np.zeros((near.max() + 1, 2), int)
            y, x = np.nonzero(cv2.erode(there.astype(np.uint8), np.ones((9, 9))))
            at[near[y, x]] = np.c_[y, x]
            gone = (Z > -1e8) & ~cv2.erode(there.astype(np.uint8), np.ones((9, 9))).astype(bool)
            new[gone] = new[at[near[gone], 0], at[near[gone], 1]]
            there = cv2.dilate((Z > -1e8).astype(np.uint8), np.ones((9, 9))).astype(bool)
        L = lambda a: cv2.cvtColor(a.astype(np.float32) / 255, cv2.COLOR_BGR2LAB)
        yy, xx = np.mgrid[:T, :T]
        ring = there if q["name"] in SKIRT else there & (np.hypot(xx - T / 2, yy - T / 2) * q["wide"] / T > q["r"][1])
        shift = np.median(L(old)[ring] - L(new)[ring], 0) if ring.sum() > 5000 else np.zeros(3)
        new = cv2.cvtColor((L(new) + shift.astype(np.float32)), cv2.COLOR_LAB2BGR).clip(0, 1) * 255
        k = share(q, P, N, head, part) * st(N @ eye(q)[2], *{"skirt-left": (0.55, 0.85), "skirt-right": (0.55, 0.85), "chin": (0, 0.2)}.get(q["name"], (0.12, 0.4)))
        s = np.flatnonzero(k > 0)
        p = seen(q, P[s].astype(float))
        w = 9 if q["name"] in NECK or q["name"] == "chin" else 29  # a neck is painted right up to the edge of a cape or a collar before it
        over = pick(cv2.dilate(Z, np.ones((w, w))), p, cv2.INTER_NEAREST) - p[:, 2]  # something nearer close by, such as hair hanging behind, whose painted edge may have moved
        k = k[s] * (p[:, 2] > pick(cv2.dilate(Z, np.ones((3, 3))), p, cv2.INTER_NEAREST) - 5) * (1 - st(over, 16, 34)) * pick(cv2.erode(there.astype(np.float32), np.ones((9, 9))), p)
        if q["name"] in NECK:  # the edge of the jaw, with a cape far behind it, would take the cape's paint
            k = k * (1 - st(p[:, 2] - pick(cv2.erode(Z, np.ones((13, 13))), p, cv2.INTER_NEAREST), 25, 50) * (P[s, 1] > Yr(C["head"]["chin"] + 12)))
        c[s] = c[s] * (1 - k[:, None]) + pick(new.astype(np.float32), p) * k[:, None]
        print("touch", q["name"], "laid on", int((k > 0.5).sum()), "places, moved", (A - np.eye(2, 3)).round(3).tolist(), "tone", shift.round(1).tolist())
    return c.astype(np.float32)


if __name__ == "__main__":
    d = np.load(W + "low0.npz")
    v, f, uv = d["v"].astype(np.float32), d["f"], d["uv"]
    if sys.argv[1] == "places":
        p = v[np.unique(f[d["part"] == 0])]
        for q in C["touch"]:
            if q["name"] in ("left", "right") and "at" not in q:
                x = (1 if q["name"] == "left" else -1) * round(0.068 * H)
                q["at"] = [x, round(float(p[(np.abs(p[:, 0] - x) < 12) & (np.abs(p[:, 2] + 10) < 60), 1].max()) - 0.03 * H), -10]
        print(json.dumps(C["touch"]))
        raise SystemExit
    col = cv2.imread(W + "col0.png")
    for q in places():
        if len(sys.argv) > 2 and q["name"] not in sys.argv[2:]:
            continue
        Q = seen(q, v.astype(float))
        # twice as fine, then brought down, so the painter is not shown a jagged edge
        Q2 = Q * [2, 2, 1] + [0.5, 0.5, 0]
        g = bare(q, d["part"])
        Z, I = zbuf(Q2[f[g]].reshape(-1, 3), np.arange(3 * g.sum()).reshape(-1, 3), np.concatenate([uv.reshape(-1, 3, 2)[g].reshape(-1, 2), np.zeros((3 * g.sum(), 1))], 1).astype(np.float32), 2 * T, 2 * T)
        t = len(col)
        im = cv2.remap(col, (I[..., 0] * t - 0.5).astype(np.float32), ((1 - I[..., 1]) * t - 0.5).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
        im[Z < -1e8] = 112
        cv2.imwrite(R + f"touch-{q['name']}-asked.png", cv2.resize(im, (T, T), interpolation=cv2.INTER_AREA))
        print(R + f"touch-{q['name']}-asked.png", "at", np.round(q["at"]).tolist())
