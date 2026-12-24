"""Cloth that hangs free of the body, such as the tails of a coat or a cloak: one picture of it laid flat, bent round the back and hung in folds.

Each entry of "hangs" in person.json is one piece:
  picture   refs/<picture>.png, the piece laid flat, painted by paint.ts as gear-<name>. Its left edge is the one on her left, as she is seen from behind
  rings     where it runs, from its top to its hem: [[up, half its width, how far behind, how far ahead, the middle's place ahead, degrees left open in front], ...]
            in millimetres
  folds     [how many, how deep at the hem in millimetres, how much of that is there at the top, 0 to 1]
  wall      how thick it is, 6 millimetres if not said, or [cloth, fur edge, how wide the fur edge is]
  thigh     how much of it goes with the thighs under the hip, 0 to 1. Enough that a leg does not come through it, little for someone who sits
  sit       how much of it goes with the thighs when its wearer sits, 0 to 1. The rest hangs straight down. "thigh" can then be high
  split     how far to each side of the middle the two thighs share it, 90 millimetres if not said
  tuck      [how far, from, to]: what it covers of the body between two heights is drawn in by so many millimetres, so a tunic does not come through it
  dark      how dark its inside is, 0.45 if not said
  like      true for the lower part of a coat: it takes its colour from what the body wears in the 150 millimetres over its top
  even      true for a piece painted wider at its foot than at its top: every row is drawn out to its full width, so a border runs along the edge
  drape     how heavy its folds are, 0 to 1: round ridges with tight valleys between them, no two alike, the valleys in shade and the hem uneven.
            Without it the folds are an even wave, which reads as a flat board on a cloak
  front     true for an apron, which hangs before its wearer and is open behind: "behind" and "ahead" in its rings change places, and the left edge of its
            picture is the one on her right, as she is seen from ahead
"""

import cv2
import numpy as np

from cut import outline

st = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))


def evened(img, m):
    """A piece painted narrower at its top or wavy at its foot, drawn out to a full square, so a border runs along its very edge."""
    ys = np.flatnonzero(m.mean(1) > 0.3 * m.mean(1).max())
    rows = np.arange(ys[0], ys[-1] + 1)
    fit = lambda at, v: np.interp(np.arange(at[0], at[-1] + 1), at, cv2.GaussianBlur(np.asarray(v, np.float32)[None], (0, 0), 6, borderType=cv2.BORDER_REPLICATE)[0])
    ends = np.array([np.flatnonzero(m[r])[[0, -1]] for r in rows])
    left, right = fit(rows, ends[:, 0]), fit(rows, ends[:, 1])
    s = np.linspace(0, 1, 1200)
    x = (left[:, None] + (right - left)[:, None] * s).astype(np.float32)
    wide = lambda a: cv2.remap(a, x, np.repeat(rows[:, None], 1200, 1).astype(np.float32), cv2.INTER_LINEAR)
    img, m = wide(img), wide(m.astype(np.float32)) > 0.5
    foot = np.array([np.flatnonzero(c)[-1] if c.any() else 0 for c in m[:, 40:-40].T])
    foot = np.interp(np.arange(1200), np.arange(40, 1160), cv2.GaussianBlur(foot[None].astype(np.float32), (0, 0), 4, borderType=cv2.BORDER_REPLICATE)[0])
    y = (foot[None] * np.linspace(0, 1, len(rows))[:, None]).astype(np.float32)
    img = cv2.remap(img, np.repeat(np.arange(1200)[None], len(rows), 0).astype(np.float32), y, cv2.INTER_LINEAR)
    return img, np.ones(img.shape[:2], bool)


def shape(refs, g):
    """The piece as it hangs: points, slopes, texture places, triangles, and its picture, slopes and sheen. Its outside is the left half of the picture."""
    img = cv2.imread(f"{refs}/{g['picture']}.png")
    m = outline(img, 99999)
    if g.get("even"):
        img, m = evened(img, m)
    ys, xs = (np.flatnonzero(m.mean(k) > 0.5 * m.mean(k).max()) for k in (1, 0))
    e = 5  # a little inside the edge, so no ground shows
    if g.get("drape"):  # a slit in it shows shade, not the ground it was painted on
        inside = cv2.erode(m.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
        img = np.where(inside[..., None], img, (img[inside].mean(0) * 0.35)).astype(np.uint8)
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
    drape = g.get("drape", 0)
    wave = np.cos(2 * np.pi * many * w)
    if drape:
        bend = w + 0.011 * np.sin(2 * np.pi * (0.8 * v + 3.3 * u))  # and none runs quite straight
        ridge = np.sqrt(np.sin(np.pi * many * bend) ** 2 + 0.012)
        own = 0.72 + 0.28 * np.sin(2.4 * np.floor(many * bend) + 1)  # each fold is as deep as it is
        wave = (1 - drape) * wave + drape * (2 * ridge**0.85 - 1) * own
    fold = swell * (wave - 0.2) * st(np.minimum(u, 1 - u), 0, 0.06)
    deep_ = np.where(np.cos(a) > 0, back, ahead)
    turn = -1 if g.get("front") else 1  # an apron: the same piece worn the other way round
    out = np.stack([half * np.sin(a), np.zeros_like(a), -np.cos(a) * deep_], -1) * turn
    way = np.stack([np.sin(a) / half, np.zeros_like(a), -np.cos(a) / deep_], -1) * turn
    way /= np.linalg.norm(way, axis=-1, keepdims=True)
    P = out + way * fold[..., None]
    P[..., 1] = y - drape * v**4 * 0.5 * fold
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
    if drape:  # what lies between two folds is in their shade
        deep_in = cv2.resize(((wave + 1) / 2 * st(np.minimum(u, 1 - u), 0, 0.06) + 1 - st(np.minimum(u, 1 - u), 0, 0.06)).astype(np.float32), (size, size))
        much = cv2.resize((first + (1 - first) * v**0.8).astype(np.float32), (size, size))
        fit = (fit * (1 - drape * much * 0.55 * (1 - np.clip(deep_in, 0, 1)) ** 1.5)[..., None]).astype(np.uint8)
    colour = np.concatenate([fit, (fit * g.get("dark", 0.45)).astype(np.uint8)], 1)
    lit = cv2.cvtColor(colour.astype(np.float32) / 255, cv2.COLOR_BGR2LAB)[..., 0]
    lit = cv2.GaussianBlur(lit, (0, 0), 1.0) - cv2.GaussianBlur(lit, (0, 0), 6.0)
    k = g.get("relief", 0.05)
    slope = np.dstack([-cv2.Sobel(lit, cv2.CV_32F, 1, 0, scale=1 / 8) * k, cv2.Sobel(lit, cv2.CV_32F, 0, 1, scale=1 / 8) * k, np.ones(lit.shape, np.float32)])
    slope /= np.linalg.norm(slope, axis=-1, keepdims=True)
    square = lambda b: cv2.resize(b, (2 * size, 2 * size), interpolation=cv2.INTER_CUBIC)  # as every other picture is
    rough = np.full((16, 16, 3), (0, 214, 255), np.uint8)
    return V, N, uv, F, [square(colour), (square(slope)[..., ::-1] * 127.5 + 127.5).clip(0, 255).astype(np.uint8), rough]


def tuck(V, g):
    """The body with what the piece covers drawn in toward the middle, all but what shows in the opening."""
    if "tuck" not in g:
        return V
    far, high, foot = g["tuck"]
    q = np.array(g["rings"], float)
    y = V[:, 1]
    mid, open_ = (np.interp(-y, -q[:, 0], q[:, k]) for k in (4, 5))
    x, z = V[:, 0], V[:, 2] - mid
    r = np.hypot(x, z) + 1e-6
    under = st(np.degrees(np.abs(np.arctan2(x, z))) - open_ / 2, 2, 12) * st(high - y, 0, 30) * st(y - foot, 0, 60) * st(r, far, 3 * far)
    pull = far * under / r
    return np.stack([x * (1 - pull), y, z * (1 - pull) + mid], 1)


def shares(V, g, heights, hip, names):
    """Which bones carry it: the back and the hips, and under them the thighs by the share said. heights are the hips, spine, chest and shoulders in millimetres."""
    x, y = V[:, 0], V[:, 1]
    h0, h1, h2, h3 = heights
    s1, s2, s3 = st(y, h0, h1), st(y, h1, h2), st(y, h2, h3)
    down = st(hip - y, -40, 160) * g.get("thigh", 0.3)
    left = st(x, -g.get("split", 90), g.get("split", 90))
    leg = "Tail" if "sit" in g else "UpLeg"
    W = np.zeros((len(V), len(names)))
    for bone, w in {
        "Hips": (1 - s1) * (1 - down),
        "Spine": s1 * (1 - s2),
        "Spine1": s2 * (1 - s3),
        "Spine2": s3,
        "Left" + leg: (1 - s1) * down * left,
        "Right" + leg: (1 - s1) * down * (1 - left),
    }.items():
        W[:, names[bone]] += w
    return W / W.sum(1, keepdims=True)
