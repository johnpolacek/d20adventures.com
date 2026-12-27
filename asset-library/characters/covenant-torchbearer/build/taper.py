"""Narrows the painted mask toward its chin, so that it is a shield and not a slab.   python taper.py <refs>"""
import sys
import cv2
import numpy as np
r = sys.argv[1]
a = cv2.imread(f"{r}/gear-mask-painted.png")
h, w = a.shape[:2]
g = np.abs(a.astype(int) - a[5, 5].astype(int)).max(2) > 22
xs, ys = np.flatnonzero(g[h // 2]), np.flatnonzero(g[:, w // 2])
mid, top, low = xs[[0, -1]].mean(), ys[0], ys[-1]
s = (np.arange(h) - top) / (low - top)
k = np.interp(s, [0, 0.42, 0.55, 0.7, 0.85, 1], [1, 1, 0.97, 0.89, 0.79, 0.70])
k = cv2.GaussianBlur(k[:, None].astype(np.float32), (1, 151), 40)[:, 0]
x = mid + (np.arange(w)[None] - mid) / k[:, None]
X, Y_ = np.repeat(x.astype(np.float32), 1, 0), np.repeat(np.arange(h)[:, None], w, 1).astype(np.float32)
hole = (~g & (np.arange(h)[:, None] > top + 100) & (np.arange(h)[:, None] < low - 300) & (np.arange(w)[None] > xs[0] + 60) & (np.arange(w)[None] < xs[-1] - 60)).astype(np.uint8)
_, _, stats, mids = cv2.connectedComponentsWithStats(hole)
for i in np.argsort(-stats[1:, 4])[:2] + 1:  # the eye holes are drawn wider, so the black round the eyes is seen in them
    cx, cy = mids[i]
    dx, dy = np.arange(w)[None] - cx, np.arange(h)[:, None] - cy
    k_ = np.clip((1.7 - np.hypot(dx / (stats[i, 2] * 0.62), dy / (stats[i, 3] * 0.95))) / 0.9, 0, 1)
    X = X - (dx * (1 - 1 / 1.22) * k_).astype(np.float32)
    Y_ = Y_ - (dy * (1 - 1 / 1.42) * k_).astype(np.float32)
b = cv2.remap(a, X, Y_, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
cv2.imwrite(f"{r}/gear-mask.png", b)
print("mask", xs[0], xs[-1], top, low)
