"""The torchbearer's plates with the sash dyed: a dried-blood red worn nearly black.   sash.py <torchbearer's refs> <own refs>
Only the cloth of the sash and its hanging ends changes. Every outline stays, so his measures are the torchbearer's."""
import sys
import cv2
import numpy as np
a, b = sys.argv[1:3]
ENDS = [[388, 645], [470, 645], [474, 836], [430, 842], [428, 925], [380, 912], [384, 742], [352, 745], [348, 720]]
MM = 1880 / 1506
S = 1254 / (1.16 * (1150 - 603) * MM)  # how large touch.py draws its look at the skirt
SKIRT = lambda c, r: (627 + (c - 509.5) * MM * S, 627 - ((1521 - r) * MM - 805) * S)


def dyed(img, k):
    lab = cv2.cvtColor(img.astype(np.float32) / 255, cv2.COLOR_BGR2LAB)
    L = lab[..., 0]
    worn = np.clip((L - 30) / 25, 0, 1)  # rubbed threads keep less of the dye
    red = np.dstack([L * 0.55 + 1, 9 - 2 * worn + 0.05 * L, 2.6 - 0.8 * worn + 0.02 * L]).astype(np.float32)
    out = lab * (1 - k[..., None]) + red * k[..., None]
    return (cv2.cvtColor(out.astype(np.float32), cv2.COLOR_LAB2BGR).clip(0, 1) * 255).round().astype(np.uint8)


def band(shape, top, foot, ground):
    k = np.zeros(shape[:2], np.float32)
    k[top:foot] = 1
    return k * ground


def body(img):
    d = np.abs(img.astype(int) - np.median(img[:40, :200].reshape(-1, 3), 0)).max(2)
    m = cv2.morphologyEx((d > 14).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
    return m.astype(np.float32)


soft = lambda k: cv2.GaussianBlur(k, (0, 0), 1.3)
for n, top, foot, x0, x1 in (("front", 557, 650, 335, 685), ("front-masked", 557, 650, 335, 685), ("back", 563, 650, 335, 690), ("left", 556, 648, 360, 628), ("left-bare", 556, 648, 360, 628)):
    img = cv2.imread(f"{a}/{n}.png")
    k = band(img.shape, top, foot, body(img))
    k[:, :x0] = 0
    k[:, x1:] = 0
    if n.startswith("front"):
        ends = np.zeros(img.shape[:2], np.uint8)
        cv2.fillPoly(ends, [np.array(ENDS, np.int32)], 1)
        lit = cv2.GaussianBlur(cv2.cvtColor(img, cv2.COLOR_BGR2GRAY).astype(np.float32), (0, 0), 3)
        near = lit - cv2.GaussianBlur(lit, (0, 0), 30)
        ends = ends * cv2.morphologyEx((near > -6).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
        k = np.maximum(k, ends.astype(np.float32))
    cv2.imwrite(f"{b}/{n}.png", dyed(img, soft(k)))
for n, ends in (("touch-skirt-front", [SKIRT(*p) for p in ENDS]), ("touch-skirt-left", None), ("touch-skirt-right", [(785, 170), (884, 170), (884, 712), (836, 712), (836, 365), (785, 360)])):
    img = cv2.imread(f"{a}/{n}.png")
    k = band(img.shape, 0, int(SKIRT(0, 655)[1]), body(img))
    if ends:
        m = np.zeros(img.shape[:2], np.uint8)
        cv2.fillPoly(m, [np.array(ends, np.int32)], 1)
        lit = cv2.GaussianBlur(cv2.cvtColor(img, cv2.COLOR_BGR2GRAY).astype(np.float32), (0, 0), 4)
        near = lit - np.median(lit[400:900, 500:750])
        near[: int(SKIRT(0, 668)[1])] += 14  # the shade under the sash is on its ends too
        m = m * cv2.morphologyEx((near > (5 if n.endswith("front") else 2)).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((13, 13), np.uint8))
        k = np.maximum(k, m * body(img))
    cv2.imwrite(f"{b}/{n}.png", dyed(img, soft(k)))
