"""Finish Lyra's hands in wrist space, in millimetres: +X to the thumb, +Y along the hand, +Z out of the palm.

Rounds the scanned facets off, moves the two outer joints of each finger to its knuckles, shares the skin between
them, and paints nails, creases and pores on an atlas of the hands' own. The rim at the wrist is left as it was, so it
still meets the sleeve's skin. The model's wrist tears into its cuff there, so a smooth one is laid over it that runs on
up the sleeve, and what is torn outside it is painted as the cuff's lining.
"""
import json
import os
import sys

import numpy as np
import xatlas
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter, map_coordinates, maximum_filter
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree

LOD = int(sys.argv[1])
DIR = f"work/{LOD}/"
WIDTH = [1536, 1024][LOD]
# How far up from the wrist the finished skin starts, clear of the cuff.
RIM = 22
# A figure whose cuffs are tight and sound says so in src/hands.json, {"cuff": "tight"}. Its hands are then finished from
# where the skin comes out of the cuff, and it is given no wrist. Lyra's sleeves are loose, and torn inside.
TIGHT = os.path.exists("src/hands.json") and json.load(open("src/hands.json")).get("cuff") == "tight"
FINGERS = ["Thumb", "Index", "Middle", "Ring", "Pinky"]
# Where the two outer joints are, as a share of the way from knuckle to tip.
JOINTS = [0.48, 0.755]
# Half the width of each nail, and its length.
NAILS = [(6.4, 13.5), (5.0, 11.2), (5.3, 11.8), (5.0, 11.2), (4.1, 9.2)]


def step(a, b, t):
    u = np.clip((t - a) / (b - a), 0, 1)
    return u * u * (3 - 2 * u)


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def load(key, wide):
    return np.fromfile(DIR + key, "f").reshape(-1, wide)


rig = json.load(open(DIR + "rig.json"))
names = rig["joints"]
world = [np.array(m).reshape(4, 4).T for m in rig["world"]]
binds = [np.array(m).reshape(4, 4).T for m in rig["binds"]]
rest = world[names.index("RightHand")] @ binds[names.index("RightHand")]
sizes = dict(POSITION=3, NORMAL=3, TEXCOORD_0=2, JOINTS_0=4, WEIGHTS_0=4, _HAIR_TANGENT=4, _HAIR_PROXY=4)
raw = {k: load(k, n) for k, n in sizes.items()}
index = np.fromfile(DIR + "index", "I").reshape(-1, 3)
points = raw["POSITION"] @ rest[:3, :3].T + rest[:3, 3]
turned = unit(raw["NORMAL"] @ np.linalg.inv(rest[:3, :3]))
share = np.zeros((len(points), len(names)))
for k in range(4):
    np.add.at(share, (np.arange(len(points)), raw["JOINTS_0"][:, k].astype(int)), raw["WEIGHTS_0"][:, k])
share /= share.sum(1, keepdims=True)
main = share.argmax(1)


def edges_of(f):
    ends = np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), axis=1)
    return np.unique(ends, axis=0, return_inverse=True, return_counts=True)


def rim_of(f):
    edges, _, count = edges_of(f)
    return np.unique(edges[count != 2])


def split(v, f, corners, w):
    """One round of Loop's subdivision. The rim's edges are not cut, so nothing opens along it."""
    edges, of, count = edges_of(f)
    of = of.reshape(3, -1).T
    inner = count == 2
    far = np.zeros((len(edges), 3))
    for k in range(3):
        np.add.at(far, of[:, k], v[f[:, (k + 2) % 3]])
    mid = 0.375 * (v[edges[:, 0]] + v[edges[:, 1]]) + 0.125 * far
    fixed = np.zeros(len(v), bool)
    fixed[edges[~inner].ravel()] = True
    degree, near = np.zeros(len(v)), np.zeros_like(v)
    for a, b in ((0, 1), (1, 0)):
        np.add.at(degree, edges[:, a], 1)
        np.add.at(near, edges[:, a], v[edges[:, b]])
    beta = (0.625 - (0.375 + 0.25 * np.cos(2 * np.pi / degree)) ** 2) / degree
    even = (1 - degree * beta)[:, None] * v + beta[:, None] * near
    even[fixed] = v[fixed]
    at = np.full(len(edges), -1)
    at[inner] = len(v) + np.arange(inner.sum())
    faces, attrs = [], []
    for t, m in enumerate(at[of]):
        ring, rows = [], []
        for k in range(3):
            ring.append(f[t, k])
            rows.append(corners[t, k])
            if m[k] >= 0:
                ring.append(m[k])
                rows.append((corners[t, k] + corners[t, (k + 1) % 3]) / 2)
        if len(ring) == 6:
            cut = [(0, 1, 5), (1, 2, 3), (3, 4, 5), (1, 3, 5)]
        else:
            # Fan from a cut edge, so no sliver lies along the rim.
            start = next((i for i, p in enumerate(ring) if p >= len(v)), 0)
            n = len(ring)
            cut = [(start, (start + i) % n, (start + i + 1) % n) for i in range(1, n - 1)]
        for piece in cut:
            faces.append([ring[i] for i in piece])
            attrs.append([rows[i] for i in piece])
    keep = edges[inner]
    return np.vstack([even, mid[inner]]), np.array(faces), np.array(attrs), np.vstack([w, (w[keep[:, 0]] + w[keep[:, 1]]) / 2])


def normals_of(v, f):
    n = np.zeros_like(v)
    face = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    for k in range(3):
        np.add.at(n, f[:, k], face)
    return unit(n)


def links(f, n):
    link = coo_matrix((np.ones(3 * len(f)), (f.ravel(), np.roll(f, 1, 1).ravel())), (n, n)).tocsr()
    return ((link + link.T) > 0).astype(float)


def lines_of(bones, v):
    """Each finger's knuckle, two joints and tip, down the middle of the finger as it was modelled."""
    other = np.array([np.linalg.norm(np.cross(v - c[2], unit(c[2] - c[1])), axis=1) for c in bones])
    out = []
    for i, b in enumerate(bones):
        along = unit(b[2] - b[1])
        reach = (v - b[2]) @ along
        tip = (other.argmin(0) == i) & (reach > 0) & (other[i] < 16)
        far = reach[tip].max()
        end = v[tip][reach[tip] > far - 5].mean(0)
        end = end + along * (far - (end - b[2]) @ along)
        if i == 0:
            out.append([*b, end])
            continue
        way = unit(end - b[0])
        row = [b[0]]
        for s in JOINTS:
            c = b[0] + (end - b[0]) * s
            # The middle of the finger there, between its back and its pad.
            ring = v[(abs((v - c) @ way) < 4) & (np.linalg.norm(v - c, axis=1) < 13)]
            mid = (ring.min(0) + ring.max(0)) / 2
            row.append(mid + way * ((c - mid) @ way))
        out.append([*row, end])
    return np.array(out)


def locate(p, lines, backs):
    """Which finger a point is on, how far from its tip, across it and out of its back, and past each joint."""
    best = np.full(len(p), 1e9)
    finger = np.zeros(len(p), int)
    tipward, across, back = np.zeros((3, len(p)))
    past = np.zeros((len(p), 3))
    for i, row in enumerate(lines):
        size = np.linalg.norm(np.diff(row, axis=0), axis=1)
        dirs = np.diff(row, axis=0) / size[:, None]
        near, seg, along = np.full(len(p), 1e9), np.zeros(len(p), int), np.zeros(len(p))
        for s in range(3):
            t = (p - row[s]) @ dirs[s]
            d = np.linalg.norm(p - row[s] - np.clip(t, 0, size[s])[:, None] * dirs[s], axis=1)
            on = d < near
            near[on], seg[on], along[on] = d[on], s, (size[:s].sum() + t)[on]
        on = near < best
        best[on], finger[on] = near[on], i
        tipward[on] = size.sum() - along[on]
        y = dirs[seg]
        out = unit(backs[i] - y * (y @ backs[i])[:, None])
        d = p - row[seg]
        across[on], back[on] = (d * np.cross(y, out)).sum(1)[on], (d * out).sum(1)[on]
        for j in range(3):
            past[on, j] = ((p - row[j]) @ unit(dirs[j] + dirs[max(j - 1, 0)]))[on]
    return finger, tipward, across, back, past


def rays(start, way, tris):
    """How far along each ray the first triangle is, which it is, and where on it."""
    a, e1, e2 = tris[:, 0], tris[:, 1] - tris[:, 0], tris[:, 2] - tris[:, 0]
    far, which, where = np.full(len(start), np.inf), np.full(len(start), -1), np.zeros((len(start), 3))
    for i, (o, d) in enumerate(zip(start, way)):
        p = np.cross(d, e2)
        det = (e1 * p).sum(1)
        det = np.where(abs(det) < 1e-9, np.nan, det)
        u = ((o - a) * p).sum(1) / det
        q = np.cross(o - a, e1)
        v, t = q @ d / det, (e2 * q).sum(1) / det
        t = np.where((u >= -1e-6) & (v >= -1e-6) & (u + v <= 1 + 1e-6) & (t > 0), t, np.inf)
        k = t.argmin()
        if np.isfinite(t[k]):
            far[i], which[i], where[i] = t[k], k, (1 - u[k] - v[k], u[k], v[k])
    return far, which, where


def raster(uv, width):
    face = np.full((width, width), -1, int)
    bary = np.zeros((width, width, 3), "f")
    for i, c in enumerate(uv * width - 0.5):
        x, y = np.maximum(0, np.floor(c.min(0)).astype(int))
        u, v = np.minimum(width, np.ceil(c.max(0)).astype(int) + 1)
        d = c[1:] - c[0]
        det = d[0, 0] * d[1, 1] - d[0, 1] * d[1, 0]
        if abs(det) < 1e-9:
            continue
        row, col = np.mgrid[y:v, x:u]
        px, py = col - c[0, 0], row - c[0, 1]
        a, b = (px * d[1, 1] - py * d[1, 0]) / det, (py * d[0, 0] - px * d[0, 1]) / det
        m = (a >= -1e-6) & (b >= -1e-6) & (a + b <= 1 + 1e-6)
        face[row[m], col[m]] = i
        bary[row[m], col[m]] = np.stack([1 - a - b, a, b], 2)[m]
    return face, bary


def lattice(p, size, seed):
    """Skin's fine lattice: 0 on the lines between cells scattered over it, rising inside each."""
    r = np.random.default_rng(seed)
    low, high = p.min(0) - size, p.max(0) + size
    cells = r.uniform(low, high, (int(np.prod((high - low) / size)), 3))
    cells = cells[cKDTree(p[::7]).query(cells, distance_upper_bound=size * 1.5)[0] < size * 1.5]
    d = cKDTree(cells).query(p, k=2)[0]
    return np.clip((d[:, 1] - d[:, 0]) / size, 0, 0.5)


def soft(p, size, seed):
    low = np.floor(p.min(0) / size).astype(int) - 2
    grid = np.random.default_rng(seed).random(np.ceil(p.max(0) / size).astype(int) - low + 4)
    return map_coordinates(grid, (p / size - low).T, order=2)


def drawn(p, path, width):
    """A line drawn on the palm, as a groove."""
    d = np.full(len(p), 1e9)
    for a, b in zip(np.array(path[:-1], float), np.array(path[1:], float)):
        t = np.clip((p - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)
        d = np.minimum(d, np.linalg.norm(p - a - t[:, None] * (b - a), axis=1))
    return np.exp(-((d / width) ** 2))


# The wrist laid over the model's own, from under the skin of the hand to well inside the sleeve, by height and angle.
TOP, DEEP, TORN = 47, -24, 18
AROUND = [48, 32][LOD]
HEIGHTS = np.concatenate([np.linspace(TOP, TORN, [11, 8][LOD]), np.linspace(TORN, DEEP, [5, 4][LOD])[1:]])


def ring_way(n):
    a = np.arange(n) * 2 * np.pi / n
    return np.column_stack([np.cos(a), 0 * a, np.sin(a)])


def wrist_shape(h, body):
    """How far the wrist's skin is from its middle, each millimetre from TORN to TOP and each five degrees round."""
    ring = h["v"][abs(h["v"][:, 1] - 30) < 6]
    mid = (ring.min(0) + ring.max(0)) / 2
    tris = np.vstack([h["v"][h["f"]], body])
    ups, way = np.arange(TORN, TOP + 1), ring_way(72)
    start = np.array([[mid[0], y, mid[2]] for y in ups for _ in way])
    size = rays(start, np.tile(way, (len(ups), 1)), tris)[0].reshape(len(ups), -1)
    size = np.where(np.isfinite(size), size, np.nanmedian(np.where(np.isfinite(size), size, np.nan), axis=0))
    return dict(mid=mid.tolist(), size=gaussian_filter(size, (2, 1.5), mode=("nearest", "wrap")).tolist())


def wrist_size(shape, y, angle):
    size = np.array(shape["size"])
    row = np.clip(y, TORN, TOP) - TORN
    return map_coordinates(np.column_stack([size, size[:, 0]]), [row, (angle % (2 * np.pi)) / (2 * np.pi) * 72], order=1)


def bare(ids, up):
    """Which triangles are skin all over, by the colour of the palm. Leather is darker, and gilt is yellower."""
    img = np.asarray(Image.open(DIR + "color.img").convert("RGB")).astype("f")
    img = gaussian_filter(img, (img.shape[0] / 1024, img.shape[0] / 1024, 0))
    uv = raw["TEXCOORD_0"][index[ids]]
    spots = np.concatenate([uv * 0.8 + uv.mean(1, keepdims=True) * 0.2, uv.mean(1, keepdims=True)], 1)
    c = np.stack([map_coordinates(img[:, :, k], (spots[:, :, ::-1] * img.shape[:2] - 0.5).reshape(-1, 2).T, order=1, mode="nearest").reshape(-1, 4) for k in range(3)], 2)
    light, warm = c.sum(2), c[:, :, 0] / np.maximum(c[:, :, 2], 1)
    palm = (up.min(1) > 70) & (up.max(1) < 105)
    return ((light > 0.7 * np.median(light[palm])) & (warm < 1.35 * np.median(warm[palm]))).all(1)


# The skin of each hand, its corners welded.
hands = []
taken = np.zeros(len(index), bool)
for side in ("Right", "Left"):
    bone = {f"{n}{i}": world[names.index(f"{side}Hand{n}{i}")][:3, 3] for n in FINGERS for i in (1, 2, 3)}
    wrist = world[names.index(side + "Hand")][:3, 3]
    y = unit(bone["Middle1"] - wrist)
    x = bone["Index1"] - bone["Pinky1"]
    x = unit(x - y * (x @ y))
    # A left hand's space is the mirror of a right's.
    frame = np.array([x, y, np.cross(x, y) * (1 if side == "Right" else -1)])
    local = (points - wrist) @ frame.T * 1000
    own = np.array([n.startswith(side + "Hand") for n in names])
    # A light mesh has triangles that run from the cuff to the middle of the hand. The cuff never comes up so far.
    up = local[index][:, :, 1]
    ids = np.flatnonzero(own[main][index].all(1) & ((up.min(1) > RIM) | (up.max(1) > 45)))
    if TIGHT:
        ids = ids[bare(ids, up[ids]) | (up[ids].min(1) > 75)]
    used, f = np.unique(index[ids], return_inverse=True)
    place, weld = np.unique(np.rint(raw["POSITION"][used] * 32767).astype(int), axis=0, return_inverse=True)
    weld = weld.ravel()
    f = weld[f.reshape(-1, 3)]
    # The largest piece is the hand. The rest is scraps inside it.
    part = connected_components(links(f, len(place)))[1][f[:, 0]]
    big = part == np.bincount(part).argmax()
    taken[ids[big]] = True
    whole = big & (f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 2] != f[:, 0])
    f, ids = f[whole], ids[whole]
    first = np.zeros(len(place), int)
    first[weld] = used
    alive, f = np.unique(f, return_inverse=True)
    f, first = f.reshape(-1, 3), first[alive]
    v = local[first]
    bones = [[(bone[f"{n}{i}"] - wrist) @ frame.T * 1000 for i in (1, 2, 3)] for n in FINGERS]
    # What is left of the model round this wrist: the last of its skin, and the inside of the cuff.
    near = own[main] | (main == names.index(side + "ForeArm"))
    torn = np.flatnonzero(near[index].all(1) & (local[index][:, :, 1].min(1) < 45) & (local[index][:, :, 1].max(1) > -10))
    hands.append(dict(side=side, torn=torn, local=local, frame=frame, wrist=wrist, v=v, f=f, w=share[first], first=first, old=raw["TEXCOORD_0"][index[ids]], lines=lines_of(bones, v) if LOD == 0 else np.array(json.load(open("work/lines.json"))[side])))

# The lighter mesh is too coarse to measure, and its fingers and wrists are the same ones.
if LOD == 0:
    shapes = {} if TIGHT else {h["side"]: wrist_shape(h, h["local"][index[h["torn"][~taken[h["torn"]]]]]) for h in hands}
    json.dump(shapes, open("work/wrists.json", "w"))
    json.dump({h["side"]: h["lines"].tolist() for h in hands}, open("work/lines.json", "w"))

tucked = []
for h in [] if TIGHT else hands:
    h["wristShape"] = shape = json.load(open("work/wrists.json"))[h["side"]]
    # The model's own wrist goes where the new one covers it, and what joins it to the cuff is tucked in under.
    p = h["local"] - np.array(shape["mid"]) * [1, 0, 1]
    h["out"] = np.hypot(p[:, 0], p[:, 2]) - wrist_size(shape, p[:, 1], np.arctan2(p[:, 2], p[:, 0]))
    left = h["torn"][~taken[h["torn"]]]
    hid = (h["out"][index[left]] < 4).all(1) & (h["local"][index[left]][:, :, 1] > 11).all(1)
    taken[left[hid]] = True
    y = h["local"][:, 1]
    tuck = np.unique(index[left[~hid]])
    tuck = tuck[(y[tuck] > 13) & (y[tuck] < 46) & (h["out"][tuck] < 4) & (h["out"][tuck] > -3)]
    to = h["local"][tuck].copy()
    away = np.hypot(p[tuck, 0], p[tuck, 2])
    to[:, [0, 2]] -= p[tuck][:, [0, 2]] * ((h["out"][tuck] + 3) / away)[:, None]
    tucked += [[int(i), *x] for i, x in zip(tuck, ((to @ h["frame"] / 1000 + h["wrist"] - rest[:3, 3]) @ np.linalg.inv(rest[:3, :3]).T).tolist())]
json.dump(tucked, open(DIR + "new-tucked.json", "w"))

atlas = xatlas.Atlas()
for h in hands:
    atlas.add_mesh(h["v"].astype("f"), h["f"].astype("I"))
charts, pack = xatlas.ChartOptions(), xatlas.PackOptions()
charts.max_cost, charts.max_iterations = 3.0, 4
pack.resolution, pack.padding = WIDTH, 6
atlas.generate(chart_options=charts, pack_options=pack)
print("islands", atlas.chart_count, "atlas", atlas.width, atlas.height)

moves = []
for n, h in enumerate(hands):
    side, v, f, w, lines, first = (h[k] for k in ("side", "v", "f", "w", "lines", "first"))
    source, cut, uv = atlas[n]
    assert np.array_equal(source[cut], f)
    corners = np.concatenate([h["old"], uv[cut]], axis=2).astype(float)
    # A thumb's back looks away from the way it closes: toward the first knuckle and into the palm.
    close, y = lines[1][0] + [0, 0, 30] - lines[0][0], unit(lines[0][3] - lines[0][2])
    backs = np.array([unit(y * (close @ y) - close), *[[0, 0, -1.0]] * 4])
    rim, before = rim_of(f), v
    # Lyra's hands are 1,500 triangles each, and cut twice. Finer ones are cut once, or they outweigh the rest of her.
    for _ in range(2 if len(f) < 2500 else 1):
        v, f, corners, w = split(v, f, corners, w)
        assert np.array_equal(rim_of(f), rim)
    free = np.ones(len(v), bool)
    free[rim] = False
    link = links(f, len(v))
    degree = np.asarray(link.sum(1))
    # Rounding a coarse finger off draws it in. Put back what it lost, evenly.
    normal = normals_of(v, f) * (1 if side == "Right" else -1)
    known = (np.arange(len(v)) < len(before)).astype(float)
    lost = np.zeros(len(v))
    lost[: len(before)] = ((before - v[: len(before)]) * normal[: len(before)]).sum(1)
    for _ in range(10):
        lost, known = lost + link @ lost / 6, known + link @ known / 6
    v[free] += (np.clip(lost / np.maximum(known, 1e-9), 0, 1)[:, None] * normal)[free]

    # The skin of a finger, shared across each joint. Below the knuckle it stays as the rigger had it.
    finger, _, _, _, past = locate(v, lines, backs)
    col = [[names.index(f"{side}Hand{name}{k}") for k in (1, 2, 3)] for name in FINGERS]
    base, fresh = w.copy(), np.zeros_like(w)
    for one, two, three in col[1:]:
        base[:, one] += base[:, two] + base[:, three]
        base[:, [two, three]] = 0
    reach = np.where(finger == 0, 8.0, 6.5)
    second, third = step(-reach, reach, past[:, 1]), step(-0.8 * reach, 0.8 * reach, past[:, 2])
    for i, (one, two, three) in enumerate(col):
        on = finger == i
        fresh[on, one], fresh[on, two], fresh[on, three] = (1 - second)[on], (second * (1 - third))[on], (second * third)[on]
    grown = np.where(finger == 0, step(-12, 2, past[:, 1]), step(6, 24, past[:, 0]))[:, None]
    smooth = base * (1 - grown) + fresh * grown
    h["rim"] = v[rim[v[rim][:, 1] < 75]]
    ease = ((step(0, 14, cKDTree(h["rim"]).query(v)[0]) if TIGHT else step(RIM, RIM + 14, v[:, 1])) * free)[:, None]
    for _ in range(5):
        smooth += 0.5 * ease * (link @ smooth / degree - smooth)
    w = w * (1 - ease) + smooth * ease
    normal = normals_of(v, f) * (1 if side == "Right" else -1)
    normal[rim] = turned[first[rim]] @ h["frame"].T
    h.update(v=v, f=f, w=w, n=normal, corners=corners, backs=backs)
    for i in range(1, 5):
        moves += [(col[i][k], h["wrist"] + lines[i][k] @ h["frame"] / 1000) for k in (1, 2)]
    print(side, "triangles", len(f), "rim", len(rim), "middle finger", np.round(lines[2]).tolist(), "thumb back", np.round(backs[0], 2))

fixed = [m.copy() for m in world]
for k, to in moves:
    fixed[k][:3, 3] = to
rows = []
for k, _ in moves:
    parent = names.index(names[k][:-1] + str(int(names[k][-1]) - 1))
    was, now = [(np.linalg.inv(m[parent]) @ m[k])[:3, 3] for m in (world, fixed)]
    rows.append(dict(joint=k, bind=(np.linalg.inv(fixed[k]) @ rest).T.ravel().tolist(), shift=(now - was).tolist(), to=now.tolist()))
json.dump(rows, open(DIR + "new-rig.json", "w"))

# Paint, texel by texel, by where each lies on the hand.
def lining():
    """The torn skin outside each new wrist, painted as dark as the cuff it is torn from."""
    img = Image.open(DIR + "color.img").convert("RGB")
    paint = np.asarray(img).astype("f")
    width = paint.shape[0]
    assert paint.shape[1] == width
    skin = step(1.1, 1.25, paint[:, :, 0] / np.maximum(paint[:, :, 2], 1)) * step(40, 70, paint[:, :, 0])
    for h in hands:
        ids = h["torn"][~taken[h["torn"]]]
        face, bary = raster(raw["TEXCOORD_0"][index[ids]], width)
        on = face >= 0
        corners = index[ids][face[on]]
        up, out = np.einsum("ij,ij->i", h["local"][corners][:, :, 1], bary[on]), np.einsum("ij,ij->i", h["out"][corners], bary[on])
        amount = np.zeros((width, width))
        # The trim is as tan as skin, but starts farther up the sleeve and is never so pink or so light.
        r, b = paint[on][:, 0], paint[on][:, 2]
        pink = step(160, 180, r) * step(1.8, 1.65, r / np.maximum(b, 1)) * step(0, 3, up)
        amount[on] = np.maximum(step(7.5, 10, up), pink) * step(0, 1, out) * step(16, 12, out)
        dark = np.median(paint[on][(skin[on] == 0) & (up > 4)], axis=0) * 0.7
        # Two texels past each triangle's edge, which a smoothed texture reads too.
        amount = np.where(on, amount, maximum_filter(amount, [5, 3][LOD])) * skin
        print(h["side"], "lining texels", int((amount > 0.5).sum()), "to", dark.round())
        paint += amount[:, :, None] * (dark - paint)
    Image.fromarray(np.rint(paint).astype("B")).save(DIR + "new-body-color.webp", quality=96, method=5)


start = np.cumsum([0] + [len(h["v"]) for h in hands])
F = np.vstack([h["f"] + o for h, o in zip(hands, start)])
C = np.vstack([h["corners"] for h in hands])
V = np.vstack([h["v"] for h in hands])
face, bary = raster(C[:, :, 2:], WIDTH)
valid = face >= 0
fill = tuple(distance_transform_edt(~valid, return_distances=False, return_indices=True))
tri, bary = face[valid], bary[valid]
P = np.einsum("ijk,ij->ik", V[F[tri]], bary)
at = np.einsum("ijk,ij->ik", C[tri][:, :, :2], bary)
which = (tri >= len(hands[0]["f"])).astype(int)


def sample(name):
    src = np.asarray(Image.open(DIR + name + ".img").convert("RGB"))
    where = (at[:, ::-1] * src.shape[:2] - 0.5).T
    return np.stack([map_coordinates(c, where, order=1, mode="nearest") for c in src.transpose(2, 0, 1)], 1).astype("f")


nail, light, wall, height, warm, line, faded = np.zeros((7, len(P)))
for n, h in enumerate(hands):
    on = which == n
    p = P[on]
    finger, tipward, across, back, past = locate(p, h["lines"], h["backs"])
    top, under = step(0.5, 3, back), step(-0.5, -3, back)
    half, long = np.array(NAILS)[finger].T
    a = (tipward - 1.6 - long / 2) / (long / 2)
    # Square at the free edge and round at the root.
    r = (abs(across / half) ** 3 + np.where(a > 0, abs(a) ** 2.4, abs(a) ** 5)) ** (1 / 2.8)
    plate = step(1.03, 0.94, r) * top
    fold = np.exp(-(((r - 1.05) / 0.07) ** 2)) * top * step(-1.1, -0.5, a)
    nail[on], wall[on] = plate, fold
    light[on] = plate * (0.6 * step(0.55, 0.8, a) + step(-0.8, -0.95, a))
    wave = 0.5 * np.sin(across * 0.9 + finger) + 0.35 * np.sin(across * 2.1 + 2 * finger)
    folds, blush = np.zeros((2, len(p)))
    for j, lines in ((1, [-3.4, -1.7, 0, 1.8, 3.5]), (2, [-1.2, 0.4])):
        for s in lines:
            bow = s * (1 - (across / 11) ** 2)
            folds += (0.9 - 0.15 * abs(s)) * np.exp(-(((past[:, j] - bow - wave * 0.45) / 0.33) ** 2)) * top * step(7.5, 4, abs(across))
        folds += 1.1 * np.exp(-(((past[:, j] + 1 + wave * 0.3) / 0.45) ** 2)) * under
        blush += np.exp(-((past[:, j] / 6) ** 2)) * (0.75 if j == 1 else 0.4)
    folds += np.exp(-(((past[:, 0] - 19 + wave * 0.3) / 0.5) ** 2)) * under * (finger > 0)
    blush += 0.7 * np.exp(-((past[:, 0] / 9) ** 2)) * step(4, 12, back) + 0.55 * step(12, 2, tipward) * (1 - plate)
    palm = step(4, 9, p[:, 2]) * step(96, 88, p[:, 1])
    for path in ([(30, 70), (18, 66), (6, 54), (1, 40), (2, 27)], [(30, 71), (12, 66), (-10, 56), (-30, 48)], [(-38, 70), (-20, 74), (-4, 80), (8, 90)]):
        folds += 0.7 * palm * drawn(p[:, :2], path, 0.65)
    fade = step(2, 14, cKDTree(h["rim"]).query(p)[0]) if TIGHT else step(RIM + 2, RIM + 14, p[:, 1])
    faded[on] = fade
    # In millimetres. The nail sits in its bed and stands a little proud toward the tip.
    skin = 0.05 * lattice(p, 1.15, 5) + 0.035 * soft(p, 2.6, 3)
    height[on] = fade * (-0.17 * np.clip(folds, 0, 1.3) + skin * (1 - plate) + plate * (0.10 + 0.12 * step(0.6, -1, a)) - 0.22 * fold)
    line[on], warm[on] = fade * np.clip(folds, 0, 1.2), fade * blush


def spread(a):
    out = np.zeros(valid.shape + a.shape[1:], "f")
    out[valid] = a
    return out[fill]


def save(name, data, size, quality):
    img = Image.fromarray(np.clip(np.rint(spread(data)), 0, 255).astype("B"))
    if size != WIDTH:
        img = img.resize((size, size), Image.Resampling.LANCZOS)
    img.save(DIR + f"new-{name}.webp", quality=quality, method=5)


fade = faded
mottle = soft(P, 5, 21) - 0.5 + 0.5 * (soft(P, 1.7, 22) - 0.5)
color = sample("color")
# The cuff's dark ran into the skin beside it.
low = P[:, 1] < RIM + 30
for n in range(0 if TIGHT else len(hands)):
    on = low & (which == n)
    plain = np.median(color[on], axis=0)
    color[on] += step(0.93, 0.8, color[on].sum(1) / plain.sum())[:, None] * (plain - color[on])
color += fade[:, None] * (warm[:, None] * [9, -5, -4] + mottle[:, None] * [7, 9, 9] - line[:, None] * [15, 17, 15])
bed = np.median(color, axis=0) + [14, 6, 8]
color += nail[:, None] * 0.75 * (bed - color) + light[:, None] * [16, 18, 16] - wall[:, None] * [15, 17, 15]
save("hand-color", color, WIDTH, 90)
finish = sample("mr")
finish[:, 1] += nail * (92 - finish[:, 1]) + fade * line * 12
save("hand-mr", finish, 512, 86)

# Relief: how the height rises along each way of the texture, over how far that is on the skin.
dy, dx = np.gradient(gaussian_filter(spread(height), 0.6))
e1, e2 = V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]
t1, t2 = (C[:, 1, 2:] - C[:, 0, 2:]) * WIDTH, (C[:, 2, 2:] - C[:, 0, 2:]) * WIDTH
det = t1[:, 0] * t2[:, 1] - t2[:, 0] * t1[:, 1]
det = np.where(abs(det) < 1e-9, 1e-9, det)[:, None]
du = np.linalg.norm((e1 * t2[:, 1:] - e2 * t1[:, 1:]) / det, axis=1)[tri]
dv = np.linalg.norm((e2 * t1[:, :1] - e1 * t2[:, :1]) / det, axis=1)[tri]
slope = np.stack([-dx[valid] / np.maximum(du, 0.02), dy[valid] / np.maximum(dv, 0.02), np.ones(len(P))], 1)
slope[:, :2] = np.clip(slope[:, :2], -1.2, 1.2)
save("hand-normal", unit(slope) * 127.5 + 127.5, WIDTH, 92)

# One vertex for each place and each island of the atlas it is on.
W = np.vstack([h["w"] for h in hands])
N = np.vstack([h["n"] @ h["frame"] for h in hands])
X = np.vstack([h["v"] @ h["frame"] / 1000 + h["wrist"] for h in hands])

# The wrists, after the paint is made: each takes its skin from the hand above it, turned back down its own length.
for h, o in [] if TIGHT else zip(hands, start):
    shape, way = h["wristShape"], ring_way(AROUND)
    mid, angle = np.array(shape["mid"]), np.arange(AROUND) * 2 * np.pi / AROUND
    y = np.repeat(HEIGHTS, AROUND)
    # A little proud of the skin it covers, and under the hand's at the top.
    size = wrist_size(shape, y, np.tile(angle, len(HEIGHTS))) + 0.8 - 2.6 * step(40, TOP, y) - 0.04 * np.maximum(TORN - y, 0)
    out = np.tile(way, (len(HEIGHTS), 1))
    v = np.column_stack([mid[0] + out[:, 0] * size, y, mid[2] + out[:, 2] * size])
    a = (np.arange(len(HEIGHTS) - 1)[:, None] * AROUND + np.arange(AROUND)).ravel()
    b = a - a % AROUND + (a + 1) % AROUND
    f = np.vstack([np.column_stack([a, b, b + AROUND]), np.column_stack([a, b + AROUND, a + AROUND])])
    if ((normals_of(v, f) * out).sum(1).mean() > 0) != (h["side"] == "Right"):
        f = f[:, ::-1]
    n = normals_of(v, f) * (1 if h["side"] == "Right" else -1)
    # The hand's own shares, handed over to the forearm as it goes up the sleeve.
    w = h["w"][cKDTree(h["v"]).query(v)[1]]
    arm = np.eye(len(names))[names.index(h["side"] + "ForeArm")]
    up = step(22, -8, y)[:, None]
    w = w * (1 - up) + arm * up
    skin = np.column_stack([np.full(len(v), mid[0]), TOP + (TOP - y) * 0.35, np.full(len(v), mid[2])])
    _, hit, where = rays(skin, out, h["v"][h["f"]])
    uv = np.einsum("ijk,ij->ik", h["corners"][hit][:, :, 2:], where)[f]
    # A triangle whose corners fall on different islands takes one corner's colour.
    apart = np.linalg.norm(uv - np.roll(uv, 1, 1), axis=2).max(1) > 0.05
    uv[apart] = uv[apart][:, :1]
    print(h["side"], "wrist triangles", len(f), "of one colour", int(apart.sum()), "size", np.round([size.min(), size.max()]))
    F = np.vstack([F, f + len(X)])
    C = np.vstack([C, np.concatenate([0 * uv, uv], axis=2)])
    X = np.vstack([X, v @ h["frame"] / 1000 + h["wrist"]])
    N, W = np.vstack([N, n @ h["frame"]]), np.vstack([W, w])
if TIGHT:
    if os.path.exists(DIR + "new-body-color.webp"):
        os.remove(DIR + "new-body-color.webp")
else:
    lining()
key = np.column_stack([F.ravel(), np.rint(C[:, :, 2:].reshape(-1, 2) * 65535)]).astype(int)
corner, order = np.unique(key, axis=0, return_inverse=True)
assert len(corner) < 65536, len(corner)
who = corner[:, 0]
into = np.linalg.inv(rest)
most = np.argsort(-W, 1)[:, :4]
parts = np.take_along_axis(W, most, 1)
parts = np.rint(parts / parts.sum(1, keepdims=True) * 255)
parts[:, 0] += 255 - parts.sum(1)
out = {
    "POSITION": ("h", np.rint((X @ into[:3, :3].T + into[:3, 3])[who] * 32767)),
    "NORMAL": ("h", np.rint(unit(N @ rest[:3, :3])[who] * 32767)),
    "TEXCOORD_0": ("H", corner[:, 1:]),
    "JOINTS_0": ("B", most[who]),
    "WEIGHTS_0": ("B", parts[who]),
    "index": ("H", order.reshape(-1, 3)),
    "kept": ("I", index[~taken]),
}
for k in ("_HAIR_TANGENT", "_HAIR_PROXY"):
    seen = raw[k][np.concatenate([h["first"] for h in hands])]
    print(k, "on the hands", np.round(seen.min(0), 2), np.round(seen.max(0), 2))
    out[k] = ("h", np.tile(np.rint(np.median(seen, axis=0) * 32767), (len(who), 1)))
for k, (kind, a) in out.items():
    np.ascontiguousarray(a).astype(kind).tofile(DIR + "new-" + k)
print("vertices", len(who), "atlas filled", round(valid.mean(), 2))
