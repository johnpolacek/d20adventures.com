"""Puts the skin that the mask does not quite hide into its shadow: all of the bare face but the eyes and the black paint round them.   shade.py <refs>
The plates as painted are kept as face-bare.png and head-left-bare.png."""
import json
import pathlib
import sys
import cv2
import numpy as np
r = sys.argv[1]
for n, eyes in (("face", [(509, 430, 78, 34), (748, 430, 78, 34)]), ("head-left", [(400, 470, 60, 40)])):
    a = cv2.imread(f"{r}/{n}-bare.png")
    lab = cv2.cvtColor(a.astype(np.float32) / 255, cv2.COLOR_BGR2LAB)
    skin = ((lab[..., 1] + lab[..., 2]) > 9).astype(np.uint8)
    skin = cv2.morphologyEx(cv2.morphologyEx(skin, cv2.MORPH_OPEN, np.ones((5, 5))), cv2.MORPH_CLOSE, np.ones((41, 41)))
    count, which, stats, _ = cv2.connectedComponentsWithStats(skin)
    skin = np.isin(which, 1 + np.flatnonzero(stats[1:, 4] > 1500)).astype(np.float32)
    k = cv2.GaussianBlur(skin, (0, 0), 3)
    y, x = np.mgrid[0 : a.shape[0], 0 : a.shape[1]]
    for cx, cy, w, h in eyes:
        k *= np.clip((np.hypot((x - cx) / w, (y - cy) / h) - 0.8) / 0.4, 0, 1)
    lab[..., 0] = lab[..., 0] * (1 - k) + (7 + lab[..., 0] * 0.16) * k
    lab[..., 1:] *= (1 - 0.75 * k)[..., None]
    out = (cv2.cvtColor(lab, cv2.COLOR_LAB2BGR).clip(0, 1) * 255).round().astype(np.uint8)
    cv2.imwrite(f"{r}/{n}.png", out)
    if n == "head-left":  # and the whole figure from the side, so that the close-up is still matched to it
        whole = cv2.imread(f"{r}/left-bare.png")
        x0, y0, size = json.loads(pathlib.Path(__file__).with_name("person.json").read_text())["crop"]["left"]
        small = lambda q: cv2.resize(q, (size, size), interpolation=cv2.INTER_AREA)
        w_, part = small(k.astype(np.float32))[..., None], whole[y0 : y0 + size, x0 : x0 + size]
        whole[y0 : y0 + size, x0 : x0 + size] = (part * (1 - w_) + small(out) * w_).round().astype(np.uint8)
        cv2.imwrite(f"{r}/left.png", whole)
    print(n, "skin", round(float(skin.mean()), 3))
