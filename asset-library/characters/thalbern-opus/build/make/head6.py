# blender -b -P head6.py : the head at game weight, cut open where the hair hides it, laid flat for its texture.
import bpy, bmesh, sys, os, math, heapq
import numpy as np
from mathutils import Vector
from mathutils.kdtree import KDTree
S = (__import__("os").environ["THALBERN_WORK"] + "/")
TRI = int(os.environ.get("TRI", 56000))
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.wm.ply_import(filepath=S + "head-cut.ply", forward_axis="NEGATIVE_Z", up_axis="Y")
ob = bpy.context.object; me = ob.data
# Ply came in turned to Blender's axes; work in the plate's own: X his left, Y up, Z ahead.
me.transform(ob.matrix_world); ob.matrix_world.identity()
P = np.empty(len(me.vertices) * 3); me.vertices.foreach_get("co", P); P = P.reshape(-1, 3); P = np.stack([P[:, 0], P[:, 2], -P[:, 1]], 1)
print("box", P.min(0).round(), P.max(0).round())
g = ob.vertex_groups.new(name="keep")
# weight: fine on the lids, the mouth and the nose, coarse on the scalp
import json
eyes = json.load(open(S + "eyes.json")); w = np.full(len(P), .25)
st = lambda x, a, b: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))
face = st(P[:, 2], 30, 60) * st(-P[:, 1], -62, -45) * st(P[:, 1], -108, -95); w = np.maximum(w, .55 * face)
for k in "RL": w = np.maximum(w, 1 - st(np.linalg.norm(P - eyes[k]["world"], axis=1), 17, 26))
w = np.maximum(w, .9 * (1 - st(np.linalg.norm((P - [2, -72, 104]) * [.55, 1, .5], axis=1), 12, 22)))
ear = (np.abs(P[:, 0]) > 66) & (P[:, 1] < 32) & (P[:, 1] > -42) & (P[:, 2] < 18) & (P[:, 2] > -42); w = np.maximum(w, .6 * ear)
for lv in range(20):
    a, b = lv / 20, (lv + 1) / 20; ids = np.where((w > a) & (w <= b))[0]
    if len(ids): g.add(ids.tolist(), (a + b) / 2, "REPLACE")
m = ob.modifiers.new("d", "DECIMATE"); m.ratio = TRI / len(me.polygons); m.vertex_group = "keep"; m.invert_vertex_group = True; m.vertex_group_factor = 4.0
bpy.context.view_layer.objects.active = ob; bpy.ops.object.modifier_apply(modifier="d")
bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table()
Y = lambda v: v.co.z; pt = lambda x, y, z: Vector((x, -z, y))
cap = [f for f in bm.faces if all(abs(v.co.z + 121) < .02 for v in f.verts)]; bmesh.ops.delete(bm, geom=cap, context="FACES")
loose = [v for v in bm.verts if not v.link_faces]; bmesh.ops.delete(bm, geom=loose, context="VERTS")
bmesh.ops.dissolve_degenerate(bm, dist=.01, edges=bm.edges); bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
for _ in range(4):   # fins and pinches behind the ears
    bad = {f for e in bm.edges if len(e.link_faces) > 2 for f in e.link_faces}
    for v in bm.verts:
        if not v.link_faces or v.is_manifold or v.is_boundary: continue
        bad |= set(v.link_faces)
    if not bad: break
    bmesh.ops.delete(bm, geom=list(bad), context="FACES"); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
    hole = [e for e in bm.edges if e.is_boundary and e.verts[0].co.z > -120]
    r = bmesh.ops.holes_fill(bm, edges=hole, sides=0); bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3]); print("mended", len(bad), "with", len(r["faces"]))
bm.faces.ensure_lookup_table(); seen = set(); best = []
for f0 in bm.faces:   # only the head itself, no crumbs
    if f0 in seen: continue
    isl, stack = [], [f0]; seen.add(f0)
    while stack:
        f = stack.pop(); isl.append(f)
        for e in f.edges:
            for h in e.link_faces:
                if h not in seen: seen.add(h); stack.append(h)
    if len(isl) > len(best): best = isl
keep = set(best); bmesh.ops.delete(bm, geom=[f for f in bm.faces if f not in keep], context="FACES"); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
bm.verts.ensure_lookup_table(); bm.verts.index_update()
print("triangles", len(bm.faces), "open edges", sum(e.is_boundary for e in bm.edges))
kd = KDTree(len(bm.verts))
for v in bm.verts: kd.insert(v.co, v.index)
kd.balance()
def near(p): return kd.find(p)[1]
def path(a, b, cost=lambda e: 1.0):
    dist, prev, heap = {a: 0}, {}, [(0, a)]
    while heap:
        d, i = heapq.heappop(heap)
        if i == b: break
        if d > dist[i]: continue
        for e in bm.verts[i].link_edges:
            o = e.other_vert(bm.verts[i]).index; nd = d + e.calc_length() * cost(e)
            if nd < dist.get(o, 1e9): dist[o] = nd; prev[o] = (i, e); heapq.heappush(heap, (nd, o))
    i = b
    while i != a: i, e = prev[i]; e.seam = True
def chain(pts, closed=False):
    ids = [near(p) if isinstance(p, Vector) else p for p in pts]; ids = [k for n, k in enumerate(ids) if n == 0 or k != ids[n - 1]]
    for a, b in zip(ids, ids[1:] + (ids[:1] if closed else [])): path(a, b)
rim = [v for v in bm.verts if v.is_boundary]; back = min(rim, key=lambda v: abs(v.co.x) * 3 + (-v.co.y))
mid = [back.index] + [near(pt(0, y, z)) for y, z in ((-60, -62), (0, -80), (50, -76), (95, -40), (112, 0), (100, 38), (78, 62))]
chain(mid)
for s in (1, -1): chain([near(pt(0, 112, 0))] + [near(pt(s * x, y, z)) for x, y, z in ((40, 100, 0), (66, 68, 0), (72, 45, -4))])
EAR = {1: [(598, 690), (600, 640), (608, 600), (630, 565), (672, 548), (722, 568), (757, 625), (755, 700), (727, 765), (690, 815), (650, 860), (612, 872), (572, 862), (556, 830), (560, 790), (580, 755)],
       -1: [(418, 690), (416, 640), (408, 600), (386, 565), (335, 545), (285, 568), (246, 625), (248, 700), (275, 760), (312, 812), (352, 850), (395, 862), (436, 850), (446, 820), (444, 785), (430, 755)]}
sys.path.insert(0, S)
for s in (1, -1):
    u0, sg = (600., -1) if s > 0 else (415., 1); V = np.interp
    kn = ([0, 102, 622, 848, 950, 1186, 1536], [-16, 99, 687, 945, 1065, 1304, 1694]) if s > 0 else ([0, 96, 622, 842, 947, 1164, 1536], [-10, 99, 687, 945, 1065, 1304, 1712])
    ids = []
    for u, v in EAR[s]:
        z, y = (u - u0) * sg / 4.65, (687 - np.interp(v, *kn)) / 5.2
        c = [q for q in bm.verts if q.co.x * s > 40 and abs(q.co.z - y) < 2.2 and abs(-q.co.y - z) < 2.2]
        if c: ids.append(min(c, key=lambda q: abs(q.co.x)).index)
    chain(ids, True)
    top = min((bm.verts[i] for i in ids), key=lambda q: -q.co.z); chain([near(pt(s * 72, 45, -4)), top.index])
    low = min((bm.verts[i] for i in ids), key=lambda q: q.co.z); foot = min((v for v in bm.verts if v.is_boundary), key=lambda v: (v.co - pt(s * 62, -112, -18)).length)
    chain([low.index, near(pt(s * 60, -80, -16)), foot.index])
bm.normal_update(); bm.to_mesh(me); bm.free()
def shrink():
    """What lies under the hair and the cowl gets less of the texture; the ears a little more."""
    b = bmesh.new(); b.from_mesh(me); lay = b.loops.layers.uv.active; seen = set(); b.faces.ensure_lookup_table(); scale = np.ones(len(b.faces), np.float32); chart = np.zeros(len(b.faces), int); nc = 0; a3 = np.array([f.calc_area() for f in b.faces])
    for f0 in b.faces:
        if f0.index in seen: continue
        isl, stack = [], [f0]; seen.add(f0.index)
        while stack:
            f = stack.pop(); isl.append(f)
            for e in f.edges:
                if e.seam: continue
                for g_ in e.link_faces:
                    if g_.index not in seen: seen.add(g_.index); stack.append(g_)
        c = sum((f.calc_center_median() for f in isl), Vector()) / len(isl); k = 1.0
        if len(isl) > 500: k = .42 if -c.y < -20 else (1.0 if -c.y > 30 else .95)
        print("chart", len(isl), [round(q) for q in (c.x, c.z, -c.y)], k)
        for f in isl: scale[f.index] = k; chart[f.index] = nc
        nc += 1
    b.free()
    U = np.empty(len(me.loops) * 2, np.float32); me.uv_layers.active.data.foreach_get("uv", U)
    q = U.reshape(-1, 3, 2); d1, d2 = q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]; a2 = .5 * np.abs(d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]); n_ = np.bincount(chart)
    for c in range(nc):
        g_ = chart == c; k = np.sqrt(a3[g_].sum() / max(a2[g_].sum(), 1e-12)) * .003
        q[g_] = (q[g_] - q[g_].reshape(-1, 2).mean(0)) * (k if n_[c] > 50 else 0) * scale[g_][0] + (0 if n_[c] > 50 else c * 1e-4)
    me.uv_layers.active.data.foreach_set("uv", U); me.update()
if not me.uv_layers: me.uv_layers.new(name="UVMap")
bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.unwrap(method="MINIMUM_STRETCH", iterations=10, margin=0.004)
bpy.ops.object.mode_set(mode="OBJECT"); shrink(); bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT"); bpy.ops.uv.select_all(action="SELECT"); bpy.ops.uv.pack_islands(rotate=True, margin=0.004, shape_method="CONCAVE")
bpy.ops.object.mode_set(mode="OBJECT"); me.shade_smooth()
n = len(me.polygons); L = np.empty(n * 3, int); me.loops.foreach_get("vertex_index", L); U = np.empty(n * 6); me.uv_layers.active.data.foreach_get("uv", U); U = U.reshape(-1, 3, 2)
v = np.empty(len(me.vertices) * 3); me.vertices.foreach_get("co", v); v = v.reshape(-1, 3); N = np.empty(len(me.vertices) * 3); me.vertices.foreach_get("normal", N); N = N.reshape(-1, 3)
turn = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1); f = L.reshape(-1, 3); v, N = turn(v), turn(N)
a3 = .5 * np.linalg.norm(np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]), axis=1); d1, d2 = U[:, 1] - U[:, 0], U[:, 2] - U[:, 0]; a2 = .5 * (d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0])
den = 4096 * np.sqrt(np.abs(a2) / np.maximum(a3, 1e-6)); fc = (v[f].mean(1)[:, 2] > 50)
print("texture filled %.2f, flipped %d, face px/mm %s" % (np.abs(a2).sum(), (a2 < 0).sum(), np.percentile(den[fc], [1, 10, 50, 90]).round(1)))
np.savez(S + "head-low.npz", v=v, f=f, uv=U, n=N)
bpy.ops.wm.save_as_mainfile(filepath=S + "head-low.blend")
