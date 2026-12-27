"""Lays his own painted eyes back on, after the bake.   PERSON=.. PERSON_WORK=.. PERSON_REFS=.. eyes.py

The brow over the mask is put in the dark too, where the hood's own cloth was painted on it.

The hood's edge gets a plain surface: the slopes baked there are still those of the teeth that edge.py took away.

The touches on the edge of the hood paint what is seen past it too, and left the eyes in the dark. They are lit a little more than they were painted,
since they look out from the shade of the mask.
"""

import pathlib
import pickle
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[3] / "pipeline/extras"))
from raster import raster  # noqa: E402
from shape import *  # noqa: E402

face = cv2.imread(R + "face-bare.png")
MID = {-1: (507.0, 431.0), 1: (750.0, 431.0)}  # the middle of each eye in the close-up, by the side of him it is on
PX = 0.2745  # millimetres to a pixel there
hood = object.__new__(Loft)
hood.__dict__.update(pickle.load(open(W + "parts.pkl", "rb"))["head"])
q = np.load(W + "head.npz")
balls = q["v"][np.unique(q["eyes"])]
lab = cv2.cvtColor(face.astype(np.float32) / 255, cv2.COLOR_BGR2LAB)
L = lab[..., 0]
white = np.clip((L - 34) / 22, 0, 1)
lab[..., 0] = np.where(L > 20, np.minimum(L * (1.35 + 0.25 * white), 92), L)
lab[..., 1:] *= (1.35 - 0.75 * white)[..., None]  # the iris warmer, the white cleaner
lit = cv2.cvtColor(lab, cv2.COLOR_LAB2BGR).clip(0, 1) * 255
for lod in range(3):
    if not os.path.exists(W + f"col{lod}.png"):
        continue
    d = np.load(W + f"low{lod}.npz")
    v, f, uv = d["v"].astype(float), d["f"], d["uv"].reshape(-1, 3, 2)
    col, rm = cv2.imread(W + f"col{lod}.png").astype(np.float32), cv2.imread(W + f"rm{lod}.png").astype(np.float32)
    keep = np.zeros(col.shape[:2], np.float32)  # where finish.ts is to leave the colour as it is
    for s in (1, -1):
        ball = balls[balls[:, 0] * s > 0]
        mid = np.array([(ball[:, 0].min() + ball[:, 0].max()) / 2, np.median(ball[:, 1]), ball[:, 2].max()])
        m = v[f].mean(1)
        t = np.flatnonzero((np.abs(m[:, 0] - mid[0]) < 24) & (np.abs(m[:, 1] - mid[1]) < 16) & (np.abs(m[:, 2] - mid[2] + 6) < 20))
        w = np.cross(v[f[t, 1]] - v[f[t, 0]], v[f[t, 2]] - v[f[t, 0]])
        t = t[w[:, 2] > 0]
        for img, what in ((col, "colour"), (rm, "sheen")):
            T = img.shape[0]
            fid, ba = raster(uv[t].astype(np.float64), T)
            on = fid >= 0
            if not on.any():
                continue
            b = np.c_[1 - ba[on].sum(1), ba[on]][..., None]
            p = (v[f[t[fid[on]]]] * b).sum(1) - mid
            k = 1 - st(np.hypot(p[:, 0] / 17, p[:, 1] / 9.5), 0.8, 1.1)
            at = [(MID[s][0] + p[:, 0] / PX).astype(np.float32)[None], (MID[s][1] - p[:, 1] / PX).astype(np.float32)[None]]
            put = lambda a: np.concatenate([cv2.remap(a, at[0][:, i : i + 30000], at[1][:, i : i + 30000], cv2.INTER_LINEAR)[0] for i in range(0, at[0].shape[1], 30000)])
            if what == "colour":
                img[on] = img[on] * (1 - k[:, None]) + put(lit) * k[:, None]
                keep[on] = np.maximum(keep[on], k)
            else:  # a living eye is wet
                wet = k * np.clip((put(L.astype(np.float32)) - 14) / 12, 0, 1)
                img[on, 1] = img[on, 1] * (1 - wet) + 46 * wet
        print(f"level {lod}: eye {s} at {mid.round(1)}, {len(t)} triangles")
    m = v[f].mean(1)
    t = np.flatnonzero((m[:, 1] > 1838 * C["height"] / 1880) & (m[:, 2] > 0))
    t = t[hooded(m[t], hood)[1] < -C["head"]["hood"]["wall"]]
    fid, ba = raster(uv[t].astype(np.float64), col.shape[0])
    col[fid >= 0] *= 0.22
    print(f"level {lod}: {len(t)} triangles of the brow put in the dark")
    nrm = cv2.imread(W + f"nrm{lod}.png").astype(np.float32)
    t = np.flatnonzero((m[:, 1] > Yr(250)) & (m[:, 2] > 0))
    _, out, behind = hooded(v[f[t]].reshape(-1, 3), hood)
    k = ((1 - st(np.abs(behind), 11, 18)) * (1 - st(np.abs(out + 4), 14, 20))).reshape(-1, 3).astype(np.float32)
    t, k = t[k.max(1) > 0], k[k.max(1) > 0]
    fid, ba = raster(uv[t].astype(np.float64), nrm.shape[0])
    on = fid >= 0
    share = 0.85 * (k[fid[on]] * np.c_[1 - ba[on].sum(1), ba[on]]).sum(1).clip(0, 1)[:, None]
    nrm[on] = nrm[on] * (1 - share) + np.float32([255, 128, 128]) * share
    cv2.imwrite(W + f"keep{lod}.png", cv2.dilate((keep * 255).astype(np.uint8), np.ones((3, 3), np.uint8)))
    cv2.imwrite(W + f"nrm{lod}.png", nrm.round().astype(np.uint8))
    cv2.imwrite(W + f"col{lod}.png", col.round().astype(np.uint8))
    cv2.imwrite(W + f"rm{lod}.png", rm.round().astype(np.uint8))
