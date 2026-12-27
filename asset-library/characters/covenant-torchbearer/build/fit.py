"""Fits the real head, then holds the face a little behind the inside of the wooden mask, so that no nose, lip or chin comes through it in any clip.

    PERSON=<person.json> PERSON_REFS=<refs> PERSON_WORK=<work> python fit.py      then make.sh <id> solid

"real" is 1 in person.json, not true, so that make.sh leaves <work>/head.npz as it is written here.
"""

import os
import pathlib
import subprocess
import sys

X = pathlib.Path(__file__).resolve().parents[3] / "pipeline/extras"
sys.path.insert(0, str(X))
subprocess.run([sys.executable, str(X / "skull.py")], check=True)

from shape import *  # noqa: E402

BACK = 31.0  # how far the head is set back: the profile was painted turned a little, which put it too far ahead
GAP = 11.0  # how far in under the hood the skull stays
CLEAR = 9.0  # millimetres kept between the face and the outside of the mask
K = cams(real=False)
g = next(q for q in C["gear"] if q["name"] == "mask")
q = dict(np.load(W + "head.npz"))
eyes = q["v"][np.unique(q["eyes"])]
for s in (1, -1):
    e = eyes[eyes[:, 0] * s > 0]
    print("eye", s, "middle", e.mean(0).round(1), "front of it", e[:, 2].max().round(1))
print("chin", q["places"][:, 1].min().round(), "nose", q["places"][:, 2].max().round(1), "crown", q["v"][:, 1].max().round())


def pressed(V):
    share = g["hold"] - (V[:, 1] - g["at"][1]) / g["long"]
    wide = 0.515 * g["long"] * g["wide"]
    deep, across = np.array(g["deep"], float), np.array(g["across"], float)
    most = g["at"][2] + np.interp(share, deep[:, 0], deep[:, 1]) / 2 * np.minimum(np.interp(V[:, 0] / wide + 0.5, across[:, 0], across[:, 1]), 0.955) - CLEAR
    k = st(share, -0.05, 0.05) * (1 - st(np.abs(V[:, 0]), wide * 0.5 - 6, wide * 0.5 + 14)) * (V[:, 2] > 40)
    low = -3 * np.logaddexp(-V[:, 2] / 3, -most / 3)
    out = V.copy()
    out[:, 2] = V[:, 2] + (np.minimum(low, V[:, 2]) - V[:, 2]) * k
    return out


f, l, HD = K["front"], K["left"], C["head"]
rows = np.arange(F[0] + 1, 250.0)
ends = lambda m, r: np.array([(np.flatnonzero(m[int(round(v))])[[0, -1]]) for v in r], float)
a, b = ends(f.mask, rows), ends(l.mask, np.interp(rows, F, l.rows))
za = (l.cx - HD["axis"]) * MM
wide_, behind = np.minimum(CX - a[:, 0], a[:, 1] - CX) * MM, za - (l.cx - b[:, 1]) * MM
edge = np.array(HD["ahead"], float)
ahead = (l.cx - np.interp(rows, edge[:, 0], edge[:, 1])) * MM - za


def hidden(V):
    """The skull drawn in under the hood, which is painted closer than any skull allows. The face in its opening stays."""
    row, x, z = FLOOR - V[:, 1] / MM, V[:, 0], V[:, 2] - za
    r, th = np.hypot(x, z) + 1e-6, np.arctan2(x, z)
    at = lambda w: np.maximum(np.interp(row, rows, g1(w, 3)), 8)
    s, c = np.abs(np.sin(th)) / at(wide_), np.abs(np.cos(th)) / np.where(z > 0, at(ahead), at(behind))
    most = np.maximum((s**2.2 + c**2.2) ** (-1 / 2.2) - GAP, 3)
    low = -4 * np.logaddexp(-r / 4, -most / 4)
    n = r + (np.minimum(low, r) - r) * np.maximum(st(np.abs(th), 0.9, 1.3), 1 - st(row, 42, 60)) * (1 - st(row, 200, 230))
    out = V.copy()
    out[:, 0], out[:, 2] = x / r * n, z / r * n + za
    top = H - GAP - 4
    out[:, 1] = np.where(out[:, 1] > top - 30, top - 30 * np.exp(-(out[:, 1] - top + 30) / 30), out[:, 1])
    return out


was = q["v"]
for k in ("v", "places", "lids", "seam", "scalp"):
    q[k] = pressed(hidden(q[k] - [0, 0, BACK]))
print("face pressed back by up to %.1f mm, eyes by %.1f" % (np.abs(q["v"] + [0, 0, BACK] - was).max(), np.abs(pressed(eyes - [0, 0, BACK]) - eyes + [0, 0, BACK]).max()))
np.savez(W + "head.npz", **q)
