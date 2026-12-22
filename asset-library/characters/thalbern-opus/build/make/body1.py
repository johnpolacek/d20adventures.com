# The outfit as five tubes: torso with skirt, two arms with their plates, two legs with boots.
import sys, json, trimesh
from scipy.ndimage import gaussian_filter1d as g1
from scipy.interpolate import CubicSpline
from tube import *
rd = lambda n: cv2.imread(S + n, 0) > 127
M = {"front": rd("clean-front-mask.png"), "back": rd("clean-back-mask.png"), "left": rd("clean-left-mask.png")}
if os.path.exists(S + "clean-right-mask.png"): M["right"] = rd("clean-right-mask.png")
Z1 = lambda q: [(250 + x / 2.4, 150 + y / 2.4) for x, y in q]          # points read off the enlarged crop
def poly(p, shape=(1536, 1024)): m = np.zeros(shape, np.uint8); cv2.fillPoly(m, [np.round(np.array(p) * 16).astype(np.int32)], 1, shift=4); return m > 0
up = lambda m: cv2.resize(m.astype(np.float32), (1536, 2304), interpolation=cv2.INTER_LINEAR)
HF, HB = 837, 812       # the skirt's hem in front and behind
torsoF = Z1([(245, 285), (268, 330), (299, 370), (311, 420), (300, 490), (272, 560), (245, 620), (225, 680), (212, 722), (205, 800), (150, 1030)]) + [(260, 700), (240, HF), (740, HF), (740, 700)] + Z1([(1030, 1030), (1010, 800), (1003, 745), (985, 710), (950, 640), (915, 580), (890, 480), (895, 400), (925, 310), (950, 285), (945, 250), (893, 222), (850, 270), (800, 312), (760, 352), (690, 383), (600, 393), (520, 383), (430, 353), (370, 303), (325, 257)])
torsoB = Z1([(275, 270), (320, 330), (350, 420), (350, 520), (330, 590), (290, 660), (240, 710), (222, 742), (215, 800), (180, 1000)]) + [(260, 700), (250, HB), (760, HB), (740, 700)] + Z1([(1030, 1000), (1010, 800), (1000, 732), (975, 680), (945, 610), (920, 520), (915, 420), (935, 350), (968, 275), (925, 257), (850, 303), (760, 333), (660, 355), (560, 353), (430, 333), (350, 293), (325, 257)])
sideT = np.zeros((1536, 1024), bool); sideT[322:828] = True; e = np.zeros_like(sideT, np.uint8); cv2.ellipse(e, (503, 330), (78, 92), 0, 0, 360, 1, -1); sideT &= e == 0
gapF = lambda s: [(675, 500), (690, 560), (715, 620), (750, 680), (780, 740), (820, 800)]
armLF = Z1([(975, 258), (935, 300), (906, 400), (900, 480), (925, 580), (960, 640), (1000, 715), (1010, 760)]) + [(675, 490), (690, 560), (715, 620), (750, 680), (780, 740), (820, 800), (1023, 800), (1023, 240), (670, 240)]
armRF = Z1([(238, 285), (262, 330), (288, 380), (300, 440), (290, 500), (262, 560), (235, 630), (215, 690), (205, 745)]) + [(332, 490), (316, 560), (295, 620), (260, 680), (230, 740), (190, 800), (0, 800), (0, 240), (340, 240)]
armLB = Z1([(205, 225), (275, 285), (325, 380), (342, 440), (332, 530), (285, 620), (240, 700), (215, 745)]) + [(336, 490), (320, 560), (300, 620), (268, 680), (235, 740), (190, 800), (0, 800), (0, 200), (330, 200)]
armRB = Z1([(1000, 280), (960, 300), (933, 380), (928, 470), (938, 540), (970, 620), (1000, 690), (1012, 750)]) + [(675, 490), (690, 560), (712, 620), (742, 680), (775, 740), (820, 800), (1023, 800), (1023, 240), (670, 240)]
M["outL"], M["outR"] = rd("clean-outL-mask.png"), rd("clean-outR-mask.png")
rows = np.arange(1536)[:, None]; cols = np.arange(1024)[None]
pf, pb = M["front"] & poly(torsoF), M["back"] & poly(torsoB)
P = {"torso": {"front": pf, "back": pb, "left": M["left"] & sideT}, "armL": {"front": M["front"] & poly(armLF), "back": M["back"] & poly(armLB), "outL": M["outL"]}, "armR": {"front": M["front"] & poly(armRF), "back": M["back"] & poly(armRB), "outR": M["outR"]}}
Z2 = lambda q: [(260 + x / 3, 560 + y / 3) for x, y in q]
tongue = poly([(446, 836), (446, 862), (468, 884), (494, 862), (497, 836)])
legF = M["front"] & (((rows > 843) & ~tongue) | poly(Z2([(705, 618), (835, 615), (850, 640), (872, 850), (680, 850), (704, 660)]))); legB = M["back"] & (rows > 814); legS = M["left"] & (rows > 858)
legF = legF & (rows > np.where(cols > 508, 864, 890)); legB = legB & (rows > 846)
P["legL"] = {"front": legF & (cols > 502), "back": legB & (cols < 505), "left": legS}; P["legR"] = {"front": legF & (cols <= 502), "back": legB & (cols >= 505), "right": M["right"] & (rows > 858) if "right" in M else legS[:, ::-1]}
if "right" in M: P["torso"]["right"] = M["right"] & np.roll(sideT[:, ::-1], -31, 1)
def march(C, d, view, m, far=260):
    """How far from C along d the figure reaches, by its outline in that plate."""
    t = np.arange(0, far, .6); u, v, _ = project(C + d * t[:, None], view); a = m[np.round(v).astype(int).clip(0, 1535), np.round(u).astype(int).clip(0, 1023)]; k = np.flatnonzero(a); return t[k[-1]] if len(k) and a[:6].any() else np.nan
def mend(a, sig=2.0): i = np.arange(len(a)); k = np.isfinite(a); return g1(np.interp(i, i[k], a[k]), sig, mode="nearest")
nn = {v: np.load(S + f"sheet-{v}-n.npy").astype(np.float32) for v in [*P["torso"], "outL", "outR"] if os.path.exists(S + f"sheet-{v}-n.npy")}
tubes = {}; PX = 1.6
def torso():
    Y = np.arange(806, 1532, PX)[::1]; v = FLOOR - Y / MM; n = len(Y); m = P["torso"]["front"]; w0, w1 = np.full(n, np.nan), np.full(n, np.nan); z0, z1 = np.full(n, np.nan), np.full(n, np.nan)
    for i, y in enumerate(Y):
        r = np.flatnonzero(m[int(np.clip(round(v[i]), 0, 1535))]); 
        if v[i] > 440 and v[i] < 834 and len(r): w0[i], w1[i] = (r[0] - .5 - FX) * MM, (r[-1] + .5 - FX) * MM
        q = np.flatnonzero(M["left"][int(np.clip(round(float(F2L(v[i]))), 0, 1535))])
        if 318 < v[i] < 830: z0[i], z1[i] = (LZ - q[-1] - .5) * MM, (LZ - q[0] + .5) * MM
    # over the armholes and up to the neck, by the shape of a chest
    sh = np.array([[440, 176], [400, 169], [350, 162], [310, 160], [285, 165], [275, 168], [264, 168], [256, 160], [250, 146], [240, 112], [230, 90]], float); a, b = sh[:, 0].astype(float)[::-1], sh[:, 1].astype(float)[::-1]; top = v < 440; w1[top] = np.interp(v[top], a, b); w0[top] = -np.interp(v[top], a, b) * 1.0
    dz = [(318, None), (300, .95), (285, .86), (272, .70), (262, .54), (254, .42), (246, .32), (236, .26)]; k = np.flatnonzero(v >= 319)[-1]; zc = (z0[k] + z1[k]) / 2; hd = (z1[k] - z0[k]) / 2; t = v < 319; f = np.interp(v[t], [q[0] for q in dz][::-1], [q[1] or 1. for q in dz][::-1]); zc_ = zc - 12 * (1 - f); z0[t], z1[t] = zc_ - hd * f, zc_ + hd * f
    w0, w1, z0, z1 = (mend(q, 3) for q in (w0, w1, z0, z1)); C = np.stack([(w0 + w1) / 2, Y, (z0 + z1) / 2], 1); hx, hz = (w1 - w0) / 2, (z1 - z0) / 2; o = np.ones(n)[:, None]
    # angle 0 looks back; ry runs along x
    return Tube("torso", C, np.tile([0., 1, 0], (n, 1)), np.tile([0., 0, -1], (n, 1)), np.stack([hz, hz], 1), np.stack([hx, hx], 1), np.interp(v, [240, 320, 560, 700, 836], [2.2, 2.6, 2.5, 2.35, 2.3]))
def arm(side):
    s = 1 if side == "L" else -1; F, B = P["arm" + side]["front"], P["arm" + side]["back"]
    a, b = np.array([627., 280.]), np.array([898., 738.]); L = np.linalg.norm(b - a) * MM; n = int(L / PX); t = np.linspace(0, 1, n); u, v = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t
    C = np.stack([s * (u - FX) * MM, (FLOOR - v) * MM, -18 + 14 * t], 1); T = unit(np.gradient(C, axis=0)); out = unit(np.cross(T, [0, 0, 1.]) * (1 if s > 0 else -1)); out = np.where((out[:, :1] * s) < 0, -out, out); e = {}
    for q, sg in (("o", 1), ("i", -1)):
        f = np.array([march(C[i], out[i] * sg, "front", F, 150) for i in range(n)]); g = np.array([march(C[i], out[i] * sg, "back", B, 150) for i in range(n)]); e[q] = mend(np.nanmean(np.stack([f, g]), 0) if True else f, 2)
    inner = st(np.arange(n) * PX, 90, 190); e["i"] = 74 * (1 - inner) + e["i"] * inner; w = (e["o"] + e["i"]) / 2; plate = st(np.arange(n) * PX, 0, 60) * (1 - st(np.arange(n) * PX, 215, 250)); rw = np.round(project(C, "out" + side)[1]).astype(int).clip(0, 1535); mo = M["out" + side]; d = g1(np.array([mo[q].sum() for q in rw]) * PXO / 2, 3, mode="nearest"); C2 = C + out * ((e["o"] - e["i"]) / 2)[:, None] * st(np.arange(n) * PX, 120, 260)[:, None]; k = st(np.arange(n) * PX, 120, 260); eo = e["o"] - (e["o"] - e["i"]) / 2 * k; ei = e["i"] + (e["o"] - e["i"]) / 2 * k
    # angle 0 looks inward, so the join hides against the ribs
    return Tube("arm" + side, C2, T, -out, np.stack([ei, eo], 1), np.stack([d, d], 1), np.full(n, 2.15))
def leg(side):
    s = 1 if side == "L" else -1; F, B = P["leg" + side]["front"], P["leg" + side]["back"]; sv = "left" if side == "L" or "right" not in M else "right"; SM = M[sv] if sv in M else M["left"]
    r = np.array([740, 800, 860, 920, 980, 1040, 1100, 1160, 1220, 1280, 1340, 1385]); xl = np.array([584, 588, 594, 603, 611, 615, 625, 638, 644, 651, 656, 660]); xr = np.array([1006 - 584, 418, 408, 396.5, 391, 382.5, 369, 362, 354.5, 351.5, 345.5, 342]); zl = np.array([466, 467, 469, 472, 479, 488, 500, 506, 510, 509, 504, 502]); X = (xl if s > 0 else xr) - FX; Z = (LZ - zl) * MM; Y = (FLOOR - r) * MM
    toe = np.array([np.sin(np.radians(17)) * s, 0, np.cos(np.radians(17))]); A = np.array([X[-1] * MM, 0, Z[-1]]); foot = [(-3, 118), (0, 90), (12, 66), (38, 50), (75, 41), (112, 36), (150, 31), (180, 27), (197, 25)]; pts = np.concatenate([np.stack([X * MM, Y, Z], 1), np.array([A + toe * f + [0, y, 0] for f, y in foot])]); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]; n = int(d[-1] / PX); q = np.linspace(0, d[-1], n); C = np.stack([g1(Pchip(d, pts[:, i])(q), 6, mode="nearest") for i in range(3)], 1); T = unit(np.stack([g1(a, 5, mode="nearest") for a in np.gradient(C, axis=0).T], 1)); T = np.where(((T @ toe) < .08)[:, None], unit(T * [.0, 1, .0] + 1e-9), T); T = unit(np.stack([g1(a, 5, mode="nearest") for a in T.T], 1))
    side_ = np.cross(toe, [0, 1., 0]); side_ = side_ if side_[0] * s > 0 else -side_; fr = unit(np.cross(side_, T)); fr = np.where((fr @ toe)[:, None] + fr[:, 1:2] < 0, -fr, fr); e = {k: np.full(n, np.nan) for k in "fbxy"}
    for i in range(n):
        if C[i, 1] < 838 or True:
            for k, sg in (("f", 1), ("b", -1)):
                p = np.array([0, C[i, 1], (C[i] - [A[0], 0, A[2]]) @ toe + A[2]]) if C[i, 1] < 150 else C[i]; dd = fr[i] * sg; dd = np.array([0, dd[1], dd @ toe]) if C[i, 1] < 150 else np.array([0, dd[1], dd[2]]); e[k][i] = march(p, dd, sv if sv in M else "left", SM, 170)
            if C[i, 1] > 112:
                for k, sg in (("x", 1), ("y", -1)): e[k][i] = np.nanmean([march(C[i], np.array([s * sg, 0, 0.]), "front", F, 130), march(C[i], np.array([s * sg, 0, 0.]), "back", B, 130)])
    low = C[:, 1] <= 112; al = (C - [A[0], 0, A[2]]) @ toe; wid = np.interp(al, [-5, 20, 70, 115, 150, 180, 200], [46, 48, 56, 61, 58, 46, 30]); e["x"][low], e["y"][low] = wid[low], wid[low] * .95; hip = FLOOR - C[:, 1] / MM < 868
    for k in "fbxy": v = e[k].copy(); v[hip & (C[:, 1] > 780)] = np.nan; e[k] = mend(v, 2)
    for k, g in (("x", 1.0), ("y", .9), ("f", .97), ("b", .97)): e[k] = np.where(hip, e[k] * (1 - .10 * st(C[:, 1], 780, 930)), e[k])
    # angle 0 looks to the inner side
    return Tube("leg" + side, C, T, -side_[None] * np.ones((n, 1)), np.stack([e["y"], e["x"]], 1), (lambda a: a)(np.stack([e["f"], e["b"]], 1) if (np.cross(T[5], -side_) @ fr[5]) > 0 else np.stack([e["b"], e["f"]], 1)), np.interp(np.arange(n), [0, n * .8, n * .9, n], [2.1, 2.2, 2.5, 2.7]))
cowlLow = [(325, 257), (370, 303), (430, 353), (520, 383), (600, 393), (690, 383), (760, 352), (800, 312), (850, 270), (893, 224)]
P["cowl"] = {"front": M["front"] & poly(Z1(cowlLow + [(890, 203), (855, 158), (830, 128), (815, 93), (790, 76), (752, 88), (753, 140), (736, 186), (692, 224), (610, 237), (540, 222), (498, 186), (488, 150), (480, 88), (440, 73), (408, 93), (383, 143), (363, 178), (328, 203), (317, 235)])),
             "back": M["back"] & poly(Z1([(325, 257), (350, 293), (430, 333), (560, 353), (660, 355), (760, 333), (850, 303), (925, 257), (930, 240), (890, 212), (850, 182), (812, 150), (797, 107), (740, 82), (660, 65), (560, 67), (480, 82), (418, 108), (408, 158), (368, 172), (338, 207), (318, 240)]))}
sc = poly([(394, 262), (398, 284), (412, 306), (430, 294), (452, 278), (502, 250), (562, 268), (586, 300), (600, 306), (616, 290), (616, 240), (600, 208), (576, 182), (532, 186), (470, 214), (425, 246)]); P["cowl"]["left"] = M["left"] & sc
if "right" in M: P["cowl"]["right"] = M["right"] & np.roll(sc[:, ::-1], -31, 1)
def cowl():
    """The wool cowl: a thick ring that lies high on the nape and low on the breast."""
    n = 470; a = np.linspace(0, 2 * np.pi, n); k = np.array([0, .125, .25, .375, .5, .625, .75, .875, 1.]) * 2 * np.pi        # from the nape round by his left
    m = lambda q: CubicSpline(k, q + q[-2::-1], bc_type="periodic")(a); v = m([239, 226, 219, 248, 279]); Z = m([-103, -78, -14, 52, 77]); X = CubicSpline(k, [0, 72, 98, 68, 0, -68, -98, -72, 0], bc_type="periodic")(a); C = np.stack([X, (FLOOR - v) * MM, Z], 1); T = unit(np.gradient(C, axis=0)); T[0] = T[-1] = unit(T[0] + T[-1]); out = unit(np.stack([np.sin(a), 0 * a, -np.cos(a)], 1))
    an = np.radians(m([20, 26, 32, 34, 34]))[:, None]; E1 = out * np.cos(an) + np.array([0, 1., 0]) * np.sin(an); rx = m([36, 33, 30, 30, 30]); ry = m([70, 57, 48, 44, 43]); return Tube("cowl", C, T, -E1, np.stack([rx, rx], 1), np.stack([ry, ry], 1), np.full(n, 2.15))
def pelvis():
    """The seat of the trousers, under the skirt: closes the figure between the legs."""
    Y = np.arange(772, 1010, PX); n = len(Y); k = st(Y, 772, 850); hx = 14 + 46 * k ** .7; hz = 14 + 62 * k ** .6; e = np.sqrt(np.clip((Y - 770) / 22, .01, 1)); C = np.stack([0 * Y, Y, np.interp(Y, [772, 860, 1000], [6, 4, 2])], 1); return Tube("pelvis", C, np.tile([0., 1, 0], (n, 1)), np.tile([0., 0, -1], (n, 1)), np.stack([hz * e, hz * e], 1), np.stack([hx * e, hx * e], 1), np.full(n, 2.2))
P["pelvis"] = {"front": P["legL"]["front"] | P["legR"]["front"] | (M["front"] & poly(Z2([(712, 630), (832, 625), (850, 660), (868, 860), (712, 860), (712, 660)]))), "back": P["legL"]["back"] | P["legR"]["back"]}
want = sys.argv[1].split(",") if len(sys.argv) > 1 else ["torso", "armL", "armR", "legL", "legR", "cowl", "pelvis"]; plain = "base" in sys.argv; out = []
for w in want:
    t = {"torso": torso, "cowl": cowl, "pelvis": pelvis, "arm": lambda: arm(w[-1]), "leg": lambda: leg(w[-1])}[w if w in ("torso", "cowl", "pelvis") else w[:3]](); print(w, t.ns, "x", t.nt)
    t.mode = {"torso": {k: "both" for k in ("front", "back", "left", "right")}, "cowl": {}, "legL": {k: "both" for k in ("front", "back", "left", "right")}, "legR": {k: "both" for k in ("front", "back", "left", "right")}, "armL": {"front": "right", "back": "left"}, "armR": {"front": "left", "back": "right"}}.get(w, {})
    if not plain: t.fit([(v, up(m), 1. if v in ("front", "back", "outL", "outR") else .7, nn[v]) for v, m in P[w].items() if v in nn], length={"t": 70, "a": 45, "l": 50, "c": 40, "p": 30}[w[0]])
    if w == 'cowl' and not plain: k = np.minimum(np.arange(t.ns), t.ns - 1 - np.arange(t.ns)) / 24.; mix = (.5 * np.clip(1 - k, 0, 1))[:, None]; t.dr = t.dr * (1 - mix) + t.dr[::-1] * mix
    if w[:3] == 'arm': k = np.clip(np.arange(t.ns) * PX / 16., 0, 1); t.dr = (t.R0 + t.dr) * np.sqrt(1 - (1 - k) ** 2 * .995)[:, None] - t.R0
    if w[:3] == 'leg': q = np.clip((t.ns - 1 - np.arange(t.ns)) * PX / 45., .15, 1)[:, None]; t.dr = cv2.GaussianBlur(t.dr, (0, 0), 6) * (1 - q) + t.dr * q; k = np.clip((t.ns - 1 - np.arange(t.ns)) * PX / 17., 0, 1); t.dr = (t.R0 + t.dr) * np.sqrt(1 - (1 - k) ** 2 * .9999)[:, None] - t.R0
    V = t.points(); np.savez(S + w + ".npz", C=t.C, T=t.T, E1=t.E1, E2=t.E2, R0=t.R0, dr=t.dr, th=t.th, **{"reg_" + k: q for k, q in t.reg.items()}, conf=getattr(t, "conf", t.R0 * 0)); out.append(trimesh.Trimesh(V.reshape(-1, 3), t.F, process=False))
m = trimesh.util.concatenate(out); m.export(S + "body.ply"); print("box", m.bounds.round())
