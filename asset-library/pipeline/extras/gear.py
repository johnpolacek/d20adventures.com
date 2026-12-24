"""A hard thing the person carries, such as a sheathed sword, a mace or an earring, made from one painted picture of it.

Each entry of "gear" in person.json is one thing, fixed to one bone, so it never bends:
  picture   refs/<picture>.png, the thing alone and upright, painted by paint.ts as gear-<name>
  long      its length in millimetres, from the top of the picture's outline to the bottom
  deep      how thick it is, front to back: [[share of the length from the top, millimetres], ...]
  across    a blade that thins toward its edge: [[share of the width from the left, share of "deep"], ...]
  hold      the share of the length that sits at "at", its middle line
  at        where that is on the person, in millimetres: her left, up, ahead
  turn      degrees: tipped in its own flat, its top toward her right as she wears it ahead; then turned to face her left; then leant, its foot out;
            and a fourth, if said, tips its top ahead and its foot behind
  hand      "Left" or "Right" for a thing held. "at" is then measured from the wrist, [toward the thumb, along the fingers, out of the palm], and in place
            of "turn" there are "up", which way its top points, and "face", which way the side in the picture looks, both in those same three
  bone      what it is fixed to, or {"LeftArm": 0.6, "LeftShoulder": 0.4} for a thing on a joint
  patch     the largest hole in the picture's outline that is the thing and not ground, in pixels. Large for grey steel
  wide      how much narrower or wider than painted it is, 1 if not said
  round     true for a thing turned on a lathe, such as a shaft, in place of "deep". {"fins": 12, "from": 0.06, "to": 0.28, "cut": 0.3} for a mace: how many
            flanges stand round it, over what share of its length, and how far in it is cut between them
  edge      how round its edges are, in millimetres, for a flat board or a block. Without it the thing is round all the way across
  half      true for a thing flat behind, such as the round back of a lute laid on its board. "deep" is then twice how far it stands out
  coil      a coil of rope hung from "at", in place of "deep" and "long". {"strand": [column, half its width, first row, last row], a straight piece of one rope in
            the picture that starts and ends at the same place in its twist, "thick": 13, "loops": 6, "wide": [48, 74], "long": [290, 350], half how wide the
            loops are and how far they hang, the least and the most, "spread": 44, how deep the coil is at its foot}
  fine      how fine its outline is cut, 3 millimetres if not said
  mirror    true for a second one on the other side of the body
"""

import cv2
import numpy as np
from scipy.ndimage import distance_transform_edt
from skimage.measure import marching_cubes

from cut import outline
from raster import pad


def turned(deg):
    tip, face, lean, nod = np.radians(np.array([*deg, 0.0][:4], float))
    about = lambda a: np.array([[np.cos(a), -np.sin(a), 0], [np.sin(a), np.cos(a), 0], [0, 0, 1]])
    side = np.array([[np.cos(face), 0, np.sin(face)], [0, 1, 0], [-np.sin(face), 0, np.cos(face)]])
    ahead = np.array([[1, 0, 0], [0, np.cos(nod), -np.sin(nod)], [0, np.sin(nod), np.cos(nod)]])
    return ahead @ about(lean) @ side @ about(tip)


def cut_out(g, m, mm, top, long, middle):
    """The outline given a round edge and the thickness "deep" says."""
    h, w = m.shape
    # how far in from the outline each place is, against how far in its own middle is, makes a round section of any width
    cell = max(g.get("fine", 3.0) / mm, 1.0)
    H, W = int(h / cell), int(w / cell)
    s = cv2.resize(m.astype(np.float32), (W, H), interpolation=cv2.INTER_AREA) > 0.5
    s = np.pad(s, 3)
    d = distance_transform_edt(s) * cell * mm
    out = distance_transform_edt(~s) * cell * mm
    share = np.clip(((np.arange(H + 6) - 3 + 0.5) * cell - top) / long, 0, 1)
    deep = np.array(g["deep"], float)
    half = np.interp(share, deep[:, 0], deep[:, 1])[:, None] / 2
    if "across" in g:
        q = np.flatnonzero(s.any(0))
        half = half * np.interp((np.arange(W + 6) - q[0]) / (q[-1] - q[0]), *np.array(g["across"], float).T)[None]
    rise = half * np.sqrt(np.clip(1 - (1 - np.minimum(d / half, 1)) ** 2, 0, 1))
    if "edge" in g:
        r = g["edge"]
        rise = half - r + r * np.sqrt(np.clip(1 - (1 - np.minimum(d / r, 1)) ** 2, 0, 1))
    rise = cv2.GaussianBlur(rise.astype(np.float32), (0, 0), 0.7)
    most = float(deep[:, 1].max() / 2)
    zs = np.arange(-most - 3, most + 3.01, min(1.5, most / 4))
    vol = np.where(s, -rise, out)[..., None] + np.abs(zs) * np.where(s, 1, 1)[..., None]
    v, f, _, _ = marching_cubes(vol.astype(np.float32), 0.0)
    row, col = (v[:, 0] - 3 + 0.5) * cell, (v[:, 1] - 3 + 0.5) * cell
    z = np.interp(v[:, 2], np.arange(len(zs)), zs)
    P = np.stack([(col - middle) * mm * g.get("wide", 1), (top + g.get("hold", 0) * long - row) * mm, z], 1)
    if g.get("half"):
        P[:, 2] = np.maximum(P[:, 2], 0)
    return P, f, row, col


def turned_on_a_lathe(g, m, mm, top, long, middle):
    """The outline turned round its middle line. The middle half of the picture is laid round it four times, every other one mirrored."""
    n, rows = 96, np.linspace(top + 0.5, top + long - 1.5, max(int(long * mm / g.get("fine", 3.0)), 8))
    wide = np.array([(lambda q: (q[-1] - q[0] + 1) / 2)(np.flatnonzero(m[int(r)])) for r in rows])
    at = np.arange(n) * 2 * np.pi / n
    out, fins = np.repeat(wide[:, None], n, 1), g["round"]
    if isinstance(fins, dict):
        share = (rows - top) / long
        k = np.clip(np.minimum(share - fins["from"], fins["to"] - share) / 0.02, 0, 1)[:, None]
        out = out * (1 - k * fins["cut"] * (1 - np.clip(2.2 * np.cos(at * fins["fins"] / 2) ** 2, 0, 1)))
    fold = np.pi / 4 - np.abs((at + np.pi / 4) % np.pi - np.pi / 2)
    y = np.repeat((top + g.get("hold", 0) * long - rows)[:, None], n, 1)
    s = g.get("wide", 1) * mm
    P = np.stack([out * np.sin(at) * s, y * mm, out * np.cos(at) * s], -1).reshape(-1, 3)
    i, j = np.mgrid[0 : len(rows) - 1, 0:n]
    a, b = i * n + j, i * n + (j + 1) % n
    f = np.concatenate([np.stack([a, a + n, b], -1).reshape(-1, 3), np.stack([b, a + n, b + n], -1).reshape(-1, 3)])
    ends = [np.stack([np.full(n, len(P) + e), r + np.arange(n), r + (np.arange(n) + 1) % n], 1)[:, :: (1, -1)[e]] for e, r in enumerate((0, len(P) - n))]
    P = np.concatenate([P, P[:n].mean(0)[None], P[-n:].mean(0)[None]])
    row, col = np.repeat(rows, n), (middle + wide[:, None] * np.sin(fold)).ravel()
    return P, np.concatenate([f, *ends]), np.r_[row, rows[0], rows[-1]], np.r_[col, middle, middle]


def coiled(g):
    """A rope wound in loops that are bunched in the hand and hang open under it. Each half of the rope, and each length of its twist, is a patch of its own."""
    k, rnd = g["coil"], np.random.default_rng(4)
    col, half, r0, r1 = k["strand"]
    thick, loops, sides, turn = k["thick"], k["loops"], 5, 44
    order = rnd.permutation(loops)
    mix = lambda pair, by: pair[0] + (pair[1] - pair[0]) * by
    each = lambda v: np.interp(np.arange(loops * turn + 1) / turn, np.arange(loops) + 0.5, v)
    share = np.linspace(0, 1, loops)
    wide, long = each(mix(k["wide"], share[order])), each(mix(k["long"], np.clip(share[order] + rnd.uniform(-0.3, 0.3, loops), 0, 1)))
    a = np.arange(loops * turn + 1) * 2 * np.pi / turn
    low = (1 - np.cos(a)) / 2
    bunch = thick * 1.15 * np.sqrt(loops / 7)  # the loops lie round one another in the hand
    by, bz = each(bunch * np.sin(share * 9)), each(bunch * np.cos(share * 9))
    deep = each((share - 0.5) * k.get("spread", 44))
    C = np.stack([wide * np.sin(a) * (0.45 + 0.75 * low), by * (1 - low) - long * low, bz * (1 - low) + deep * low + 3 * np.sin(a * 1.7)], 1)
    T = np.gradient(C, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    side = np.cross(T, [0, 0, 1.0])
    side /= np.linalg.norm(side, axis=1, keepdims=True)
    face = np.cross(side, T)
    mm = thick / (2 * half)
    run = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))] / mm
    piece = r1 - r0
    P, N, F, R, U = [], [], [], [], []
    for i in range(len(C) - 1):
        start = np.floor(run[i] / piece) * piece
        for back in (0, 1):
            t = np.linspace(0, np.pi, sides + 1)
            n = np.concatenate([np.outer(-np.cos(t), side[j]) + np.outer(np.sin(t), face[j]) for j in (i, i + 1)]) * (1 - 2 * back)
            q = sum(len(p) for p in P)
            P.append(np.repeat(C[[i, i + 1]], sides + 1, 0) + n * thick / 2)
            N.append(n)
            R.append(np.repeat(r0 + run[[i, i + 1]] - start, sides + 1))
            U.append(np.tile(col - np.cos(t) * half * 0.94, 2))
            e = q + np.arange(sides)
            F += [np.stack([e, e + sides + 1, e + 1], 1), np.stack([e + 1, e + sides + 1, e + sides + 2], 1)]
    return np.concatenate(P), np.concatenate(N), np.concatenate(F), np.concatenate(R), np.concatenate(U)


def shape(refs, g):
    """One thing in its own place: points, slopes, texture places, triangles, and its picture, slopes and sheen as images."""
    img = cv2.imread(f"{refs}/{g['picture']}.png")
    m = outline(img, g.get("patch", 60))
    ys, xs = np.flatnonzero(m.any(1)), np.flatnonzero(m.any(0))
    if "coil" in g:
        g = {**g, "long": g["coil"]["long"][1]}
    y0, y1, x0, x1 = ys[0], ys[-1] + 1, xs[0], xs[-1] + 1
    mm = g["long"] / (y1 - y0)
    e = 12
    y0, y1, x0, x1 = max(y0 - e, 0), min(y1 + e, img.shape[0]), max(x0 - e, 0), min(x1 + e, img.shape[1])
    img, m = img[y0:y1, x0:x1], m[y0:y1, x0:x1]
    h, w = m.shape
    top = np.flatnonzero(m.any(1))[0]
    long = (m.any(1)).sum()
    hold = min(int(top + min(g.get("hold", 0), 0.99) * long), h - 1)
    middle = np.flatnonzero(m[hold]).mean()
    if "coil" in g:
        P, N, f, row, col = coiled(g)
        row, col = row - y0, col - x0
    elif g.get("round"):
        P, f, row, col = turned_on_a_lathe(g, m, mm, top, long, middle)
    else:
        P, f, row, col = cut_out(g, m, mm, top, long, middle)
    if "coil" not in g:
        # three light passes take the steps of the cells off the outline
        a = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]])
        n = np.bincount(a.ravel(), minlength=len(P)).astype(float)
        for by in (0.5, -0.52, 0.5):
            q = np.stack([np.bincount(a[:, 0], P[a[:, 1], k], len(P)) + np.bincount(a[:, 1], P[a[:, 0], k], len(P)) for k in range(3)], 1) / n[:, None]
            P = P + (q - P) * by
        t = np.cross(P[f[:, 1]] - P[f[:, 0]], P[f[:, 2]] - P[f[:, 0]])
        if (t * P[f].mean(1)).sum() < 0:
            f, t = f[:, ::-1], -t
        N = np.stack([sum(np.bincount(f[:, c], t[:, k], len(P)) for c in range(3)) for k in range(3)], 1)
        N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9
    elif (np.cross(P[f[:, 1]] - P[f[:, 0]], P[f[:, 2]] - P[f[:, 0]]) * N[f[:, 0]]).sum() < 0:
        f = f[:, ::-1]
    uv = np.stack([col / w, 1 - row / h], 1)
    # the ground of the picture never shows: the thing's own colours run out over it
    far = cv2.erode(m.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
    colour = pad(img, far if far.any() else m)
    lab = cv2.cvtColor(colour.astype(np.float32) / 255, cv2.COLOR_BGR2LAB)
    lit = cv2.GaussianBlur(lab[..., 0], (0, 0), 1.0) - cv2.GaussianBlur(lab[..., 0], (0, 0), 6.0)
    k = g.get("relief", 0.05)
    slope = np.dstack([-cv2.Sobel(lit, cv2.CV_32F, 1, 0, scale=1 / 8) * k, cv2.Sobel(lit, cv2.CV_32F, 0, 1, scale=1 / 8) * k, np.ones(lit.shape, np.float32)])
    slope /= np.linalg.norm(slope, axis=-1, keepdims=True)
    steel = np.clip((9 - np.hypot(lab[..., 1], lab[..., 2])) / 5, 0, 1) * np.clip((lab[..., 0] - 30) / 20, 0, 1)
    rough = cv2.GaussianBlur((0.68 - 0.30 * steel).astype(np.float32), (0, 0), 2)
    size = g.get("texture", 1024)
    fit = lambda a: cv2.resize(a, (size, size), interpolation=cv2.INTER_AREA if max(a.shape) > size else cv2.INTER_CUBIC)
    sheen = np.dstack([np.zeros_like(rough), rough, np.full_like(rough, 1.0)])
    pictures = [fit(colour), (fit(slope)[..., ::-1] * 127.5 + 127.5).clip(0, 255).astype(np.uint8), (fit(sheen) * 255).clip(0, 255).astype(np.uint8)]
    R = np.array(g["R"]) if "R" in g else turned(g.get("turn", [0, 0, 0]))
    P, N = P @ R.T + np.array(g["at"], float), N @ R.T
    if g.get("mirror"):
        c, q = np.array([-1, 1, 1.0]), len(P)
        P, N, uv, f = np.concatenate([P, P * c]), np.concatenate([N, N * c]), np.concatenate([uv, uv]), np.concatenate([f, f[:, ::-1] + q])
    return P, N, uv, f, pictures
