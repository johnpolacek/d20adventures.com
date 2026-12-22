import cv2, sys, numpy as np
from body_meas import mask, R, S
for n, o in (("arm-left", "outL"), ("arm-right", "outR")):
    im, m = mask(n); m[:, :250] = 0; m[:, -250:] = 0; cv2.imwrite(S + f"clean-{o}-mask.png", m * 255); cv2.imwrite(S + f"sheet-{o}.png", cv2.resize(im, None, fx=3, fy=3, interpolation=cv2.INTER_CUBIC)); q = np.load(S + n + "-n.npy").astype(np.float32); np.save(S + f"sheet-{o}-n.npy", cv2.resize(q, None, fx=1.5, fy=1.5).astype(np.float16)); print(n, im.shape, [(y, int(np.flatnonzero(m[y])[0]), int(np.flatnonzero(m[y])[-1])) for y in (60, 200, 400, 560, 700, 1000, 1500)])
