# 52 bones under Mixamo's names set in the person, each point shared among up to four, and three raw GLBs.
# py rig.py   reads low*.npz, col*.png, nrm*.png, rm*.png; writes <work>/raw0.glb, raw1.glb, raw2.glb
import struct
from label import *
from scipy.spatial import cKDTree
import scipy.sparse as sp

import cloth
import gear
from raster import unfolded

HAND = np.load(HERE + "hand.npz")
A, G, Q, HD = C["arm"], C["leg"], C["foot"], C["head"]
k = H / 1820.0
zl = lambda u: (C["views"]["left"]["cx"] - u) * MM
aS, aW = np.array([(CX - A["shoulder"][0]) * MM, Yr(A["shoulder"][1]), A["z"]]), np.array([(CX - A["wrist"][0]) * MM, Yr(A["wrist"][1]), A["z"]])
T = unit(aW - aS)
aS = aS + T * A.get("joint", 0)  # the arm's line is measured from its first row, which for a child lies far inside the chest
LA = np.linalg.norm(aW - aS)
EL = LA * A["elbow"]
J = {
    "Hips": ([0, 985 * k, -6], None),
    "Spine": ([0, 1068 * k, -10], "Hips"),
    "Spine1": ([0, 1185 * k, -14], "Spine"),
    "Spine2": ([0, 1310 * k, -20], "Spine1"),
    "Neck": ([0, 1492 * k, -24], "Spine2"),
    "Head": ([0, 1580 * k, -8], "Neck"),
}
hx = np.stack([[0, 0, 1.0], T, np.cross([0, 0, 1.0], T)], 1)
hs = A["hand"]
hO = aW + T * A.get("inset", 4)
heel = np.array([(CX - Q["heel"][0]) * MM, 0, zl(Q["side"][0])])
toe = np.array([(CX - Q["toe"][0]) * MM, 0, zl(Q["side"][1])])
ball = heel + (toe - heel) * 0.66
for s, sx in (("Left", 1), ("Right", -1)):
    m = np.array([sx, 1, 1.0])
    J[s + "Shoulder"] = (np.array([26, 1455 * k, -24]) * m, "Spine2")
    J[s + "Arm"] = ((aS + T * 2) * m, s + "Shoulder")
    J[s + "ForeArm"] = ((aS + T * EL + [0, 0, -6]) * m, s + "Arm")
    for n, p in zip(HAND["bones"], HAND["pos"]):
        if str(n).startswith("Hand"):
            i = str(n)[-1]
            J[s + str(n)] = ((hO + hx @ (p * hs)) * m, s + "ForeArm" if n == "Hand" else s + "Hand" if i == "1" else s + str(n)[:-1] + str(int(i) - 1))
    J[s + "UpLeg"] = (np.array([G["hip"][0], G["hip"][1], 0]) * m, "Hips")
    J[s + "Leg"] = (np.array([G["knee"][0], G["knee"][1], 6]) * m, s + "UpLeg")
    J[s + "Foot"] = (np.array([G["ankle"][0], G["ankle"][1], G["ankle"][2]]) * m, s + "Leg")
    J[s + "ToeBase"] = ((ball + [0, 24, 0]) * m, s + "Foot")
if "lap" in C["skirt"]:  # the front of a tunic, which slides out over the thighs when its wearer sits: pose.ts moves these two, and no other clip does
    for s in ("Left", "Right"):
        J[s + "Lap"] = (J[s + "UpLeg"][0], s + "UpLeg")
if any("sit" in q for q in C.get("hangs", [])):  # the skirts of a coat, which go with the thighs standing and hang down when its wearer sits
    for s in ("Left", "Right"):
        J[s + "Tail"] = (J[s + "UpLeg"][0], s + "UpLeg")
names = list(J)
ix = {n: i for i, n in enumerate(names)}
pos = np.array([J[n][0] for n in names], float)
par = [J[n][1] for n in names]


def shares(V):
    """Every bone's share of every point, the parts melted into each other as the shape was."""
    x, y, z = V.T
    a = near(V, 14.0)
    lumps = C.get("lumps", [])
    for i, q in enumerate(lumps):
        if q.get("with", "head") == "body":
            a[:, 0] += a[:, 8 + i]
    W_ = np.zeros((len(V), len(names)))
    add = lambda b, v: W_.__setitem__((slice(None), ix[b]), W_[:, ix[b]] + v)
    u = lambda q: q * k
    s1, s2, s3 = st(y, u(1010), u(1110)), st(y, u(1130), u(1240)), st(y, u(1250), u(1370))
    hip = 1 - s1
    over, along = C["skirt"].get("hip", [30, 190])  # where over the hip joint it starts to go with the thigh, and how soon it all does
    down = st(G["hip"][1] + over - y, 0, along) * (C["skirt"]["swing"] + (0.97 - C["skirt"]["swing"]) * st(G["knee"][1] + 60 - y, 0, 160))
    lap = 0
    if "lap" in C["skirt"]:
        top, within, back, front = C["skirt"]["lap"]
        lap = st(z, back, front)
        down = down * (1 - lap) + lap * 0.97 * st(G["hip"][1] + top - y, 0, within)
    q = C["skirt"]["knee"]
    low = st(G["knee"][1] + 40 - y, 0, 190) * (q[0] + (q[1] - q[0]) * st(-z, -60, 60))
    l = st(x, -C["skirt"]["split"], C["skirt"]["split"])
    body = {"Hips": hip * (1 - down), "Spine": s1 * (1 - s2), "Spine1": s2 * (1 - s3), "Spine2": s3}
    for s, sd in (("Left", l), ("Right", 1 - l)):
        body[s + "UpLeg"] = hip * down * sd * (1 - low) * (1 - lap)
        if "lap" in C["skirt"]:
            body[s + "Lap"] = hip * down * sd * (1 - low) * lap
        body[s + "Leg"] = hip * down * sd * low
    for s, sx in (("Left", 1), ("Right", -1)):
        q = st(x * sx, 62, 158) * st(y, u(1370), u(1470)) * 0.45
        body = {b: v * (1 - q) for b, v in body.items()}
        body[s + "Shoulder"] = q
    if "drape" in C["body"]:  # a mantle over the shoulders goes some of the way with the arms under it
        near_, far_, most, hem, full = C["body"]["drape"]
        for s, sx in (("Left", 1), ("Right", -1)):
            q = st(x * sx, near_, far_) * st(y, Yr(hem), Yr(full)) * most
            body = {b: v * (1 - q) for b, v in body.items()}
            body[s + "Arm"] = q
    nk = st(y, Yr(HD["bottom"] - 8), Yr(HD["chin"] + 16))
    body = {b: v * (1 - nk * 0.6) for b, v in body.items()}
    body["Neck"] = nk * 0.6
    for b, v in body.items():
        add(b, v * a[:, 0])
    h = st(y - (Yr(HD["chin"] + 2) - 0.45 * (z + 10)), -26, 24)
    add("Head", h * a[:, 1])
    add("Neck", (1 - h) * a[:, 1])
    for s, sx, n in (("Left", 1, 2), ("Right", -1, 3)):
        t = (V * [sx, 1, 1] - aS) @ T
        e = st(t, EL - 42, EL + 42)
        sh = (1 - st(t, 8, 110)) * 0.42
        add(s + "Shoulder", sh * (1 - e) * a[:, n])
        add(s + "Arm", (1 - sh) * (1 - e) * a[:, n])
        add(s + "ForeArm", e * a[:, n])
    for s, sx, n in (("Left", 1, 4), ("Right", -1, 5)):
        al = ((V * [sx, 1, 1] - heel) @ unit(toe - heel)) / np.linalg.norm(toe - heel)
        f = 1 - st(y, G["ankle"][1] - 24, G["ankle"][1] + 40)
        tb = st(al, 0.56, 0.74)
        w = a[:, n] + a[:, n + 2]
        f = f * a[:, n] + a[:, n + 2] * np.maximum(f, st(al, 0.45, 0.6))
        up = st(y, G["knee"][1] - G["bend"], G["knee"][1] + G["bend"]) if "bend" in G else 0  # a leg seen above the knee
        add(s + "UpLeg", (w - f) * up)
        add(s + "Leg", (w - f) * (1 - up))
        add(s + "Foot", f * (1 - tb))
        add(s + "ToeBase", f * tb)
    for i, q in enumerate(lumps):
        if q.get("with", "head") == "head":  # a beard hangs from the head and comes to rest on the chest
            t = st(y, Yr(q["swing"][1]), Yr(q["swing"][0]))
            add("Head", t * a[:, 8 + i])
            add("Spine2", (1 - t) * a[:, 8 + i])
    return W_ / W_.sum(1, keepdims=True)


def four(W_):
    j = np.argsort(-W_, 1)[:, :4]
    w = np.take_along_axis(W_, j, 1)
    w[w < 0.01] = 0
    w /= w.sum(1, keepdims=True)
    j[w == 0] = 0
    return j.astype(np.uint8), w.astype(np.float32)


d = np.load(W + "low0.npz")
V0, F0 = d["v"], d["f"]
S0 = shares(V0)
e = np.concatenate([F0[:, [0, 1]], F0[:, [1, 2]], F0[:, [2, 0]]])
e = np.concatenate([e, e[:, ::-1]])
M_ = sp.csr_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (len(V0),) * 2)
M_.data[:] = 1
M_ = sp.diags(1 / np.maximum(np.asarray(M_.sum(1)).ravel(), 1)) @ M_
calm = np.where(V0[:, 1] > Yr(HD["chin"] - 20), 0.0, 0.5)[:, None]
for _ in range(C["skirt"].get("even", 22)):
    S0 = S0 * (1 - calm) + (M_ @ S0) * calm
tree = cKDTree(V0)
print(len(names), "bones; shares evened over", len(V0), "points", flush=True)


def bones():
    """The shared hand with the flesh gone: every finger drawn in round its bones and left thick at the knuckles, the palm sunk between the five bones of it. Its points, and how much of each is bone, 0 to 1."""
    v, at = HAND["v"].astype(float), HAND["pos"].astype(float)
    whose = HAND["j"][np.arange(len(v)), HAND["w"].argmax(1)]
    out, bone = v.copy(), np.ones(len(v))
    for k in range(1, 16):
        s = whose == k
        a = at[k]
        far = at[k + 1] if k % 3 else v[s][np.argsort(-((v[s] - a) @ unit(v[s].mean(0) - a)))[:12]].mean(0)
        along = far - a
        t = ((v[s] - a) @ along / (along @ along)).clip(-0.15, 1.15)
        mid = a + t[:, None] * along
        end = np.minimum(np.abs(t), np.abs(1 - t)) * np.linalg.norm(along)
        bone[s] = np.exp(-((end / 7.0) ** 2)) if k % 3 else np.maximum(np.exp(-((np.abs(t) * np.linalg.norm(along) / 7.0) ** 2)), 0.45)
        out[s] = mid + (v[s] - mid) * (0.56 + 0.34 * bone[s])[:, None]
    s = np.isin(whose, (0, 16))
    root = at[0] + np.array([[16, 8, -4], [12, 14, 0], [4, 14, 0], [-6, 14, 0], [-16, 12, 0]], float)
    tip = at[[1, 4, 7, 10, 13]]
    q = (tip - root)[None]
    t = (((v[s][:, None] - root) * q).sum(-1) / (q**2).sum(-1)).clip(0, 1)
    near = root + t[..., None] * q
    gap = np.hypot(*np.moveaxis((v[s][:, None] - near)[..., :2], -1, 0)).min(1)
    k = np.exp(-((gap / 4.2) ** 2)) * st(v[s][:, 1], 8, 26) + 1 - st(v[s][:, 1], 8, 26)
    bone[s] = k
    out[s, 2] = v[s][:, 2] * (0.34 + 0.4 * k)
    out[s, 0] = v[s][:, 0] * 0.9
    wrist = 1 - st(v[:, 1], -30, 4)
    out = out * (1 - wrist[:, None]) + v * [0.72, 1, 0.8] * wrist[:, None]
    return out, bone


def hands():
    v, n, uv, f, j, w = (HAND[q] for q in ("v", "n", "uv", "f", "j", "w"))
    if A.get("bony"):
        import trimesh

        v = bones()[0]
        n = trimesh.Trimesh(v, f, process=False).vertex_normals * 0.7 + n * 0.3
    if "sink" in A:  # bare forearms: the stub behind the shared hand's wrist is drawn in, from and to how many mm behind it and by how much, so its rim is not seen on the arm
        a, b, k = A["sink"]
        c = v[v[:, 1] < -40].mean(0) * [1, 0, 1]
        v = np.where([True, False, True], c + (v - c) * (1 - k * st(-v[:, 1:2], a, b)), v)
    v = v * hs
    V = hO + v @ hx.T
    N = n.astype(float) @ hx.T
    m = np.array([-1, 1, 1.0])
    b = [str(q) for q in HAND["bones"]]
    L_, R_ = (np.array([ix[s + q] for q in b])[j] for s in ("Left", "Right"))
    q = len(V)
    f = f.astype(int)
    return dict(
        v=np.concatenate([V, V * m]),
        n=np.concatenate([N, N * m]),
        uv=np.concatenate([uv, uv]),
        f=np.concatenate([f, f[:, ::-1] + q]),
        j=np.concatenate([L_, R_]).astype(np.uint8),
        w=np.concatenate([w, w]).astype(np.float32),
    )


def tone(img, A=A):
    """The shared hand in this person's own colour, read off the front picture."""
    f = cv2.imread(R + "front.png")
    m = outline(f)
    (x0, y0), r = A["skin"], 16
    q = f[y0 - r : y0 + r, x0 - r : x0 + r][m[y0 - r : y0 + r, x0 - r : x0 + r]]
    lab = lambda a: cv2.cvtColor((np.asarray(a, np.float32) / 255).reshape(-1, 1, 3), cv2.COLOR_BGR2LAB).reshape(-1, 3)
    h = lab(img).reshape(img.shape)
    a = np.median(lab(q), 0)
    lit = h[..., 0] > 30
    h = h + (a - np.median(h[lit], 0)) * [1, 0.9, 0.9]
    if A.get("glove"):  # leather is of one hue, where skin is not
        h[..., 1:] = a[1:] + (h[..., 1:] - a[1:]) * 0.2
    if A.get("even"):  # the shared hand is a pale one: its pink and olive patches look like stains on dark skin
        h[..., 1:] = a[1:] + (h[..., 1:] - a[1:]) * (1 - A["even"])
    print("hand colour moved to", a.round(1))
    return (cv2.cvtColor(h.clip([0, -127, -127], [100, 127, 127]).astype(np.float32), cv2.COLOR_LAB2BGR) * 255).clip(0, 255).astype(np.uint8)


def marked(img, uv, f, v, n):
    """What the front picture shows on the back of the hand, such as a tattoo, laid on the shared hand."""
    k = A.get("mark")
    if not k:
        return img
    from raster import raster

    T = img.shape[0]
    fid, ba = raster(np.stack([uv[f][..., 0], uv[f][..., 1]], -1).astype(np.float64), T)
    m = fid >= 0
    t, b1, b2 = fid[m], ba[m][:, :1], ba[m][:, 1:]
    mix = lambda a: a[f[t, 0]] * (1 - b1 - b2) + a[f[t, 1]] * b1 + a[f[t, 2]] * b2
    p, q = mix(v * hs), mix(n.astype(float))
    along = unit(np.array(k["axis"], float))
    x, y = p[:, 0] - k["on"][0], p[:, 1] - k["on"][1]
    src = cv2.imread(R + "front.png")
    clear = cv2.erode(outline(src).astype(np.uint8), np.ones((7, 7), np.uint8)).astype(np.float32)
    src = cv2.GaussianBlur(src, (0, 0), 0.6)
    x, y = x / k.get("size", 1), y / k.get("size", 1)
    (cx_, cy_), (rx, ry) = k["at"], k["r"]
    uu, vv = cx_ + (along[0] * y + along[1] * x) / MM, cy_ + (along[1] * y - along[0] * x) / MM
    row = lambda q: np.pad(q, (0, -len(q) % 1024)).reshape(-1, 1024).astype(np.float32)
    pix = cv2.remap(src, row(uu), row(vv), cv2.INTER_CUBIC).reshape(-1, 3)[: len(uu)]
    lab = cv2.cvtColor((pix[None] / 255).astype(np.float32), cv2.COLOR_BGR2LAB)[0]
    ink = 1 - st(lab[:, 1], *k.get("ink", [5, 12]))
    ink = ink * st(q[:, 2], 0.1, 0.45) * (1 - st(np.hypot(x / MM / rx, y / MM / ry), 0.9, 1.05))
    ink = ink * cv2.remap(clear, row(uu), row(vv), cv2.INTER_LINEAR).reshape(-1)[: len(uu)]
    out = img.astype(np.float32)
    out[m] = out[m] * (1 - ink[:, None]) + pix * ink[:, None]
    print("mark laid on the hand, texels covered", int((ink > 0.5).sum()))
    return out.clip(0, 255).astype(np.uint8)


HC, HN, HM = tone(cv2.imread(HERE + "hand-colour.webp")), cv2.imread(HERE + "hand-normal.webp"), hands()
if "young" in A:  # the shared hand is a working man's: its veins and creases softened, 0 to 1
    HC = (HC + (cv2.GaussianBlur(HC, (0, 0), HC.shape[0] / 90).astype(np.float32) - HC) * A["young"]).clip(0, 255).astype(np.uint8)
    HN = (HN + (np.array([255.0, 128, 128]) - HN) * A["young"]).clip(0, 255).astype(np.uint8)


HC = marked(HC, HAND["uv"], HAND["f"].astype(int), HAND["v"], HAND["n"])
if A.get("bony"):  # dark between the bones
    from raster import raster

    fid, ba = raster(np.stack([HAND["uv"][HAND["f"]][..., 0], HAND["uv"][HAND["f"]][..., 1]], -1).astype(np.float64), HC.shape[0])
    lies = fid >= 0
    b_ = ba[lies]
    k = (bones()[1][HAND["f"][fid[lies]].astype(int)] * np.c_[1 - b_.sum(1), b_]).sum(1)
    HC = HC.astype(np.float32)
    HC[lies] *= (0.24 + 0.76 * k)[:, None]
    HC = HC.clip(0, 255).astype(np.uint8)
OTHER = A.get("other")  # one hand unlike the other, in a glove or a gauntlet of its own: {"hand": "Left", "skin": [column, row], "glove": true, "steel": true}


def plated(img):
    """The shared hand in plates of steel: a dark seam and a bright lip at every joint, halfway along each finger bone, and in bands across the back of the hand."""
    from raster import raster

    fid, ba = raster(np.stack([HAND["uv"][HAND["f"]][..., 0], HAND["uv"][HAND["f"]][..., 1]], -1).astype(np.float64), img.shape[0])
    m = fid >= 0
    b_ = np.c_[1 - ba[m].sum(1), ba[m]][..., None]
    f, v, at = HAND["f"][fid[m]].astype(int), HAND["v"].astype(float), HAND["pos"].astype(float)
    p = (v[f] * b_).sum(1)
    whose = HAND["j"][np.arange(len(v)), HAND["w"].argmax(1)][f[np.arange(len(f)), b_[..., 0].argmax(1)]]
    off = (p[:, 1] + 4) % 19  # how far past the last seam, in mm
    for k in range(1, 16):
        s = whose == k
        along = at[k + 1] - at[k] if k % 3 else at[k] - at[k - 1]
        long = np.linalg.norm(along)
        off[s] = ((p[s] - at[k]) @ along / long) % (long / (2 if k % 3 == 1 else 1))
    out = img.astype(np.float32)
    grey = out.mean(2, keepdims=True)
    out = grey + (out - grey) * 0.3
    lit = 0.62 - 0.45 * np.exp(-((off / 1.1) ** 2)) + 0.34 * np.exp(-(((off - 3.2) / 1.5) ** 2)) - 0.16 * st(off, 6, 18)
    out[m] *= lit[:, None]
    return out.clip(0, 255).astype(np.uint8)


def lone(side):
    """One of the two hands by itself: the left is the first half of what hands() gives."""
    q, k = len(HM["v"]) // 2, len(HM["f"]) // 2
    a, b, o = (slice(0, q), slice(0, k), 0) if side == "Left" else (slice(q, None), slice(k, None), q)
    return {**{c: HM[c][a] for c in ("v", "n", "uv", "j", "w")}, "f": HM["f"][b] - o}




def held(q):
    """A thing in a hand: its place and turn, said of the hand, as the person stands."""
    if "hand" not in q:
        return q
    side = np.array([1.0 if q["hand"] == "Left" else -1.0, 1, 1])
    palm = np.stack([hx[:, 0], hx[:, 1], -hx[:, 2]], 1) * side[:, None]
    up, face = (unit(palm @ np.array(q[a], float)) for a in ("up", "face"))
    face = unit(face - up * (face @ up))
    return {**q, "bone": q["hand"] + "Hand", "at": list(hO * side + palm @ np.array(q["at"], float)), "R": np.stack([np.cross(up, face), up, face], 1).tolist()}


def wrist(v, m):
    """Points said of the hand, and how far each lies from the middle of its wrist and which way round it."""
    p = (v * m - hO) @ hx / hs
    c = HAND["v"][np.abs(HAND["v"][:, 1]) < 8].mean(0)
    return p, c, np.hypot(p[:, 0] - c[0], p[:, 2] - c[2]), np.arctan2(p[:, 2] - c[2], p[:, 0] - c[0])


def joined(v, w):
    """The end of a bare forearm drawn in under the skin of the shared hand over its last `join` millimetres and bent with it, so no rim shows round the wrist."""
    v, w = v.astype(float).copy(), w.copy()
    far, near = A["join"] / hs, 5 / hs
    h, c, hr, ha = wrist(hO + (HAND["v"].astype(float) * hs) @ hx.T, np.ones(3))
    g = (h[:, 1] > -36) & (h[:, 1] < 40)
    around = lambda y, t: np.stack([y, np.cos(t) * 22, np.sin(t) * 22], 1)
    look = cKDTree(around(h[g, 1], ha[g]))
    for side, m in (("Left", np.array([1, 1, 1.0])), ("Right", np.array([-1, 1, 1.0]))):
        own = np.zeros((g.sum(), w.shape[1]))  # how the hand's own skin there is shared between the bones
        bone = np.array([ix[side + str(b)] for b in HAND["bones"]])
        for a in range(4):
            np.add.at(own, (np.arange(len(own)), bone[HAND["j"][g][:, a]]), HAND["w"][g][:, a])
        p, _, r, t = wrist(v, m)
        s = (r < 62) & (np.abs(p[:, 1]) < 70)
        if not s.any():
            continue
        end = p[s, 1].max()
        s &= p[:, 1] > end - far
        d, i = look.query(around(p[s, 1], t[s]), k=5)
        under = (hr[g][i] / (d + 1)).sum(1) / (1 / (d + 1)).sum(1) - 2.2
        go = st(p[s, 1], end - far, end - near)
        q = r[s] + (np.minimum(r[s], under) - r[s]) * go
        p[s, 0], p[s, 2] = c[0] + np.cos(t[s]) * q, c[2] + np.sin(t[s]) * q
        v[s] = (hO + (p[s] * hs) @ hx.T) * m
        go = st(p[s, 1], end - far * 1.6, end - near)[:, None]
        w[s] = w[s] * (1 - go) + own[i].mean(1) * go
    return v, w


def matched(img):
    """The shared hand brought to the colour the forearm was painted in where they meet, and to the forearm's own further up at the fingers, since a wrist is often painted in shade."""
    from raster import raster

    d = np.load(W + "low0.npz")
    paint = cv2.imread(W + "col0.png")
    uv = d["uv"].reshape(-1, 2)
    vs = d["v"][d["f"].reshape(-1)]
    lab = lambda a: cv2.cvtColor((np.asarray(a, np.float32) / 255).reshape(-1, 1, 3), cv2.COLOR_BGR2LAB).reshape(-1, 3)
    got, up = [], []
    for m in (np.array([1, 1, 1.0]), np.array([-1, 1, 1.0])):
        p, _, r, _ = wrist(vs, m)
        x = (uv * paint.shape[0]).astype(int).clip(0, paint.shape[0] - 1)
        for a, b, to in ((-75, -12, got), (-170, -75, up)):
            s = (r < 80) & (p[:, 1] > a) & (p[:, 1] < b)
            to.append(paint[paint.shape[0] - 1 - x[s, 1], x[s, 0]])
    arm, high = (np.median(lab(np.concatenate(a)), 0) for a in (got, up))
    if np.linalg.norm(high - arm) > 16:  # a sleeve or a bracer above a short bare wrist
        high = arm
    fid, ba = raster(HAND["uv"][HAND["f"]].astype(np.float64), img.shape[0])
    f = HAND["f"].astype(int)
    k = fid >= 0
    y = HAND["v"][:, 1].astype(float)[f[fid[k]]]
    y = y[:, 0] * (1 - ba[k].sum(1)) + (y[:, 1:] * ba[k]).sum(1)
    h = lab(img[k])
    was = np.median(h[(y > -5) & (y < 45)], 0)
    if np.linalg.norm(arm - was) > 16:
        print("wrist", was.round(1), "is not beside skin but", arm.round(1), "and keeps its colour")
        return img
    out = img.copy()
    far = st(y, 5, 70)[:, None]
    h = h + (arm - was) * (1 - far) + (high - was) * far * 0.65
    out[k] = (cv2.cvtColor(h.clip([0, -127, -127], [100, 127, 127]).astype(np.float32).reshape(-1, 1, 3), cv2.COLOR_LAB2BGR).reshape(-1, 3) * 255).clip(0, 255)
    print("wrist", was.round(1), "brought to the forearm's", arm.round(1), "and", high.round(1))
    return out


if "join" in A and not A.get("own"):  # own: a dark hand beside dark mail is too near it in colour for matched() to tell them apart
    HC = matched(HC)

GEAR = [(q, gear.shape(R, q)) for q in map(held, C.get("gear", []))]
HANGS = [(q, cloth.shape(R, q)) for q in C.get("hangs", [])]


def liked(q, got):
    """The tails of a coat brought to the colour of the coat, as it was baked over their top."""
    d = np.load(W + "low0.npz")
    paint = cv2.imread(W + "col0.png")
    t = len(paint)
    f = d["f"][d["part"] == 0]
    mid = d["v"][f].mean(1)
    top, front = q["rings"][0][0], q.get("front", False)
    s = (mid[:, 1] > top) & (mid[:, 1] < top + 150) & ((mid[:, 2] > 20) if front else (mid[:, 2] < -20))
    uv = (d["uv"].reshape(-1, 3, 2)[d["part"] == 0][s].mean(1) * t).astype(int).clip(0, t - 1)
    lab = lambda a: cv2.cvtColor(a.astype(np.float32) / 255, cv2.COLOR_BGR2LAB)
    his, img = lab(paint[t - 1 - uv[:, 1], uv[:, 0]][None])[0], got[4][0]
    half = img.shape[1] // 2
    own = lab(img[:, :half])
    was = np.median(own.reshape(-1, 3), 0)
    new = (own - was) * np.clip(his.std(0) / (own.reshape(-1, 3).std(0) + 1e-6), 0.7, 1.4) + np.median(his, 0)
    new = (cv2.cvtColor(new.astype(np.float32), cv2.COLOR_LAB2BGR).clip(0, 1) * 255).astype(np.uint8)
    print(q["name"], was.round(1), "brought to the coat's", np.median(his, 0).round(1))
    got[4][0] = np.concatenate([new, (new * q.get("dark", 0.45)).astype(np.uint8)], 1)


for q_, got_ in HANGS:
    if q_.get("like"):
        liked(q_, got_)


def write(lod, out):
    blob = bytearray()
    views, accs, images, textures, mats, nodes = [], [], [], [], [], []

    def view(b, target=None):
        while len(blob) % 4:
            blob.append(0)
        views.append({"buffer": 0, "byteOffset": len(blob), "byteLength": len(b), **({"target": target} if target else {})})
        blob.extend(b)
        return len(views) - 1

    def acc(a, kind, target=34962):
        a = np.ascontiguousarray(a)
        c = {"float32": 5126, "uint8": 5121, "uint32": 5125}[a.dtype.name]
        q = {"bufferView": view(a.tobytes(), target), "componentType": c, "count": len(a), "type": kind}
        if kind == "SCALAR" or kind == "VEC3":
            q["min"], q["max"] = np.atleast_1d(a.min(0)).tolist(), np.atleast_1d(a.max(0)).tolist()
        accs.append(q)
        return len(accs) - 1

    def tex(img, q, size=None):
        if size and img.shape[0] > size:
            img = cv2.resize(img, (size, size), interpolation=cv2.INTER_AREA)
        ok, b = cv2.imencode(".webp", img, [cv2.IMWRITE_WEBP_QUALITY, q])
        images.append({"bufferView": view(b.tobytes()), "mimeType": "image/webp"})
        textures.append({"sampler": 0, "extensions": {"EXT_texture_webp": {"source": len(images) - 1}}})
        return len(textures) - 1

    def mat(name, colour, normal, rm=None, rough=0.56, s=1.0):
        mats.append(
            {
                "name": name,
                "pbrMetallicRoughness": {
                    "baseColorTexture": {"index": colour},
                    "metallicFactor": int(bool(C.get("steel")) and rm is not None),  # the sheen's own blue says which of it is metal
                    "roughnessFactor": 1 if rm is not None else rough,
                    **({"metallicRoughnessTexture": {"index": rm}} if rm is not None else {}),
                },
                "normalTexture": {"index": normal, "scale": s},
                **({"occlusionTexture": {"index": rm}} if rm is not None and "hood" in C["head"] else {}),  # its red says how much light from everywhere reaches inside a hood
            }
        )
        return len(mats) - 1

    def prim(v, n, uv, f, j, w, m):
        uv = uv.astype(np.float32).copy()
        uv[:, 1] = 1 - uv[:, 1]
        return {
            "attributes": {
                "POSITION": acc((v / 1000).astype(np.float32), "VEC3"),
                "NORMAL": acc(unit(n).astype(np.float32), "VEC3"),
                "TEXCOORD_0": acc(uv, "VEC2"),
                "JOINTS_0": acc(j, "VEC4"),
                "WEIGHTS_0": acc(w, "VEC4"),
            },
            "indices": acc(f.reshape(-1).astype(np.uint32), "SCALAR", 34963),
            "material": m,
        }

    d = np.load(W + f"low{lod}.npz")
    (v, n, f), uv = unfolded(d, C["body"].get("unfold", False)), d["uv"].reshape(-1, 2)
    key = np.concatenate([f.reshape(-1, 1), np.round(uv * 65536)], 1)
    _, i, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    c = f.reshape(-1)[i]
    dd, q = tree.query(v, k=4)
    g = 1 / (dd + 0.5) ** 2
    w = (S0[q] * g[..., None]).sum(1) / g.sum(1)[:, None]
    if "join" in A:
        v, w = joined(v, w)
    j, w = four(w)
    for q, _ in HANGS:
        v = cloth.tuck(v, q)
    rd = lambda a: cv2.imread(W + f"{a}{lod}.png")
    QC, QN = [(86, 84), (80, 76), (78, 72)][lod]
    body = prim(v[c], n[c], uv[i], inv.reshape(-1, 3), j[c], w[c], mat("person", tex(rd("col"), QC), tex(rd("nrm"), QN), tex(rd("rm"), 80)))
    hand = lambda q, name, colour, rough: prim(
        *[q[a] for a in ("v", "n", "uv", "f", "j", "w")],
        mat(name, tex(colour, QC, [1024, 256, 128][lod]), tex(HN, QN, [512, 256, 64][lod]), tex(np.full((8, 8, 3), rough, np.uint8), 100)),
    )  # one roughness all over, as the map the library asks of hands
    if OTHER:
        pair = {"Left": "Right", "Right": "Left"}[OTHER["hand"]]
        hand_ = [hand(lone(pair), "hand-card", HC, (0, 143, 255)), hand(lone(OTHER["hand"]), "hand-card-other", (plated if OTHER.get("steel") else np.asarray)(tone(cv2.imread(HERE + "hand-colour.webp"), OTHER)), (190, 105, 255) if OTHER.get("steel") else (0, 143, 255))]
    else:
        hand_ = [hand(HM, "hand-card", HC, (0, 143, 255))]
    things = []
    for q, (v, n, uv, f, (colour, slope, sheen)) in GEAR:
        t, e = [(q.get("texture", 1024), 84), (512, 78), (256, 72)][lod]
        j, w = np.zeros((len(v), 4), np.uint8), np.zeros((len(v), 4), np.float32)
        for k_, (a, much) in enumerate(q["bone"].items() if isinstance(q["bone"], dict) else [(q["bone"], 1)]):
            j[:, k_], w[:, k_] = ix[a], much
            if q.get("mirror") and a.startswith("Left"):
                j[len(v) // 2 :, k_] = ix[a.replace("Left", "Right")]
        things.append(prim(v, n, uv, f, j, w, mat("gear-" + q["name"], tex(colour, e, t), tex(slope, 76, t // 2), tex(sheen, 80, t // 4))))
    for q, (v, n, uv, f, (colour, slope, sheen)) in HANGS:
        t, e = [(2048, 86), (1024, 80), (512, 74)][lod]
        j, w = four(cloth.shares(v, q, [k * a for a in (985, 1110, 1240, 1370)], G["hip"][1], ix))
        things.append(prim(v, n, uv, f, j, w, mat("cloth-" + q["name"], tex(colour, e, t), tex(slope, 76, t // 2), tex(sheen, 80))))
    kids = {a: [i for i, p in enumerate(par) if p == a] for a in names}
    for i, a in enumerate(names):
        t = (pos[i] - (pos[ix[par[i]]] if par[i] else 0)) / 1000
        nodes.append({"name": a, "translation": [round(float(q), 6) for q in t], **({"children": kids[a]} if kids[a] else {})})
    ibm = np.tile(np.eye(4, dtype=np.float32), (len(names), 1, 1))
    ibm[:, 3, :3] = -pos / 1000
    skin = {"joints": list(range(len(names))), "skeleton": 0, "inverseBindMatrices": acc(ibm.reshape(-1, 16), "MAT4", None)}
    nodes.extend([{"name": "Person", "mesh": 0, "skin": 0}, {"name": "Armature", "children": [0]}])
    g = {
        "asset": {"version": "2.0", "generator": "townswoman build scripts"},
        "scene": 0,
        "scenes": [{"nodes": [len(nodes) - 1, len(nodes) - 2]}],
        "nodes": nodes,
        "meshes": [{"name": "person", "primitives": [body, *hand_, *things]}],
        "skins": [skin],
        "materials": mats,
        "textures": textures,
        "images": images,
        "samplers": [{"magFilter": 9729, "minFilter": 9987, "wrapS": 10497, "wrapT": 10497}],
        "accessors": accs,
        "bufferViews": views,
        "extensionsUsed": ["EXT_texture_webp"],
        "extensionsRequired": ["EXT_texture_webp"],
    }
    while len(blob) % 4:
        blob.append(0)
    g["buffers"] = [{"byteLength": len(blob)}]
    b = json.dumps(g, separators=(",", ":")).encode()
    b += b" " * (-len(b) % 4)
    open(out, "wb").write(
        struct.pack("<III", 0x46546C67, 2, 28 + len(b) + len(blob))
        + struct.pack("<II", len(b), 0x4E4F534A)
        + b
        + struct.pack("<II", len(blob), 0x004E4942)
        + bytes(blob)
    )
    print(
        out.split("/")[-1],
        "%.1f MB raw, pictures %.2f MB" % (len(blob) / 1e6, sum(views[q["bufferView"]]["byteLength"] for q in images) / 1e6),
        len(f),
        "+",
        len(HM["f"]),
        "triangles",
        flush=True,
    )


for lod in range(int(os.environ.get("LEVELS", 3))):
    write(lod, W + f"raw{lod}.glb")
