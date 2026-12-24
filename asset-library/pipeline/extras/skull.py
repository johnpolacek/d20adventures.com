"""A real head under the painted one: Google's GNM Head v4 (Apache-2.0) fitted to the close-ups of the face.

    py skull.py    reads the close-ups of the head; writes <work>/head.npz

GLR v4 finds the same 729 places on the face, the ears and the skull in the front and both side close-ups. The head's 126
shapes, a little of its expression, where it stands and how far each side picture is turned are then solved together, so
the depth of every feature comes from people measured and not from the paint. What is left over, a millimetre or so, is
kept as a small slide of each picture, so that a painted eye lies on the eye and a painted lip on the lip.

person.json: head.real, true, or {"soft": how freely the head may differ from the middle one, 1 unless said}.
             head.ears, the tip of a pointed ear in millimetres: [out from the middle, up, ahead]. Both ears are drawn out to it.
             head.press, how far ears that a cap covers may stand off the skull, in millimetres.
"""

import sys

from scipy.interpolate import RBFInterpolator
from scipy.optimize import least_squares
from scipy.spatial.transform import Rotation

from shape import *

sys.path.insert(0, os.path.join(HERE, ".."))
import hashlib

import face
from expressions import MODEL, SHA, cached

NOT = ("tongue", "look", "jaw", "mouth_", "eyes_closed")  # what a still face in a picture is not doing


def model():
    p = cached(face.model_path().parents[2] / "models/v4_0" / MODEL, "https://huggingface.co/google/gnm-v4/resolve/main/v4_0/" + MODEL)
    assert hashlib.sha256(p.read_bytes()).hexdigest() == SHA, f"not the head expected: {p}"
    meta = cached(face.model_path().with_name("metadata.json"), face.GLR_MODEL_URL.replace("model.tflite", "metadata.json"))
    ids = np.array(json.loads(meta.read_text())["signatures"][0]["tasks"][0]["landmarks"]["landmark_indices"])
    return np.load(p, allow_pickle=True), ids


def laid(c, p):
    """Places in a close-up as millimetres across it and up from the floor."""
    q = np.c_[p, np.ones(len(p))] @ np.linalg.inv(np.vstack([c.A, [0, 0, 1]])).T
    a, b = np.array(F, float), c.rows
    r = np.interp(q[:, 1], b, a) + np.minimum(q[:, 1] - b[0], 0) + np.maximum(q[:, 1] - b[-1], 0)
    return (q[:, 0] - c.cx) * MM, (FLOOR - r) * MM


def drawn_out(V, ear, tip):
    """Ears drawn out to a point. Seen from the side an ear is a ring about its middle: the place on the rim that lies toward the point is
    carried to it, and the rest goes with it, less the further round and the further in it lies. The front and the back of the ear move as
    one, so it stays as thick as it was, and the skin of the skull behind it stays where it is."""
    V = V.copy()
    for s in (1, -1):
        i = np.flatnonzero(ear & (V[:, 0] * s > 0))
        q = V[i]
        mid = np.percentile(q, [4, 96], axis=0).mean(0)
        d, e = q[:, [2, 1]] - mid[[2, 1]], np.array([tip[2], tip[1]]) - mid[[2, 1]]
        r, t = np.linalg.norm(d, axis=1), np.arctan2(d[:, 1], d[:, 0]) - np.arctan2(e[1], e[0])
        t = np.abs((t + np.pi) % (2 * np.pi) - np.pi)
        x = q[:, 0] * s
        near = np.sort(x[(t < 0.6) & (r > 0.6 * r[t < 0.6].max())])
        g = int(np.argmax(np.diff(near)))  # the widest gap from the skull out to the rim parts the one from the other
        free = st(x, near[g], near[g + 1])
        rim = np.array([r[(np.abs(t - a) < 0.2) & (free > 0.5)].max(initial=1) for a in np.linspace(0, np.pi, 40)])
        rim = np.interp(t, np.linspace(0, np.pi, 40), rim)
        top = np.argmin(np.where(free > 0.5, np.hypot(t * 40, r - rim), 1e9))  # what becomes the point
        k = np.clip(1 - t / 1.3, 0, 1) ** 1.5 * np.clip(r / rim, 0, 1) ** 1.7 * free
        print("ear", s, "middle", mid.round(0), "rim at", q[top].round(0), "carried to", [s * tip[0], *tip[1:]], "gap to the skull", round(float(near[g + 1] - near[g]), 1))
        V[i] = q + k[:, None] * (np.array([s * tip[0], tip[1], tip[2]]) - q[top])
    return V


def main():
    K = cams(real=False)
    D, ids = model()
    names, groups = [str(n) for n in D["vertex_group_names"]], D["vertex_groups"] > 0.5
    of = lambda n: groups[names.index(n)]
    how = C["head"]["real"] if isinstance(C["head"]["real"], dict) else {}
    T = D["template_vertex_positions"].astype(float) * 1000
    use = [i for i, n in enumerate(D["expression_names"]) if not any(k in str(n) for k in NOT)]
    B = np.concatenate([D["vertex_identity_basis"] * how.get("soft", 1.0), D["expression_basis"][use] * 0.35]).astype(float) * 1000
    Tm, Bm = T[ids], B[:, ids]
    seen = of("skin_exterior")[ids] & ~of("mouth_sock")[ids]
    w = np.where(of("hockey_mask")[ids], 1.0, np.where(of("ears")[ids], 0.6, 0.15)) * seen  # under hair the finder guesses
    found = {v: face.points(K[v + "-head"].img) for v in ("front", "left", "right")}
    assert all(p is not None for p in found.values()), f"no face found in {[v for v, p in found.items() if p is None]}"
    at = {v: laid(K[v + "-head"], p.astype(float)) for v, p in found.items()}
    fx, fy = at["front"]
    zl, yl = -(at["left"][0] + at["right"][0]) / 2, (at["left"][1] + at["right"][1]) / 2  # both are painted facing left, so either can speak for her left
    near = np.where(Tm[:, 0] > -3, 1.0, 0.0)
    pivot = np.array([0, float(np.median(fy)), 20.0])
    turn = lambda r: Rotation.from_rotvec(r)
    put = lambda p, V: p[0] * turn(p[1:4]).apply(V) + p[4:7]
    aside = lambda p, V: turn(p[7:10]).apply(V - pivot) * p[10] + pivot + [0, p[12], p[11]]
    err = 1.5  # how far a painted place is trusted, in millimetres

    def off(p, V):
        V = put(p, V)
        q = aside(p, V)
        return np.r_[(V[:, 0] - fx) * w, (V[:, 1] - fy) * w, (q[:, 2] - zl) * w * near * 0.9, (q[:, 1] - yl) * w * near * 0.7] / err

    s = (np.percentile(fy[seen], 95) - np.percentile(fy[seen], 5)) / (np.percentile(Tm[seen, 1], 95) - np.percentile(Tm[seen, 1], 5))
    p = np.r_[s, 0, 0, 0, 0, np.median(fy) - s * np.median(Tm[:, 1]), 0, 0, 0, 0, 1, 0, 0]
    b, first = np.zeros(len(B)), np.r_[0, np.zeros(9), 1, 0, 0]
    hold = np.r_[np.zeros(7), np.full(3, 1 / 0.12), 1 / 0.02, 1 / 4, 1 / 4]
    for _ in range(25):
        V = Tm + np.tensordot(b, Bm, 1)
        p = least_squares(lambda q: np.r_[off(q, V), (q - first) * hold], p, x_scale=np.r_[0.01, [0.02] * 3, 1, 1, 1, [0.02] * 3, 0.01, 1, 1]).x
        d = p[0] * turn(p[1:4]).apply(Bm.reshape(-1, 3)).reshape(Bm.shape)
        e = p[10] * turn(p[7:10]).apply(d.reshape(-1, 3)).reshape(d.shape)
        J = np.concatenate([d[..., 0] * w, d[..., 1] * w, e[..., 2] * w * near * 0.9, e[..., 1] * w * near * 0.7], 1).T / err
        b = np.linalg.solve(J.T @ J + np.eye(len(b)), -J.T @ off(p, Tm))
    V = put(p, T + np.tensordot(b, B, 1))
    if "ears" in C["head"]:
        V = drawn_out(V, of("ears"), C["head"]["ears"])
    if "press" in C["head"]:  # ears under a cap, pressed to this many millimetres off the skull
        V = V.copy()
        for s in (1, -1):
            i = np.flatnonzero(of("ears") & (V[:, 0] * s > 0))
            x = V[i, 0] * s
            low = np.percentile(x, 15)
            V[i, 0] = s * np.where(x > low, low + (x - low) * min(C["head"]["press"] / (x.max() - low), 1), x)
    n = len(D["vertex_identity_basis"])
    q = aside(p, V[ids])
    face_ = seen & of("hockey_mask")[ids]
    say = lambda a: np.percentile(np.abs(a), [50, 95, 100]).round(1)
    print("head fitted: from the front off by", say(np.r_[(V[ids, 0] - fx)[face_], (V[ids, 1] - fy)[face_]]), "mm, from the side", say((q[:, 2] - zl)[face_ & (near > 0)]))
    print("side pictures are turned %.0f degrees to the front, shape %.2f from the middle head" % (np.degrees(p[8]), np.sqrt((b[:n] ** 2).mean())))
    # each close-up slid so that what is painted lies on the head
    R_ = turn(p[7:10]).as_matrix()
    M_ = np.diag([-1.0, 1, 1])
    out = {}
    for v in ("front", "left", "right"):
        c = K[v + "-head"]
        L = V if v != "right" else V[D["mirror_indices"]]  # the finder sees every side picture as her left
        if v != "front":
            out["turn-" + v] = R_ if v == "left" else M_ @ R_ @ M_
            z_, y_ = V[of("ears"), 2].min(), V[ids[face_], 1].max()
            out["shift"] = np.r_[p[10], pivot, 0, p[12], p[11], z_ - 35, z_ - 5, y_, y_ + 45]
            if "short" in C["head"]:  # short hair turns with the face, all the way round
                out["shift"][7:] = [-H, 1 - H, 2 * H, 2 * H + 1]
            elif "long" in C["head"]:  # and loose hair over a longer way, or its locks fold over behind the ear
                out["shift"][7] -= C["head"]["long"].get("over", 0)
            c.turned(out["turn-" + v], out["shift"])
        want = np.stack(c.uv(L[ids])[:2], 1)
        k = seen & (w > 0.3) & ((near > 0) if v != "front" else True)
        a, g = want[k], (found[v] - want)[k]
        _, i = np.unique(a.round(), axis=0, return_index=True)
        f_ = RBFInterpolator(a[i], g[i], kernel="thin_plate_spline", smoothing=40.0, neighbors=60)
        t = 12
        yy, xx = np.mgrid[0 : c.h : t, 0 : c.w : t]
        P = np.stack([xx.ravel(), yy.ravel()], 1).astype(float)
        far = np.sqrt(((P[:, None] - a[None]) ** 2).sum(-1).min(1)) * c.scale()
        lim = np.percentile(np.abs(g), 99)
        slide = f_(P).clip(-lim, lim) * (1 - st(far, 8, 30))[:, None]
        out["slide-" + v] = slide.reshape(*xx.shape, 2).astype(np.float32)
        print(v, "picture slid by", (np.percentile(np.linalg.norm(g, axis=1), [50, 95]) * c.scale()).round(1), "mm")
    f = D["triangles"]
    whole = of("skin")[f].all(1) & ~of("mouth_sock")[f].any(1)
    balls = of("eye_exteriors")[f].all(1)
    e = np.sort(np.concatenate([f[whole][:, [0, 1]], f[whole][:, [1, 2]], f[whole][:, [2, 0]]]), 1)
    e, k = np.unique(e, axis=0, return_counts=True)
    e = e[k == 1]
    m = V[e].mean(1)
    e = e[np.linalg.norm(m[:, None] - V[ids[face.LIPS]][None], axis=-1).min(1) < 14]  # where the lips meet
    seam = np.concatenate([V[e[:, 0]] * (1 - k) + V[e[:, 1]] * k for k in np.linspace(0, 1, 6)])
    print("lips meet along", len(e), "edges")
    lab = np.zeros(len(V), np.uint8)  # 1 the face, 2 an ear, 3 an eye
    lab[of("hockey_mask")], lab[of("ears")], lab[of("eyes")] = 1, 2, 3
    if C["head"].get("hood", {}).get("ears") is False:  # ears that lie under hair and a hood would come through the edge of its cloth: the skin is drawn flat over them
        t, ear = f[whole], lab == 2
        e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]])
        e = np.concatenate([e, e[:, ::-1]])
        e = e[ear[e[:, 0]]]
        many = np.maximum(np.bincount(e[:, 0], minlength=len(V)), 1)[:, None]
        for _ in range(900):
            V = np.where((ear & (many[:, 0] > 1))[:, None], np.stack([np.bincount(e[:, 0], V[e[:, 1], k], len(V)) for k in range(3)], 1) / many, V)
    np.savez(W + "head.npz", v=V, f=f[whole], eyes=f[balls], lab=lab, places=V[ids], seen=seen, lids=V[ids[sum(face.EYES, [])]], lips=V[ids[face.LIPS]],
             seam=seam, scalp=V[ids[seen & (w < 0.3) & (Tm[:, 1] > np.median(Tm[:, 1]) + 30)]], cheek=V[ids[face_]], **out)


main()
