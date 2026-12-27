"""rig.py, with four things more that the pair in masks needs and the shared scripts do not know.

    PERSON=<person.json> PERSON_REFS=<refs> PERSON_WORK=<work> beside.py      after make.sh <id> bake, then moves.ts

In a piece of "hangs":
  beside    how many degrees it is carried round the body toward the person's left: [at its top, at its hem]. cloth.py hangs a piece in the middle
  painted   how many millimetres its painted folds stand out: what is lit in the picture comes forward and what is dark goes back
  torn      how ragged its hem is, in millimetres
In "arm":
  leather   true for a glove of worn black leather: a grain, seams on the back of the hand and rubbed knuckles, in place of skin

And the thing in "gear" named mask is cut with a clean rim. gear.py cuts from a grid of whole cells, which leaves a wall this steep scalloped like a saw.

Run on make.sh alone, the fall from the left shoulder hangs down the middle of him, the cloaks are smooth and the gloves are bare hands.
"""

import json
import os
import pathlib
import runpy
import sys

import cv2
import numpy as np

X = pathlib.Path(__file__).resolve().parents[3] / "pipeline/extras"
sys.path.insert(0, str(X))
import cloth  # noqa: E402
import gear  # noqa: E402
from raster import raster  # noqa: E402

plain, read = cloth.shape, cv2.imread
whole_gear, cut_plain, cut_pad = gear.shape, gear.cut_out, gear.pad
st = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
NU, NV = 128, 40


def shape(refs, g):
    V, N, uv, F, pictures = plain(refs, g)
    q = np.array(g["rings"], float)
    half, behind, ahead, mid = (np.interp(-V[:, 1], -q[:, 0], q[:, k]) for k in (1, 2, 3, 4))
    n = len(V) // 2
    v = np.tile(np.repeat(np.linspace(0, 1, NV + 1), NU + 1), 2)
    u = np.tile(np.tile(np.linspace(0, 1, NU + 1), NV + 1), 2)
    front = bool(g.get("front"))
    deep = behind if front else np.where(V[:, 2] < mid, behind, ahead)
    if g.get("painted"):
        c = pictures[0]
        s = c.shape[0]
        lit = cv2.GaussianBlur(cv2.cvtColor(c[:, : s // 2], cv2.COLOR_BGR2GRAY).astype(np.float32), (0, 0), sigmaX=s * 0.011, sigmaY=s * 0.018)
        lit = lit - cv2.GaussianBlur(lit, (0, 0), s * 0.16)
        lit = np.clip(lit / (lit.std() * 1.6), -1.5, 1.5)
        at = cv2.resize(lit, (NU + 1, NV + 1), interpolation=cv2.INTER_AREA).ravel()
        at = np.tile(at, 2) * st(v, 0, 0.12) * (0.35 + 0.65 * st(np.minimum(u, 1 - u), 0, 0.08))
        way = np.stack([V[:, 0] / half**2, np.zeros(len(V)), (V[:, 2] - mid) / deep**2], 1)
        way /= np.linalg.norm(way, axis=1, keepdims=True) + 1e-9
        V = V + way * (g["painted"] * at)[:, None]
    if g.get("torn"):
        rnd = np.random.default_rng(len(g["name"]) + 3)
        line = sum(a * np.interp(np.linspace(0, k, NU + 1), np.arange(k + 1), rnd.uniform(-1, 1, k + 1)) for k, a in ((9, 0.45), (31, 0.4), (90, 0.35)))
        V[:, 1] += g["torn"] * np.tile(np.tile(line, NV + 1), 2) * st(v, 0.86, 1)
    if g.get("beside"):
        by = np.radians(np.interp(v, [0, 1], np.broadcast_to(g["beside"], 2)))
        x, z = V[:, 0] / half, (V[:, 2] - mid) / deep
        V = np.stack([(x * np.cos(by) + z * np.sin(by)) * half, V[:, 1], (z * np.cos(by) - x * np.sin(by)) * deep + mid], 1)
    t = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    face = np.arange(len(F)) < 4 * NU * NV  # the two sides and not the narrow rim between them
    N = np.stack([sum(np.bincount(F[face, c], t[face, k], len(V)) for c in range(3)) for k in range(3)], 1)
    return V, N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-9), uv, F, pictures


def rimmed(g, m, mm, top, long, middle):
    """gear.cut_out for the mask: a block with one smooth oval wall, open at the eyes, and a rim rounded by "edge"."""
    e = 40  # room round it, or the wall is left open where it is widest
    m, top, middle = np.pad(m, e), top + e, middle + e
    ink = m.astype(np.uint8)
    n, lab, box, _ = cv2.connectedComponentsWithStats(1 - ink)
    holes = np.isin(lab, [k for k in range(1, n) if box[k][0] > 0 and box[k][1] > 0 and box[k][0] + box[k][2] < m.shape[1] and box[k][1] + box[k][3] < m.shape[0]])
    whole = cv2.GaussianBlur((m | holes).astype(np.float32), (0, 0), 2.4 / mm) > 0.5
    open_ = cv2.GaussianBlur(holes.astype(np.float32), (0, 0), 0.5 / mm) > 0.5
    far = lambda a: cv2.distanceTransform(a.astype(np.uint8), cv2.DIST_L2, 5) - cv2.distanceTransform((~a).astype(np.uint8), cv2.DIST_L2, 5)
    d = cv2.GaussianBlur(np.minimum(far(whole), -far(open_)), (0, 0), 0.35 / mm) * mm  # millimetres in from the nearest edge
    cell = g["fine"] / mm
    H, W = int(m.shape[0] / cell), int(m.shape[1] / cell)
    rows, cols = (np.arange(H) + 0.5) * cell, (np.arange(W) + 0.5) * cell
    x, y = np.meshgrid(cols.astype(np.float32), rows.astype(np.float32))
    d = cv2.remap(d, x, y, cv2.INTER_LINEAR)
    q, deep = np.flatnonzero(whole.any(0)), np.array(g["deep"], float)
    high = np.interp((rows - top) / long, deep[:, 0], deep[:, 1])[:, None] / 2 * np.interp((cols - q[0]) / (q[-1] - q[0]), *np.array(g["across"], float).T)[None]
    zs = np.arange(-3 * g["fine"], high.max() + 3 * g["fine"], g["fine"])
    r, over = g["edge"], zs - high[..., None]
    a, b = np.maximum(over + r, 0), np.maximum(r - d[..., None], 0)
    solid = np.minimum(np.maximum(over, -d[..., None]) + r, 0) - r + np.hypot(a, b)
    v, f, _, _ = gear.marching_cubes(np.maximum(solid, -zs).astype(np.float32), 0.0)
    row, col = (v[:, 0] + 0.5) * cell, (v[:, 1] + 0.5) * cell
    z = np.interp(v[:, 2], np.arange(len(zs)), zs)
    return np.stack([(col - middle) * mm * g.get("wide", 1), (top + g["hold"] * long - row) * mm, z], 1), f, row - e, col - e


def worn(refs, g):
    if g["name"] != "mask":
        return whole_gear(refs, g)
    try:  # its painted edge catches the light: the wood from 3 mm in runs out over the rim instead
        gear.cut_out = rimmed
        gear.pad = lambda img, m: cut_pad(img, m & (cv2.erode(cv2.morphologyEx(np.pad(m, 200).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((181, 181), np.uint8)), np.ones((41, 41), np.uint8))[200:-200, 200:-200] > 0))
        return whole_gear(refs, g)
    finally:
        gear.cut_out, gear.pad = cut_plain, cut_pad


def leather(img):
    """The shared hand's picture as a glove. rig.py then brings it to the colour of the painted one."""
    h, T = np.load(X / "hand.npz"), img.shape[0]
    f, w = h["f"].astype(int), h["uv"]
    fid, ba = raster(np.stack([w[f][..., 0], w[f][..., 1]], -1).astype(np.float64), T)
    m = fid >= 0
    b = np.c_[1 - ba[m].sum(1), ba[m]][..., None]
    p, n = ((h[k][f[fid[m]]] * b).sum(1) for k in ("v", "n"))
    rnd = np.random.default_rng(7)
    noise = lambda s: (lambda a: a / a.std())(cv2.GaussianBlur(rnd.normal(size=(T, T)).astype(np.float32), (0, 0), s))
    crack = np.abs(noise(T / 260))  # fine creases run where a slow noise crosses nought
    L = 46 + 2.2 * noise(1.3)[m] + 2.6 * noise(T / 40)[m] - 7 * np.exp(-((crack[m] / 0.10) ** 2))
    grey = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY).astype(np.float32)
    own = cv2.GaussianBlur(grey, (0, 0), T / 500) - cv2.GaussianBlur(grey, (0, 0), T / 60)
    L += np.clip(own[m] * 0.5, -9, 5)  # the hand's own creases stay
    back = st(n[:, 2], 0.05, 0.5)
    for k in range(4, 16):  # rubbed at the knuckles
        d = np.linalg.norm(p - h["pos"][k], axis=1)
        L += (9 if k % 3 == 1 else 6) * np.exp(-((d / (15 if k % 3 == 1 else 11)) ** 2)) * back
    for to in (-27.0, -5.0, 17.0):  # three seams down the back of the hand
        d = np.abs(p[:, 0] - to * (0.55 + 0.45 * p[:, 1] / 75))
        on = back * st(p[:, 1], 16, 22) * (1 - st(p[:, 1], 66, 72))
        L += on * (10 * np.exp(-(((d - 2.4) / 1.0) ** 2)) - 24 * np.exp(-((d / 0.9) ** 2)))
    d = np.abs(p[:, 1] - 9)  # and the hem at the wrist
    L += 8 * np.exp(-(((d - 2.4) / 1.0) ** 2)) - 22 * np.exp(-((d / 0.9) ** 2))
    out = np.full((T, T, 3), 110, np.uint8)
    lab = np.stack([np.clip(L, 14, 80), np.zeros_like(L), np.zeros_like(L)], 1).astype(np.float32)
    out[m] = (cv2.cvtColor(lab[None], cv2.COLOR_LAB2BGR)[0] * 255).round().clip(0, 255)
    return cv2.inpaint(out, cv2.dilate(m.astype(np.uint8), np.ones((9, 9), np.uint8)) - m.astype(np.uint8), 3, cv2.INPAINT_TELEA)


def imread(name, *a):
    img = read(name, *a)
    return leather(img) if str(name).endswith("hand-colour.webp") else img


if json.loads(pathlib.Path(os.environ["PERSON"]).read_text())["arm"].get("leather"):
    cv2.imread = imread
cloth.shape = shape
gear.shape = worn
sys.argv = [str(X / "rig.py")]
runpy.run_path(sys.argv[0], run_name="__main__")
