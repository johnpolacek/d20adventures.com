"""Reads what it can off a person's pictures, and draws the measurements over them to be checked by eye.

py measure.py guess <refs> <person.json>    a first person.json, from the outlines alone
py measure.py grid <refs> <picture> <out.png> [x0 y0 x1 y1]    a picture, or a part of it, under a numbered grid
py measure.py draw <refs> <person.json> <out.png>    the measurements drawn on the front and the side
py measure.py pairs <refs> <person.json>    head.seen, features found in both head close-ups, turned into head.both
"""

import json
import sys

import cv2
import numpy as np

from cut import outline

GOLD, CYAN, PINK = (0, 220, 255), (255, 255, 0), (200, 90, 255)


def runs(row):
    """Where a row of a mask is filled, as (first, last) pairs."""
    edge = np.flatnonzero(np.diff(np.r_[0, row.astype(np.int8), 0]))
    return list(zip(edge[::2], edge[1::2] - 1))


def guess(refs, out):
    front, left = (outline(cv2.imread(f"{refs}/{name}.png")) for name in ("front", "left"))
    top, floor = np.flatnonzero(front.any(1))[[0, -1]]
    side_top, side_floor = np.flatnonzero(left.any(1))[[0, -1]]
    tall = floor - top
    centre = int(np.median([(runs(front[y])[0][0] + runs(front[y])[-1][1]) / 2 for y in range(top + tall // 60, top + tall // 10)]))
    wide = tall // 40
    apart = [y for y in range(top + tall // 3, floor - tall // 12) if not front[y, centre - 3 : centre + 4].any()]
    legs = [y for y in apart if len([r for r in runs(front[y]) if r[1] - r[0] > wide and abs((r[0] + r[1]) / 2 - centre) < tall / 6]) == 2]
    middle = float(np.median([(runs(front[y])[0][1] + runs(front[y])[-1][0]) / 2 for y in legs[len(legs) // 3 :]])) if legs else front.shape[1] / 2
    gap = [y for y in range(top + tall // 8, top + tall // 2) if len([r for r in runs(front[y]) if r[1] - r[0] > 12]) >= 3]
    armpit = gap[0]
    inner = {
        y: (runs(front[y])[0][1], [r for r in runs(front[y]) if r[0] <= middle <= r[1]][0][0])
        for y in gap[2:]
        if any(r[0] <= middle <= r[1] for r in runs(front[y]))
    }
    rows = sorted(inner)
    hands = front[:, : max(1, int(middle) - 20)] & (np.arange(front.shape[0])[:, None] < rows[-1])
    print("crown", top, "floor", floor, "middle", round(middle, 1), "legs part at", legs[0] if legs else None, "armpit", armpit, "arm clear to", rows[-1])
    print("the gap between arm and body, row: arm edge, body edge", {int(y): tuple(int(v) for v in inner[y]) for y in rows[:: max(1, len(rows) // 7)]})
    print("side: crown", side_top, "floor", side_floor)
    hem = legs[0] if legs else int(top + tall * 0.75)
    scale = (side_floor - side_top) / tall
    chin, waist = top + 0.128 * tall, top + 0.375 * tall
    at = lambda r: int(round(side_top + (r - top) * scale))
    person = {
        "height": 1700,
        "views": {
            "front": {"cx": round(middle, 1), "rows": [int(v) for v in (top, chin, waist, hem, floor)]},
            "back": {"cx": round(front.shape[1] - 1 - middle, 1), "rows": [int(v) for v in (top, chin, waist, hem, floor)]},
            "left": {"cx": 0, "rows": [at(v) for v in (top, chin, waist, hem, floor)]},
        },
        "arm": {"armpit": [int(inner[rows[0]][0]), int(armpit)], "gap": [[int(np.mean(inner[y])), int(y)] for y in rows[:: max(1, len(rows) // 6)]]},
    }
    json.dump(person, open(out, "w"), indent=1)


def ruled(picture, box, zoom, step):
    x0, y0, x1, y1 = box
    g = cv2.resize(picture[y0:y1, x0:x1], None, fx=zoom, fy=zoom, interpolation=cv2.INTER_CUBIC)
    for y in range((y0 // step + 1) * step, y1, step):
        cv2.line(g, (0, int((y - y0) * zoom)), (g.shape[1], int((y - y0) * zoom)), (255, 255, 255), 1)
        cv2.putText(g, str(y), (2, int((y - y0) * zoom) - 3), 0, 0.5, GOLD, 1, cv2.LINE_AA)
    for x in range((x0 // step + 1) * step, x1, step):
        cv2.line(g, (int((x - x0) * zoom), 0), (int((x - x0) * zoom), g.shape[0]), CYAN, 1)
        cv2.putText(g, str(x), (int((x - x0) * zoom) + 2, 14), 0, 0.5, CYAN, 1, cv2.LINE_AA)
    return g


def grid(refs, name, out, box):
    picture = cv2.imread(f"{refs}/{name}.png")
    edge, _ = cv2.findContours(outline(picture).astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    cv2.drawContours(picture, edge, -1, (0, 0, 255), 1)
    box = box or [0, 0, picture.shape[1], picture.shape[0]]
    zoom = 1800 / max(box[2] - box[0], box[3] - box[1])
    step = next(s for s in (5, 10, 20, 50, 100) if s * zoom >= 45)
    cv2.imwrite(out, ruled(picture, box, zoom, step))


def draw(refs, person, out):
    C = json.load(open(person))
    front, left = (cv2.imread(f"{refs}/{name}.png") for name in ("front", "left"))
    cx, side = C["views"]["front"]["cx"], C["views"]["left"]
    dot = lambda g, p, c, t="": (
        cv2.circle(g, tuple(int(round(v)) for v in p[:2]), 5, c, 2, cv2.LINE_AA),
        cv2.putText(g, t, (int(p[0]) + 7, int(p[1]) - 5), 0, 0.45, c, 1, cv2.LINE_AA),
    )
    for g, view in ((front, C["views"]["front"]), (left, side)):
        for i, y in enumerate(view["rows"]):  # the same number on both pictures should cross the same thing
            cv2.line(g, (0, int(y)), (g.shape[1], int(y)), GOLD, 1)
            cv2.putText(g, str(i + 1), (4, int(y) - 4 if i else int(y) + 16), 0, 0.5, GOLD, 1, cv2.LINE_AA)
        cv2.line(g, (int(view["cx"]), 0), (int(view["cx"]), g.shape[0]), CYAN, 1)
    a = C["arm"]
    for name in ("shoulder", "armpit", "wrist", "top", "skin"):
        if name in a:
            dot(front, a[name], PINK, name)
    for p in a.get("gap", []):
        dot(front, p, (90, 255, 90))
    mm = C["height"] / (C["views"]["front"]["rows"][-1] - C["views"]["front"]["rows"][0])
    for name, p in C.get("leg", {}).items():
        if name in ("hip", "knee", "ankle"):
            dot(front, (cx - p[0] / mm, C["views"]["front"]["rows"][-1] - p[1] / mm), PINK, name)
    if "armEnd" in C:
        x, y, w, h = C["armEnd"]
        cv2.ellipse(left, (x, y), (w, h), 0, 0, 360, PINK, 2)
    if "axis" in C.get("head", {}):
        dot(left, (C["head"]["axis"], side["rows"][1]), PINK, "head axis")
    for part in C.get("lumps", []):
        for r, x, half, ahead, behind in part["at"]:
            cv2.line(front, (int(cx + x - half), int(r)), (int(cx + x + half), int(r)), (90, 255, 90), 1)
            y = int(np.interp(r, C["views"]["front"]["rows"], side["rows"]))
            cv2.line(left, (int(ahead), y), (int(behind), y), (90, 255, 90), 1)
    cv2.imwrite(out, np.hstack([front, left]))


def pairs(refs, person):
    import os

    os.environ["PERSON"], os.environ["PERSON_REFS"] = person, refs
    os.environ.setdefault("PERSON_WORK", refs)
    import shape

    K = shape.cams()
    back = lambda c, p: (lambda i: i[:, :2] @ np.array(p, float) + i[:, 2])(cv2.invertAffineTransform(c.A))
    print("put these in head.both. Where the side is off by more than 2 rows, mend the rows of views.left")
    for name, fx, fy, lx, ly in shape.C["head"]["seen"]:
        row = back(K["front-head"], (fx, fy))[1]
        side = back(K["left-head"], (lx, ly))[1]
        print(f"[{row:.0f}, {fx}, {lx}]   {name}, side row {side:.0f}, wanted {np.interp(row, shape.F, K['left'].rows):.0f}")


if __name__ == "__main__":
    what, refs, *rest = sys.argv[1:]
    if what == "guess":
        guess(refs, rest[0])
    elif what == "grid":
        grid(refs, rest[0], rest[1], [int(v) for v in rest[2:6]] if len(rest) > 2 else None)
    elif what == "pairs":
        pairs(refs, rest[0])
    else:
        draw(refs, *rest)
