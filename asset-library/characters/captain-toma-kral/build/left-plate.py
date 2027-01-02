# The belly plate in the side picture reaches 27 columns further back than the front picture's does. Drawn in to meet it.
#   uv run -q --no-project --with numpy --with opencv-python-headless python left-plate.py <refs>
import os
import sys

import cv2
import numpy as np

R = sys.argv[1] + "/"
if not os.path.exists(R + "left-plate-before.png"):
    os.rename(R + "left.png", R + "left-plate-before.png")
a = cv2.imread(R + "left-plate-before.png")
h, w = a.shape[:2]
y, x = np.mgrid[0:h, 0:w].astype(np.float32)


def st(v, p, q):
    t = np.clip((v - p) / (q - p), 0, 1)
    return t * t * (3 - 2 * t)


src = np.interp(x[0], [0, 312, 338, 361, 480, w], [0, 312, 348, 388, 480, w]).astype(np.float32)
k = st(y, 606, 652) * (1 - st(y, 772, 806))
cv2.imwrite(R + "left.png", cv2.remap(a, x + (src[None] - x) * k, y, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE))
