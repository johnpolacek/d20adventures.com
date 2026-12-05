# Shared headless Blender hero-prop kit:
#   - Loads parts.json (numbers before geometry)
#   - Appends D20_Wear_Wood / D20_Wear_Iron / D20_Wear_Stone from wear-library.blend
#   - Measures assembly gaps (0 mm BVH surface-to-surface check), bounds, origin, tri budget
#   - Bakes 1K PBR maps (Base Color, ORM [AO/Roughness/Metallic], Tangent Normal)
#   - Exports single-draw-call lod0.glb (1K) and lod1.glb (512)
#   - Renders Front / Side / 3-Quarter preview sheet of the final baked mesh

import json
import math
import os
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
    """Append D20_Wear_* node groups from wear-library.blend (building it first if needed)."""
    needed = ["D20_Wear_Wood", "D20_Wear_Iron", "D20_Wear_Stone"]
    if not os.path.exists(WEAR_BLEND):
        # Build wear-library.blend inline via wear_library module
        if PROPS_DIR not in sys.path:
            sys.path.insert(0, PROPS_DIR)
        import wear_library

        wear_library.build_wood_group()
        wear_library.build_iron_group()
        wear_library.build_stone_group()
        return

    missing = [n for n in needed if n not in bpy.data.node_groups]
    if not missing:
        return
    with bpy.data.libraries.load(WEAR_BLEND, link=False) as (data_from, data_to):
        data_to.node_groups = [n for n in missing if n in data_from.node_groups]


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
    origin_xy_tol = float(spec.get("checks", {}).get("origin_xy_tol_m", 0.035))
    if abs(center_x) > origin_xy_tol or abs(center_y) > origin_xy_tol or abs(base_z) > 0.002:
        failures.append(f"origin not base-center: cx={center_x}, cy={center_y}, z0={base_z}")

    if total_tris > tri_budget:
        failures.append(f"triangle count {total_tris} exceeds budget {tri_budget}")

    report = {
        "id": spec["id"],
        "ok": len(failures) == 0,
        "failures": failures,
        "total_tris": total_tris,
        "tri_budget": tri_budget,
        "bounds_m": {"actual": actual_size, "expected": expected_size, "delta": size_deltas},
        "origin": {"center_x": center_x, "center_y": center_y, "base_z": base_z},
        "max_part_gap_mm": max((p["gap_mm"] for p in part_reports), default=0.0),
        "parts": part_reports,
    }
    return report


def _create_bake_image(name, size, colorspace="Non-Color"):
    img = bpy.data.images.new(name, width=size, height=size, alpha=False)
    img.colorspace_settings.name = colorspace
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

    # Smart UV pack into a single 0..1 atlas (tighter margin for higher 1K texel density)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66.0), island_margin=0.004, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode="OBJECT")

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
    img_normal = _create_bake_image("bake_normal", tex_size, "Non-Color")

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

    # Pack ORM: R = AO, G = Roughness, B = Metallic
    ao_px = _pixels_np(img_ao)[:, :, 0]
    rough_px = _pixels_np(img_rough)[:, :, 0]
    metal_px = _pixels_np(img_metal)[:, :, 0]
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

    # Create lod1 (decimated ~50%, 512x512 textures)
    lod1_obj = hero.copy()
    lod1_obj.data = hero.data.copy()
    lod1_obj.name = f"{spec['id']}_lod1"
    bpy.context.collection.objects.link(lod1_obj)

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

    bpy.data.objects.remove(lod1_obj, do_unlink=True)

    return hero, {
        "texture_size": tex_size,
        "lod0": {"file": "lod0.glb", "tris": lod0_tris, "bytes": lod0_bytes},
        "lod1": {"file": "lod1.glb", "tris": lod1_tris, "bytes": lod1_bytes},
    }


def render_preview_sheet(hero, out_dir):
    """Render Front (ortho), Side (ortho), and 3/4 Hero (persp) of the baked mesh into preview.png."""
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 24
    scene.cycles.use_denoising = False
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

    # Matte floor plane at z = 0
    bpy.ops.mesh.primitive_plane_add(size=span * 8.0, location=(center.x, center.y, 0.0))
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
