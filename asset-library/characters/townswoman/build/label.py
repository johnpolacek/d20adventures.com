# Which part of the person each point of the solid belongs to, and how much care its shape needs.
from shape import *
import pickle, trimesh
def parts(): return {n: (lambda o: (o.__dict__.update(d), o)[1])(object.__new__(Loft)) for n, d in pickle.load(open(W + "parts.pkl", "rb")).items()}
ORDER = ["body", "head", "armL", "armR", "legL", "legR", "footL", "footR"]
def near(V, soft=10.):
    """How much each part has of each point: (points, parts), summing to one."""
    P = parts(); D = np.stack([P[n].solid(V) for n in ORDER], 1); bun = C["head"].get("bun")
    if bun: c = np.array([bun["x"], Yr(np.interp(bun["at"][1], C["views"]["left"]["rows"], F)), (C["views"]["left"]["cx"] - bun["at"][0]) * MM]); D[:, 1] = np.minimum(D[:, 1], np.linalg.norm(V - c, axis=1) - max(bun["r"]))
    D -= D.min(1, keepdims=True); A = np.exp(-(D / soft) ** 2); return A / A.sum(1, keepdims=True)
if __name__ == "__main__":
    m = trimesh.load(W + "solid.ply", process=False); V = np.array(m.vertices); a = near(V); y = V[:, 1]; hd = a[:, 1] * (y > Yr(250)); front = st(V[:, 2], -20, 40); z = (np.abs(V[:, 0]) < 62) & (y > Yr(236)) & (y < Yr(118)); care = np.clip(.12 + .25 * hd + .5 * front * z + .1 * front * z * (np.abs(V[:, 0]) < 16), 0, .93); p = a.argmax(1); p = np.select([p >= 6], [p - 2], p); p[(p == 1) & (y < Yr(C["body"]["top"] - 4))] = 0; np.savez(W + "label.npz", part=p, care=care); print("parts", np.bincount(p))
