# Each plate's skin with the light taken out of it, and the brows and beard of the haired plates laid over the shaved ones.
import cv2, os, numpy as np
from scipy.interpolate import RBFInterpolator
from plates import *
R_ = os.path.expanduser("~/Desktop/d20-asset-library/thalbern-opus/refs/")
rd = lambda n: cv2.imread(R_ + n + ".png")
lin = lambda im: np.where(im / 255. <= .04045, im / 255. / 12.92, ((im / 255. + .055) / 1.055) ** 2.4).astype(np.float32)
srgb = lambda x: (np.where(x <= .0031308, x * 12.92, 1.055 * np.maximum(x, 1e-9) ** (1 / 2.4) - .055) * 255).clip(0, 255).astype(np.uint8)
def poly(shape, pts, blur):
    m = np.zeros(shape, np.float32); cv2.fillPoly(m, [np.round(np.array(pts)).astype(int)], 1.); return cv2.GaussianBlur(m, (0, 0), blur)
def sh(n):
    x, y, z = n[..., 0], n[..., 1], n[..., 2]; return np.stack([np.ones_like(x), x, y, z, x * y, y * z, 3 * z * z - 1, x * z, x * x - y * y], -1)
def delight(im, n, mask, keep=.25):
    """Divides by the smooth light that best explains the skin; keeps a little of it."""
    I = lin(im); g = I @ [.0722, .7152, .2126]; m = mask & (g > .03) & (n[..., 2] > .25); B = sh(n)
    a = np.log(np.maximum(I[m], 1e-3)); X = B[m]; w = np.ones(len(X))
    idx = np.random.default_rng(0).choice(len(X), min(60000, len(X)), False)
    for _ in range(8):
        k, *_ = np.linalg.lstsq(X[idx] * w[idx, None], a[idx].mean(1) * w[idx], rcond=None); r = a.mean(1) - X @ k; w = 1 / (1 + (r / .15) ** 2)
    nn = n.copy(); nn[..., 2] = np.maximum(nn[..., 2], .25); nn = unit(nn)
    s_ = sh(nn) @ k; s_ = s_ - np.median(s_[m]); s_ = np.clip(cv2.GaussianBlur(s_.astype(np.float32), (0, 0), 3), -1.2, .6)
    return I * np.exp(-(1 - keep) * s_)[..., None], s_

# front: warp the haired plate onto the shaved one by the face's points
A, B = rd("shaved-front"), rd("head-front"); la, lb = np.load(S + "shaved-front-lm.npy")[:468, :2], np.load(S + "head-front-lm.npy")[:468, :2]
grid = np.stack(np.meshgrid(np.arange(0, 1024 + 1, 16), np.arange(0, 1536 + 1, 16)), -1).reshape(-1, 2).astype(float)
W = RBFInterpolator(la, lb - la, smoothing=30, kernel="thin_plate_spline", neighbors=80)(grid).reshape(97, 65, 2).astype(np.float32)
W = cv2.resize(W, (1040, 1552), interpolation=cv2.INTER_CUBIC)[8:1544, 8:1032] 
yy, xx = np.mgrid[0:1536, 0:1024].astype(np.float32)
Bw = cv2.remap(B, xx + W[..., 0], yy + W[..., 1], cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
cv2.imwrite(S + "front-haired-warped.png", Bw)
# sides
C, H = rd("profile-left-shaved"), rd("profile-left"); sift = cv2.SIFT_create(8000)
def match(a, b, ma=None):
    ka, da = sift.detectAndCompute(cv2.cvtColor(a, 6), ma); kb, db = sift.detectAndCompute(cv2.cvtColor(b, 6), None)
    mt = [p for p, q in cv2.BFMatcher().knnMatch(da, db, k=2) if p.distance < .75 * q.distance]
    M, inl = cv2.estimateAffine2D(np.float32([ka[p.queryIdx].pt for p in mt]), np.float32([kb[p.trainIdx].pt for p in mt]), ransacReprojThreshold=8)
    print("matches", len(mt), "kept", int(inl.sum())); return M
M = match(C, H); print("left haired to shaved:", M.round(3).tolist())
Hw = cv2.warpAffine(H, M, (1024, 1536), flags=cv2.INTER_CUBIC | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REPLICATE); cv2.imwrite(S + "left-haired-warped.png", Hw)
pl = np.float32([(28, 800), (202, 965), (605, 856), (670, 562), (742, 640), (100, 1140), (285, 640), (102, 945), (320, 1190)])
pr = np.float32([(998, 795), (815, 955), (395, 848), (330, 557), (258, 640), (918, 1130), (738, 645), (940, 940), (690, 1170)])
Mr, _ = cv2.estimateAffine2D(pr, pl); print("right from left:", Mr.round(3).tolist(), "off", np.linalg.norm(pr @ Mr[:, :2].T + Mr[:, 2] - pl, axis=1).round(0))
Hr = cv2.warpAffine(Hw, Mr, (1024, 1536), flags=cv2.INTER_CUBIC | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REPLICATE); cv2.imwrite(S + "right-haired-warped.png", Hr)
for n, im in (("shaved-front", A), ("profile-left-shaved", C), ("profile-right-shaved", rd("profile-right-shaved"))):
    N = unit(np.load(S + n + "-n.npy").astype(np.float32)); m = cv2.imread(S + n + "-mask.png", 0) > 250
    D_, s_ = delight(im, N, m); cv2.imwrite(S + n + "-flat.png", srgb(D_)); np.save(S + n + "-light.npy", s_.astype(np.float16)); print(n, "light spread", np.percentile(s_[m], [1, 50, 99]).round(2))
row = lambda *a: np.hstack([cv2.resize(x, None, fx=.55, fy=.55, interpolation=cv2.INTER_AREA) for x in a])
cv2.imwrite(S + "s1.png", row(A, cv2.imread(S + "shaved-front-flat.png"), Bw, Hw)); cv2.imwrite(S + "s2.png", row(cv2.addWeighted(C, .5, Hw, .5, 0), cv2.imread(S + "profile-left-shaved-flat.png"), cv2.addWeighted(rd("profile-right-shaved"), .5, Hr, .5, 0), cv2.imread(S + "profile-right-shaved-flat.png")))
