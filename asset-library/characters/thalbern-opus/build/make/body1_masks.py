# The outlines body1 traced, shared with the painting; the skirt's panels; where there is iron.
import re
from tube import *
_t = open(S + "body1.py").read(); exec(compile(_t[:_t.index("def march(")] + _t[_t.index("cowlLow ="):_t.index("def cowl()")] + _t[_t.index('P["pelvis"]'):_t.index("want = sys.argv")], "masks", "exec"))
def inside(q):   # signed distance to an outline, in plate pixels, positive within
    m = poly([(x * 1, y * 1) for x, y in q]).astype(np.uint8); return cv2.distanceTransform(m, cv2.DIST_L2, 5) - cv2.distanceTransform(1 - m, cv2.DIST_L2, 5)
far = 400
_front = [Z2([(-600, -900), (396, -900), (396, 335), (345, 520), (292, 700), (266, 836), (113, 812), (-600, 800)]), Z2([(410, -900), (640, -900), (640, 400), (612, 640), (581, 846), (313, 800), (322, 760), (357, 560), (410, 340)]), Z2([(780, -900), (1057, -900), (1057, 345), (1108, 500), (1148, 640), (1172, 803), (880, 852), (848, 590), (803, 440), (780, 430)]), Z2([(1062, -900), (1900, -900), (1900, 790), (1338, 800), (1203, 832), (1152, 560), (1062, 350)])]
_belt = Z2([(-600, -900), (1900, -900), (1900, 560), (1290, 580), (740, 415), (590, 395), (240, 290), (-600, 250)])         # above and under the belts nothing is cut
SF_ = np.max([inside(q) for q in _front] + [inside(_belt)], 0).astype(np.float32)
_b = lambda q: [(270 + x * .625, 540 + (y - 512) * .625) for x, y in q]
SB_ = np.max([inside(_b([(-500, -500), (388, -500), (388, 740), (368, 957), (98, 918), (-500, 905)])), inside(_b([(390, -500), (1500, -500), (1500, 905), (655, 918), (414, 957), (391, 745)])), inside(_b([(-500, -500), (1500, -500), (1500, 735), (-500, 735)]))], 0).astype(np.float32)
def skirt(V):
    s = lambda a, view: (lambda u, v: cv2.remap(a, u.astype(np.float32).reshape(-1, 1), v.astype(np.float32).reshape(-1, 1), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)[:, 0])(*project(V, view)[:2]); f, b = s(SF_, "front"), s(SB_, "back"); hem = (V[:, 1] - np.interp(V[:, 2], [-70, -20, 60], [862, 846, 824])) / MM; z = V[:, 2]; a = st(z, 20, 50); g = st(-z, 40, 70); return np.minimum(f, 60) * a + np.minimum(b, 60) * g + np.minimum(hem, 60) * (1 - a - g)
def boxes(q): m = np.zeros((4608, 3072), np.uint8); [cv2.rectangle(m, (int(a), int(b)), (int(c), int(d)), 1, -1) for a, b, c, d in q]; return m
z2 = lambda a, b, c, d: (780 + a, 1680 + b, 780 + c, 1680 + d); z1 = lambda a, b, c, d: (750 + a * 1.25, 450 + b * 1.25, 750 + c * 1.25, 450 + d * 1.25)
IRON = {"front": boxes([z2(672, 108, 832, 262), z2(580, 248, 748, 408), z1(790, 292, 892, 385), z1(575, 518, 618, 560), z1(565, 660, 592, 688), z1(634, 660, 662, 690), z1(942, 465, 970, 492), z1(1084, 588, 1112, 615), z1(1120, 645, 1146, 672), z1(1152, 706, 1180, 734), z1(148, 513, 172, 540), z1(230, 450, 256, 476), z1(62, 564, 84, 584)])}
