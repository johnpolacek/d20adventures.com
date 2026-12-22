# The colour each plate gives: flat skin, with the haired plate's brows, beard and scalp where it is darker for hair.
import cv2, numpy as np
from plates import *
from skin1f import warp_front
rd = cv2.imread
lab = lambda im: cv2.cvtColor(im.astype(np.float32) / 255, cv2.COLOR_BGR2LAB)
st = lambda x, a, b: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))
def fill(pts, blur):
    m = np.zeros((1536, 1024), np.float32); cv2.fillPoly(m, [np.round(np.array(pts)).astype(int)], 1.); return cv2.GaussianBlur(m, (0, 0), blur)
def compose(flat, light, haired, allow, name, keep=.25):
    h = haired.astype(np.float32) / 255; h = np.where(h <= .04045, h / 12.92, ((h + .055) / 1.055) ** 2.4) * np.exp(-(1 - keep) * light)[..., None]
    h = np.where(h <= .0031308, h * 12.92, 1.055 * np.maximum(h, 1e-9) ** (1 / 2.4) - .055).clip(0, 1) * 255
    d = lab(flat)[..., 0] - lab(h)[..., 0]
    m = st(cv2.GaussianBlur(d, (0, 0), 7), 3.5, 13) * allow
    m = np.maximum(m, st(cv2.GaussianBlur(d, (0, 0), 1.6), 9, 20) * allow)   # single hairs at the edge
    m = cv2.GaussianBlur(m.astype(np.float32), (0, 0), 1.2)
    out = flat * (1 - m[..., None]) + h * m[..., None]
    cv2.imwrite(S + name + "-colour.png", out.clip(0, 255).astype(np.uint8)); cv2.imwrite(S + name + "-hair.png", (m * 255).astype(np.uint8)); return out, m
F = rd(S + "shaved-front-flat.png"); Lf = np.load(S + "shaved-front-light.npy").astype(np.float32); B = warp_front()
# brows, beard with moustache, and what lies beyond the hairline; never the lids, the nose or the lips
brow = fill([(255, 640), (300, 588), (420, 590), (500, 625), (500, 668), (440, 668), (370, 660), (300, 668)], 5) + fill([(560, 668), (560, 625), (640, 590), (760, 588), (812, 640), (770, 668), (700, 660), (620, 668)], 5)
beard = fill([(190, 700), (225, 700), (250, 900), (330, 960), (420, 950), (480, 965), (545, 968), (610, 965), (670, 950), (760, 955), (820, 900), (840, 700), (890, 700), (880, 1330), (180, 1330)], 8)
lips = fill([(395, 1072), (470, 1045), (520, 1036), (545, 1042), (570, 1036), (625, 1045), (690, 1070), (640, 1100), (545, 1118), (450, 1100)], 4)
hair = fill([(0, 0), (1024, 0), (1024, 700), (840, 700), (800, 560), (790, 470), (700, 400), (560, 372), (520, 380), (400, 392), (285, 440), (255, 560), (225, 700), (0, 700)], 10)
side = fill([(0, 430), (292, 430), (292, 730), (0, 730)], 8) + fill([(786, 420), (1024, 420), (1024, 730), (786, 730)], 8); hair = hair * (1 - side)
o1, m1 = compose(F, Lf, B, np.clip(brow + beard * (1 - lips) + hair, 0, 1), "front")
def unscar(im, zones, side):
    """The front plate alone carries the scars; the sides' copies of them are healed over with skin from close by."""
    z = np.zeros((1536, 1024), np.uint8)
    for q in zones: cv2.fillPoly(z, [np.array(q)], 1)
    a = cv2.cvtColor(im.astype(np.float32) / 255, cv2.COLOR_BGR2LAB); d = (a[..., 1] - cv2.GaussianBlur(a[..., 1], (0, 0), 25)) - .6 * (a[..., 0] - cv2.GaussianBlur(a[..., 0], (0, 0), 25))
    m = cv2.dilate(((cv2.GaussianBlur(d, (0, 0), 1.5) > 5.5) & (z > 0)).astype(np.uint8), cv2.getStructuringElement(2, (19, 19)))
    low = cv2.inpaint(im, m, 12, cv2.INPAINT_TELEA).astype(np.float32); g = im.astype(np.float32); fine = np.roll(g - cv2.GaussianBlur(g, (0, 0), 5), 60, 0)
    k = cv2.GaussianBlur(m.astype(np.float32), (0, 0), 3)[..., None]; out = g * (1 - k) + (cv2.GaussianBlur(low, (0, 0), 3) + fine) * k; cv2.imwrite(S + side + "-scar.png", (k[..., 0] * 255).astype(np.uint8)); return out.clip(0, 255).astype(np.uint8)
L_ = unscar(rd(S + "profile-left-shaved-flat.png"), [[(230, 660), (470, 660), (470, 880), (230, 880)], [(120, 330), (360, 330), (360, 560), (120, 560)], [(50, 660), (170, 660), (170, 710), (50, 710)]], "left"); Ll = np.load(S + "profile-left-shaved-light.npy").astype(np.float32); H = rd(S + "left-haired-warped.png")
face = fill([(150, 660), (290, 655), (470, 640), (470, 870), (330, 900), (240, 890), (20, 870), (20, 640)], 8)      # cheek and nose stay bare
brl = fill([(80, 560), (200, 545), (330, 600), (320, 625), (200, 612), (90, 610)], 5)
fore = fill([(60, 300), (140, 330), (250, 330), (330, 400), (350, 520), (380, 660), (60, 660)], 8)
earl = fill([(560, 700), (600, 560), (680, 540), (760, 600), (760, 720), (660, 870), (560, 870)], 5); lipl = fill([(70, 900), (130, 900), (215, 965), (130, 1010), (70, 1000)], 4)
al = np.clip(1 - face - earl - lipl - fore - brl, 0, 1)
o2, m2 = compose(L_, Ll, H, al, "left")
R_ = unscar(rd(S + "profile-right-shaved-flat.png"), [[(590, 700), (790, 700), (790, 1000), (590, 1000)], [(660, 380), (880, 380), (880, 580), (660, 580)], [(870, 650), (960, 650), (960, 740), (870, 740)]], "right"); Lr = np.load(S + "profile-right-shaved-light.npy").astype(np.float32); Hr = rd(S + "right-haired-warped.png")
Mr = np.float32([[-0.957, -0.012, 992.88], [-0.004, 1.014, -1.603]]); al2 = cv2.warpAffine(al.astype(np.float32), Mr, (1024, 1536), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP, borderValue=1)
o3, m3 = compose(R_, Lr, Hr, al2, "right")
cv2.imwrite(S + "s1.png", np.hstack([cv2.resize(x.clip(0, 255).astype(np.uint8), None, fx=.75, fy=.75, interpolation=cv2.INTER_AREA) for x in (o1, o2, o3)]))
