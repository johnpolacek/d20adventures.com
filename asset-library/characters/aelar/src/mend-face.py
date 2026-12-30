# Aelar's close face, mended before it goes on the model. It was painted with brown eyes, and his are grey. A studio light
# also stood behind his right side, and its white streak ran down that temple and jaw.
#
#   uv run --quiet --python 3.12 --with ai-edge-litert --with opencv-python-headless --with numpy \
#     asset-library/characters/aelar/src/mend-face.py
#
# In: face-first.png, the face as painted. Out: face.png, for face.py and the pilot (README.md).
import sys
from pathlib import Path

import cv2
import numpy as np

HERE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
from face import EYES, points, poly_mask  # noqa: E402

face = cv2.imread(str(HERE / "face-first.png"))
if face is None:
    sys.exit("No face-first.png: pnpm assets:fetch aelar")
h, w = face.shape[:2]
marks = points(face)
if marks is None:
    sys.exit("No face found")
lab = cv2.cvtColor(face, cv2.COLOR_BGR2LAB).astype(np.float32)
yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)

# The streak: that side's broad light is taken from the other side's, and its pores and lines are kept.
axis = float(np.mean([marks[e][:, 0].mean() for e in EYES]))
mirror = np.stack([2 * axis - xx, yy], axis=-1)
other = cv2.remap(lab, mirror[..., 0], mirror[..., 1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
side = np.array([[392, 428], [372, 520], [352, 600], [366, 760], [384, 860], [352, 860], [326, 700], [324, 560], [346, 470], [376, 415]], dtype=np.float32)
streak = poly_mask((w, h), side, blur=7, dilate=5)[..., None]
broad = lambda a: cv2.GaussianBlur(a, (0, 0), 5)  # noqa: E731
lab = lab * (1 - streak) + np.clip(lab - broad(lab) + broad(other), 0, 255) * streak

# The irises: grey, a little lighter than they were. A true grey looks blue beside skin, so it is a warm one. The pupil,
# the dark rim and the catchlight stay as painted.
for eye in EYES:
    open_ = poly_mask((w, h), marks[eye], blur=1.2)
    rim = marks[eye]
    wide = float(np.ptp(rim[:, 0]))
    # The iris is the dark round in the middle half of the opening.
    look = (open_ > 0.6) & (np.abs(xx - rim[:, 0].mean()) < wide * 0.3) & (lab[..., 0] < 105)
    cx, cy, r = float(np.median(xx[look])), float(np.median(yy[look])), wide * 0.225
    away = np.hypot(xx - cx, yy - cy) / r
    iris = open_ * np.clip((1.08 - away) / 0.16, 0, 1)
    ring = np.clip((away - 0.42) / 0.14, 0, 1) * np.clip((1.0 - away) / 0.22, 0, 1)
    lift = 30 * ring * np.clip((150 - lab[..., 0]) / 60, 0, 1)
    lab[..., 0] += lift * iris
    lab[..., 1] += (128 - lab[..., 1]) * iris * 0.95
    lab[..., 2] += (130 - lab[..., 2]) * iris * 0.95
    print(f"iris at {cx:.0f}, {cy:.0f}, {r:.0f} wide")

cv2.imwrite(str(HERE / "face.png"), cv2.cvtColor(np.clip(lab, 0, 255).astype(np.uint8), cv2.COLOR_LAB2BGR))
