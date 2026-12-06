# Headless Blender bmesh builder for the Knightly Arming Sword hero weapon.
# Reads every dimension from parts.json, runs strict 0 mm gap + grip-origin + mesh QA checks,
# bakes 1K PBR maps (albedo, ORM, tangent normal), exports lod0.glb & lod1.glb,
# and renders preview.png (Front | Side | 3/4 Hero).
#
# Coordinate contract (matches packages/stage/src/figures/weapons.ts and hold.ts):
#   - Origin (0, 0, 0) = exact center of grip (mean radius 1.42 cm)
#   - Blade runs along +Z in Blender -> +Y in glTF/Three.js
#   - Crossguard spans +-X in Blender -> +-X in glTF/Three.js
#   - Blade flats face +-Y in Blender -> +-Z in glTF/Three.js
#
# Run:
#   pnpm props:build arming-sword [--check] [--no-render]

import json
import math
import os
import sys

import bmesh
import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
PROPS_DIR = os.path.dirname(HERE)
if PROPS_DIR not in sys.path:
    sys.path.insert(0, PROPS_DIR)

import prop_kit


def loft_rings(bm, rings, cap_start=True, cap_end=True, tip_end=None):
    """Build a watertight manifold loft through equal-length rings of Vectors."""
    vrings = [[bm.verts.new(pt) for pt in ring] for ring in rings]
    n = len(vrings[0])
    for i in range(len(vrings) - 1):
        r0, r1 = vrings[i], vrings[i + 1]
        for k in range(n):
            kn = (k + 1) % n
            bm.faces.new((r0[k], r0[kn], r1[kn], r1[k]))

    if cap_start:
        c0 = sum(rings[0], Vector((0.0, 0.0, 0.0))) / n
        vc = bm.verts.new(c0)
        r0 = vrings[0]
        for k in range(n):
            kn = (k + 1) % n
            bm.faces.new((vc, r0[kn], r0[k]))

    if tip_end is not None:
        vt = bm.verts.new(tip_end)
        rl = vrings[-1]
        for k in range(n):
            kn = (k + 1) % n
            bm.faces.new((rl[k], rl[kn], vt))
    elif cap_end:
        c1 = sum(rings[-1], Vector((0.0, 0.0, 0.0))) / n
        vc = bm.verts.new(c1)
        rl = vrings[-1]
        for k in range(n):
            kn = (k + 1) % n
            bm.faces.new((rl[k], rl[kn], vc))


def build_grip(d, mat):
    """Oval-barrel cord-wrapped leather grip centered at (0, 0, 0)."""
    bm = bmesh.new()
    length = d["grip_len"] / 100.0
    rx0 = d["grip_rx"] / 100.0
    ry0 = d["grip_ry"] / 100.0
    segs = 14
    steps = 28
    rings = []
    for i in range(steps + 1):
        u = i / steps
        z = (u - 0.5) * length
        # Barrel swell + central waist riser + cord ribs that fade smoothly at both collars
        end_fade = math.sin(math.pi * u) ** 0.55
        barrel = 1.0 + 0.08 * math.sin(math.pi * u)
        waist = 0.0017 * math.exp(-(((u - 0.5) / 0.055) ** 2))
        ribs = 0.00075 * math.sin(u * math.pi * 2.0 * 9.0) * end_fade
        rx = rx0 * barrel + waist + ribs
        ry = ry0 * barrel + waist + ribs
        ring = []
        for k in range(segs):
            a = (k / segs) * math.pi * 2.0
            ring.append(Vector((math.cos(a) * rx, math.sin(a) * ry, z)))
        rings.append(ring)
    loft_rings(bm, rings, cap_start=True, cap_end=True)
    return prop_kit.finalize_bmesh("grip", bm, mat, bevel_width=0.0, auto_smooth_deg=52.0)


def build_ferrules(d, mat):
    """Upper and lower forged steel collars seating the grip cleanly into guard and pommel."""
    bm = bmesh.new()
    half_g = (d["grip_len"] / 100.0) * 0.5
    rx0 = d["grip_rx"] / 100.0
    ry0 = d["grip_ry"] / 100.0
    segs = 14

    def add_collar(z0, z1, scale_lo, scale_hi):
        profiles = [
            (z0, scale_lo * 0.94),
            (z0 + (z1 - z0) * 0.18, scale_lo),
            (z0 + (z1 - z0) * 0.82, scale_hi),
            (z1, scale_hi * 0.96),
        ]
        rings = []
        for z, sc in profiles:
            ring = []
            for k in range(segs):
                a = (k / segs) * math.pi * 2.0
                ring.append(Vector((math.cos(a) * rx0 * sc, math.sin(a) * ry0 * sc, z)))
            rings.append(ring)
        loft_rings(bm, rings, cap_start=True, cap_end=True)

    # Upper collar (meets crossguard underside at z = 0.073..0.081)
    add_collar(half_g - 0.007, half_g + 0.006, 1.07, 1.15)
    # Lower collar (meets wheel pommel top at z = -0.079..-0.068)
    add_collar(-half_g - 0.004, -half_g + 0.007, 1.10, 1.05)
    return prop_kit.finalize_bmesh("ferrules", bm, mat, bevel_width=0.0, auto_smooth_deg=34.0)


def build_crossguard(d, mat):
    """Swept octagonal forged steel crossguard built as one continuous manifold loft along X."""
    bm = bmesh.new()
    half_w = (d["guard_w"] / 100.0) * 0.5
    gz = d["guard_z"] / 100.0

    # Symmetric X stations from -half_w to +half_w: (u in [-1, 1], half_y, z_bot_off, z_top_off)
    half_stations = [
        (0.00, 0.0145, -0.0135, 0.0175),  # central shield ecusson peaking slightly onto blade
        (0.11, 0.0140, -0.0130, 0.0155),
        (0.20, 0.0124, -0.0110, 0.0115),  # transition from ecusson into quillon arms
        (0.32, 0.0096, -0.0080, 0.0082),
        (0.52, 0.0084, -0.0068, 0.0068),  # slender octagonal waist
        (0.74, 0.0088, -0.0072, 0.0074),
        (0.86, 0.0108, -0.0098, 0.0102),  # flared finial shoulder
        (0.94, 0.0116, -0.0110, 0.0112),  # finial crown
        (1.00, 0.0078, -0.0072, 0.0074),  # chamfered terminal face
    ]
    stations = [(-u, hy, zb, zt) for u, hy, zb, zt in reversed(half_stations[1:])] + half_stations

    # 8-point chamfered octagon normalized in (y, z)
    oct_pts = [
        (1.00, -0.44),
        (1.00, 0.44),
        (0.46, 1.00),
        (-0.46, 1.00),
        (-1.00, 0.44),
        (-1.00, -0.44),
        (-0.46, -1.00),
        (0.46, -1.00),
    ]

    rings = []
    for u, hy, zb, zt in stations:
        x = u * half_w
        # Gentle knightly upward curve toward the blade
        curve = 0.85 * (x * x)
        zc = gz + curve
        ring = []
        for oy, oz in oct_pts:
            y = oy * hy
            z = zc + (oz * zt if oz >= 0 else -oz * zb)
            ring.append(Vector((x, y, z)))
        rings.append(ring)

    loft_rings(bm, rings, cap_start=True, cap_end=True)
    return prop_kit.finalize_bmesh("crossguard", bm, mat, bevel_width=0.0, auto_smooth_deg=26.0)


def build_blade(d, mat):
    """Oakeshott Type XII honed steel blade with real sculpted fuller and diamond-ridge point."""
    bm = bmesh.new()
    z0 = d["blade_base_z"] / 100.0
    length = d["blade_len"] / 100.0
    w0 = d["blade_base_half_w"] / 100.0
    t0 = d["blade_base_half_t"] / 100.0

    # Carefully placed longitudinal stations: dense across fuller termination and spear-point sweep
    us = [
        0.00, 0.04, 0.12, 0.24, 0.36, 0.48, 0.58,
        0.63, 0.67, 0.71, 0.75, 0.80, 0.85, 0.90, 0.94, 0.975,
    ]
    rings = []
    for u in us:
        z = z0 + u * length
        # Straight-tapered cutting body to u=0.72, then smooth ogival spear point
        if u <= 0.72:
            w = w0 * (1.0 - 0.28 * (u / 0.72))
        else:
            p = (u - 0.72) / 0.28
            w = w0 * 0.72 * max(0.04, 1.0 - (p ** 1.55))

        # Authentic distal taper (stiff near guard, agile near point)
        t_ridge = t0 * (1.0 - 0.58 * u)

        # Fuller runs from u=0.02..0.62 and smoothly closes into a crisp diamond central ridge
        if u < 0.02:
            fuller_fac = 0.35
        elif u <= 0.58:
            fuller_fac = 1.0
        elif u <= 0.70:
            s = (u - 0.58) / 0.12
            fuller_fac = 0.5 * (1.0 + math.cos(math.pi * s))
        else:
            fuller_fac = 0.0

        # Cross-section geometry:
        #   fuller_fac = 1 -> recessed central channel between two raised bevel shoulders
        #   fuller_fac = 0 -> crisp diamond spine along the center
        w_sh = w * (0.42 * fuller_fac + 0.14 * (1.0 - fuller_fac))
        w_fl = w * (0.20 * fuller_fac + 0.04 * (1.0 - fuller_fac))
        t_fl = t_ridge * (0.52 * fuller_fac + 1.08 * (1.0 - fuller_fac))

        # 10-point CCW cross-section in XY
        ring = [
            Vector((w, 0.0, z)),
            Vector((w_sh, t_ridge, z)),
            Vector((w_fl, t_fl, z)),
            Vector((-w_fl, t_fl, z)),
            Vector((-w_sh, t_ridge, z)),
            Vector((-w, 0.0, z)),
            Vector((-w_sh, -t_ridge, z)),
            Vector((-w_fl, -t_fl, z)),
            Vector((w_fl, -t_fl, z)),
            Vector((w_sh, -t_ridge, z)),
        ]
        rings.append(ring)

    tip = Vector((0.0, 0.0, z0 + length))
    loft_rings(bm, rings, cap_start=True, cap_end=False, tip_end=tip)
    return prop_kit.finalize_bmesh("blade", bm, mat, bevel_width=0.0, auto_smooth_deg=22.0)


def build_pommel(d, mat):
    """Chamfered Type H/J wheel pommel with recessed circular bosses on both flats."""
    bm = bmesh.new()
    cz = d["pommel_center_z"] / 100.0
    rad = d["pommel_r"] / 100.0
    ht = d["pommel_half_t"] / 100.0
    segs = 20

    # Revolve profile around Y axis: (radius_in_xz, y_coord) from -Y boss through rim to +Y boss
    profile = [
        (rad * 0.42, -ht * 0.62),  # recessed -Y boss face
        (rad * 0.56, -ht * 0.98),  # raised inner ring step (-Y)
        (rad * 0.68, -ht * 1.00),  # outer bevel shoulder (-Y)
        (rad * 1.00, -ht * 0.34),  # chamfered rim (-Y)
        (rad * 1.00, ht * 0.34),   # chamfered rim (+Y)
        (rad * 0.68, ht * 1.00),   # outer bevel shoulder (+Y)
        (rad * 0.56, ht * 0.98),   # raised inner ring step (+Y)
        (rad * 0.42, ht * 0.62),   # recessed +Y boss face
    ]
    rings = []
    for r, y in profile:
        ring = []
        for k in range(segs):
            a = (k / segs) * math.pi * 2.0
            ring.append(Vector((math.cos(a) * r, y, cz + math.sin(a) * r)))
        rings.append(ring)
    loft_rings(bm, rings, cap_start=True, cap_end=True)
    return prop_kit.finalize_bmesh("pommel", bm, mat, bevel_width=0.0, auto_smooth_deg=32.0)


def build_peen_block(d, mat):
    """Small faceted octagonal tang peen cap seated at the bottom of the wheel pommel."""
    bm = bmesh.new()
    cz = d["pommel_center_z"] / 100.0
    rad = d["pommel_r"] / 100.0
    z_top = cz - rad + 0.002  # seats 2 mm inside pommel rim
    z_bot = cz - rad - 0.0065
    segs = 8
    profiles = [
        (z_top, 0.0078, 0.0068),
        (z_top - 0.0022, 0.0082, 0.0072),
        (z_bot + 0.0018, 0.0060, 0.0052),
        (z_bot, 0.0036, 0.0032),
    ]
    rings = []
    for z, rx, ry in profiles:
        ring = []
        for k in range(segs):
            a = ((k + 0.5) / segs) * math.pi * 2.0
            ring.append(Vector((math.cos(a) * rx, math.sin(a) * ry, z)))
        rings.append(ring)
    loft_rings(bm, rings, cap_start=True, cap_end=True)
    return prop_kit.finalize_bmesh("peen_block", bm, mat, bevel_width=0.0, auto_smooth_deg=26.0)


def build_arming_sword(spec, mats):
    d = spec["dimensions_cm"]
    return {
        "grip": build_grip(d, mats["grip_leather"]),
        "ferrules": build_ferrules(d, mats["hilt_steel"]),
        "crossguard": build_crossguard(d, mats["hilt_steel"]),
        "blade": build_blade(d, mats["blade_steel"]),
        "pommel": build_pommel(d, mats["hilt_steel"]),
        "peen_block": build_peen_block(d, mats["hilt_steel"]),
    }


def main():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    strict = "--strict" in argv
    no_render = "--no-render" in argv
    no_bake = "--no-bake" in argv

    bpy.ops.wm.read_factory_settings(use_empty=True)
    spec = prop_kit.load_spec(HERE)
    mats = prop_kit.build_materials(spec)
    parts = build_arming_sword(spec, mats)

    # 1. Run measured assembly + grip-origin + mesh QA checks BEFORE joining/baking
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

    if report.get("warnings"):
        print("\nWARNINGS:")
        for w in report["warnings"]:
            print(f"  - {w}")

    if report["failures"]:
        print("\nFAILURES:")
        for f in report["failures"]:
            print(f"  - {f}")

    # 2. Bake 1K PBR textures and export lod0.glb + lod1.glb
    if not no_bake:
        hero, export_info = prop_kit.bake_and_export(parts, spec, HERE)
        report["export"] = export_info
        uv = export_info.get("uv", {})
        print(
            f"\nExported lod0.glb ({export_info['lod0']['tris']} tris, {export_info['lod0']['bytes'] // 1024} KB) "
            f"and lod1.glb ({export_info['lod1']['tris']} tris, {export_info['lod1']['bytes'] // 1024} KB) "
            f"| UV coverage {uv.get('uv_coverage_pct', 0)}% (overlap {uv.get('uv_overlap_pct', 0)}%)"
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
