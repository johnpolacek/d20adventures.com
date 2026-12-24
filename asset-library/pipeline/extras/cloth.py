"""Cloth that hangs free of the body, such as the tails of a coat or a cloak: one picture of it laid flat, bent round the back and hung in folds.

Each entry of "hangs" in person.json is one piece:
  picture   refs/<picture>.png, the piece laid flat, painted by paint.ts as gear-<name>. Its left edge is the one on her left, as she is seen from behind
  rings     where it runs, from its top to its hem: [[up, half its width, how far behind, how far ahead, the middle's place ahead, degrees left open in front], ...]
            in millimetres
  folds     [how many, how deep at the hem in millimetres, how much of that is there at the top, 0 to 1]
  wall      how thick it is, 6 millimetres if not said, or [cloth, fur edge, how wide the fur edge is]
  thigh     how much of it goes with the thighs under the hip, 0 to 1. Enough that a leg does not come through it, little for someone who sits
  dark      how dark its inside is, 0.45 if not said
"""

import cv2
import numpy as np

from cut import outline

st = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))


def shape(refs, g):
    """The piece as it hangs: points, slopes, texture places, triangles, and its picture, slopes and sheen. Its outside is the left half of the picture."""
    img = cv2.imread(f"{refs}/{g['picture']}.png")
    m = outline(img, 99999)
    ys, xs = (np.flatnonzero(m.mean(k) > 0.5 * m.mean(k).max()) for k in (1, 0))
    e = 5  # a little inside the edge, so no ground shows
    img = img[ys[0] + e : ys[-1] - e, xs[0] + e : xs[-1] - e]
    nu, nv = 128, 40
    u, v = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1))
    q = np.array(g["rings"], float)
    y = q[0, 0] + (q[-1, 0] - q[0, 0]) * v
    half, back, ahead, mid, open_ = (np.interp(-y, -q[:, 0], q[:, k]) for k in range(1, 6))
    a = (1 - 2 * u) * (np.pi - np.radians(open_) / 2)
    many, deep, first = g.get("folds", [9, 26, 0.15])
    # folds of uneven width: each runs straight down and opens toward the hem
    w = u + 0.021 * np.sin(2 * np.pi * (2.3 * u + 0.2)) + 0.013 * np.sin(2 * np.pi * (5.1 * u + 0.6))
    swell = deep * (first + (1 - first) * v**1.4) * (0.75 + 0.25 * np.sin(2 * np.pi * (1.7 * u + 0.35)))
    fold = swell * (np.cos(2 * np.pi * many * w) - 0.2) * st(np.minimum(u, 1 - u), 0, 0.06)
    deep_ = np.where(np.cos(a) > 0, back, ahead)
    out = np.stack([half * np.sin(a), np.zeros_like(a), -np.cos(a) * deep_], -1)
    way = np.stack([np.sin(a) / half, np.zeros_like(a), -np.cos(a) / deep_], -1)
    way /= np.linalg.norm(way, axis=-1, keepdims=True)
    P = out + way * fold[..., None]
    P[..., 1] = y
    P[..., 2] += mid
    face = np.cross(np.gradient(P, axis=1), np.gradient(P, axis=0))  # out of the cloth
    face *= np.sign((face * way).sum(-1).mean())
    face /= np.linalg.norm(face, axis=-1, keepdims=True) + 1e-9
    wall = g.get("wall", 6)
    if isinstance(wall, list):
        cloth_, fur, wide = wall
        along = np.minimum(np.minimum(u, 1 - u) * 3 * half, (1 - v) * (q[0, 0] - q[-1, 0]))
        wall = cloth_ + (fur - cloth_) * (1 - st(along, wide * 0.8, wide * 1.1)) * np.sqrt(np.clip(along / (wide * 0.35), 0.15, 1))
    wall = np.broadcast_to(np.asarray(wall, float), y.shape)[..., None]
    n = (nu + 1) * (nv + 1)
    i, j = np.mgrid[0:nv, 0:nu]
    c = (i * (nu + 1) + j).ravel()
    d = c + nu + 1
    one = np.concatenate([np.stack([c, d, c + 1], 1), np.stack([c + 1, d, d + 1], 1)])
    rim = np.concatenate([np.arange(nu + 1), np.arange(1, nv + 1) * (nu + 1) + nu, nv * (nu + 1) + np.arange(nu - 1, -1, -1), np.arange(nv - 1, 0, -1) * (nu + 1)])
    r2 = np.roll(rim, -1)
    V = np.concatenate([(P + face * wall / 2).reshape(-1, 3), (P - face * wall / 2).reshape(-1, 3)])
    F = np.concatenate([one, one[:, ::-1] + n, np.stack([rim, r2, rim + n], 1), np.stack([r2, r2 + n, rim + n], 1)])
    t = np.cross(V[one[:, 1]] - V[one[:, 0]], V[one[:, 2]] - V[one[:, 0]])
    if (t * face.reshape(-1, 3)[one[:, 0]]).sum() < 0:
        F = F[:, ::-1]
    N = np.concatenate([face.reshape(-1, 3), -face.reshape(-1, 3)])
    # the inside is the same picture in the dark half
    uv = np.concatenate([np.stack([0.002 + side + u.ravel() * 0.496, 1 - v.ravel()], 1) for side in (0, 0.5)])
    size = g.get("texture", 1024)
    fit = cv2.resize(img, (size, size), interpolation=cv2.INTER_AREA)
    colour = np.concatenate([fit, (fit * g.get("dark", 0.45)).astype(np.uint8)], 1)
    lit = cv2.cvtColor(colour.astype(np.float32) / 255, cv2.COLOR_BGR2LAB)[..., 0]
    lit = cv2.GaussianBlur(lit, (0, 0), 1.0) - cv2.GaussianBlur(lit, (0, 0), 6.0)
    k = g.get("relief", 0.05)
    slope = np.dstack([-cv2.Sobel(lit, cv2.CV_32F, 1, 0, scale=1 / 8) * k, cv2.Sobel(lit, cv2.CV_32F, 0, 1, scale=1 / 8) * k, np.ones(lit.shape, np.float32)])
    slope /= np.linalg.norm(slope, axis=-1, keepdims=True)
    square = lambda b: cv2.resize(b, (2 * size, 2 * size), interpolation=cv2.INTER_CUBIC)  # as every other picture is
    rough = np.full((16, 16, 3), (0, 214, 255), np.uint8)
    return V, N, uv, F, [square(colour), (square(slope)[..., ::-1] * 127.5 + 127.5).clip(0, 255).astype(np.uint8), rough]


def shares(V, g, heights, hip, names):
    """Which bones carry it: the back and the hips, and under them the thighs by the share said. heights are the hips, spine, chest and shoulders in millimetres."""
    x, y = V[:, 0], V[:, 1]
    h0, h1, h2, h3 = heights
    s1, s2, s3 = st(y, h0, h1), st(y, h1, h2), st(y, h2, h3)
    down = st(hip - y, -40, 160) * g.get("thigh", 0.3)
    left = st(x, -90, 90)
    W = np.zeros((len(V), len(names)))
    for bone, w in {
        "Hips": (1 - s1) * (1 - down),
        "Spine": s1 * (1 - s2),
        "Spine1": s2 * (1 - s3),
        "Spine2": s3,
        "LeftUpLeg": (1 - s1) * down * left,
        "RightUpLeg": (1 - s1) * down * (1 - left),
    }.items():
        W[:, names[bone]] += w
    return W / W.sum(1, keepdims=True)
