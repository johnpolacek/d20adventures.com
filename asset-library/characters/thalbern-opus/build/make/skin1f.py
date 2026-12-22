import cv2, os, numpy as np
from scipy.interpolate import RBFInterpolator
from plates import S
def warp_front():
    """The haired front plate, laid on the shaved one. The brows' own points are left out: on a shaved brow they are guesses."""
    B = cv2.imread(os.path.expanduser("~/Desktop/d20-asset-library/thalbern-opus/refs/head-front.png"))
    la, lb = np.load(S + "shaved-front-lm.npy")[:468, :2], np.load(S + "head-front-lm.npy")[:468, :2]
    brow = np.array([70, 63, 105, 66, 107, 55, 65, 52, 53, 46, 300, 293, 334, 296, 336, 285, 295, 282, 283, 276])
    k = np.ones(468, bool); k[brow] = False
    d = np.linalg.norm(la[:, None] - la[brow][None], axis=2).min(1); k &= d > 14
    grid = np.stack(np.meshgrid(np.arange(0, 1025, 16), np.arange(0, 1537, 16)), -1).reshape(-1, 2).astype(float)
    W = RBFInterpolator(la[k], (lb - la)[k], smoothing=3000, kernel="thin_plate_spline")(grid).reshape(97, 65, 2).astype(np.float32)
    W = cv2.resize(W, (1040, 1552), interpolation=cv2.INTER_CUBIC)[8:1544, 8:1032]; yy, xx = np.mgrid[0:1536, 0:1024].astype(np.float32)
    return cv2.remap(B, xx + W[..., 0], yy + W[..., 1], cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
