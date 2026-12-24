# Which part of the person each point of the solid belongs to, and how much care its shape needs.
from shape import *
import pickle, trimesh


def parts():
    return {n: (lambda o: (o.__dict__.update(d), o)[1])(object.__new__(Loft)) for n, d in pickle.load(open(W + "parts.pkl", "rb")).items()}


HIGH = REAL and C["head"].get("high")  # a collar that stands higher behind than the chin does ahead: the chin is the head's all the same
ORDER = ["body", "head", "armL", "armR", "legL", "legR", "footL", "footR"] + [q["name"] for q in C.get("lumps", [])]


def near(V, soft=10.0):
    """How much each part has of each point: (points, parts), summing to one."""
    P = parts()
    D = np.stack([P[n].solid(V) for n in ORDER], 1)
    bun = C["head"].get("bun")
    if bun:
        c = np.array([bun["x"], Yr(np.interp(bun["at"][1], C["views"]["left"]["rows"], F)), (C["views"]["left"]["cx"] - bun["at"][0]) * MM])
        D[:, 1] = np.minimum(D[:, 1], np.linalg.norm(V - c, axis=1) - max(bun["r"]))
    if HIGH:  # a chin stands nearer a knot at the throat than the tube the neck is
        from scipy.spatial import cKDTree

        q = np.load(W + "head.npz")
        k = q["v"][np.unique(q["f"])]
        D[:, 1] = np.minimum(D[:, 1], cKDTree(k[k[:, 1] > Yr(C["head"]["chin"] + 8)]).query(V, distance_upper_bound=40, workers=4)[0])
    D -= D.min(1, keepdims=True)
    A = np.exp(-((D / soft) ** 2))
    return A / A.sum(1, keepdims=True)


if __name__ == "__main__":
    m = trimesh.load(W + "solid.ply", process=False)
    V = np.array(m.vertices)
    a = near(V)
    y = V[:, 1]
    chin, brow = C["head"]["chin"], C["head"]["brow"]
    hd = a[:, 1] * (y > Yr(chin + 18))
    front = st(V[:, 2], -20, 40)
    z = (np.abs(V[:, 0]) < 62) & (y > Yr(chin + 4)) & (y < Yr(brow - 6))
    care = np.clip(0.12 + 0.25 * hd + 0.5 * front * z + 0.1 * front * z * (np.abs(V[:, 0]) < 16), 0, 0.93)
    more = {}
    if REAL:  # lids, lips and ears keep their edges
        from scipy.spatial import cKDTree

        q = np.load(W + "head.npz")
        far = lambda k: cKDTree(k).query(V, workers=4)[0]
        skin = far(q["v"][np.unique(q["f"])]) < 2.5
        care = np.where(skin & (y > Yr(chin + 8)), np.maximum(care, 0.4), care)
        care = np.maximum(care, 0.93 * (1 - st(far(q["lids"]), 7, 17)))
        care = np.maximum(care, 0.88 * (1 - st(far(np.r_[q["lips"], q["seam"]]), 4, 13)))
        ear = q["v"][q["lab"] == 2]
        care = np.maximum(care, 0.7 * (1 - st(far(ear), 1.5, 5)))
        if "hood" in C["head"]:  # which sheet of it each place is: 0 the head itself, 1 the cloth outside, 2 the lining
            _, out, behind = hooded(V, parts()["head"])
            more["sheet"] = np.where(skin | (far(q["v"][q["f"]].mean(1)) < 2.5), 0, np.where(out > -C["head"]["hood"].get("wall", 7) * 0.6, 1, 2)).astype(np.int8)
            more["sheet"][lining(V, np.array(m.vertex_normals), out, behind)] = 2
            more["sheet"][(out > -3) & (behind > 1)] = 1  # cloth that lies on a temple is cloth
        more["behind"] = np.array([[0, ear[:, 1].max(), ear[:, 1].max() + 30], [ear[:, 2].min() + 2] * 2 + [-300]])
    p = a.argmax(1)
    home = np.array([0, 1, 2, 3, 4, 5, 4, 5] + [int(q.get("with", "head") == "head") for q in C.get("lumps", [])])
    p = home[p]  # a foot goes with its leg, a lump with the head or the body
    low = y < Yr(C["body"]["top"] + (30 if NEW else -4))
    if HIGH:
        low &= ~(skin & (y > Yr(chin + 8)))
    p[(p == 1) & (a.argmax(1) < 8) & low] = 0
    np.savez(W + "label.npz", part=p, care=care, **more)
    print("parts", np.bincount(p))
