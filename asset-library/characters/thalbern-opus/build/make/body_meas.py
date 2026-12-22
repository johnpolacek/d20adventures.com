# Outlines of the clean plates, row by row: where the figure starts and ends, and how the three plates line up.
import cv2, os, numpy as np
R = os.path.expanduser("~/Desktop/d20-asset-library/thalbern-opus/refs/"); S = (__import__("os").environ["THALBERN_WORK"] + "/")
def mask(n):
    im = cv2.imread(R + n + ".png"); lab = cv2.cvtColor(im.astype(np.float32) / 255, cv2.COLOR_BGR2LAB); bgp = np.concatenate([lab[:, :12].reshape(-1, 3), lab[:, -12:].reshape(-1, 3)]); h = im.shape[0]
    lo = np.median(lab[:, :14], 1); hi = np.median(lab[:, -14:], 1); a = np.linspace(0, 1, im.shape[1])[None, :, None]; bg = cv2.GaussianBlur((lo[:, None] * (1 - a) + hi[:, None] * a).astype(np.float32), (1, 61), 0); d = np.linalg.norm((lab - bg) * [1, 2.2, 2.2], axis=2)
    m = (d > 9).astype(np.uint8); m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)); inv = 1 - m; k, lb, stt, _ = cv2.connectedComponentsWithStats(inv, connectivity=4); keep = np.zeros_like(m)
    for i in range(1, k):
        x, y, w, h_, ar = stt[i]
        if ar > 900 or x == 0 or y == 0 or x + w == im.shape[1]: keep[lb == i] = 1
    m = 1 - keep; k, lb, stt, _ = cv2.connectedComponentsWithStats(m, connectivity=8); m = (lb == 1 + stt[1:, 4].argmax()).astype(np.uint8); return im, m
out = []
for n in () if __name__ != '__main__' else ("clean-front", "clean-back", "clean-left", "clean-right"):
    im, m = mask(n); cv2.imwrite(S + n + "-mask.png", m * 255); ys = np.where(m.any(1))[0]; print(n, im.shape, "rows", ys[0], ys[-1])
    for y in range(20, 1536, 60):
        e = np.flatnonzero(np.diff(np.r_[0, m[y], 0].astype(int))); print("  ", y, " ".join(f"{a}-{b}" for a, b in zip(e[::2], e[1::2]) if b - a > 2))
    out.append(cv2.addWeighted(im, .5, cv2.merge([m * 0, m * 255, m * 0]), .5, 0))
if out: cv2.imwrite(S + "s2.png", cv2.resize(np.hstack(out), None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA))
