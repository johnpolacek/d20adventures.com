# The skeleton and the weights. Plates and gear ride one bone; cloth and skin are shared between two or three.
import numpy as np, json
from tube import S, st, unit
K_ = 195. / 685; hf = np.load(S + "hand-frame.npz"); M, OL, OR = hf["M"], hf["O"], hf["Or"]; arm = np.load(S + "armL.npz")["C"]; at = lambda t: np.array([np.interp(t, np.arange(len(arm)) * np.linalg.norm(arm[-1] - arm[0]) / (len(arm) - 1), arm[:, k]) for k in range(3)])
SH, EL, WR = 74., 384., 656.      # millimetres down the arm's line: shoulder, elbow, wrist
J = {"Hips": ([0, 985, -4], None), "Spine": ([0, 1068, -10], "Hips"), "Spine1": ([0, 1185, -14], "Spine"), "Spine2": ([0, 1310, -20], "Spine1"), "Neck": ([2, 1490, -36], "Spine2"), "Head": ([3, 1568, -2], "Neck")}
F = {"Thumb": [(430, 635), (530, 545), (612, 447), (694, 378)], "Index": [(425, 410), (455, 238), (466, 142), (470, 66)], "Middle": [(345, 398), (352, 222), (360, 100), (362, 11)], "Ring": [(268, 420), (256, 250), (250, 138), (252, 48)], "Pinky": [(190, 440), (160, 325), (137, 235), (130, 162)]}
hand = lambda p: np.array([(p[0] - 325) * K_, (700 - p[1]) * K_, 0.])
def rot(a, deg): a = np.array(a, float); a /= np.linalg.norm(a); r = np.radians(deg); K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]]); return np.eye(3) + np.sin(r) * K + (1 - np.cos(r)) * K @ K
# the hand at rest: fingers a little closed and drawn together, the thumb in toward the palm
CURL = {"Thumb": (12, 10, 14), "Index": (13, 20, 10), "Middle": (17, 25, 12), "Ring": (21, 28, 13), "Pinky": (25, 28, 13)}; SPREAD = {"Thumb": 14, "Index": 6, "Middle": 1, "Ring": -2, "Pinky": -8}
REST = {}; JH = {}
for f_, q_ in F.items():
    q_ = np.array([hand(p) for p in q_]); R_, o_ = np.eye(3), q_[0].copy()
    for i in range(3):
        d_ = q_[i + 1] - q_[i]; ax_ = np.cross(d_, [0, 0, 1]); L_ = rot(ax_, -CURL[f_][i])
        if i == 0: L_ = rot([0, 0, 1], SPREAD[f_]) @ L_; L_ = rot([0, 1, 0], 24) @ L_ if f_ == "Thumb" else L_
        if i: o_ = R_ @ (q_[i] - q_[i - 1]) + o_
        R_ = R_ @ L_; REST[f"{f_}{i + 1}"] = (R_.copy(), q_[i], o_.copy()); JH[f"{f_}{i + 1}"] = o_.copy()
for side, sx, O in (("Left", 1, OL), ("Right", -1, OR)):
    mir = np.array([sx, 1, 1.]); J[side + "Shoulder"] = (np.array([28, 1452, -26]) * mir, "Spine2"); J[side + "Arm"] = (at(SH) * mir, side + "Shoulder"); J[side + "ForeArm"] = ((at(EL) + [0, 0, -7]) * mir, side + "Arm"); J[side + "Hand"] = (O, side + "ForeArm")
    for n, q in F.items():
        for i in range(3): J[f"{side}Hand{n}{i + 1}"] = ((M @ JH[f"{n}{i + 1}"]) * mir + O, side + "Hand" if i == 0 else f"{side}Hand{n}{i}")
    J[side + "UpLeg"] = (np.array([98, 930, 2]) * mir, "Hips"); J[side + "Leg"] = (np.array([147, 512, -2]) * mir, side + "UpLeg"); J[side + "Foot"] = (np.array([190, 98, -20]) * mir, side + "Leg"); J[side + "ToeBase"] = (np.array([222, 26, 88]) * mir, side + "Foot")
names = list(J); ix = {n: i for i, n in enumerate(names)}; pos = np.array([J[n][0] for n in names], float)
def pack(w, n):      # {bone: weight array} -> the four strongest
    A = np.zeros((n, len(names)), np.float32)
    for b, a in w.items(): A[:, ix[b]] += np.broadcast_to(a, n)
    A = np.maximum(A, 0); k = np.argsort(-A, 1)[:, :4]; q = np.take_along_axis(A, k, 1); q[q < .01] = 0; q /= q.sum(1, keepdims=True); k[q == 0] = 0; return k.astype(np.uint8), q.astype(np.float32)
def spine(V):
    y = V[:, 1]; a, b, c = st(y, 1010, 1110), st(y, 1130, 1240), st(y, 1250, 1370); return {"Hips": 1 - a, "Spine": a * (1 - b), "Spine1": b * (1 - c), "Spine2": c}
def torso(V):
    w = spine(V); x, y, z = V.T; k = st(935 - y, 0, 110) * .78; l = st(x, -34, 34); h = w["Hips"]; w["Hips"] = h * (1 - k); w["LeftUpLeg"] = h * k * l; w["RightUpLeg"] = h * k * (1 - l)
    for s, sx in (("Left", 1), ("Right", -1)): q = st(x * sx, 70, 175) * st(y, 1370, 1470) * .45; w = {b: a * (1 - q) for b, a in w.items()}; w[s + "Shoulder"] = q
    return w
def limb(V, axis, stops):
    """How far along a limb's line each vertex lies."""
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(axis, axis=0), axis=1))]; from scipy.spatial import cKDTree; return L[cKDTree(axis).query(V)[1]]
def armw(V, s, sx):
    ax = arm * [sx, 1, 1]; d = unit(ax[-1] - ax[0]); t = (V - ax[0]) @ d; e = st(t, EL - 44, EL + 44); sh = (1 - st(t, 10, 120)) * .42; return {s + "Shoulder": sh * (1 - e), s + "Arm": (1 - sh) * (1 - e), s + "ForeArm": e}
def legw(V, s, sx):
    L = np.load(S + "leg" + s[0] + ".npz")["C"]; y, z = V[:, 1], V[:, 2]; t = limb(V, L, None); tk = limb(np.array([J[s + "Leg"][0]]), L, None)[0]; ta = limb(np.array([J[s + "Foot"][0]]), L, None)[0]; k = st(t, tk - 62, tk + 50); a = st(t, ta - 34, ta + 40); b = st(z, 66, 112) * st(80 - y, 0, 20); h = st(y, 850, 945) * .55; return {"Hips": h, s + "UpLeg": (1 - h) * (1 - k), s + "Leg": k * (1 - a), s + "Foot": a * (1 - b), s + "ToeBase": a * b}
def handw(P):      # in the hand's own frame, mm
    n = len(P); D = []; T_ = []
    for f, q in F.items():
        q = np.array([hand(p)[:2] for p in q]); best = np.full(n, 1e9); tt = np.zeros(n); l = 0.
        for a, b in zip(q[:-1], q[1:]): u = (b - a) / np.linalg.norm(b - a); w = np.linalg.norm(b - a); s = (P[:, :2] - a) @ u; c = np.clip(s, 0 if l else -40, w if b is not q[-1] else 60); d = np.linalg.norm(P[:, :2] - a - c[:, None] * u, axis=1); g = d < best; best[g] = d[g]; tt[g] = (l + s.clip(-40 if not l else 0, 60))[g]; l += w
        D.append(best); T_.append(tt)
    D, T_ = np.array(D), np.array(T_); own = D.argmin(0); w = {"Hand": np.ones(n)}
    for i, (f, q) in enumerate(F.items()):
        q = np.array([hand(p)[:2] for p in q]); l1 = np.linalg.norm(q[1] - q[0]); l2 = l1 + np.linalg.norm(q[2] - q[1]); t = T_[i]; oth = np.delete(D, i, 0).min(0); mine = st(oth - D[i], -5, 5)
        a = (st(t, -10, 15) if f != "Thumb" else st(t, -14, 20)) * mine; a = a * (1 if f != "Thumb" else st(P[:, 0] - 8, 0, 26)); b, c = st(t, l1 - 7.5, l1 + 6.5), st(t, l2 - 6, l2 + 5.5); w["Hand"] = w["Hand"] - a; w[f + "1"], w[f + "2"], w[f + "3"] = a * (1 - b), a * b * (1 - c), a * b * c
    w["Hand"] = np.maximum(w["Hand"], 0); return w
def save(n, d, w, keep=("v", "n", "uv", "f", "c", "t")): j, q = pack(w, len(d["v"])); np.savez(S + "r-" + n + ".npz", **{k: d[k] for k in keep if k in d}, j=j, w=q)
def split(d):      # texture corners given by face become vertices of their own
    if d["uv"].ndim == 2: return d
    f, uv = d["f"], d["uv"].reshape(-1, 2); key = np.concatenate([f.reshape(-1, 1), np.round(uv * 65536)], 1); _, i, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); s = f.reshape(-1)[i]; return dict(v=d["v"][s], n=d["n"][s], uv=uv[i], f=inv.reshape(-1, 3))
if __name__ == "__main__":
    ld = lambda n: dict(np.load(S + "w-" + n + ".npz", allow_pickle=True)); d = split(ld("head")); V = d["v"]; h = st(V[:, 1] - (1532 - .5 * (V[:, 2] + 10)), -22, 26); save("head", d, {"Head": h, "Neck": 1 - h})
    for n in ("eyes", "shell", "hair", "beard", "brows", "lashes"): d = split(ld(n)); save(n, d, {"Head": 1.})
    d = ld("outfit"); V, p = d["v"], d["part"]; J_, W_ = np.zeros((len(V), 4), np.uint8), np.zeros((len(V), 4), np.float32)
    def pel(v): l = st(v[:, 0], -30, 30); k = st(930 - v[:, 1], 0, 110) * .8; return {"Hips": 1 - k, "LeftUpLeg": k * l, "RightUpLeg": k * (1 - l)}
    def cowl(v): s = st(v[:, 1], 1500, 1580) * .5; return {"Spine2": 1 - s, "Neck": s}
    for i, fn in enumerate((torso, lambda v: armw(v, "Left", 1), lambda v: armw(v, "Right", -1), lambda v: legw(v, "Left", 1), lambda v: legw(v, "Right", -1), cowl, pel)): g = p == i; J_[g], W_[g] = pack(fn(V[g]), g.sum())
    np.savez(S + "r-outfit.npz", v=V, n=d["n"], uv=d["uv"], f=d["f"], j=J_, w=W_, part=p)
    d = ld("hands"); V, L = d["v"], d["left"]; J_, W_ = np.zeros((len(V), 4), np.uint8), np.zeros((len(V), 4), np.float32)
    for s, sx, O, g in (("Left", 1, OL, L), ("Right", -1, OR, ~L)):
        P = ((V[g] - O) * [sx, 1, 1]) @ M; Nn = (d["n"][g] * [sx, 1, 1]) @ M; w = handw(P); A = sum(w.values()); P2 = np.zeros_like(P); N2 = np.zeros_like(P)
        for k, a in w.items():
            R_, a0, o_ = REST.get(k, (np.eye(3), np.zeros(3), np.zeros(3))); P2 += (a / A)[:, None] * ((P - a0) @ R_.T + o_); N2 += (a / A)[:, None] * (Nn @ R_.T)
        V[g] = (P2 @ M.T) * [sx, 1, 1] + O; d["n"][g] = unit(N2 @ M.T) * [sx, 1, 1]
        up = st(-P[:, 1], -2, 30); J_[g], W_[g] = pack({**{s + "Hand" + ("" if k == "Hand" else k): a * (1 - up) for k, a in w.items()}, s + "ForeArm": up * A}, g.sum())
    np.savez(S + "r-hands.npz", v=V, n=d["n"], uv=d["uv"], f=d["f"], j=J_, w=W_)
    d = ld("extras"); V, p, nm = d["v"], d["part"], list(d["names"]); J_, W_ = np.zeros((len(V), 4), np.uint8), np.zeros((len(V), 4), np.float32)
    R = {"sword": lambda v: {"Hips": .72, "LeftUpLeg": .28}, "dagger": lambda v: {"Hips": .6, "RightUpLeg": .4}, "pouch": lambda v: {"Hips": .75, "RightUpLeg": .25}, "quiver": lambda v: {"Spine2": 1.}, "tongue": torso, "flap": torso, "neck": lambda v: (lambda h: {"Neck": h, "Spine2": 1 - h})(st(v[:, 1], 1475, 1525)), "soleL": lambda v: (lambda b: {"LeftFoot": 1 - b, "LeftToeBase": b})(st(v[:, 2], 66, 112)), "soleR": lambda v: (lambda b: {"RightFoot": 1 - b, "RightToeBase": b})(st(v[:, 2], 66, 112))}
    for i, n in enumerate(nm): g = p == i; J_[g], W_[g] = pack(R[str(n)](V[g]), g.sum())
    g = p == nm.index("neck"); hd = np.load(S + "r-head.npz"); from scipy.spatial import cKDTree; top = g & (V[:, 1] > V[g][:, 1].max() - 4); i = cKDTree(hd["v"]).query(V[top])[1]; J_[top], W_[top] = hd["j"][i], hd["w"][i]
    np.savez(S + "r-extras.npz", v=V, n=d["n"], uv=d["uv"], f=d["f"], j=J_, w=W_, part=p, names=d["names"]); json.dump({"names": names, "parent": [J[n][1] for n in names], "pos": (pos / 1000).round(5).tolist()}, open(S + "bones.json", "w")); print(len(names), "bones", {n: len(np.load(S + f"r-{n}.npz")["f"]) for n in ("outfit", "head", "eyes", "shell", "hair", "beard", "brows", "lashes", "hands", "extras")})
