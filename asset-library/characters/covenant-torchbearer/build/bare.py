"""Lays the bare face of face.png into the hood of front.png, so that the close-up is matched to the right place.   bare.py <refs>
The plate with the mask on is kept as front-masked.png."""
import json, pathlib, sys
import cv2
import numpy as np
r = sys.argv[1]
C = json.loads(pathlib.Path(__file__).with_name("person.json").read_text())
a, f = cv2.imread(f"{r}/front-masked.png"), cv2.imread(f"{r}/face.png")
s, eye, to = 0.228, (628.5, 430), (511, 112)  # the size of the close-up, and the middle between the eyes in it and in the plate
b = cv2.warpAffine(cv2.GaussianBlur(f, (0, 0), 1.6), np.float32([[s, 0, to[0] - s * eye[0]], [0, s, to[1] - s * eye[1]]]), a.shape[1::-1], borderMode=cv2.BORDER_REPLICATE)
o = np.array(C["head"]["hood"]["open"], float)
m = np.zeros(a.shape[:2], np.uint8)
cv2.fillPoly(m, [np.r_[o[:, [1, 0]], o[::-1][:, [2, 0]]].astype(np.int32)], 255)
k = cv2.GaussianBlur(cv2.erode(m, np.ones((5, 5), np.uint8)), (0, 0), 1.5)[..., None] / 255.0
cv2.imwrite(f"{r}/front.png", (a * (1 - k) + b * k).round().astype(np.uint8))
