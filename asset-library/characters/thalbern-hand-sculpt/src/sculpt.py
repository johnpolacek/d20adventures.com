"""Sculpt the existing skin in wrist coordinates. Keep every original weight."""

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.sparse import coo_matrix, diags

sys.path.insert(0, str(Path("../thalbern-hand-polish/src").resolve()))
from fit import BIND_LEFT, BIND_RIGHT, unit, step, normals
from atlas import raster, detail

sys.path.insert(0, str(Path("../../pipeline").resolve()))
from hand_sculpt import finger_frame, finger_profile, resurface_thumbs, thumbnail

THUMB_ROLL = [24, 37]


def split(tri, reach, count):
    # Shared edges split together, including both copies at UV boundaries.
    edges = {}
    faces = []
    for face in tri:
        mids = []
        for a, b in zip(face, np.roll(face, -1)):
            key = min(a, b), max(a, b)
            mids.append(edges.setdefault(key, count + len(edges)) if min(reach[a], reach[b]) > 62 else -1)
        bits = np.array(mids) >= 0
        n = bits.sum()
        if not n:
            faces.append(face)
            continue
        k = next(i for i in range(3) if bits[i] and (n == 3 or not bits[i - 1]))
        a, b, c = np.roll(face, -k)
        u, v, w = np.roll(mids, -k)
        if n == 1:
            faces.extend([[a, u, c], [u, b, c]])
        elif n == 2:
            faces.extend([[a, u, c], [u, b, v], [u, v, c]])
        else:
            faces.extend([[a, u, w], [u, b, v], [w, v, c], [u, v, w]])
    return np.array(faces), np.array(list(edges)).T


def weights(joints, pull, a, b):
    # Quantize by largest remainder so each midpoint still sums to exactly 255.
    if not len(a):
        return joints, pull
    js, ws = [], []
    for i, j in zip(a, b):
        group = {}
        for k in (i, j):
            for joint, w in zip(joints[k], pull[k]):
                group[int(joint)] = group.get(int(joint), 0) + int(w)
        top = sorted(group, key=lambda k: (-group[k], k))[:4]
        x = np.array([group[k] for k in top] + [0] * (4 - len(top)), float)
        x *= 255 / x.sum()
        row = np.floor(x).astype(int)
        row[np.argsort(row - x)[: 255 - row.sum()]] += 1
        js.append(top + [0] * (4 - len(top)))
        ws.append(row)
    return np.vstack([joints, js]), np.vstack([pull, ws])


def smooth(x, tri, amount, steps):
    a, b = np.unique(np.sort(np.vstack([tri[:, [i, (i + 1) % 3]] for i in range(3)]), axis=1), axis=0).T
    graph = coo_matrix((np.ones(len(a)), (a, b)), shape=(len(x),) * 2).tocsr()
    graph += graph.T
    avg = diags(1 / np.maximum(graph.sum(1).A1, 1)) @ graph
    for _ in range(steps):
        x = x + amount[:, None] * (avg @ x - x)
    return x


def sculpt(p, tri, curves, lod, side):
    x, y, z = p.T
    # Roll the dorsal ridges into the palm. Polish the sharp web cusps.
    blend = step(62, 95, y)
    rolled = smooth(p, tri, blend * (0.40 if not lod else 0.11), 4)
    lines, f, t, along, into, wide, u, v = finger_frame(p, rolled, curves)
    radius = np.array([12.6, 10.5, 11.0, 10.5, 8.5])[f]
    scale = finger_profile(u, v, t, radius)
    radial = u[:, None] * wide + v[:, None] * into
    roll = step(0.22, 1.1, t) * np.where(f == 3, 0.94, 0.76)
    shaped = rolled + (roll * (scale - 1))[:, None] * radial
    # A little more space on the outside of the ring finger and a graduated
    # resting curl. These offsets disappear in the fitted grip shapes.
    shift = np.array([0, -2, 1.5, 5.8, 2.4])[f] * step(0.06, 1.45, t)
    shaped[:, 0] += shift
    # Rotate pads with the fingertips about the two distal knuckles.
    # Ease each bend independently to keep the idle silhouette staggered.
    for joint, angles in [(2.78, [0, -17, -15, -13, -12]), (1.78, [0, -21, -16, -11, -11])]:
        pivot = lines(joint)[f]
        # Swing and Idle share the right finger rotations. Keep that hand
        # closer to the original curl so the middle fingertip stays tucked.
        angle = (0.38 if side else 1) * np.deg2rad(np.array(angles)[f]) * step(joint - 0.46, joint + 0.48, t)
        dy, dz = (shaped - pivot)[:, 1:].T.copy()
        shaped[:, 1] = pivot[:, 1] + dy * np.cos(angle) - dz * np.sin(angle)
        shaped[:, 2] = pivot[:, 2] + dz * np.cos(angle) + dy * np.sin(angle)
    shaped += (np.array([0, -2, -3, 5, 0])[f] * step(1, 4, t))[:, None] * along
    shaped[:, 2] -= 1.6 * np.exp(-(((t - 0.28) / 0.43) ** 2)) * step(0, -8, v) * blend
    # Crown the actual skin at the nail, lower the horseshoe cuticle.
    nail, border, *_ = detail(p, np.zeros(len(p)), [curves])
    patch, bed, edge, out = thumbnail(p, curves[0], THUMB_ROLL[side])
    shaped -= ((0.58 * nail - 0.28 * border) * (1 - patch))[:, None] * into
    shaped += (0.58 * bed - 0.28 * edge)[:, None] * out
    soft = blend * step(138, 105, y) * step(3, -9, z)
    shaped = smooth(shaped, tri, soft * (0.48 if not lod else 0.08), 6)
    return smooth(shaped, tri, blend * (0.24 if not lod else 0.06), 2)


def apply(mat, p):
    return np.einsum("ijk,ik->ij", mat, p)


def dorsum(p):
    # Broad surface behind the knuckles. Exclude the palm and thumb.
    x, y, z = p.T
    return step(46, 64, y) * step(118, 90, y) * step(9, -3, z) * step(55, 42, abs(x + 5))


def wrist_tint(p):
    # The body atlas has two baked shadows from the left cuff, even
    # after lighting is removed. Lift them in linear vertex color on
    # both sides of the UV split. Leave the shared atlas intact.
    x, y, z = p.T
    inner = np.exp(-((x + 14 + 0.21 * (y - 31)) / 4.4) ** 2)
    outer = np.exp(-((x + 39 + 0.22 * (y - 31)) / 4.8) ** 2)
    mask = step(28, 44, y) * step(77, 54, y) * step(3, -6, z) * step(-40, -27, z)
    return (mask * (inner + 1.2 * outer))[:, None] * [60, 73, 70]


def soften_back(p, n):
    # Average across the metacarpals, including the skin band which
    # shares the body texture. Preserve the broad arch, knuckles and rim.
    x, y, z = p.T
    falloff = step(29, 46, y) * step(114, 86, y) * step(8, -4, z) * step(57, 40, abs(x + 3))
    falloff *= step(-41, -30, z) * step(0.05, -0.48, n[:, 2])
    samples = np.flatnonzero(falloff > 0)
    # Collapse UV copies before fitting the broad shading surface.
    _, first = np.unique(p[samples], axis=0, return_index=True)
    src = samples[first]
    result = n.copy()
    for i in samples:
        d = (p[src] - p[i]) / [15, 7, 12]
        w = np.exp(-0.5 * (d * d).sum(1))
        avg = unit(np.average(n[src], axis=0, weights=w))
        result[i] = unit(n[i] + 0.87 * falloff[i] * (avg - n[i]))
    return result


def build(lod):
    path = "work/" + str(lod)

    def read(key, size=3, fmt="h"):
        return np.fromfile(path + key, fmt).reshape(-1, size)

    def save(key, a, fmt="f"):
        a.astype(fmt).tofile(path + "new" + key)

    data = json.loads(Path(path + ".json").read_text())
    bind, shot, ibm = np.array(data["transforms"]).reshape(3, -1, 4, 4).transpose(0, 1, 3, 2)
    pos = read("0POSITION") / 32767.0
    source = read("0NORMAL") / 32767.0
    matrix = (bind @ ibm)[0]
    world = pos @ matrix[:3, :3].T + matrix[:3, 3]
    side = (world[:, 0] < 0).astype(int)
    local = np.empty_like(pos)
    frames = []
    bases = []
    for s, h in enumerate([9, 28]):
        y = unit(bind[h + 7, :3, 3] - bind[h, :3, 3])
        z = unit(np.cross(y, bind[h + 4, :3, 3] - bind[h + 13, :3, 3]))
        axes = np.stack([np.cross(z, y), y, -z if s else z], axis=1)
        bases.append(axes)
        frames.append(axes.T @ matrix[:3, :3] * 1000)
        mask = side == s
        local[mask] = (world[mask] - bind[h, :3, 3]) @ axes * 1000
    original = read("index", 3, "I")
    # Lock the actual material boundary. Coarse wrist facets reach into
    # the palm well past the nominal start of the hand texture.
    _, welded = np.unique(pos, axis=0, return_inverse=True)
    edges, counts = np.unique(
        np.sort(np.vstack([welded[original[:, [k, (k + 1) % 3]]] for k in range(3)]), axis=1),
        axis=0,
        return_counts=True,
    )
    rim = np.isin(welded, edges[counts == 1])
    reach = np.where(rim, 0, local[:, 1])
    if lod:
        # Large triangles already cover entire joints on the two smaller
        # hands. Preserve their original topology and contact band.
        tri = original
        a = b = np.array([], dtype=int)
    else:
        tri, (a, b) = split(original, reach, len(pos))

    def extend(arr):
        return np.vstack([arr, (arr[a].astype(float) + arr[b]) / 2])

    save("index", tri, "I")
    js, w = weights(read("0JOINTS_0", 4, "B"), read("0WEIGHTS_0", 4, "B"), a, b)
    save("0JOINTS_0", js, "B")
    save("0WEIGHTS_0", w, "B")
    for key, fmt in [("0_HAIR_TANGENT", "h"), ("0_HAIR_PROXY", "h"), ("0TEXCOORD_0", "H")] + [
        (str(i) + "COLOR_0", "B") for i in range(5)
    ]:
        arr = np.fromfile(path + key, fmt).reshape(len(pos), -1)
        save(key, np.rint(extend(arr)), fmt)
    skin = np.einsum("ij,ijkl->ikl", w / 255.0, (shot @ ibm)[js])
    linear = skin[:, :3, :3]
    base = extend(pos)
    xyz = extend(local)
    sides = np.r_[side, side[a]]
    # Weld for geometry only. Every chart shares the same normals and motion.
    pts, first, rev = np.unique(np.round(base, 8), axis=0, return_index=True, return_inverse=True)
    faces = rev[tri]
    out = base.copy()
    for s, curves in enumerate([BIND_LEFT, BIND_RIGHT]):
        ids = np.flatnonzero(sides[first] == s)
        remap = np.full(len(first), -1)
        remap[ids] = np.arange(len(ids))
        patch = remap[faces[remap[faces[:, 0]] >= 0]]
        p = xyz[first[ids]]
        moved = sculpt(p, patch, curves, lod, s)
        out[first[ids]] += (moved - p) @ np.linalg.inv(frames[s]).T
        if s and not lod:
            # Offset the relaxed right hand away from the side of the coat.
            # Solve in the idle frame so bent pads move with the knuckles.
            idle = np.array(data["idle"]).reshape(-1, 4, 4).transpose(0, 2, 1)
            m = np.einsum("ij,ijkl->ikl", w[first[ids]] / 255.0, (idle @ ibm)[js[first[ids]]])[:, :3, :3]
            lift = (step(58, 128, p[:, 1]) * step(205, 135, p[:, 1]))[:, None] * [-0.006, 0, 0]
            correction = np.linalg.solve(m, lift[:, :, None])[:, :, 0]
            out[first[ids]] += smooth(correction, patch, np.full(len(p), 0.65), 14)
    fixed = np.r_[rim, np.zeros(len(a), bool)]
    amount = step(61, 82, xyz[:, 1])[:, None]
    # Pin two narrow folds near the right thumb root and ring web.
    # These have almost coplanar triangles even in the source mesh.
    for center in ([45, 67, 13], [-35, 93, 8]):
        d = np.linalg.norm(xyz - center, axis=1)
        amount[sides == 1] *= step(8, 22, d[sides == 1])[:, None]
    if lod:
        # Reduce the rest offset where a single facet spans a whole joint.
        amount *= 0.65
    amount[fixed] = 0
    out = base + amount * (out - base)
    # Limit shortening of edges at knuckles. A compressed rest
    # edge would register excessive stretch when the grip closes.
    edges = np.unique(np.sort(np.vstack([faces[:, [k, (k + 1) % 3]] for k in range(3)]), axis=1), axis=0)
    i, j = first[edges.T]
    old = np.linalg.norm(base[i] - base[j], axis=1)
    # At full detail the index and middle pads on the left benefit.
    # Applying the same constraint on the right twists the draw fingers.
    limit = 0.82 * step(110, 130, np.minimum(xyz[i, 1], xyz[j, 1])) * (sides[i] == 0)
    minimum = (0.97 if lod else limit) * old
    if not lod:
        # Avoid very short edges in the right finger webs when the pads
        # widen. Limit the adjustment to the proximal region.
        draw = apply(linear, base + extend(read("2POSITION", 3, "f"))) + skin[:, :3, 3]
        draw = extend(draw[:len(pos)])
        length = np.linalg.norm(draw[i] - draw[j], axis=1) / np.linalg.norm(matrix[:3, 0])
        web = (sides[i] == 1) * step(144, 121, np.maximum(xyz[i, 1], xyz[j, 1]))
        minimum = np.maximum(minimum, web * np.minimum(1.06 * old, length / 2))
    for _ in range(10):
        e = out[i] - out[j]
        err = np.maximum(minimum - np.linalg.norm(e, axis=1), 0)
        offset = 0.38 * err[:, None] * unit(e)
        np.add.at(out, i, offset * amount[i])
        np.add.at(out, j, -offset * amount[j])
    packed = np.rint(out[first] * 32767)
    out = packed[rev] / 32767
    normal = unit(extend(source) * (1 - amount) + amount * normals(out[first], faces)[rev])
    normal[fixed] = extend(source)[fixed]
    # A normal-only pass keeps the original sculpt's shape and contact.
    body = read("bodyPOSITION") / 32767.0
    body_world = body @ matrix[:3, :3].T + matrix[:3, 3]
    referenced = np.zeros(len(body), bool)
    referenced[read("bodyIndex", 3, "I")] = True
    body_normals = read("bodyNORMAL").copy()
    body_color = read("bodyCOLOR_0", 4, "B").astype(float)
    hand_color = np.rint(extend(read("0COLOR_0", 4, "B")))
    delta_normal = np.zeros_like(normal)
    for s, h in enumerate([9, 28]):
        frame = frames[s]
        rot = frame / np.linalg.norm(frame[0])
        local_body = (body_world - bind[h, :3, 3]) @ bases[s] * 1000
        x, y, z = local_body.T
        ids = np.flatnonzero(referenced & (y > 29) & (y < 114) & (abs(x) < 61) & (z < 8) & (z > -41))
        hand = np.flatnonzero(sides == s)
        points = np.vstack([local_body[ids], xyz[hand]])
        if s == 0:
            tint = wrist_tint(points)
            body_color[ids, :3] += tint[:len(ids)]
            hand_color[hand, :3] += tint[len(ids):]
        ns = np.vstack([body_normals[ids] / 32767.0, normal[hand]]) @ rot.T
        delta = (soften_back(points, ns) - ns) @ rot
        body_normals[ids] = np.rint(body_normals[ids] + 32767 * delta[:len(ids)])
        delta_normal[hand] = delta[len(ids):]
    save("BodyNormal", body_normals, "h")
    save("BodyColor", np.clip(np.rint(body_color), 0, 255), "B")
    save("0COLOR_0", np.clip(np.rint(hand_color), 0, 255), "B")
    normal += delta_normal
    save("0NORMAL", np.rint(normal * 32767), "h")
    save("0POSITION", packed[rev], "h")
    for k in range(1, 5):
        key = str(k)
        delta = extend(read(key + "POSITION", 3, "f"))
        dn = extend(read(key + "NORMAL", 3, "f"))
        if k < 4:
            s = int(k != 1)
            # Interpolate in posed space, then invert each midpoint's actual
            # quantized skin. This avoids linear blend bulges at new vertices.
            start = apply(linear, base + delta) + skin[:, :3, 3]
            goal = extend(start[: len(pos)])
            active = (sides == s) & (xyz[:, 1] > 61) & ~fixed
            if k == 1:
                seat = shot[9] @ np.array(data["matrix"]).reshape(4, 4).T
                q = (goal - seat[:3, 3]) @ seat[:3, :3] * 1000
                gap = np.linalg.norm(q[:, [0, 2]], axis=1) - np.interp(q[:, 1], *np.array(data["rings"]).T)
                push = np.maximum(0.05 - gap, 0)
                if lod:
                    push[:] = 0
                goal += unit(q * [1, 0, 1]) @ seat[:3, :3].T * push[:, None] / 1000
                print("grip vertices inside", (gap[active] < 0).sum(), ((gap + push)[active] < 0).sum())
            solved = np.linalg.solve(linear, (goal - start)[:, :, None])[:, :, 0]
            delta[active] += (base - out + solved)[active]
            n = unit(np.linalg.solve(linear, normals(goal[first], faces)[rev, :, None])[:, :, 0])
            n = unit(n + delta_normal)
            dn[active] = (n - normal)[active]
        save(key + "POSITION", delta)
        save(key + "NORMAL", dn)
    surface = xyz + apply(np.array(frames)[sides], out - base)
    uv = extend(read("0TEXCOORD_0", 2, "H") / 65535.0)
    paint(path, tri, uv, xyz, surface, sides, lod)


def paint(path, tri, uv, local, surface, side, lod):
    width = 512 if lod == 2 else 1024
    valid, idx, bary, fill = raster(uv[tri], width)
    p = np.einsum("ijk,ij->ik", local[tri[idx]], bary)
    fitted = np.einsum("ijk,ij->ik", surface[tri[idx]], bary)
    ids = side[tri[idx, 0]]
    nail, border, crease, _, _ = detail(p, ids, [BIND_LEFT, BIND_RIGHT])
    x, y, z = p.T
    fade = step(56, 85, y)
    palm = step(6, 15, z) * step(125, 102, y) * fade
    folds = np.zeros(len(p))
    # Three offset arcs, a shorter secondary branch and fine creases.
    for curve, lo, hi, depth in [
        (98 - 0.20 * x - 0.004 * x * x, -54, 11, 1.0),
        (83 + 0.22 * x - 0.003 * x * x, -35, 33, 0.94),
        (59 + 1.42 * x - 0.020 * x * x, -6, 33, 0.74),
        (81 + 0.37 * x - 0.004 * x * x, -30, 8, 0.42),
    ]:
        d = y - curve + 0.33 * np.sin(0.45 * x) + 0.09 * np.sin(2 * x)
        folds += (
            depth
            * step(lo, lo + 9, x)
            * step(hi, hi - 10, x)
            * (np.exp(-((d / 0.65) ** 2)) + 0.35 * np.exp(-((d / 1.65) ** 2)))
        )
    folds *= 0.52 * palm
    # Retire both the scanned highlight and the polish pass's thumbnail.
    # The surrounding band supplies the local skin tone on each hand.
    color = np.array(Image.open(path + "BaseColor.webp").convert("RGB"), float)[valid]
    patch = resurface_thumbs(fitted, ids, [BIND_LEFT, BIND_RIGHT], THUMB_ROLL, color, nail, border)
    crease *= 1 - patch
    grain = np.random.default_rng(22).normal(size=len(p)) * (1 - 0.88 * nail)
    # Knock back the scanned shadow in the repaired web.
    web = step(21, 4, abs(x + 27)) * step(82, 102, y) * step(146, 116, y)
    color += fade[:, None] * (
        grain[:, None] * 2
        + web[:, None] * [8, 7, 6]
        + nail[:, None] * [5, 4, 1]
        - folds[:, None] * [28, 25, 21]
        - crease[:, None] * [8, 6, 5]
    )

    def pad(arr):
        grid = np.zeros(valid.shape + arr.shape[1:])
        grid[valid] = arr
        return grid[fill]

    def save(key, arr):
        Image.fromarray(np.clip(np.rint(pad(arr)), 0, 255).astype("B")).save(
            path + "new" + key + ".webp", quality=96
        )

    # Suppress the dark painted tracks that follow the scan's ridges.
    back = dorsum(p)
    for s in [0, 1]:
        mask = (ids == s) & (back > 0)
        tone = np.median(color[mask], axis=0)
        # The little-finger side of the left hand has two deep stripes.
        strength = 0.53 + 0.33 * (s == 0) * step(-9, -30, x[mask])
        if s == 0:
            strength = strength * step(54, 74, y[mask])
        color[mask] += (strength * back[mask])[:, None] * (tone - color[mask])
    save("BaseColor", color)
    normal = np.array(Image.open(path + "Normal.webp").convert("RGB"), float)[valid] / 127.5 - 1
    normal[:, :2] *= (1 - 0.38 * fade * step(132, 98, y))[:, None]
    normal[:, :2] *= ((1 - patch) * (1 - 0.68 * back))[:, None]
    relief = 0.28 * nail - 0.11 * border
    dy, dx = np.gradient(pad((-0.25 * folds - 0.07 * border + 0.045 * grain + patch * relief) * fade))
    normal[:, :2] -= np.stack([dx[valid], dy[valid]], axis=1)
    save("Normal", 127.5 * (1 + unit(normal)))
    mr = Image.open(path + "MetallicRoughness.webp").convert("RGB")

    def downsample(values):
        return np.asarray(Image.fromarray(pad(values).astype("f")).resize(mr.size, Image.Resampling.BOX))

    surface = np.array(mr, float)
    surface[:, :, 1] += downsample(patch * (255 * (0.68 - 0.24 * nail) + 4 * grain)) - downsample(patch) * surface[:, :, 1]
    Image.fromarray(np.clip(np.rint(surface), 0, 255).astype("B")).save(path + "newMetallicRoughness.webp", quality=96)


if __name__ == "__main__":
    build(int(sys.argv[1]))
