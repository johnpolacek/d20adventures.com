# blender -b -P hands3b.py : the hand at game weight, opened along its sides, laid flat.
import bpy, bmesh, numpy as np
S = (__import__("os").environ["THALBERN_WORK"] + "/")
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.wm.ply_import(filepath=S + "hand.ply", forward_axis="NEGATIVE_Z", up_axis="Y"); ob = bpy.context.object; me = ob.data; me.transform(ob.matrix_world); ob.matrix_world.identity(); bpy.context.view_layer.objects.active = ob
P = np.empty(len(me.vertices) * 3); me.vertices.foreach_get("co", P); P = P.reshape(-1, 3); y = P[:, 2]
g = ob.vertex_groups.new(name="keep"); w = np.clip((y - 60) / 40, 0, 1) * .5 + .3; w[y < -15] = .05
for lv in range(10):
    ids = np.flatnonzero((w > lv / 10) & (w <= (lv + 1) / 10))
    if len(ids): g.add(ids.tolist(), (lv + .5) / 10, "REPLACE")
m = ob.modifiers.new("d", "DECIMATE"); m.ratio = 7600 / len(me.polygons); m.vertex_group = "keep"; m.invert_vertex_group = True; m.vertex_group_factor = 2.; bpy.ops.object.modifier_apply(modifier="d")
bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3]); side = {f.index: f.calc_center_median().y < 0 for f in bm.faces}
for _ in range(6): side = {f.index: (sum(side[h.index] for e in f.edges for h in e.link_faces if h is not f) + side[f.index] * .5) > (sum(len(e.link_faces) - 1 for e in f.edges) + .5) / 2 for f in bm.faces}
for e in bm.edges: e.seam = len(e.link_faces) == 2 and side[e.link_faces[0].index] != side[e.link_faces[1].index]
bm.to_mesh(me); bm.free()
if not me.uv_layers: me.uv_layers.new(name="UVMap")
bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT"); bpy.ops.uv.unwrap(method="MINIMUM_STRETCH", iterations=20, margin=.01); bpy.ops.uv.select_all(action="SELECT"); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(rotate=True, margin=.008, shape_method="CONCAVE"); bpy.ops.object.mode_set(mode="OBJECT"); me.shade_smooth()
n = len(me.polygons); L = np.empty(n * 3, int); me.loops.foreach_get("vertex_index", L); f = L.reshape(-1, 3); U = np.empty(n * 6); me.uv_layers.active.data.foreach_get("uv", U); U = U.reshape(-1, 3, 2); v = np.empty(len(me.vertices) * 3); me.vertices.foreach_get("co", v); v = v.reshape(-1, 3); N = np.empty(len(v) * 3); me.vertices.foreach_get("normal", N); N = N.reshape(-1, 3); turn = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)
np.savez(S + "hand-low.npz", v=turn(v), n=turn(N), f=f, uv=U, back=np.array([side[i] for i in range(n)])); d1, d2 = U[:, 1] - U[:, 0], U[:, 2] - U[:, 0]; a2 = .5 * (d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]); print("HAND", n, "triangles, texture filled %.2f, flipped %d" % (np.abs(a2).sum(), min((a2 < 0).sum(), (a2 > 0).sum())))
