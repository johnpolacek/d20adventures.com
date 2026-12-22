# Opens the lids round real eyeballs and the nostrils, in the front plate's own view.
import json
import numpy as np, trimesh, manifold3d as M3
from scipy.interpolate import splprep, splev
from scipy.spatial import cKDTree
from plates import *

R = 13.2
LID = {"R": [(316, 692), (321, 687), (330, 682), (342, 676), (355, 672), (370, 671), (385, 671), (400, 673), (410, 678), (420, 686), (430, 694), (438, 700), (444, 705), (436, 705.5), (425, 704.5), (410, 705), (395, 708), (380, 709), (365, 708.5), (350, 706), (335, 702), (325, 697.5)],
       "L": [(608, 703), (615, 697), (622, 691), (632, 682.5), (643, 675), (655, 671), (670, 669.5), (685, 669.5), (700, 671), (712, 675), (724, 681), (734, 687.5), (740, 692), (728, 698.5), (716, 703), (704, 706), (692, 707), (680, 707.5), (668, 707), (655, 704.5), (643, 702), (632, 702), (622, 705), (613, 706)]}
IRIS = {"R": (370, 686.5), "L": (684.5, 685)}
m = trimesh.load(S + "head-fine.ply", process=False)
print("closed", m.is_watertight)
cam = lambda p: np.stack([p[:, 0] * c + p[:, 2] * s, p[:, 1], p[:, 2] * c - p[:, 0] * s], -1)
world = lambda q: np.stack([q[:, 0] * c - q[:, 2] * s, q[:, 1], q[:, 0] * s + q[:, 2] * c], -1)
q = cam(np.array(m.vertices))
nc = cam(np.array(m.vertex_normals))
front = (q[:, 2] > 30) & (nc[:, 2] > 0)
tree, fz = cKDTree(q[front][:, :2]), q[front][:, 2]


def depth(xy, k=6):
    return np.median(fz[tree.query(xy, k=k)[1]], axis=1)


def uv(p):
    p = np.asarray(p, float)
    return np.stack([(p[:, 0] - UF) / SF, (VF - p[:, 1]) / SF], -1)


eyes, tools = {}, []
smooth = lambda x: np.clip(x, 0, 1) ** 2 * (3 - 2 * np.clip(x, 0, 1))
for k in "RL":
    L, ic = uv(LID[k]), uv([IRIS[k]])[0]
    tck, _ = splprep(np.vstack([L, L[:1]]).T, s=.03 * len(L), per=1)
    C = np.array(splev(np.linspace(0, 1, 160, endpoint=False), tck)).T
    inner = L[np.argmin(np.abs(L[:, 0]))]          # the corner by the nose
    zc = depth(C)

    def ball(xy, cz):
        r = np.linalg.norm(xy - ic, axis=1)
        a = .86 * R                                  # past this it runs on straight
        return cz + np.where(r < a, np.sqrt(np.maximum(R * R - r * r, 0)), np.sqrt(R * R - a * a) - (r - a) * a / np.sqrt(R * R - a * a) * .6)
    far = np.linalg.norm(C - inner, axis=1) > 6
    cz = float(np.median((zc - ball(C, 0))[far]) - 1.3)
    d_in = np.linalg.norm(C - inner, axis=1)
    lift_in = 1.0 + 3.0 * (1 - smooth(d_in / 7))     # the flesh of the corner stands proud of the ball
    want = ball(C, cz) + 1.3 + (lift_in - 1.0)
    dz = np.clip(want - zc, -4.5, 4.5)
    W = np.hanning(33); dz = np.convolve(np.concatenate([dz[-16:], dz, dz[:16]]), W / W.sum(), "valid")
    print(k, "iris at", ic.round(1), "eyeball centre depth %.1f" % cz, "lids moved", np.percentile(dz, [0, 25, 50, 75, 100]).round(2), "mm")
    eyes[k] = dict(cam=[*map(float, ic), cz], R=R, world=world(np.array([[*ic, cz]]))[0].tolist())
    dist, at = cKDTree(C).query(q[:, :2])
    near = (q[:, 2] > cz - 2) & (dist < 13)
    q[:, 2] += np.where(near, dz[at] * np.exp(-(dist / 5) ** 2), 0)
    # no skin nearer the ball than a lid is thick
    rr = np.linalg.norm(q[:, :2] - ic, axis=1); out = near & (nc[:, 2] > -.2) & (rr < R + 1)
    g = q[:, 2] - (ball(q[:, :2], cz) + 1.2)
    q[:, 2] += np.where(out, .5 * (np.sqrt(g * g + .09) - g), 0) * smooth((12 - dist) / 4) * smooth((R + 1 - rr) / 4)
    # What is cut away: all that stands before the floor of the opening.
    lo, hi = C.min(0) - 1, C.max(0) + 1
    nx, ny = np.ceil((hi - lo) / .3).astype(int) + 1
    gx, gy = np.meshgrid(np.linspace(lo[0], hi[0], nx), np.linspace(lo[1], hi[1], ny), indexing="ij")
    G = np.stack([gx.ravel(), gy.ravel()], 1)
    di = np.linalg.norm((G - inner) * [1, 1.3], axis=1)
    floor = ball(G, cz) - .35 + 2.9 * (1 - smooth(di / 6.5))
    top = np.full(len(G), cz + 45.)
    V = np.concatenate([np.c_[G, floor], np.c_[G, top]])
    I = np.arange(nx * ny).reshape(nx, ny); n0 = nx * ny
    quad = lambda a, b, c_, d: np.concatenate([np.stack([a, b, c_], -1).reshape(-1, 3), np.stack([a, c_, d], -1).reshape(-1, 3)])
    F = [quad(I[:-1, :-1], I[:-1, 1:], I[1:, 1:], I[1:, :-1]), n0 + quad(I[:-1, :-1], I[1:, :-1], I[1:, 1:], I[:-1, 1:])]
    for e in (I[:, 0], I[-1, :], I[::-1, -1], I[0, ::-1]):
        F.append(quad(e[:-1], e[1:], n0 + e[1:], n0 + e[:-1]))
    block = M3.Manifold(M3.Mesh(vert_properties=V.astype(np.float32), tri_verts=np.concatenate(F).astype(np.uint32)))
    area = .5 * np.sum(C[:, 0] * np.roll(C[:, 1], -1) - C[:, 1] * np.roll(C[:, 0], -1))
    pr = M3.Manifold.extrude(M3.CrossSection([C if area > 0 else C[::-1]]), 60).translate([0, 0, cz - 5])
    tools.append(pr ^ block)
    print("  opening:", block.status(), "volume %.0f" % tools[-1].volume())
    np.save(S + f"lid-{k}.npy", np.c_[C, ball(C, cz) + 1.3])
for p, sx in (((477, 922), -1), ((592, 922), 1)):
    x, y = uv([p])[0]
    z = depth(np.array([[x, y]]))[0]
    tools.append(M3.Manifold.sphere(1, 64).scale([3.1, 2.8, 8.0]).rotate([52, sx * 8, 0]).translate([x - sx * .8, y + 4.0, z - 3.4]))
H = M3.Manifold(M3.Mesh(vert_properties=q.astype(np.float32), tri_verts=np.asarray(m.faces, np.uint32)))
print("solid:", H.status(), H.num_tri())
for t in tools:
    H = H - t
H = max(H.decompose(), key=lambda b: b.num_tri()).trim_by_plane([0, 1, 0], -121.0)
o = H.to_mesh()
Q = np.array(o.vert_properties[:, :3], float); T = np.array(o.tri_verts)
import scipy.sparse as sp
e = np.unique(np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1), axis=0)
A = sp.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (len(Q), len(Q))).tocsr(); A = A + A.T
A = sp.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
near = np.zeros(len(Q))
for k in "RL":
    C = np.load(S + f"lid-{k}.npy"); d = cKDTree(C[:, :2]).query(Q[:, :2])[0]
    near = np.maximum(near, np.where(Q[:, 2] > eyes[k]["cam"][2], smooth((7 - d) / 5), 0))
for _ in range(5):
    for a in (.5, -.5):
        Q = Q + a * near[:, None] * (A @ Q - Q)
o_vp = Q
r = trimesh.Trimesh(world(o_vp), T, process=False)
print(len(r.vertices), "points, closed", r.is_watertight)
r.export(S + "head-cut.ply")
json.dump(eyes, open(S + "eyes.json", "w"), indent=1)
