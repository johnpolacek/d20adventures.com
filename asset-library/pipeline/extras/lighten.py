# blender -b -P lighten.py : the solid at three game weights, each opened along its sides and laid flat.
# Reads <work>/solid.ply and <work>/label.npy (part of each vertex); writes <work>/low0.npz, low1.npz, low2.npz.
import bpy, bmesh, json, os, time, numpy as np
from mathutils.kdtree import KDTree

W = os.environ["PERSON_WORK"] + "/"
KEEP = [int(q) for q in os.environ.get("KEEP", "46000,17500,5200").split(",")]
ONCE = json.load(open(os.environ["PERSON"]))["body"].get("once", False)  # laid flat once and kept, as the first eleven people were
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
SHEET = lab["sheet"] if "sheet" in lab else None  # a hood: the head, the cloth outside and the lining, each laid out by itself
print("read", len(me.polygons), "%.0f s" % (time.time() - t0), flush=True)
step = max(1, len(V0) // 150000)
kd = KDTree(len(V0[::step]))
[kd.insert(p, i * step) for i, p in enumerate(V0[::step])]
kd.balance()
g = base.vertex_groups.new(name="care")
for q in np.unique((care * 10).round()):
    g.add(np.flatnonzero((care * 10).round() == q).tolist(), float(q) / 10, "REPLACE")


def twice(uv, mid, S=2048):  # pairs of triangles that hold the same bit of the picture and lie well apart on the person
    own, out = np.full((S, S), -1, np.int32), {}
    for k, t in enumerate(uv * S):
        lo, hi = np.clip(np.floor(t.min(0)).astype(int), 0, S - 1), np.clip(np.ceil(t.max(0)).astype(int) + 1, 1, S)
        x, y = np.meshgrid(np.arange(lo[0], hi[0]) + 0.5, np.arange(lo[1], hi[1]) + 0.5)
        a, b, c = t
        d = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        if abs(d) < 1e-9:
            continue
        w1 = ((b[0] - x) * (c[1] - y) - (b[1] - y) * (c[0] - x)) / d
        w2 = ((c[0] - x) * (a[1] - y) - (c[1] - y) * (a[0] - x)) / d
        m = (w1 > 1e-6) & (w2 > 1e-6) & (1 - w1 - w2 > 1e-6)
        box = own[lo[1] : hi[1], lo[0] : hi[0]]
        for o in box[m & (box >= 0)]:
            if np.linalg.norm(mid[o] - mid[k]) > 12:
                out[(int(o), k)] = out.get((int(o), k), 0) + 1
        box[m] = k
    return out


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
    if SHEET is not None:
        vs = [int(SHEET[kd.find(v.co)[1]]) for v in bm.verts]
        sheet = np.array([np.bincount([vs[v.index] for v in f.verts]).argmax() for f in bm.faces])
        mid = np.array([f.calc_center_median() for f in bm.faces])
        key = np.where((part == 1) & (sheet == 0), 60 + side, np.where((part == 1) & (sheet == 2), 50 + (mid[:, 0] > 0), key))
    for _ in range(6):
        q = np.concatenate([key[nb], key[:, None]], 1)
        same = (q[:, :, None] == q[:, None]).sum(1)
        key = np.where(same[:, 3] >= 2, key, q[np.arange(len(q)), same.argmax(1)])
    mids = np.array([f.calc_center_median() for f in bm.faces])
    cut = key.copy()
    best, again = None, 0  # how often it was cut for want of room
    for go in range(7):
        for e in bm.edges:
            e.seam = bool(len(e.link_faces) == 2 and cut[e.link_faces[0].index] != cut[e.link_faces[1].index])
        bm.to_mesh(me)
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
        d1, d2 = uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]
        t = co(me)[np.array([p.vertices[:] for p in me.polygons])]
        area = np.linalg.norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), axis=1) / 2
        room = np.sqrt(np.abs(d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]) / 2 / np.maximum(area, 1e-9))
        thin = (part == 0) & (room < 0.4 * np.median(room[part == 0]))  # a breast squeezed small as a gown was laid flat would be painted in a blur
        if not ONCE and again < 3 and area[thin].sum() > 0.005 * area[part == 0].sum():
            print(f"level {lod}: {area[thin].sum() / area[part == 0].sum():.3f} of the body had too little of the picture, cut and laid out again", flush=True)
            apart = np.flatnonzero(thin)
            for _ in range(3):
                apart = np.unique(np.concatenate([apart, nb[apart].ravel()]))
            cut[apart[part[apart] == 0]] = 90 + again
            again += 1
            continue
        face = part == 1
        ahead = (key % 3 == 0) & (key < 30) if SHEET is None else key == 60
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
        both = twice(U, mids)
        d1, d2 = U[:, 1] - U[:, 0], U[:, 2] - U[:, 0]
        bad = sum(both.values()) + 100 * int((np.abs(d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]) < 2e-10).sum())  # a triangle with no room in the picture is as bad
        if best is None or bad < best[0]:
            best = (bad, U.copy())
        if ONCE or sum(both.values()) < 300 or go - again == 3:
            U = best[1]
            break
        print(f"level {lod}: {sum(both.values())} dots of the picture held twice, cut and laid out again", flush=True)
        near, colour = {}, {}  # one of every pair goes to an island of its own, with the triangles round it
        for o, k in both:
            near.setdefault(o, []).append(k)
            near.setdefault(k, []).append(o)
        for start in near:
            if start in colour:
                continue
            colour[start], todo = 0, [start]
            while todo:
                k = todo.pop()
                for o in near[k]:
                    if o not in colour:
                        colour[o] = 1 - colour[k]
                        todo.append(o)
        apart = np.array([k for k in colour if colour[k]])
        stay = [k for k in colour if not colour[k]]
        for _ in range(2):
            apart = np.unique(np.concatenate([apart, nb[apart].ravel()]))
            apart = apart[~np.isin(apart, stay)]
        cut[apart] = 100 + go - again
    bm.free()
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
