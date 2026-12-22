# Facial landmarks (MediaPipe) on the front plates, and silhouettes of every head plate.
import cv2, json, os, sys
import numpy as np
import mediapipe as mp

R = os.path.expanduser("~/Desktop/d20-asset-library/thalbern-opus/refs/")
S = (__import__("os").environ["THALBERN_WORK"] + "/")
out = {}
mesh = mp.solutions.face_mesh.FaceMesh(static_image_mode=True, refine_landmarks=True, max_num_faces=1, min_detection_confidence=0.2)
for n in ("shaved-front", "head-front"):
    im = cv2.imread(R + n + ".png")
    h, w = im.shape[:2]
    r = mesh.process(cv2.cvtColor(im, cv2.COLOR_BGR2RGB))
    p = np.array([[l.x * w, l.y * h, l.z * w] for l in r.multi_face_landmarks[0].landmark])
    np.save(S + n + "-lm.npy", p)
    d = im.copy()
    for x, y, _ in p:
        cv2.circle(d, (int(x), int(y)), 2, (0, 255, 0), -1)
    cv2.imwrite(S + n + "-lm.jpg", d)
    print(n, "chin", p[152][:2], "nose tip", p[1], "eyes", p[468][:2], p[473][:2], "iris w", np.linalg.norm(p[469][:2] - p[471][:2]))
a, b = np.load(S + "shaved-front-lm.npy"), np.load(S + "head-front-lm.npy")
print("shaved vs haired landmark shift px: median", np.median(np.linalg.norm((a - b)[:, :2], axis=1)), "max", np.max(np.linalg.norm((a - b)[:, :2], axis=1)))


def mask(im):
    # The plates stand on flat grey: background is whatever is close to the border's grey.
    lab = cv2.cvtColor(im, cv2.COLOR_BGR2LAB).astype(np.float32)
    h, w = im.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    band = np.zeros((h, w), bool)
    band[:20] = band[: h // 3, :20] = band[: h // 3, -20:] = True
    A = np.stack([xx[band], yy[band], np.ones(band.sum())], 1)
    bg = np.stack([(np.stack([xx.ravel(), yy.ravel(), np.ones(w * h)], 1) @ np.linalg.lstsq(A, lab[..., c][band], rcond=None)[0]).reshape(h, w) for c in range(3)], -1)
    chroma = np.linalg.norm((lab - bg)[..., 1:], axis=-1)
    d = np.sqrt(chroma**2 + (0.35 * (lab - bg)[..., 0]) ** 2)
    m = (d > 6).astype(np.uint8)
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
    n, lab2, st, _ = cv2.connectedComponentsWithStats(m)
    m = (lab2 == 1 + np.argmax(st[1:, 4])).astype(np.uint8)
    inv = cv2.connectedComponentsWithStats(1 - m)
    keep = np.zeros_like(m)
    for i in range(1, inv[0]):
        x, y, ww, hh, _ = inv[2][i]
        if x == 0 or y == 0 or x + ww == w or y + hh == h:
            keep |= (inv[1] == i).astype(np.uint8)
    return 1 - keep


tiles = []
for n in ("shaved-front", "profile-left-shaved", "profile-right-shaved", "back-shaved", "head-front", "profile-left", "back"):
    if not os.path.exists(R + n + ".png"):
        continue
    im = cv2.imread(R + n + ".png")
    m = mask(im)
    cv2.imwrite(S + n + "-mask.png", m * 255)
    ys, xs = np.where(m)
    print(n, im.shape, "top", ys.min(), "x", xs[ys < 900].min(), xs[ys < 900].max())
    t = im.copy()
    c, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    cv2.drawContours(t, c, -1, (0, 255, 0), 3)
    tiles.append(cv2.resize(t, (400, 600)))
cv2.imwrite(S + "masks.jpg", np.hstack(tiles))
