"""Holds the solid against the pictures it was made from. Run it before any texture is laid.

    py check.py <out.png>    front, side, back and both head close-ups: the picture's outline in green, the solid's in yellow

Prints how far apart the two outlines are, in millimetres. A face that looks wrong only from the side shows here first.
"""

import sys

import trimesh
from scipy.ndimage import distance_transform_edt

from shape import *

LIMIT = {"front": 9.0, "left": 9.0, "back": 12.0, "front-head": 6.0, "left-head": 6.0, "back-head": 9.0}  # the worst twentieth of the outline, in millimetres


def shaded(I, seen, view):
    light = unit(DIR[view] * 0.75 + np.cross([0, 1.0, 0], DIR[view]) * 0.45 + [0, 0.6, 0])
    g = np.full(I.shape[:2], 60, np.uint8)
    g[seen] = (60 + 185 * np.clip(unit(I[seen]) @ light, 0, 1)).astype(np.uint8)
    return cv2.cvtColor(g, cv2.COLOR_GRAY2BGR)


def main(out):
    K = cams()
    m = trimesh.load(W + "solid.ply", process=False)
    V, N, T = np.array(m.vertices), np.array(m.vertex_normals).astype(np.float32), np.array(m.faces)
    tiles, fails = [], 0
    for name, limit in LIMIT.items():
        if name not in K:
            continue
        c = K[name]
        u, v, h = c.uv(V)
        Z, I = zbuf(np.stack([u, v, h], 1), T, N, c.h, c.w)
        seen = Z > -1e8
        edge = lambda a: cv2.morphologyEx(a.astype(np.uint8), cv2.MORPH_GRADIENT, np.ones((3, 3), np.uint8)) > 0
        inside = np.zeros((c.h, c.w), bool)
        a = 14
        inside[a:-a, a:-a] = True
        hands = C["arm"]["wrist"][1] if "head" not in name and c.view in ("front", "back") else None
        if "head" in name:  # below the jaw the close-up is not used
            low = c.uv(np.array([[0, Yr(C["head"]["neck"]), 0.0]]))[1][0]
            inside[int(low) :] = False
        else:  # nor is the ragged edge of a hem held against it
            r = c.uv(np.array([[0, Yr(C["body"]["hem"] + q), 0.0] for q in (-C["body"].get("ragged", [38, 14])[0], 24)]))[1]
            inside[int(r[0]) : int(r[1])] = False
        mine, theirs = edge(seen) & inside, edge(c.mask) & inside
        if hands:  # the hands are added later
            yy, xx = np.mgrid[0 : c.h, 0 : c.w]
            clear = np.abs(xx - c.cx) * MM < abs(CX - C["arm"]["wrist"][0]) * MM - 30
            mine, theirs = mine & clear, theirs & clear
        off = np.r_[distance_transform_edt(~theirs)[mine], distance_transform_edt(~mine)[theirs]] * c.scale()
        middle, worst = np.percentile(off, 50), np.percentile(off, 95)
        ok = worst <= limit
        fails += not ok
        print(f"{name:10s} outlines apart by {middle:.1f} mm in the middle, {worst:.1f} mm at the worst twentieth, limit {limit:.0f}: {'ok' if ok else 'LOOK'}")
        picture_ = c.img.copy()
        for a, col in ((c.mask, (90, 230, 90)), (seen, (0, 220, 255))):
            cs, _ = cv2.findContours(a.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
            cv2.drawContours(picture_, cs, -1, col, max(2, c.h // 700))
        both_ = np.hstack([picture_, shaded(I, seen, c.view)])
        tiles.append(cv2.resize(both_, None, fx=1000 / c.h, fy=1000 / c.h, interpolation=cv2.INTER_AREA))
    w = max(sum(t.shape[1] for t in tiles[i : i + 3]) for i in (0, 3))
    rows = [np.hstack(tiles[i : i + 3]) for i in (0, 3) if tiles[i : i + 3]]
    cv2.imwrite(out, np.vstack([np.pad(r, ((0, 0), (0, w - r.shape[1]), (0, 0))) for r in rows]))
    return fails


if __name__ == "__main__":
    sys.exit(1 if main(sys.argv[1]) else 0)
