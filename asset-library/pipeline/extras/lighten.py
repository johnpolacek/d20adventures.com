# blender -b -P lighten.py : the solid at three game weights, each opened along its sides and laid flat.
# Reads <work>/solid.ply and <work>/label.npy (part of each vertex); writes <work>/low0.npz, low1.npz, low2.npz.
import bpy, bmesh, os, time, numpy as np
from mathutils.kdtree import KDTree

W = os.environ["PERSON_WORK"] + "/"
KEEP = [int(q) for q in os.environ.get("KEEP", "46000,17500,5200").split(",")]
t0 = time.time()
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.wm.ply_import(filepath=W + "solid.ply", forward_axis="Y", up_axis="Z")
base = bpy.context.object
me = base.data
me.transform(base.matrix_world)
base.matrix_world.identity()
lab = np.load(W + "label.npz")
L, care = lab["part"], lab["care"]
assert len(L) == len(me.vertices), (len(L), len(me.vertices))
co = lambda m: (lambda a: (m.vertices.foreach_get("co", a), a.reshape(-1, 3))[1])(np.empty(len(m.vertices) * 3))
V0 = co(me)
BEHIND = lab["behind"] if "behind" in lab else None  # [heights, how far ahead hair still counts as hanging behind the ears]
print("read", len(me.polygons), "%.0f s" % (time.time() - t0), flush=True)
step = max(1, len(V0) // 150000)
kd = KDTree(len(V0[::step]))
[kd.insert(p, i * step) for i, p in enumerate(V0[::step])]
kd.balance()
g = base.vertex_groups.new(name="care")
for q in np.unique((care * 10).round()):
    g.add(np.flatnonzero((care * 10).round() == q).tolist(), float(q) / 10, "REPLACE")
for lod, keep in enumerate(KEEP):
    bpy.ops.object.select_all(action="DESELECT")
    ob = base.copy()
    ob.data = base.data.copy()
    bpy.context.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    me = ob.data
    m = ob.modifiers.new("d", "DECIMATE")
    m.ratio = keep / len(me.polygons)
    m.vertex_group = "care"
    m.invert_vertex_group = True
    m.vertex_group_factor = [1.6, 1.2, 0.8][lod]
    bpy.ops.object.modifier_apply(modifier="d")
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
    bm.faces.ensure_lookup_table()
    bm.normal_update()
    vl = [int(L[kd.find(v.co)[1]]) for v in bm.verts]
    part = np.array([np.bincount([vl[v.index] for v in f.verts]).argmax() for f in bm.faces])
    nn = np.array([f.normal for f in bm.faces])
    nb = [[h.index for e in f.edges for h in e.link_faces if h is not f] for f in bm.faces]
    nb = np.array([(q + [i] * 3)[:3] for i, q in enumerate(nb)])
    s = nn.copy()
    for _ in range([14, 8, 4][lod]):
        s = s * 0.5 + s[nb].mean(1) * 0.5
    s /= np.linalg.norm(s, axis=1, keepdims=True) + 1e-9
    side = np.where(s[:, 2] > np.where(part == 1, -0.18, 0), 0, 1)
    side = np.where((s[:, 1] < -0.80), 2, side)
    key = part * 3 + side  # the face's island runs back past the ears
    if BEHIND is not None:  # and hair hanging behind them is laid out by itself, or it would get what room the face leaves
        mid = np.array([f.calc_center_median() for f in bm.faces])
        far = (part == 1) & (mid[:, 2] < np.interp(mid[:, 1], *BEHIND))
        key = np.where(far, 30 + np.where(np.abs(s[:, 0]) > np.abs(s[:, 2]), np.where(s[:, 0] > 0, 0, 1), np.where(s[:, 2] > 0, 2, 3)), key)
    for _ in range(6):
        q = np.concatenate([key[nb], key[:, None]], 1)
        same = (q[:, :, None] == q[:, None]).sum(1)
        key = np.where(same[:, 3] >= 2, key, q[np.arange(len(q)), same.argmax(1)])
    for e in bm.edges:
        e.seam = bool(len(e.link_faces) == 2 and key[e.link_faces[0].index] != key[e.link_faces[1].index])
    bm.to_mesh(me)
    bm.free()
    if not me.uv_layers:
        me.uv_layers.new(name="UVMap")
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.unwrap(method="ANGLE_BASED", margin=0.002)
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode="OBJECT")
    me.shade_smooth()
    n = len(me.polygons)
    uv = np.empty(n * 6)
    me.uv_layers.active.data.foreach_get("uv", uv)
    uv = uv.reshape(-1, 3, 2)
    face = part == 1
    ahead = (key % 3 == 0) & (key < 30)
    uv[face & ahead] *= 2.6 if BEHIND is None else 3.0
    uv[face & ~ahead] *= 1.7
    me.uv_layers.active.data.foreach_set("uv", uv.ravel())
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.pack_islands(rotate=True, margin=[0.004, 0.008, 0.012][lod], shape_method="CONCAVE")
    bpy.ops.object.mode_set(mode="OBJECT")
    me.uv_layers.active.data.foreach_get("uv", U := np.empty(n * 6))
    U = U.reshape(-1, 3, 2)
    f = np.empty(n * 3, int)
    me.loops.foreach_get("vertex_index", f)
    f = f.reshape(-1, 3)
    v = co(me)
    N = np.empty(len(v) * 3)
    me.vertices.foreach_get("normal", N)
    d1, d2 = U[:, 1] - U[:, 0], U[:, 2] - U[:, 0]
    a = 0.5 * (d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0])
    np.savez(W + f"low{lod}.npz", v=v, n=N.reshape(-1, 3), f=f, uv=U, part=part)
    print(
        f"level {lod}: {n} triangles, {len(np.unique(key))} islands or more, texture filled {np.abs(a).sum():.2f}, turned over {min((a < 0).sum(), (a > 0).sum())}, {time.time() - t0:.0f} s",
        flush=True,
    )
    bpy.data.objects.remove(ob)
