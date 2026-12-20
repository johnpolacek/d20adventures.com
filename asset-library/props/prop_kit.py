# Shared headless Blender hero-prop kit:
#   - Loads parts.json (numbers before geometry)
#   - Appends D20_Wear_Wood / D20_Wear_Iron / D20_Wear_Stone from wear-library.blend
#   - Measures assembly gaps (0 mm BVH surface-to-surface check), bounds, origin, tri budget
#   - Bakes 1K PBR maps (Base Color, ORM [AO/Roughness/Metallic], Tangent Normal)
#   - Exports single-draw-call lod0.glb (1K) and lod1.glb (512)
#   - Renders Front / Side / 3-Quarter preview sheet of the final baked mesh

from collections import Counter, defaultdict
import json
import math
import os
import struct
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

PROPS_DIR = os.path.dirname(os.path.abspath(__file__))
WEAR_BLEND = os.path.join(PROPS_DIR, "wear-library.blend")


def load_spec(prop_dir):
    with open(os.path.join(prop_dir, "parts.json"), "r", encoding="utf-8") as f:
        return json.load(f)


def ensure_wear_groups():
    """Append D20_Wear_* node groups from wear-library.blend (building missing ones inline if needed)."""
    builders = {
        "D20_Wear_Wood": "build_wood_group",
        "D20_Wear_Iron": "build_iron_group",
        "D20_Wear_Stone": "build_stone_group",
        "D20_Wear_Steel": "build_steel_group",
        "D20_Wear_Leather": "build_leather_group",
    }
    missing = [n for n in builders if n not in bpy.data.node_groups]
    if not missing:
        return
    if os.path.exists(WEAR_BLEND):
        with bpy.data.libraries.load(WEAR_BLEND, link=False) as (data_from, data_to):
            data_to.node_groups = [n for n in missing if n in data_from.node_groups]
        missing = [n for n in builders if n not in bpy.data.node_groups]
    if missing:
        if PROPS_DIR not in sys.path:
            sys.path.insert(0, PROPS_DIR)
        import wear_library

        for name in missing:
            getattr(wear_library, builders[name])()


def build_materials(spec):
    """Create Blender materials driven by D20_Wear_* node groups from spec['materials']."""
    ensure_wear_groups()
    mats = {}
    for name, cfg in spec.get("materials", {}).items():
        group_name = cfg["group"]
        if group_name not in bpy.data.node_groups:
            raise RuntimeError(f"Missing wear node group: {group_name}")

        mat = bpy.data.materials.new(name)
        nt = mat.node_tree
        nt.nodes.clear()

        grp = nt.nodes.new("ShaderNodeGroup")
        grp.name = "WearGroup"
        grp.node_tree = bpy.data.node_groups[group_name]
        grp.location = (-300, 0)

        for key, val in cfg.get("inputs", {}).items():
            if key in grp.inputs:
                if isinstance(val, list) and len(val) == 3:
                    grp.inputs[key].default_value = (val[0], val[1], val[2], 1.0)
                elif isinstance(val, list) and len(val) == 4:
                    grp.inputs[key].default_value = tuple(val)
                else:
                    grp.inputs[key].default_value = val

        bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
        bsdf.name = "Principled BSDF"
        bsdf.location = (80, 0)

        out = nt.nodes.new("ShaderNodeOutputMaterial")
        out.name = "Material Output"
        out.location = (380, 0)

        nt.links.new(grp.outputs["Base Color"], bsdf.inputs["Base Color"])
        nt.links.new(grp.outputs["Metallic"], bsdf.inputs["Metallic"])
        nt.links.new(grp.outputs["Roughness"], bsdf.inputs["Roughness"])
        nt.links.new(grp.outputs["Normal"], bsdf.inputs["Normal"])
        nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

        mats[name] = mat
    return mats


def finalize_bmesh(name, bm, mat, bevel_width=0.0, bevel_segments=2, auto_smooth_deg=38.0):
    """Create a clean, beveled, outward-normal mesh object from a bmesh."""
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bevel_width > 0.0:
        sharp_edges = [
            e
            for e in bm.edges
            if len(e.link_faces) == 2 and e.calc_face_angle(0.0) > math.radians(25.0)
        ]
        if sharp_edges:
            bmesh.ops.bevel(
                bm,
                geom=sharp_edges,
                offset=bevel_width,
                offset_type="OFFSET",
                segments=bevel_segments,
                profile=0.5,
                affect="EDGES",
                clamp_overlap=True,
            )
            bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    # Smooth bevel transitions while keeping crisp faces via sharp edge flags
    for poly in mesh.polygons:
        poly.use_smooth = True

    bm_check = bmesh.new()
    bm_check.from_mesh(mesh)
    cutoff = math.radians(auto_smooth_deg)
    for e in bm_check.edges:
        if len(e.link_faces) == 2:
            e.smooth = e.calc_face_angle(0.0) <= cutoff
    bm_check.to_mesh(mesh)
    bm_check.free()
    mesh.update()

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    if mat is not None:
        obj.data.materials.append(mat)
    # Apply Weighted Normal so flat faces stay optically flat while bevels catch crisp light
    wn = obj.modifiers.new("WeightedNormal", "WEIGHTED_NORMAL")
    wn.keep_sharp = True
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=wn.name)
    return obj


def _world_samples(obj, max_samples=4000):
    """Sample vertices, edge midpoints, and face centers in world space."""
    me = obj.data
    mw = obj.matrix_world
    pts = [mw @ v.co for v in me.vertices]
    for p in me.polygons:
        pts.append(mw @ p.center)
    for e in me.edges:
        v0 = me.vertices[e.vertices[0]].co
        v1 = me.vertices[e.vertices[1]].co
        pts.append(mw @ ((v0 + v1) * 0.5))
    if len(pts) > max_samples:
        step = max(1, len(pts) // max_samples)
        pts = pts[::step]
    return pts


def _surface_gap_mm(obj_a, bvh_a, obj_b, bvh_b):
    """Exact minimum surface-to-surface gap in mm (0.0 if touching or intersecting)."""
    if bvh_a.overlap(bvh_b):
        return 0.0
    best = float("inf")
    for pt in _world_samples(obj_a):
        loc, _norm, _idx, dist = bvh_b.find_nearest(pt)
        if loc is not None and dist < best:
            best = dist
    for pt in _world_samples(obj_b):
        loc, _norm, _idx, dist = bvh_a.find_nearest(pt)
        if loc is not None and dist < best:
            best = dist
    return round(best * 1000.0, 3)


def _world_bbox(objs):
    lo = Vector((1e9, 1e9, 1e9))
    hi = Vector((-1e9, -1e9, -1e9))
    for obj in objs:
        mw = obj.matrix_world
        for v in obj.data.vertices:
            p = mw @ v.co
            lo.x = min(lo.x, p.x)
            lo.y = min(lo.y, p.y)
            lo.z = min(lo.z, p.z)
            hi.x = max(hi.x, p.x)
            hi.y = max(hi.y, p.y)
            hi.z = max(hi.z, p.z)
    return lo, hi


def _tri_count(obj):
    tris = 0
    for p in obj.data.polygons:
        tris += max(0, len(p.vertices) - 2)
    return tris


def _mesh_islands(bm):
    """Connected component id per vertex in a bmesh (adapted from EL4CTEO/blender-skills qa_check.py, MIT)."""
    parent = list(range(len(bm.verts)))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    for e in bm.edges:
        a, b = find(e.verts[0].index), find(e.verts[1].index)
        if a != b:
            parent[a] = b
    roots = [find(i) for i in range(len(bm.verts))]
    remap = {r: n for n, r in enumerate(dict.fromkeys(roots))}
    return [remap[r] for r in roots]


def _point_in_tri(p, a, b, c, n):
    for u, v in ((a, b), (b, c), (c, a)):
        if (v - u).cross(p - u).dot(n) < -1e-9:
            return False
    return True


def _check_mesh_qa(parts_by_id, depsgraph, zfight_eps=0.001, max_tris=60000):
    """Check inside-out closed islands, inconsistent winding, degenerate faces, and coplanar z-fighting.

    Adapted from EL4CTEO/blender-skills qa_check.py (MIT). Runs in bounded memory and frees bmeshes immediately.
    """
    verts, tris, tri_meta = [], [], []
    part_names = list(parts_by_id.keys())
    inside_out = {}
    inconsistent_edges = {}
    nonmanifold_edges = {}
    degenerate_faces = {}

    for oi, pid in enumerate(part_names):
        obj = parts_by_id[pid]
        bm = bmesh.new()
        bm.from_object(obj, depsgraph)
        bm.transform(obj.matrix_world)
        if obj.matrix_world.determinant() < 0:
            bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
        bm.verts.ensure_lookup_table()
        bm.faces.ensure_lookup_table()

        degen = sum(1 for f in bm.faces if f.calc_area() < 1e-10)
        if degen:
            degenerate_faces[pid] = degen

        inc = 0
        nm = 0
        for e in bm.edges:
            nf = len(e.link_faces)
            if nf == 2:
                l0, l1 = e.link_loops[0], e.link_loops[1]
                if (l0.vert.index, l0.link_loop_next.vert.index) == (l1.vert.index, l1.link_loop_next.vert.index):
                    inc += 1
            elif nf > 2:
                nm += 1
        if inc:
            inconsistent_edges[pid] = inc
        if nm:
            nonmanifold_edges[pid] = nm

        isl = _mesh_islands(bm)
        n_isl = max(isl) + 1 if isl else 0
        closed = defaultdict(lambda: True)
        for e in bm.edges:
            if len(e.link_faces) != 2:
                closed[isl[e.verts[0].index]] = False

        base_v = len(verts)
        verts.extend(v.co.copy() for v in bm.verts)

        bm_t = bm.copy()
        bmesh.ops.triangulate(bm_t, faces=bm_t.faces[:])
        bm_t.verts.ensure_lookup_table()
        # Local per-island reference avoids float32 cancellation on small hardware far from origin.
        ref = {}
        for v in bm.verts:
            ref.setdefault(isl[v.index], v.co.copy())
        vol = defaultdict(float)
        for f in bm_t.faces:
            g = isl[f.verts[0].index]
            o = ref[g]
            a, b, c = (v.co - o for v in f.verts)
            vol[g] += a.dot(b.cross(c)) / 6.0
            tris.append(tuple(base_v + v.index for v in f.verts))
            tri_meta.append((oi, f.normal.copy()))
        bm_t.free()
        bm.free()

        inv = sum(1 for g in range(n_isl) if closed[g] and vol[g] < -1e-9)
        if inv:
            inside_out[pid] = inv

    zfighting = []
    back_to_back = []
    if len(tris) <= max_tris and tris:
        bvh = BVHTree.FromPolygons(verts, tris, epsilon=0.0)
        tri_sets = [set(t) for t in tris]
        zf_pairs, contact_pairs = set(), set()
        for ti, t in enumerate(tris):
            a, b, c = (verts[i] for i in t)
            n = tri_meta[ti][1]
            if n.length < 0.5:
                continue
            cen = (a + b + c) / 3.0
            for p in (cen, cen.lerp(a, 0.6), cen.lerp(b, 0.6), cen.lerp(c, 0.6)):
                for _, _, tj, _ in bvh.find_nearest_range(p, zfight_eps):
                    if tj is None or tj == ti or (tri_sets[ti] & tri_sets[tj]):
                        continue
                    n2 = tri_meta[tj][1]
                    d = n.dot(n2)
                    if abs(d) < 0.999:
                        continue
                    a2, b2, c2 = (verts[i] for i in tris[tj])
                    q = p - n2 * n2.dot(p - a2)
                    if _point_in_tri(q, a2, b2, c2, n2):
                        (zf_pairs if d > 0 else contact_pairs).add((min(ti, tj), max(ti, tj)))

        def _summarize(pairs):
            counts = Counter()
            for i, j in pairs:
                oa, ob = part_names[tri_meta[i][0]], part_names[tri_meta[j][0]]
                key = f"{oa}<->{ob}" if oa != ob else oa
                counts[key] += 1
            return [{"where": k, "tri_pairs": v} for k, v in counts.most_common(12)]

        zfighting = _summarize(zf_pairs)
        back_to_back = _summarize(contact_pairs)

    return {
        "inside_out_islands": inside_out,
        "inconsistent_normals_edges": inconsistent_edges,
        "nonmanifold_edges": nonmanifold_edges,
        "degenerate_faces": degenerate_faces,
        "zfighting": zfighting,
        "back_to_back": back_to_back,
    }


def _linear_to_srgb(x):
    x = np.clip(x, 0.0, 1.0)
    return np.where(x <= 0.0031308, x * 12.92, 1.055 * np.power(np.maximum(x, 1e-12), 1.0 / 2.4) - 0.055)


def _uv_mesh_arrays(obj):
    me = obj.data
    nv, nl, nf, ne = len(me.vertices), len(me.loops), len(me.polygons), len(me.edges)
    co = np.empty(nv * 3, dtype=np.float64)
    me.vertices.foreach_get("co", co)
    M = np.array(obj.matrix_world, dtype=np.float64)
    co = co.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]
    lv = np.empty(nl, dtype=np.int64)
    me.loops.foreach_get("vertex_index", lv)
    le = np.empty(nl, dtype=np.int64)
    me.loops.foreach_get("edge_index", le)
    ls = np.empty(nf, dtype=np.int64)
    me.polygons.foreach_get("loop_start", ls)
    lt = np.empty(nf, dtype=np.int64)
    me.polygons.foreach_get("loop_total", lt)
    uv_arr = np.empty(nl * 2, dtype=np.float64)
    me.uv_layers.active.data.foreach_get("uv", uv_arr)
    uv = uv_arr.reshape(-1, 2)
    lf = np.repeat(np.arange(nf, dtype=np.int64), lt)
    pos = np.arange(nl, dtype=np.int64) - ls[lf]
    nxt = ls[lf] + (pos + 1) % lt[lf]
    prv = ls[lf] + (pos - 1) % lt[lf]
    return me, co, lv, le, ls, lt, lf, nxt, prv, uv, nf, ne


def _uv_islands(lv, le, lf, nxt, uv, nf, eps=1e-5):
    """UV islands connected across edges whose UVs match on both sides (adapted from scenario-labs/skills bx_uvbake.py, MIT)."""
    order = np.argsort(le, kind="stable")
    les = le[order]
    uniq, start, cnt = np.unique(les, return_index=True, return_counts=True)
    two = cnt == 2
    e = uniq[two]
    c1, c2 = order[start[two]], order[start[two] + 1]
    opp = lv[c1] == lv[nxt[c2]]
    m_opp = (np.abs(uv[c1] - uv[nxt[c2]]).max(1) < eps) & (np.abs(uv[nxt[c1]] - uv[c2]).max(1) < eps)
    m_same = (np.abs(uv[c1] - uv[c2]).max(1) < eps) & (np.abs(uv[nxt[c1]] - uv[nxt[c2]]).max(1) < eps)
    con = np.where(opp, m_opp, m_same)

    parent = list(range(nf))

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    for a, b in zip(lf[c1][con].tolist(), lf[c2][con].tolist()):
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[ra] = rb
    roots = np.array([find(i) for i in range(nf)], dtype=np.int64)
    labels = np.unique(roots, return_inverse=True)[1] if nf else np.empty(0, dtype=np.int64)
    return labels, e[con]


def _uv_tris(ls, lt, uv):
    """Fan/diagonal-split face loops into UV triangles, avoiding concave quad inversions (adapted from bx_uvbake.py, MIT)."""
    if len(lt) == 0:
        return np.empty((0, 3), dtype=np.int64), np.empty(0, dtype=np.int64)
    t0, t1, t2, tf = [], [], [], []
    for n in np.unique(lt):
        faces = np.nonzero(lt == n)[0]
        s = ls[faces]
        if n == 4:
            def sa(i, j, k):
                a, b, c = uv[s + i], uv[s + j], uv[s + k]
                return (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (c[:, 0] - a[:, 0]) * (b[:, 1] - a[:, 1])

            sign = np.sign(sa(0, 2, 3) + sa(0, 1, 2))
            d02 = np.minimum(sa(0, 1, 2) * sign, sa(0, 2, 3) * sign)
            d13 = np.minimum(sa(1, 2, 3) * sign, sa(1, 3, 0) * sign)
            base = np.where(d13 > d02, 1, 0)
            for k in (1, 2):
                t0.append(s + base)
                t1.append(s + (base + k) % 4)
                t2.append(s + (base + k + 1) % 4)
                tf.append(faces)
            continue
        for k in range(1, int(n) - 1):
            t0.append(s)
            t1.append(s + k)
            t2.append(s + k + 1)
            tf.append(faces)
    if not t0:
        return np.empty((0, 3), dtype=np.int64), np.empty(0, dtype=np.int64)
    return np.stack([np.concatenate(t0), np.concatenate(t1), np.concatenate(t2)], 1), np.concatenate(tf)


def _raster_uv_tile(tri_uv, tri_label, res):
    """Rasterize UV triangles in [0, 1]^2 (rows bottom-up, matching Blender Image.pixels)."""
    cnt = np.zeros((res, res), dtype=np.uint16)
    lab = np.full((res, res), -1, dtype=np.int32)
    P = tri_uv * res
    lo = np.floor(P.min(1) - 0.5).astype(np.int64)
    hi = np.ceil(P.max(1) - 0.5).astype(np.int64)
    inside_tile = (hi[:, 0] >= 0) & (hi[:, 1] >= 0) & (lo[:, 0] < res) & (lo[:, 1] < res)
    for t in np.nonzero(inside_tile)[0]:
        x0, y0 = max(int(lo[t, 0]), 0), max(int(lo[t, 1]), 0)
        x1, y1 = min(int(hi[t, 0]), res - 1), min(int(hi[t, 1]), res - 1)
        if x1 < x0 or y1 < y0:
            continue
        (ax, ay), (bx, by), (cx, cy) = P[t]
        d = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)
        if abs(d) < 1e-12:
            continue
        X, Y = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        w0 = ((bx - X) * (cy - Y) - (cx - X) * (by - Y)) / d
        w1 = ((cx - X) * (ay - Y) - (ax - X) * (cy - Y)) / d
        ins = (w0 > 0.0) & (w1 > 0.0) & (1.0 - w0 - w1 > 0.0)
        if not ins.any():
            continue
        cnt[y0 : y1 + 1, x0 : x1 + 1][ins] += 1
        lab[y0 : y1 + 1, x0 : x1 + 1][ins] = int(tri_label[t])
    return cnt, lab


def _min_island_gap(lab, cap):
    """Exact smallest pixel gap between distinct UV islands via simultaneous dilation without tile wrap."""
    def touching(L):
        h = (L[:, 1:] != L[:, :-1]) & (L[:, 1:] >= 0) & (L[:, :-1] >= 0)
        v = (L[1:, :] != L[:-1, :]) & (L[1:, :] >= 0) & (L[:-1, :] >= 0)
        return bool(h.any() or v.any())

    L = lab.copy()
    if touching(L):
        return 0
    orth = (
        ((slice(None), slice(1, None)), (slice(None), slice(None, -1))),
        ((slice(None), slice(None, -1)), (slice(None), slice(1, None))),
        ((slice(1, None), slice(None)), (slice(None, -1), slice(None))),
        ((slice(None, -1), slice(None)), (slice(1, None), slice(None))),
    )
    diag = (
        ((slice(1, None), slice(1, None)), (slice(None, -1), slice(None, -1))),
        ((slice(1, None), slice(None, -1)), (slice(None, -1), slice(1, None))),
        ((slice(None, -1), slice(1, None)), (slice(1, None), slice(None, -1))),
        ((slice(None, -1), slice(None, -1)), (slice(1, None), slice(1, None))),
    )
    for k in range(1, cap + 1):
        N = L.copy()
        claimed = np.full_like(L, -1)
        odd_hit = False
        shifts = orth + (diag if k % 2 == 0 else ())
        for sl_dst, sl_src in shifts:
            src = L[sl_src]
            empty = L[sl_dst] < 0
            has = empty & (src >= 0)
            if not has.any():
                continue
            cur = claimed[sl_dst]
            if ((cur >= 0) & has & (cur != src)).any():
                odd_hit = True
            cur[has & (cur < 0)] = src[has & (cur < 0)]
        if odd_hit:
            return 2 * k - 1
        N[claimed >= 0] = claimed[claimed >= 0]
        L = N
        if touching(L):
            return 2 * k
    return None


def _weighted_pct(values, weights, q):
    if len(values) == 0:
        return float("nan")
    order = np.argsort(values)
    v, w = values[order], weights[order]
    cw = np.cumsum(w)
    if cw[-1] <= 0:
        return float(np.percentile(values, q * 100.0))
    return float(v[min(int(np.searchsorted(cw, q * cw[-1])), len(v) - 1)])


def _uv_island_mask(obj, res):
    """Boolean (res, res) mask of UV-covered pixels in [0, 1]^2 (rows bottom-up matching Blender Image.pixels)."""
    me = obj.data
    if not me.uv_layers or not len(me.polygons):
        return np.zeros((res, res), dtype=bool)
    _, _, _, _, ls, lt, _, _, _, uv, _, _ = _uv_mesh_arrays(obj)
    T, tf = _uv_tris(ls, lt, uv)
    if len(T) == 0:
        return np.zeros((res, res), dtype=bool)
    cnt, _ = _raster_uv_tile(uv[T], tf, res)
    return cnt > 0


def _uv_stats(obj, grid=256, tex_res=1024):
    """UV layout QA: coverage, overlap, OOB, texel density & spread, angle stretch, pixel gaps, sharp-not-seam.

    Extended from EL4CTEO/blender-skills qa_check.py (MIT) with texel density, distortion, pixel-gap,
    and hard-edge seam metrics adapted from scenario-labs/skills bx_uvbake.py (MIT).
    """
    me = obj.data
    if not me.uv_layers:
        return {"uv_maps": 0}
    if not len(me.polygons):
        return {"uv_maps": len(me.uv_layers), "uv_coverage_pct": 0.0, "uv_overlap_pct": 0.0, "uv_oob_pct": 0.0, "uv_zero_area_faces": 0}

    me, co, lv, le, ls, lt, lf, nxt, prv, uv, nf, ne = _uv_mesh_arrays(obj)
    labels, cont_edges = _uv_islands(lv, le, lf, nxt, uv, nf)
    n_isl = int(labels.max() + 1) if nf else 0

    cr = uv[:, 0] * uv[nxt, 1] - uv[nxt, 0] * uv[:, 1]
    a_uv = 0.5 * np.bincount(lf, cr, minlength=nf)
    P = co[lv]
    c3 = np.cross(P, P[nxt])
    a3 = 0.5 * np.linalg.norm(np.stack([np.bincount(lf, c3[:, k], minlength=nf) for k in range(3)], 1), axis=1)

    valid = (a3 > 1e-14) & (np.abs(a_uv) > 1e-16)
    zero = int((np.abs(a_uv) <= 1e-12).sum())
    flipped = int((a_uv < -1e-12).sum())
    oob = int(np.any((uv < -1e-4) | (uv > 1.0001), axis=1).sum())

    td_face = tex_res * np.sqrt(np.abs(a_uv) / np.maximum(a3, 1e-18))
    td_px_per_m = round(_weighted_pct(td_face[valid], a3[valid], 0.5), 1) if valid.any() else 0.0

    td_isl, ar_isl = [], []
    for k in range(n_isl):
        m = labels == k
        ta, tu = float(a3[m].sum()), float(np.abs(a_uv[m]).sum())
        if ta > 1e-14:
            td_isl.append(tex_res * math.sqrt(tu / ta))
            ar_isl.append(ta)
    td_isl_arr = np.asarray(td_isl, dtype=np.float64)
    ar_isl_arr = np.asarray(ar_isl, dtype=np.float64)
    td_spread = (
        round(_weighted_pct(td_isl_arr, ar_isl_arr, 0.95) / max(_weighted_pct(td_isl_arr, ar_isl_arr, 0.05), 1e-9), 2)
        if len(td_isl_arr) > 1
        else 1.0
    )

    def _corner_angles(X):
        va = X[prv] - X
        vb = X[nxt] - X
        na = np.linalg.norm(va, axis=1)
        nb = np.linalg.norm(vb, axis=1)
        ok = (na > 1e-12) & (nb > 1e-12)
        cos = np.einsum("ij,ij->i", va, vb) / np.where(ok, na * nb, 1.0)
        return np.arccos(np.clip(cos, -1.0, 1.0)), ok

    ang_uv, ok1 = _corner_angles(np.c_[uv, np.zeros(len(uv))])
    ang_3d, ok2 = _corner_angles(co[lv])
    ok_ang = ok1 & ok2
    angle_err_p95 = round(float(np.percentile(np.degrees(np.abs(ang_uv - ang_3d))[ok_ang], 95)), 2) if ok_ang.any() else 0.0

    ares = min(tex_res, max(grid, 512))
    T, tf = _uv_tris(ls, lt, uv)
    cnt, lab = _raster_uv_tile(uv[T], labels[tf], ares) if len(T) else (np.zeros((ares, ares), dtype=np.uint16), np.full((ares, ares), -1, dtype=np.int32))
    used = int((cnt > 0).sum())
    overlap = int((cnt > 1).sum())

    gap_req = tex_res / 128.0
    cap = int(math.ceil(gap_req * ares / tex_res)) + 2
    g = _min_island_gap(lab, cap) if n_isl > 1 else None
    min_gap_px = round(g * tex_res / ares, 1) if g is not None else None
    in_tile = uv[(uv[:, 0] >= -1e-4) & (uv[:, 0] <= 1.0001) & (uv[:, 1] >= -1e-4) & (uv[:, 1] <= 1.0001)]
    border_px = round(float(np.min(np.minimum(in_tile, 1.0 - in_tile))) * tex_res, 1) if len(in_tile) else None

    sharp = np.zeros(ne, dtype=bool)
    att = me.attributes.get("sharp_edge")
    if att is not None and att.domain == "EDGE":
        att.data.foreach_get("value", sharp)
    cont = np.zeros(ne, dtype=bool)
    cont[cont_edges] = True
    sharp_not_seam = int((sharp & cont).sum())

    cov_pct = round(100.0 * used / (ares * ares), 1)
    ov_pct = round(100.0 * overlap / max(used, 1), 2)
    oob_pct = round(100.0 * oob / max(len(uv), 1), 2)

    warnings = []
    if zero:
        warnings.append(f"{zero} face(s) with zero UV area")
    if ov_pct > 0.1:
        warnings.append(f"UV overlap {ov_pct}% of covered pixels")
    if flipped:
        warnings.append(f"{flipped} flipped UV face(s)")
    if oob_pct > 0.0:
        warnings.append(f"{oob_pct}% UV corners outside [0, 1]")
    if min_gap_px is not None and min_gap_px < gap_req - 1.0:
        warnings.append(f"UV island gap {min_gap_px} px < {gap_req:.0f} px target (res/128)")
    if border_px is not None and border_px < gap_req / 2.0 - 1.0:
        warnings.append(f"UV border margin {border_px} px < {gap_req / 2.0:.0f} px target")
    if td_spread > 1.25:
        warnings.append(f"texel density spread p95/p05 {td_spread}x (> 1.25x)")
    if angle_err_p95 > 15.0:
        warnings.append(f"UV angle stretch p95 {angle_err_p95} deg (> 15 deg)")
    if sharp_not_seam:
        warnings.append(f"{sharp_not_seam} sharp edge(s) inside continuous UV islands (normal-bake seam risk)")

    return {
        "uv_maps": len(me.uv_layers),
        "tex_res": tex_res,
        "islands": n_isl,
        "uv_coverage_pct": cov_pct,
        "uv_overlap_pct": ov_pct,
        "uv_oob_pct": oob_pct,
        "uv_zero_area_faces": zero,
        "flipped_faces": flipped,
        "td_px_per_m": td_px_per_m,
        "td_island_spread_p95_p05": td_spread,
        "angle_err_p95_deg": angle_err_p95,
        "min_gap_px": min_gap_px,
        "border_px": border_px,
        "sharp_edges_not_on_seams": sharp_not_seam,
        "warnings": warnings,
    }


def _bake_sanity(norm_px, ao_px, mask):
    """Pixel QA on baked tangent-space normal and AO maps inside UV islands (adapted from scenario-labs/skills bx_uvbake.py, MIT)."""
    m = mask if (mask is not None and mask.any()) else np.ones(ao_px.shape[:2], dtype=bool)
    npx = norm_px[..., :3][m]
    apx = ao_px[m]
    warnings = []

    nan_norm = int(np.isnan(npx).any(axis=1).sum())
    nan_ao = int(np.isnan(apx).sum())
    vec = npx * 2.0 - 1.0
    vlen = np.linalg.norm(vec, axis=1)
    inverted_pct = round(100.0 * float((npx[:, 2] < 0.5).mean()), 3)
    flat_exact_pct = round(100.0 * float((np.abs(npx - np.array([0.5, 0.5, 1.0])).max(axis=1) < 0.002).mean()), 2)
    bad_length_pct = round(100.0 * float((np.abs(vlen - 1.0) > 0.15).mean()), 3)
    steep_pct = round(100.0 * float((vec[:, 2] < 0.5).mean()), 3)
    n_std = [round(float(x), 4) for x in npx.std(axis=0)]

    ao_mean = round(float(apx.mean()), 3)
    ao_black_pct = round(100.0 * float((apx < 0.05).mean()), 2)
    ao_white_pct = round(100.0 * float((apx > 0.98).mean()), 2)

    if nan_norm or nan_ao:
        warnings.append(f"NaN pixels in baked maps (normal={nan_norm}, ao={nan_ao})")
    if inverted_pct > 2.0:
        warnings.append(f"{inverted_pct}% inverted normal texels (blue < 0.5)")
    if bad_length_pct > 1.0:
        warnings.append(f"{bad_length_pct}% non-unit normal texels")
    if ao_black_pct > 10.0:
        warnings.append(f"AO {ao_black_pct}% near-black (< 0.05): check hidden occluders or overlapping shells")
    if ao_white_pct > 95.0:
        warnings.append(f"AO {ao_white_pct}% near-white (> 0.98): very weak cavity occlusion")
    if ao_mean < 0.25:
        warnings.append(f"AO very dark overall (mean {ao_mean})")

    return {
        "pixels": int(m.sum()),
        "nan": nan_norm + nan_ao,
        "normal": {
            "inverted_pct": inverted_pct,
            "flat_exact_pct": flat_exact_pct,
            "bad_length_pct": bad_length_pct,
            "steep_pct": steep_pct,
            "std": n_std,
        },
        "ao": {
            "mean": ao_mean,
            "black_pct": ao_black_pct,
            "white_pct": ao_white_pct,
        },
        "warnings": warnings,
    }


def _pbr_value_audit(albedo_px, rough_px, metal_px, mask, albedo_is_linear=False):
    """PBR range audit over baked UV-island pixels with zero extra renders (adapted from scenario-labs/skills bx_materials.py, MIT)."""
    m = mask if (mask is not None and mask.any()) else np.ones(rough_px.shape[:2], dtype=bool)
    rgb = albedo_px[..., :3][m]
    alb = (_linear_to_srgb(rgb) if albedo_is_linear else np.clip(rgb, 0.0, 1.0)) * 255.0
    rough = np.clip(rough_px[m], 0.0, 1.0)
    met = np.clip(metal_px[m], 0.0, 1.0)
    val = alb.max(axis=1)
    is_metal = met >= 0.5
    grey = (met > 0.1) & (met < 0.9)

    def pct(arr):
        return [round(float(v), 3) for v in np.percentile(arr, [1, 50, 99])] if len(arr) else None

    warnings = []
    d = val[~is_metal]
    dielectric_below_30 = round(float((d < 30.0).mean()), 4) if len(d) else 0.0
    dielectric_above_243 = round(float((d > 243.0).mean()), 4) if len(d) else 0.0
    if len(d) and dielectric_below_30 > 0.05:
        warnings.append(f"{dielectric_below_30:.1%} dielectric albedo darker than sRGB 30 (crushed blacks under room light)")
    if len(d) and dielectric_above_243 > 0.02:
        warnings.append(f"{dielectric_above_243:.1%} dielectric albedo brighter than sRGB 243 (blown highlights)")

    mm = val[is_metal]
    metal_below_180 = round(float((mm < 180.0).mean()), 4) if len(mm) else 0.0
    grey_frac = round(float(grey.mean()), 4)
    rough_std = round(float(rough.std()), 4)
    if grey_frac > 0.05:
        warnings.append(f"{grey_frac:.1%} fractional metallic pixels (0.1..0.9; check wear mask thresholding)")
    if float((rough < 0.05).mean()) > 0.2:
        warnings.append("over 20% of baked surface has roughness < 0.05 (mirror-like)")
    if rough_std < 0.01:
        warnings.append(f"roughness is nearly uniform (std {rough_std} < 0.01)")

    return {
        "pixels": int(m.sum()),
        "albedo_srgb_max_channel": {
            "dielectric_p1_p50_p99": pct(d),
            "metal_p1_p50_p99": pct(mm),
        },
        "dielectric_below_30": dielectric_below_30,
        "dielectric_above_243": dielectric_above_243,
        "metal_below_180": metal_below_180,
        "roughness_p1_p50_p99": pct(rough),
        "roughness_std": rough_std,
        "metal_fraction": round(float(is_metal.mean()), 4),
        "metallic_grey_fraction": grey_frac,
        "warnings": warnings,
    }


def _weld_boundary_seams(obj):
    """Weld open-border vertices (UV-seam splits) before LOD decimation without merging double-sided faces (adapted from bx_export.py, MIT)."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    before = len(bm.verts)
    diag = (Vector(obj.bound_box[6]) - Vector(obj.bound_box[0])).length or 1.0
    boundary = [v for v in bm.verts if v.is_boundary]
    if boundary:
        bmesh.ops.remove_doubles(bm, verts=boundary, dist=diag * 1e-6)
    welded = before - len(bm.verts)
    if welded > 0:
        bm.to_mesh(obj.data)
        obj.data.update()
    bm.free()
    return welded


def glb_summary(path):
    """Read a .glb binary's JSON chunk without Blender (adapted from scenario-labs/skills bx_export.py, MIT)."""
    with open(path, "rb") as f:
        data = f.read()
    if len(data) < 20:
        raise ValueError(f"truncated GLB file: {path}")
    magic, version, _ = struct.unpack_from("<4sII", data, 0)
    if magic != b"glTF" or version != 2:
        raise ValueError(f"not a glTF 2.0 binary: {path}")
    size, kind = struct.unpack_from("<I4s", data, 12)
    if kind != b"JSON":
        raise ValueError(f"first GLB chunk is not JSON: {path}")
    g = json.loads(data[20 : 20 + size])
    acc = g.get("accessors", [])
    tris, morphs = 0, {}
    for m in g.get("meshes", []):
        for p in m.get("primitives", []):
            if p.get("mode", 4) != 4:
                continue
            idx = p.get("indices")
            n = acc[idx]["count"] if idx is not None else acc[p["attributes"]["POSITION"]]["count"]
            tris += n // 3
        names = m.get("extras", {}).get("targetNames")
        if names:
            morphs[m.get("name", "")] = names
    return {
        "bytes": len(data),
        "extensions_used": g.get("extensionsUsed", []),
        "extensions_required": g.get("extensionsRequired", []),
        "nodes": len(g.get("nodes", [])),
        "meshes": len(g.get("meshes", [])),
        "triangles": tris,
        "morph_targets": morphs,
        "skins": [len(s.get("joints", [])) for s in g.get("skins", [])],
        "animations": [a.get("name", "") for a in g.get("animations", [])],
        "materials": len(g.get("materials", [])),
        "images": [i.get("mimeType", os.path.splitext(i.get("uri", ""))[1]) for i in g.get("images", [])],
    }


def check_assembly(parts_by_id, spec):
    """Run 0 mm gap check, bounds check, origin check, and tri budget check."""
    bpy.context.view_layer.update()
    depsgraph = bpy.context.evaluated_depsgraph_get()

    bvhs = {}
    for pid, obj in parts_by_id.items():
        bvhs[pid] = BVHTree.FromObject(obj, depsgraph)

    max_gap_mm = float(spec.get("checks", {}).get("max_gap_mm", 0.5))
    ground_tol_mm = float(spec.get("checks", {}).get("ground_tol_mm", 0.5))
    bounds_tol_m = float(spec.get("checks", {}).get("bounds_tol_m", 0.03))
    tri_budget = int(spec.get("budget", {}).get("tris", 8000))

    part_reports = []
    failures = []
    total_tris = 0

    for pdef in spec["parts"]:
        pid = pdef["id"]
        if pid not in parts_by_id:
            failures.append(f"missing part: {pid}")
            continue
        obj = parts_by_id[pid]
        tris = _tri_count(obj)
        total_tris += tris
        lo, hi = _world_bbox([obj])
        dims_cm = [round((hi.x - lo.x) * 100, 1), round((hi.y - lo.y) * 100, 1), round((hi.z - lo.z) * 100, 1)]

        parent_spec = pdef.get("parent", "ground")
        parents = [parent_spec] if isinstance(parent_spec, str) else list(parent_spec)

        if parents == ["ground"]:
            gap_mm = round(abs(lo.z) * 1000.0, 3)
            ok = gap_mm <= ground_tol_mm
            if not ok:
                failures.append(f"{pid} off ground by {gap_mm:.2f} mm (limit {ground_tol_mm} mm)")
        elif parents == ["origin"]:
            ctr = (lo + hi) * 0.5
            gap_mm = round(ctr.length * 1000.0, 3)
            origin_tol_mm = float(spec.get("checks", {}).get("origin_tol_mm", 1.0))
            ok = gap_mm <= origin_tol_mm
            if not ok:
                failures.append(f"{pid} center off origin by {gap_mm:.2f} mm (limit {origin_tol_mm} mm)")
        else:
            gaps = []
            for par in parents:
                if par not in parts_by_id:
                    failures.append(f"{pid} references unknown parent: {par}")
                    continue
                gaps.append(_surface_gap_mm(obj, bvhs[pid], parts_by_id[par], bvhs[par]))
            gap_mm = min(gaps) if gaps else 9999.0
            ok = gap_mm <= max_gap_mm
            if not ok:
                failures.append(f"{pid} -> {parents} gap {gap_mm:.2f} mm (limit {max_gap_mm} mm)")

        part_reports.append(
            {
                "id": pid,
                "parent": parent_spec,
                "material": pdef.get("material"),
                "tris": tris,
                "size_cm": dims_cm,
                "gap_mm": gap_mm,
                "ok": ok,
            }
        )

    all_objs = list(parts_by_id.values())
    lo, hi = _world_bbox(all_objs)
    actual_size = [round(hi.x - lo.x, 4), round(hi.y - lo.y, 4), round(hi.z - lo.z, 4)]
    expected_size = [
        float(spec["bounds_m"]["width"]),
        float(spec["bounds_m"]["depth"]),
        float(spec["bounds_m"]["height"]),
    ]
    size_deltas = [round(abs(a - e), 4) for a, e in zip(actual_size, expected_size)]
    if any(d > bounds_tol_m for d in size_deltas):
        failures.append(
            f"bounds mismatch: actual {actual_size} vs expected {expected_size} (tol {bounds_tol_m} m)"
        )

    center_x = round((lo.x + hi.x) * 0.5, 4)
    center_y = round((lo.y + hi.y) * 0.5, 4)
    base_z = round(lo.z, 4)
    origin_mode = spec.get("checks", {}).get("origin_mode", "base")
    origin_xy_tol = float(spec.get("checks", {}).get("origin_xy_tol_m", 0.035))
    if origin_mode == "grip":
        if abs(center_x) > origin_xy_tol or abs(center_y) > origin_xy_tol:
            failures.append(f"weapon axis off origin XY: cx={center_x}, cy={center_y}")
    elif abs(center_x) > origin_xy_tol or abs(center_y) > origin_xy_tol or abs(base_z) > 0.002:
        failures.append(f"origin not base-center: cx={center_x}, cy={center_y}, z0={base_z}")

    if total_tris > tri_budget:
        failures.append(f"triangle count {total_tris} exceeds budget {tri_budget}")

    zfight_eps = float(spec.get("checks", {}).get("zfight_eps_m", 0.001))
    strict_zfight = bool(spec.get("checks", {}).get("strict_zfight", False))
    qa = _check_mesh_qa(parts_by_id, depsgraph, zfight_eps=zfight_eps)
    warnings = []
    for pid, cnt in qa["inside_out_islands"].items():
        failures.append(f"{pid}: {cnt} closed island(s) with inward-pointing normals")
    for pid, cnt in qa["inconsistent_normals_edges"].items():
        failures.append(f"{pid}: {cnt} manifold edge(s) with flipped face winding")
    for pid, cnt in qa["nonmanifold_edges"].items():
        warnings.append(f"{pid}: {cnt} non-manifold edge(s) (3+ faces on one edge)")
    for pid, cnt in qa["degenerate_faces"].items():
        warnings.append(f"{pid}: {cnt} degenerate zero-area face(s)")
    for z in qa["zfighting"]:
        msg = f"z-fighting: {z['where']} ({z['tri_pairs']} coplanar overlapping tri pairs)"
        if strict_zfight:
            failures.append(msg)
        else:
            warnings.append(msg)
    for b in qa["back_to_back"]:
        warnings.append(f"back-to-back coplanar faces: {b['where']} ({b['tri_pairs']} pairs)")

    report = {
        "id": spec["id"],
        "ok": len(failures) == 0,
        "failures": failures,
        "warnings": warnings,
        "total_tris": total_tris,
        "tri_budget": tri_budget,
        "bounds_m": {"actual": actual_size, "expected": expected_size, "delta": size_deltas},
        "origin": {"center_x": center_x, "center_y": center_y, "base_z": base_z},
        "max_part_gap_mm": max((p["gap_mm"] for p in part_reports), default=0.0),
        "qa": qa,
        "parts": part_reports,
    }
    return report


def _create_bake_image(name, size, colorspace="Non-Color", generated_color=None):
    img = bpy.data.images.new(name, width=size, height=size, alpha=False)
    img.colorspace_settings.name = colorspace
    if generated_color is not None:
        img.generated_color = generated_color
    return img


def _set_active_bake_node(mat, img):
    nt = mat.node_tree
    node = nt.nodes.get("__BAKE_TARGET__")
    if node is None:
        node = nt.nodes.new("ShaderNodeTexImage")
        node.name = "__BAKE_TARGET__"
        node.location = (400, -300)
    node.image = img
    for n in nt.nodes:
        n.select = False
    node.select = True
    nt.nodes.active = node


def _wire_emit_channel(mat, output_socket_name):
    nt = mat.node_tree
    grp = nt.nodes["WearGroup"]
    out = nt.nodes["Material Output"]
    emit = nt.nodes.get("__BAKE_EMIT__")
    if emit is None:
        emit = nt.nodes.new("ShaderNodeEmission")
        emit.name = "__BAKE_EMIT__"
        emit.location = (120, -200)
    for lk in list(out.inputs["Surface"].links):
        nt.links.remove(lk)
    for lk in list(emit.inputs["Color"].links):
        nt.links.remove(lk)
    nt.links.new(grp.outputs[output_socket_name], emit.inputs["Color"])
    nt.links.new(emit.outputs["Emission"], out.inputs["Surface"])


def _restore_principled(mat):
    nt = mat.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    out = nt.nodes["Material Output"]
    for lk in list(out.inputs["Surface"].links):
        nt.links.remove(lk)
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])


def _pixels_np(img):
    w, h = img.size
    arr = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(arr)
    return arr.reshape((h, w, 4))


def _make_baked_material(name, albedo_img, orm_img, normal_img):
    """Build a single glTF-2.0-native Principled BSDF material with BaseColor, ORM, and Normal."""
    mat = bpy.data.materials.new(name)
    nt = mat.node_tree
    nt.nodes.clear()

    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    tex_coord.location = (-800, 0)

    albedo_node = nt.nodes.new("ShaderNodeTexImage")
    albedo_node.image = albedo_img
    albedo_node.location = (-460, 260)
    nt.links.new(tex_coord.outputs["UV"], albedo_node.inputs["Vector"])

    orm_node = nt.nodes.new("ShaderNodeTexImage")
    orm_node.image = orm_img
    orm_node.location = (-460, -20)
    nt.links.new(tex_coord.outputs["UV"], orm_node.inputs["Vector"])

    sep = nt.nodes.new("ShaderNodeSeparateColor")
    sep.location = (-160, -20)
    nt.links.new(orm_node.outputs["Color"], sep.inputs["Color"])

    norm_node = nt.nodes.new("ShaderNodeTexImage")
    norm_node.image = normal_img
    norm_node.location = (-460, -320)
    nt.links.new(tex_coord.outputs["UV"], norm_node.inputs["Vector"])

    norm_map = nt.nodes.new("ShaderNodeNormalMap")
    norm_map.location = (-160, -320)
    nt.links.new(norm_node.outputs["Color"], norm_map.inputs["Color"])

    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (160, 80)
    nt.links.new(albedo_node.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
    nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])
    nt.links.new(norm_map.outputs["Normal"], bsdf.inputs["Normal"])

    # glTF Material Output node so Blender's glTF exporter emits occlusionTexture from ORM.R
    gltf_ng = bpy.data.node_groups.get("glTF Material Output")
    if gltf_ng is None:
        gltf_ng = bpy.data.node_groups.new("glTF Material Output", "ShaderNodeTree")
        gltf_ng.interface.new_socket(name="Occlusion", in_out="INPUT", socket_type="NodeSocketFloat")
    gltf_out = nt.nodes.new("ShaderNodeGroup")
    gltf_out.node_tree = gltf_ng
    gltf_out.location = (160, -240)
    nt.links.new(sep.outputs["Red"], gltf_out.inputs["Occlusion"])

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (480, 80)
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def bake_and_export(parts_by_id, spec, out_dir):
    """Join parts, UV pack, bake 1K PBR maps, export lod0.glb & lod1.glb, return baked object + stats."""
    tex_size = int(spec.get("bake", {}).get("size", 1024))
    samples = int(spec.get("bake", {}).get("samples", 16))
    margin = int(spec.get("bake", {}).get("margin_px", 8))

    # Duplicate & join parts into a single hero object (keeps original parts intact if needed)
    copies = []
    for obj in parts_by_id.values():
        dup = obj.copy()
        dup.data = obj.data.copy()
        bpy.context.collection.objects.link(dup)
        copies.append(dup)

    # Hide original part objects from Cycles rays during baking so they don't self-occlude!
    for obj in parts_by_id.values():
        obj.hide_render = True
        obj.hide_viewport = True

    bpy.ops.object.select_all(action="DESELECT")
    for c in copies:
        c.select_set(True)
    bpy.context.view_layer.objects.active = copies[0]
    if len(copies) > 1:
        bpy.ops.object.join()
    hero = bpy.context.view_layer.objects.active
    hero.name = spec["id"]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # Smart UV unwrap + uniform island texel density + res/128 pixel-safe packing for 1K -> 512 LOD1 mipmaps
    uv_margin_px = float(spec.get("bake", {}).get("uv_margin_px", max(4.0, tex_size / 256.0)))
    uv_margin = uv_margin_px / float(tex_size)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(
        angle_limit=math.radians(66.0),
        island_margin=uv_margin,
        area_weight=0.0,
        correct_aspect=True,
        scale_to_bounds=False,
    )
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(
        rotate=True,
        rotate_method="ANY",
        scale=True,
        shape_method="AABB",
        margin_method="FRACTION",
        margin=uv_margin,
    )
    bpy.ops.object.mode_set(mode="OBJECT")
    uv_info = _uv_stats(hero, tex_res=tex_size)
    uv_mask = _uv_island_mask(hero, tex_size)

    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = False
    scene.render.bake.margin = margin
    scene.render.bake.margin_type = "EXTEND"
    scene.render.bake.use_clear = True

    # Bake 4 scalar/color maps via Emission (works cleanly on metals too!) + Tangent Normal
    img_albedo = _create_bake_image("bake_albedo", tex_size, "sRGB")
    img_rough = _create_bake_image("bake_roughness", tex_size, "Non-Color")
    img_metal = _create_bake_image("bake_metallic", tex_size, "Non-Color")
    img_ao = _create_bake_image("bake_ao", tex_size, "Non-Color")
    img_normal = _create_bake_image("bake_normal", tex_size, "Non-Color", generated_color=(0.5, 0.5, 1.0, 1.0))

    hero_mats = [m for m in hero.data.materials if m is not None]

    def run_emit_bake(channel, img, smp):
        scene.cycles.samples = smp
        for m in hero_mats:
            _wire_emit_channel(m, channel)
            _set_active_bake_node(m, img)
        bpy.ops.object.bake(type="EMIT")

    run_emit_bake("Base Color", img_albedo, samples)
    run_emit_bake("Roughness", img_rough, samples)
    run_emit_bake("Metallic", img_metal, max(8, samples // 2))
    run_emit_bake("AO", img_ao, max(24, samples))

    # Restore Principled and bake tangent-space normal
    scene.cycles.samples = samples
    for m in hero_mats:
        _restore_principled(m)
        _set_active_bake_node(m, img_normal)
    bpy.ops.object.bake(type="NORMAL", normal_space="TANGENT")

    # Measure bake QA & PBR values on UV-island pixels before neutral-filling unbaked gutters
    norm_px = _pixels_np(img_normal)
    albedo_px = _pixels_np(img_albedo)
    ao_px = _pixels_np(img_ao)[:, :, 0]
    rough_px = _pixels_np(img_rough)[:, :, 0]
    metal_px = _pixels_np(img_metal)[:, :, 0]
    bake_qa = _bake_sanity(norm_px, ao_px, uv_mask)
    pbr_qa = _pbr_value_audit(albedo_px, rough_px, metal_px, uv_mask, albedo_is_linear=bool(img_albedo.is_float))
    if bake_qa["nan"] > 0:
        raise RuntimeError(f"Baked maps contain {bake_qa['nan']} NaN pixel(s)")

    # Fill any unbaked black gutters with flat tangent normal (0.5, 0.5, 1.0) so mipmaps/LOD1 never bleed dark seams
    black_gutter = (norm_px[:, :, 0] < 1e-4) & (norm_px[:, :, 1] < 1e-4) & (norm_px[:, :, 2] < 1e-4)
    if np.any(black_gutter):
        norm_px[black_gutter, 0] = 0.5
        norm_px[black_gutter, 1] = 0.5
        norm_px[black_gutter, 2] = 1.0
        norm_px[black_gutter, 3] = 1.0
        img_normal.pixels.foreach_set(norm_px.ravel())

    # Pack ORM: R = AO, G = Roughness, B = Metallic
    orm_arr = np.ones((tex_size, tex_size, 4), dtype=np.float32)
    orm_arr[:, :, 0] = np.clip(ao_px, 0.0, 1.0)
    orm_arr[:, :, 1] = np.clip(rough_px, 0.0, 1.0)
    orm_arr[:, :, 2] = np.clip(metal_px, 0.0, 1.0)

    img_orm = _create_bake_image("bake_orm", tex_size, "Non-Color")
    img_orm.pixels.foreach_set(orm_arr.ravel())
    img_orm.pack()
    img_albedo.pack()
    img_normal.pack()

    # Save baked maps to disk for inspection
    maps_dir = os.path.join(out_dir, "maps")
    os.makedirs(maps_dir, exist_ok=True)
    for img, fname in [(img_albedo, "albedo.png"), (img_orm, "orm.png"), (img_normal, "normal.png")]:
        img.filepath_raw = os.path.join(maps_dir, fname)
        img.file_format = "PNG"
        img.save()

    # Assign single baked PBR material to hero -> 1 draw call in Three.js!
    baked_mat = _make_baked_material(f"{spec['id']}_Baked", img_albedo, img_orm, img_normal)
    hero.data.materials.clear()
    hero.data.materials.append(baked_mat)

    # Export lod0.glb
    lod0_path = os.path.join(out_dir, "lod0.glb")
    bpy.ops.object.select_all(action="DESELECT")
    hero.select_set(True)
    bpy.context.view_layer.objects.active = hero
    bpy.ops.export_scene.gltf(
        filepath=lod0_path,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_image_format="WEBP",
        export_image_quality=88,
        export_materials="EXPORT",
    )
    lod0_tris = _tri_count(hero)
    lod0_bytes = os.path.getsize(lod0_path)
    lod0_glb = glb_summary(lod0_path)
    if lod0_glb["meshes"] < 1 or lod0_glb["triangles"] < 1 or not lod0_glb["images"]:
        raise RuntimeError(f"lod0.glb failed verification: {lod0_glb}")

    # Create lod1 (weld UV-seam boundary splits before decimating ~50%, 512x512 textures)
    lod1_obj = hero.copy()
    lod1_obj.data = hero.data.copy()
    lod1_obj.name = f"{spec['id']}_lod1"
    bpy.context.collection.objects.link(lod1_obj)
    lod1_welded = _weld_boundary_seams(lod1_obj)

    bpy.ops.object.select_all(action="DESELECT")
    lod1_obj.select_set(True)
    bpy.context.view_layer.objects.active = lod1_obj
    dec = lod1_obj.modifiers.new("Decimate", "DECIMATE")
    dec.ratio = float(spec.get("bake", {}).get("lod1_ratio", 0.45))
    bpy.ops.object.modifier_apply(modifier=dec.name)

    lod1_albedo = img_albedo.copy()
    lod1_albedo.scale(512, 512)
    lod1_orm = img_orm.copy()
    lod1_orm.scale(512, 512)
    lod1_normal = img_normal.copy()
    lod1_normal.scale(512, 512)
    lod1_mat = _make_baked_material(f"{spec['id']}_Baked_LOD1", lod1_albedo, lod1_orm, lod1_normal)
    lod1_obj.data.materials.clear()
    lod1_obj.data.materials.append(lod1_mat)

    lod1_path = os.path.join(out_dir, "lod1.glb")
    bpy.ops.export_scene.gltf(
        filepath=lod1_path,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_image_format="WEBP",
        export_image_quality=82,
        export_materials="EXPORT",
    )
    lod1_tris = _tri_count(lod1_obj)
    lod1_bytes = os.path.getsize(lod1_path)
    lod1_glb = glb_summary(lod1_path)
    if lod1_glb["meshes"] < 1 or lod1_glb["triangles"] < 1 or not lod1_glb["images"]:
        raise RuntimeError(f"lod1.glb failed verification: {lod1_glb}")

    bpy.data.objects.remove(lod1_obj, do_unlink=True)

    qa_notes = uv_info.get("warnings", []) + bake_qa.get("warnings", []) + pbr_qa.get("warnings", [])
    if qa_notes:
        print(f"Prop QA ({spec['id']}): " + "; ".join(qa_notes), flush=True)

    return hero, {
        "texture_size": tex_size,
        "uv": uv_info,
        "bake_qa": bake_qa,
        "pbr_qa": pbr_qa,
        "lod0": {
            "file": "lod0.glb",
            "tris": lod0_tris,
            "bytes": lod0_bytes,
            "glb": {
                "triangles": lod0_glb["triangles"],
                "materials": lod0_glb["materials"],
                "images": lod0_glb["images"],
                "extensions_used": lod0_glb["extensions_used"],
                "extensions_required": lod0_glb["extensions_required"],
            },
        },
        "lod1": {
            "file": "lod1.glb",
            "tris": lod1_tris,
            "bytes": lod1_bytes,
            "welded_seam_verts": lod1_welded,
            "glb": {
                "triangles": lod1_glb["triangles"],
                "materials": lod1_glb["materials"],
                "images": lod1_glb["images"],
                "extensions_used": lod1_glb["extensions_used"],
                "extensions_required": lod1_glb["extensions_required"],
            },
        },
    }


def render_preview_sheet(hero, out_dir):
    """Render Front (ortho), Side (ortho), and 3/4 Hero (persp) of the baked mesh into preview.png."""
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 24
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = "OPENIMAGEDENOISE"
    scene.cycles.denoising_prefilter = "NONE"
    scene.render.resolution_x = 512
    scene.render.resolution_y = 512
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "AgX"

    world = bpy.data.worlds.new("PropStudioWorld")
    scene.world = world
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.055, 0.058, 0.068, 1.0)
        bg.inputs[1].default_value = 0.85

    lo, hi = _world_bbox([hero])
    center = (lo + hi) * 0.5
    span = max(hi.x - lo.x, hi.y - lo.y, hi.z - lo.z)

    # Matte floor plane seated directly beneath the prop's lowest point (z=0 for grounded props, pommel base for weapons)
    bpy.ops.mesh.primitive_plane_add(size=span * 8.0, location=(center.x, center.y, lo.z))
    floor = bpy.context.active_object
    fmat = bpy.data.materials.new("StudioFloor")
    fmat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.05, 0.052, 0.058, 1.0)
    fmat.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.88
    floor.data.materials.append(fmat)

    def add_light(name, loc, target, energy, size, color=(1, 1, 1)):
        ld = bpy.data.lights.new(name, "AREA")
        ld.energy = energy * (span * span)
        ld.size = size * span
        ld.color = color
        lo_obj = bpy.data.objects.new(name, ld)
        bpy.context.collection.objects.link(lo_obj)
        lo_obj.location = Vector(loc)
        lo_obj.rotation_euler = (target - lo_obj.location).to_track_quat("-Z", "Y").to_euler()

    add_light("Key", (center.x + span * 1.4, center.y - span * 1.6, center.z + span * 1.5), center, 160, 1.1, (1.0, 0.94, 0.86))
    add_light("Fill", (center.x - span * 1.7, center.y - span * 1.1, center.z + span * 0.8), center, 55, 1.6, (0.78, 0.88, 1.0))
    add_light("Rim", (center.x - span * 0.4, center.y + span * 1.8, center.z + span * 1.4), center, 110, 1.2, (1.0, 0.96, 0.90))

    cam_d = bpy.data.cameras.new("PreviewCam")
    cam = bpy.data.objects.new("PreviewCam", cam_d)
    bpy.context.collection.objects.link(cam)
    scene.camera = cam

    views = [
        ("front", "ORTHO", Vector((center.x, center.y - span * 2.5, center.z)), span * 1.32),
        ("side", "ORTHO", Vector((center.x + span * 2.5, center.y, center.z)), span * 1.32),
        ("hero", "PERSP", Vector((center.x + span * 1.35, center.y - span * 1.65, center.z + span * 0.82)), 52.0),
    ]

    panels = []
    tmp_paths = []
    for label, ctype, loc, param in views:
        cam_d.type = ctype
        if ctype == "ORTHO":
            cam_d.ortho_scale = param
        else:
            cam_d.lens = param
        cam.location = loc
        cam.rotation_euler = (center - loc).to_track_quat("-Z", "Y").to_euler()
        p = os.path.join(out_dir, f"_tmp_{label}.png")
        scene.render.filepath = p
        bpy.ops.render.render(write_still=True)
        tmp_paths.append(p)
        im = bpy.data.images.load(p)
        panels.append(_pixels_np(im))
        if label == "hero":
            thumb_path = os.path.join(out_dir, "thumb.png")
            im.filepath_raw = thumb_path
            im.file_format = "PNG"
            im.save()
        bpy.data.images.remove(im)

    # Stitch side-by-side (Front | Side | 3/4 Hero) with a 4px divider
    h, w, _ = panels[0].shape
    pad = 4
    total_w = w * 3 + pad * 2
    canvas = np.full((h, total_w, 4), [0.12, 0.12, 0.14, 1.0], dtype=np.float32)
    for i, panel in enumerate(panels):
        x0 = i * (w + pad)
        canvas[:, x0 : x0 + w, :] = panel

    sheet = bpy.data.images.new("preview_sheet", width=total_w, height=h, alpha=False)
    sheet.pixels.foreach_set(canvas.ravel())
    out_path = os.path.join(out_dir, "preview.png")
    sheet.filepath_raw = out_path
    sheet.file_format = "PNG"
    sheet.save()

    for p in tmp_paths:
        if os.path.exists(p):
            os.remove(p)

    return out_path
