"""Makes the mask's split and its three staples plain to see from across a room.   split.py <own refs>
The painter drew them a hair wide. Here the split is a black gap between edges of raw wood, held by three bars of dull iron. Reads gear-mask-thin.png."""
import sys
import cv2
import numpy as np

R = sys.argv[1] + "/"
img = cv2.imread(R + "gear-mask-thin.png").astype(np.float32)
h, w = img.shape[:2]
y, x = np.mgrid[0:h, 0:w].astype(np.float32)
rng = np.random.default_rng(4)
MID, TOP, FOOT, STAPLES = 671.0, 612.0, 1385.0, (752, 934, 1118)
rough = lambda s, a: cv2.GaussianBlur(rng.normal(size=(h, 1)).astype(np.float32), (0, 0), s) * a
st = lambda v, a, b: np.clip((v - a) / (b - a), 0, 1)
down = 1 - 0.75 * st(y, 900, FOOT)  # it narrows to its end
off = np.abs(x - MID - rough(30, 14))
ends = st(y, TOP, TOP + 4) * (1 - st(y, FOOT - 30, FOOT))
edge = np.maximum(8 + rough(5, 7), 5)
raw = (1 - st(off, edge * down, (edge + 3) * down + 0.5)) * ends
gap = (1 - st(off, 4.2 * down, 6.4 * down + 0.4)) * ends
grain = 1 + 0.16 * cv2.GaussianBlur(rng.normal(size=(h, w)).astype(np.float32), (0, 0), sigmaX=1.2, sigmaY=9) * 6
ground = (np.abs(img - np.median(img[:40, :40].reshape(-1, 3), 0)).max(2) > 26).astype(np.float32)
raw, gap = raw * ground, gap * ground
img = img * (1 - raw[..., None]) + np.array([50, 68, 86], np.float32) * grain[..., None] * raw[..., None]  # raw wood, blue green red
img = img * (1 - gap[..., None]) + np.array([9, 9, 10], np.float32) * gap[..., None]
for i, r in enumerate(STAPLES):
    lean = (-0.05, 0.03, -0.02)[i]
    u, v = x - MID, y - r - lean * (x - MID)
    shade = 1 - st(np.hypot(np.maximum(np.abs(u) - 40, 0), v - 7), 9, 22)
    img *= 1 - 0.7 * shade[..., None]
    bar = 1 - st(np.maximum(np.abs(u) - 46, np.abs(v) - 10.5), -1, 1)
    lit = 88 - 5.2 * v + 13 * cv2.GaussianBlur(rng.normal(size=(h, w)).astype(np.float32), (0, 0), 2) * 7 - 26 * st(np.abs(u), 36, 46)
    img = img * (1 - bar[..., None]) + np.dstack([lit * 1.02, lit, lit * 0.98]) * bar[..., None]
cv2.imwrite(R + "gear-mask.png", img.clip(0, 255).round().astype(np.uint8))
