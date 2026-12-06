# Headless Blender bmesh builder for the Weathered Oak Coopered Barrel hero prop.
# Reads every dimension from parts.json, runs the 0 mm assembly gap & budget checks,
# bakes 1K PBR maps (albedo, ORM, tangent normal), exports lod0.glb & lod1.glb,
# and renders preview.png (Front | Side | 3/4 Hero) + thumb.png.
#
# Run:
#   pnpm props:build barrel --check
#   pnpm props:build barrel

import json
import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
PROPS_DIR = os.path.dirname(HERE)
if PROPS_DIR not in sys.path:
    sys.path.insert(0, PROPS_DIR)

import prop_kit


def barrel_radius(t, r_head, r_bilge):
    """Smooth parabolic coopered barrel profile for normalized height t in [0, 1]."""
    u = 2.0 * t - 1.0
    return r_head + (r_bilge - r_head) * (1.0 - u * u)


def assign_faces_mat(bm, verts, mat_index):
    if mat_index == 0:
        return
    vset = set(verts)
    for f in bm.faces:
        if all(v in vset for v in f.verts):
            f.material_index = mat_index


def bevel_sharp(bm, width, segments=1, angle_deg=32.0):
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    sharp = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0.0) > math.radians(angle_deg)]
    if sharp and width > 0.0:
        bmesh.ops.bevel(
            bm,
            geom=sharp,
            offset=width,
            offset_type="OFFSET",
            segments=segments,
            profile=0.5,
            affect="EDGES",
            clamp_overlap=True,
        )
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)


def add_rivet_radial(bm, angle, radius, z, r_base=0.0075, height=0.005):
    """Add a 4-sided hammered forge nail head oriented radially outward at (angle, radius, z)."""
    segs = 4
    ca, sa = math.cos(angle), math.sin(angle)
    normal = Vector((ca, sa, 0.0))
    tangent = Vector((-sa, ca, 0.0))
    up = Vector((0.0, 0.0, 1.0))
    center = Vector((ca * radius, sa * radius, z))

    embed = -0.0012
    r_top = r_base * 0.54
    ring0, ring1 = [], []
    for i in range(segs):
        a = (i / segs) * math.tau + math.pi * 0.25
        ct, st = math.cos(a), math.sin(a)
        p0 = center + normal * embed + tangent * (ct * r_base) + up * (st * r_base)
        p1 = center + normal * height + tangent * (ct * r_top) + up * (st * r_top)
        ring0.append(bm.verts.new(p0))
        ring1.append(bm.verts.new(p1))

    for i in range(segs):
        j = (i + 1) % segs
        bm.faces.new((ring0[i], ring0[j], ring1[j], ring1[i]))
    bm.faces.new(ring1)


def add_curved_stave(bm, a0, a1, t_rings, H, r_head, r_bilge, stave_t, r_jitter, z_top_jitter, rng, mat_index):
    """Build one solid curved oak stave from z=0 (flat on ground) to z=H+z_top_jitter."""
    rings = []
    n_rings = len(t_rings)
    for k, t in enumerate(t_rings):
        r_out = barrel_radius(t, r_head, r_bilge) + r_jitter
        # Gentle organic hand-hewn bow along intermediate rings
        if 0 < k < n_rings - 1:
            r_out += rng.uniform(-0.0014, 0.0014)
        r_in = r_out - stave_t
        if k == 0:
            z = 0.0
        elif k == n_rings - 1:
            z = H + z_top_jitter
        else:
            z = t * H

        # Taper the angular gap slightly inward on inner face so staves wedge tightly like real cooperage
        ca0, sa0 = math.cos(a0), math.sin(a0)
        ca1, sa1 = math.cos(a1), math.sin(a1)

        v_o0 = bm.verts.new((ca0 * r_out, sa0 * r_out, z))
        v_o1 = bm.verts.new((ca1 * r_out, sa1 * r_out, z))
        v_i1 = bm.verts.new((ca1 * r_in, sa1 * r_in, z))
        v_i0 = bm.verts.new((ca0 * r_in, sa0 * r_in, z))
        rings.append((v_o0, v_o1, v_i1, v_i0))

    created_verts = [v for r in rings for v in r]
    for k in range(n_rings - 1):
        o0, o1, i1, i0 = rings[k]
        no0, no1, ni1, ni0 = rings[k + 1]
        # Outer face
        bm.faces.new((o0, o1, no1, no0))
        # Right seam face
        bm.faces.new((o1, i1, ni1, no1))
        # Inner face
        bm.faces.new((i1, i0, ni0, ni1))
        # Left seam face
        bm.faces.new((i0, o0, no0, ni0))

    # Bottom cap (z = 0) & top chime cap (z = H)
    b_o0, b_o1, b_i1, b_i0 = rings[0]
    t_o0, t_o1, t_i1, t_i0 = rings[-1]
    bm.faces.new((b_o0, b_i0, b_i1, b_o1))
    bm.faces.new((t_o0, t_o1, t_i1, t_i0))

    assign_faces_mat(bm, created_verts, mat_index)
    return created_verts


def add_head_planks(bm, z_center, head_t, r_croze, n_planks, gap, rng):
    """Build recessed coopered barrel head from n_planks horizontal oak boards clipped to circle r_croze."""
    span = 2.0 * r_croze
    pitch = span / n_planks
    z0_base = z_center - head_t * 0.5
    z1_base = z_center + head_t * 0.5

    for idx in range(n_planks):
        y0 = -r_croze + idx * pitch + gap * 0.5
        y1 = -r_croze + (idx + 1) * pitch - gap * 0.5
        if y1 <= y0 + 0.004:
            continue

        # Sample chord arc along both ends of the plank so it seats cleanly into the circular croze groove
        # Use 3 Y samples per plank edge for outer planks so circular arc is crisp without excess tris
        y_mid = 0.5 * (y0 + y1)
        ys = [y0, y_mid, y1]
        dz = rng.uniform(-0.0014, 0.0014)
        z0 = z0_base + dz
        z1 = z1_base + dz

        pts_2d = []
        # Right arc (+X) from y0 -> y1
        for y in ys:
            yy = max(-r_croze * 0.999, min(r_croze * 0.999, y))
            x = math.sqrt(max(1e-6, r_croze * r_croze - yy * yy))
            pts_2d.append((x, yy))
        # Left arc (-X) from y1 -> y0
        for y in reversed(ys):
            yy = max(-r_croze * 0.999, min(r_croze * 0.999, y))
            x = -math.sqrt(max(1e-6, r_croze * r_croze - yy * yy))
            pts_2d.append((x, yy))

        bot_ring = [bm.verts.new((px, py, z0)) for px, py in pts_2d]
        top_ring = [bm.verts.new((px, py, z1)) for px, py in pts_2d]
        n = len(pts_2d)

        mat_idx = idx % 2  # Alternate wood_oak_aged and wood_oak
        f_bot = bm.faces.new(list(reversed(bot_ring)))
        f_top = bm.faces.new(top_ring)
        f_bot.material_index = mat_idx
        f_top.material_index = mat_idx
        for i in range(n):
            j = (i + 1) % n
            f_side = bm.faces.new((bot_ring[i], bot_ring[j], top_ring[j], top_ring[i]))
            f_side.material_index = mat_idx


def add_tapered_peg(bm, origin, axis_dir, length_in, length_out, r_in, r_out, segs=10):
    """Build a tapered wooden plug/peg embedded `length_in` behind origin and protruding `length_out` forward."""
    axis = axis_dir.normalized()
    up_ref = Vector((0.0, 0.0, 1.0)) if abs(axis.z) < 0.9 else Vector((1.0, 0.0, 0.0))
    u = axis.cross(up_ref).normalized()
    v = axis.cross(u).normalized()

    p_in = origin - axis * length_in
    p_out = origin + axis * length_out
    p_chamfer = origin + axis * (length_out + 0.0025)

    r0, r1, r2 = [], [], []
    for i in range(segs):
        a = (i / segs) * math.tau
        ca, sa = math.cos(a), math.sin(a)
        radial = u * ca + v * sa
        r0.append(bm.verts.new(p_in + radial * r_in))
        r1.append(bm.verts.new(p_out + radial * r_out))
        r2.append(bm.verts.new(p_chamfer + radial * (r_out * 0.84)))

    for i in range(segs):
        j = (i + 1) % segs
        bm.faces.new((r0[i], r0[j], r1[j], r1[i]))
        bm.faces.new((r1[i], r1[j], r2[j], r2[i]))
    bm.faces.new(list(reversed(r0)))
    bm.faces.new(r2)


def add_iron_hoop(bm, t_center, hoop_h, hoop_t, H, r_head, r_bilge, lap_angle, segs=24):
    """Build a tapered forged-iron hoop hugging the barrel slope, plus a riveted lap-joint overlap tab."""
    dt = (hoop_h * 0.5) / H
    t_bot = max(0.002, t_center - dt)
    t_top = min(0.998, t_center + dt)
    z_bot = t_bot * H
    z_top = t_top * H

    # Inset slightly (2 mm) into the staves so the hoop seats 0 mm across every stave seam
    r_in_b = barrel_radius(t_bot, r_head, r_bilge) - 0.002
    r_in_t = barrel_radius(t_top, r_head, r_bilge) - 0.002
    r_out_b = r_in_b + hoop_t + 0.002
    r_out_t = r_in_t + hoop_t + 0.002

    ring_ib, ring_ob, ring_ot, ring_it = [], [], [], []
    for i in range(segs):
        a = (i / segs) * math.tau
        ca, sa = math.cos(a), math.sin(a)
        ring_ib.append(bm.verts.new((ca * r_in_b, sa * r_in_b, z_bot)))
        ring_ob.append(bm.verts.new((ca * r_out_b, sa * r_out_b, z_bot)))
        ring_ot.append(bm.verts.new((ca * r_out_t, sa * r_out_t, z_top)))
        ring_it.append(bm.verts.new((ca * r_in_t, sa * r_in_t, z_top)))

    for i in range(segs):
        j = (i + 1) % segs
        bm.faces.new((ring_ob[i], ring_ob[j], ring_ot[j], ring_ot[i]))  # outer band
        bm.faces.new((ring_ib[j], ring_ib[i], ring_it[i], ring_it[j]))  # inner band
        bm.faces.new((ring_ot[i], ring_ot[j], ring_it[j], ring_it[i]))  # top rim
        bm.faces.new((ring_ib[i], ring_ib[j], ring_ob[j], ring_ob[i]))  # bottom rim

    # Forged overlap lap-joint tab wrapping ~16 deg of arc over the hoop
    lap_half = math.radians(8.5)
    lap_thick = 0.0038
    lap_angs = [lap_angle - lap_half, lap_angle, lap_angle + lap_half]
    lib, lob, lot, lit = [], [], [], []
    for a in lap_angs:
        ca, sa = math.cos(a), math.sin(a)
        # Overlap starts 1 mm inside hoop outer surface so it seats cleanly
        ri_b, ro_b = r_out_b - 0.001, r_out_b + lap_thick
        ri_t, ro_t = r_out_t - 0.001, r_out_t + lap_thick
        lib.append(bm.verts.new((ca * ri_b, sa * ri_b, z_bot - 0.0005)))
        lob.append(bm.verts.new((ca * ro_b, sa * ro_b, z_bot - 0.0005)))
        lot.append(bm.verts.new((ca * ro_t, sa * ro_t, z_top + 0.0005)))
        lit.append(bm.verts.new((ca * ri_t, sa * ri_t, z_top + 0.0005)))

    for i in range(len(lap_angs) - 1):
        j = i + 1
        bm.faces.new((lob[i], lob[j], lot[j], lot[i]))
        bm.faces.new((lib[j], lib[i], lit[i], lit[j]))
        bm.faces.new((lot[i], lot[j], lit[j], lit[i]))
        bm.faces.new((lib[i], lib[j], lob[j], lob[i]))
    # End caps of the lap tab
    bm.faces.new((lib[0], lob[0], lot[0], lit[0]))
    bm.faces.new((lob[-1], lib[-1], lit[-1], lot[-1]))

    # Two hammered rivets clamping the overlap lap joint
    r_mid = 0.5 * (r_out_b + r_out_t) + lap_thick
    z_mid = 0.5 * (z_bot + z_top)
    for da in (-math.radians(4.0), math.radians(4.0)):
        add_rivet_radial(bm, lap_angle + da, r_mid, z_mid, r_base=0.0072, height=0.0048)


def build_barrel(spec, mats):
    d = {k: v / 100.0 for k, v in spec["dimensions_cm"].items()}
    H = d["height"]
    r_bilge = d["bilge_r"]
    r_head = d["head_r"]
    n_staves = int(spec["dimensions_cm"]["stave_count"])
    stave_t = d["stave_t"]
    stave_gap = d["stave_gap"]
    head_recess = d["head_recess"]
    head_t = d["head_t"]
    n_head_planks = int(spec["dimensions_cm"]["head_planks"])
    head_gap = d["head_gap"]
    hoop_t = d["hoop_t"]
    chime_hoop_h = d["chime_hoop_h"]
    bilge_hoop_h = d["bilge_hoop_h"]
    bung_r = d["bung_r"]
    bung_protrude = d["bung_protrude"]
    spile_r = d["spile_r"]
    spile_protrude = d["spile_protrude"]

    rng = random.Random(20261205)
    parts = {}

    # 1. 18 individual curved oak staves resting strictly flat at z = 0
    bm = bmesh.new()
    d_theta = math.tau / n_staves
    half_gap_ang = stave_gap / (2.0 * r_bilge)
    # Offset so stave 0 centers cleanly on -Y (forward = -pi/2) for the bung plug
    base_angle = -math.pi * 0.5 - d_theta * 0.5
    t_rings = [0.0, 0.16, 0.34, 0.50, 0.66, 0.84, 1.0]

    for i in range(n_staves):
        a0 = base_angle + i * d_theta + half_gap_ang
        a1 = base_angle + (i + 1) * d_theta - half_gap_ang
        # Keep stave 0 (bung stave) clean radially; jitter others subtly for coopered authenticity
        r_jit = 0.0 if i == 0 else rng.uniform(-0.0016, 0.0016)
        z_jit = rng.uniform(-0.0018, 0.0018)
        # Mix 3 weathered oak shades across staves (0=wood_oak, 1=wood_oak_aged, 2=wood_trim)
        if i % 5 == 2:
            mat_idx = 2
        elif i % 2 == 1:
            mat_idx = 1
        else:
            mat_idx = 0
        add_curved_stave(bm, a0, a1, t_rings, H, r_head, r_bilge, stave_t, r_jit, z_jit, rng, mat_idx)

    # Crisp 1-segment edge bevel on stave seams & chime rim
    bevel_sharp(bm, 0.0020, segments=1, angle_deg=30.0)
    # Ensure bottom chime stays pinned at z = 0 after bevel
    for v in bm.verts:
        if v.co.z < 0.0:
            v.co.z = 0.0

    staves_obj = prop_kit.finalize_bmesh("staves", bm, mats["wood_oak"], bevel_width=0.0, auto_smooth_deg=35.0)
    staves_obj.data.materials.append(mats["wood_oak_aged"])
    staves_obj.data.materials.append(mats["wood_trim"])
    parts["staves"] = staves_obj

    # 2. Dark shadowed interior liner tucked behind stave seams and beneath the recessed heads
    bm = bmesh.new()
    liner_segs = n_staves
    liner_ts = [0.068, 0.28, 0.50, 0.72, 0.930]
    liner_rings = []
    for t in liner_ts:
        r = barrel_radius(t, r_head, r_bilge) - stave_t * 0.52
        z = t * H
        ring = []
        for i in range(liner_segs):
            a = base_angle + (i + 0.5) * d_theta
            ring.append(bm.verts.new((math.cos(a) * r, math.sin(a) * r, z)))
        liner_rings.append(ring)
    for k in range(len(liner_rings) - 1):
        r0, r1 = liner_rings[k], liner_rings[k + 1]
        for i in range(liner_segs):
            j = (i + 1) % liner_segs
            bm.faces.new((r0[i], r0[j], r1[j], r1[i]))
    bm.faces.new(list(reversed(liner_rings[0])))
    bm.faces.new(liner_rings[-1])
    parts["inner_liner"] = prop_kit.finalize_bmesh("inner_liner", bm, mats["wood_core"], bevel_width=0.0)

    # 3. Recessed upper coopered oak head (5 individual chamfered boards seated in croze groove)
    z_top_head = H - head_recess
    t_top_head = z_top_head / H
    r_croze_top = barrel_radius(t_top_head, r_head, r_bilge) - stave_t * 0.35
    bm = bmesh.new()
    add_head_planks(bm, z_top_head - head_t * 0.5, head_t, r_croze_top, n_head_planks, head_gap, rng)
    bevel_sharp(bm, 0.0018, segments=1, angle_deg=35.0)
    top_head_obj = prop_kit.finalize_bmesh("top_head", bm, mats["wood_oak_aged"], bevel_width=0.0)
    top_head_obj.data.materials.append(mats["wood_oak"])
    parts["top_head"] = top_head_obj

    # 4. Recessed lower coopered oak head (seated inside bottom chime)
    z_bot_head = head_recess
    t_bot_head = z_bot_head / H
    r_croze_bot = barrel_radius(t_bot_head, r_head, r_bilge) - stave_t * 0.35
    bm = bmesh.new()
    add_head_planks(bm, z_bot_head + head_t * 0.5, head_t, r_croze_bot, n_head_planks, head_gap, rng)
    bot_head_obj = prop_kit.finalize_bmesh("bottom_head", bm, mats["wood_oak_aged"], bevel_width=0.0)
    bot_head_obj.data.materials.append(mats["wood_oak"])
    parts["bottom_head"] = bot_head_obj

    # 5. Tapered oak bung plug driven into the front bilge stave (-Y, z = 0.50 m)
    bm = bmesh.new()
    add_tapered_peg(
        bm,
        origin=Vector((0.0, -r_bilge, H * 0.50)),
        axis_dir=Vector((0.0, -1.0, 0.0)),
        length_in=0.022,
        length_out=bung_protrude,
        r_in=bung_r * 0.86,
        r_out=bung_r,
        segs=10,
    )
    parts["bung_plug"] = prop_kit.finalize_bmesh("bung_plug", bm, mats["wood_trim"], bevel_width=0.0)

    # 6. Small tapered oak vent spile peg set off-center in the recessed top head
    bm = bmesh.new()
    add_tapered_peg(
        bm,
        origin=Vector((0.105, -0.055, z_top_head)),
        axis_dir=Vector((0.04, -0.03, 1.0)),
        length_in=0.016,
        length_out=spile_protrude,
        r_in=spile_r * 0.78,
        r_out=spile_r,
        segs=8,
    )
    parts["spile_peg"] = prop_kit.finalize_bmesh("spile_peg", bm, mats["wood_trim"], bevel_width=0.0)

    # 7. Four forged-iron tapered cooper hoops with staggered riveted lap joints
    bm = bmesh.new()
    hoop_specs = [
        (0.068, chime_hoop_h, math.radians(-42.0)),
        (0.300, bilge_hoop_h, math.radians(52.0)),
        (0.700, bilge_hoop_h, math.radians(-132.0)),
        (0.932, chime_hoop_h, math.radians(142.0)),
    ]
    for t_c, h_h, lap_a in hoop_specs:
        add_iron_hoop(bm, t_c, h_h, hoop_t, H, r_head, r_bilge, lap_a, segs=24)

    parts["iron_hoops"] = prop_kit.finalize_bmesh("iron_hoops", bm, mats["iron_forged"], bevel_width=0.0, auto_smooth_deg=35.0)

    return parts


def main():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    strict = "--strict" in argv
    no_render = "--no-render" in argv
    no_bake = "--no-bake" in argv

    bpy.ops.wm.read_factory_settings(use_empty=True)
    spec = prop_kit.load_spec(HERE)
    mats = prop_kit.build_materials(spec)
    parts = build_barrel(spec, mats)

    report = prop_kit.check_assembly(parts, spec)

    print(f"\n=== Assembly Report: {report['id']} ===")
    print(f"Bounds (m): actual={report['bounds_m']['actual']} expected={report['bounds_m']['expected']}")
    print(f"Origin:     cx={report['origin']['center_x']} cy={report['origin']['center_y']} z0={report['origin']['base_z']}")
    print(f"Triangles:  {report['total_tris']} / {report['tri_budget']}  |  Max gap: {report['max_part_gap_mm']:.2f} mm")
    print(f"{'Part':22s} {'Parent':28s} {'Tris':>6s}  {'Size (cm)':20s} {'Gap(mm)':>8s}  Status")
    for p in report["parts"]:
        par_str = p["parent"] if isinstance(p["parent"], str) else ",".join(p["parent"])
        sz_str = f"{p['size_cm'][0]:.1f}x{p['size_cm'][1]:.1f}x{p['size_cm'][2]:.1f}"
        status = "OK" if p["ok"] else "FAIL"
        print(f"{p['id']:22s} {par_str:28s} {p['tris']:6d}  {sz_str:20s} {p['gap_mm']:8.2f}  {status}")

    if report["failures"]:
        print("\nFAILURES:")
        for f in report["failures"]:
            print(f"  - {f}")

    if not no_bake:
        hero, export_info = prop_kit.bake_and_export(parts, spec, HERE)
        report["export"] = export_info
        print(
            f"\nExported lod0.glb ({export_info['lod0']['tris']} tris, {export_info['lod0']['bytes'] // 1024} KB) "
            f"and lod1.glb ({export_info['lod1']['tris']} tris, {export_info['lod1']['bytes'] // 1024} KB)"
        )
        if not no_render:
            preview = prop_kit.render_preview_sheet(hero, HERE)
            report["preview"] = os.path.basename(preview)
            print(f"Rendered preview sheet: {preview}")

    report_path = os.path.join(HERE, "report.json")
    with open(report_path, "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2)
    print(f"Wrote {report_path}")

    if strict and not report["ok"]:
        sys.exit(1)


if __name__ == "__main__":
    main()
