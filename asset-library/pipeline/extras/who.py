"""Shows which picture painted each place. `make.sh <id> who <out.png> <row> <scale> <turns>` asks for it, bake.py answers.

The top row is the paint alone, laid on the solid. Under it every picture has a colour of its own:
  front red, face yellow, left green, left close-up cyan, right blue, right close-up pink, back grey, back close-up black.
Magenta is a place no picture painted, which is filled from what lies beside it. Its own colours are cloth or skin carried round from elsewhere.
"""

import cv2
import numpy as np

from shape import Yr, zbuf

TINTS = {  # blue, green, red
    "front": (60, 60, 255),
    "front-head": (40, 200, 255),
    "left": (60, 220, 60),
    "left-head": (220, 220, 40),
    "right": (255, 80, 80),
    "right-head": (255, 60, 220),
    "back": (200, 200, 200),
    "back-head": (20, 20, 20),
}


def draw(ask, V, N, F, part, paint):
    """ask is "out.png row scale turns". paint(P, N, part, tinted) gives each point's colour and whether no picture had it."""
    out, row, scale, turns = ask.split()
    at, scale, rows = Yr(float(row)), float(scale), []
    s = np.abs(V[:, 1] - at) < 470 / scale
    f = F[s[F].all(1)]
    for tinted in (False, True):
        c, none = paint(V[s].astype(np.float32), N[s].astype(np.float32), part[s], tinted)
        lost = none if not tinted else lost
        colour = np.zeros((len(V), 3), np.float32)
        colour[s] = np.where(lost[:, None], (255, 0, 255), c) if tinted else c
        seen = []
        for a in np.radians([float(q) for q in turns.split(",")]):
            P = V @ np.array([[np.cos(a), 0, -np.sin(a)], [0, 1, 0], [np.sin(a), 0, np.cos(a)]]).T
            Z, I = zbuf(np.stack([425 + P[:, 0] * scale, 450 - (P[:, 1] - at) * scale, P[:, 2]], 1), f, colour, 900, 850)
            seen.append(np.where((Z > -1e8)[..., None], I, 74).clip(0, 255).astype(np.uint8))
        rows.append(np.hstack(seen))
    cv2.imwrite(out, np.vstack(rows))
    print(out)
