# Headless Blender bmesh builder for Covert Cargo's Relic Strongbox.
# Reads every dimension from parts.json, runs the 0 mm assembly gap & budget checks,
# bakes 1K PBR maps (albedo, ORM, tangent normal), exports lod0.glb & lod1.glb,
# and renders preview.png (Front | Side | 3/4 Hero).
#
# Run:
#   /Applications/Blender.app/Contents/MacOS/Blender -b -P asset-library/props/strongbox/build.py -- [--strict] [--no-render]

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


def add_box(bm, cx, cy, cz, sx, sy, sz, rx=0.0, ry=0.0, rz=0.0, mat_index=0):
    """Append an axis-aligned or slightly tilted box into bmesh bm with material slot `mat_index`."""
    mat = (
        Matrix.Translation((cx, cy, cz))
        @ Matrix.Rotation(rz, 4, "Z")
        @ Matrix.Rotation(ry, 4, "Y")
        @ Matrix.Rotation(rx, 4, "X")
        @ Matrix.Diagonal((sx, sy, sz, 1.0))
    )
    res = bmesh.ops.create_cube(bm, size=1.0, matrix=mat)
    if mat_index != 0:
        vset = set(res["verts"])
        for f in bm.faces:
            if all(v in vset for v in f.verts):
                f.material_index = mat_index
    return res["verts"]


def distress_timber(bm, rng, cuts=2, wobble=0.0035, chip_chance=0.22, chip_depth=0.007, lock_z_zero=False):
    """Subdivide long timber edges and apply subtle hand-hewn warp, gouges, and edge notches."""
    long_edges = [e for e in bm.edges if e.calc_length() > 0.22]
    if long_edges and cuts > 0:
        bmesh.ops.subdivide_edges(bm, edges=long_edges, cuts=cuts, use_grid_fill=False)
    for v in bm.verts:
        if lock_z_zero and v.co.z < 0.002:
            continue
        # Gentle organic hand-hewn bow/waviness
        dx = rng.uniform(-wobble, wobble)
        dy = rng.uniform(-wobble, wobble)
        dz = rng.uniform(-wobble * 0.65, wobble * 0.65)
        # Occasional sharper chipped notch/dent pushed inward toward box center
        if rng.random() < chip_chance:
            inward = Vector((-v.co.x, -v.co.y, 0.0))
            if inward.length > 1e-4:
                inward.normalize()
                mag = rng.uniform(chip_depth * 0.5, chip_depth)
                dx += inward.x * mag
                dy += inward.y * mag
                dz -= rng.uniform(0.0, chip_depth * 0.45)
        v.co.x += dx
        v.co.y += dy
        v.co.z += dz


def bevel_current(bm, width, segments=1):
    """Bevel sharp edges currently in `bm` (call BEFORE appending rivets or torus rings)."""
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    sharp = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0.0) > math.radians(25.0)]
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


def add_rivet(bm, cx, cy, cz, normal_axis, sign, radius=0.011, height=0.0065):
    """Add a low-poly 4-sided hammered forge nail head (6 tris) sitting flush on an iron strap."""
    segs = 4
    if normal_axis == "Z":
        rot = Matrix.Identity(4) if sign > 0 else Matrix.Rotation(math.pi, 4, "X")
    elif normal_axis == "Y":
        rot = Matrix.Rotation(-math.pi / 2, 4, "X") if sign > 0 else Matrix.Rotation(math.pi / 2, 4, "X")
    else:  # X
        rot = Matrix.Rotation(math.pi / 2, 4, "Y") if sign > 0 else Matrix.Rotation(-math.pi / 2, 4, "Y")

    embed = -0.001
    r_base = radius
    r_top = radius * 0.56
    ring0, ring1 = [], []
    for i in range(segs):
        a = (i / segs) * math.tau
        ca, sa = math.cos(a), math.sin(a)
        p0 = Vector((cx, cy, cz)) + (rot @ Vector((ca * r_base, sa * r_base, embed)))
        p1 = Vector((cx, cy, cz)) + (rot @ Vector((ca * r_top, sa * r_top, height)))
        ring0.append(bm.verts.new(p0))
        ring1.append(bm.verts.new(p1))

    for i in range(segs):
        j = (i + 1) % segs
        bm.faces.new((ring0[i], ring0[j], ring1[j], ring1[i]))
    bm.faces.new(ring1)


def add_torus_ring(bm, center, major_r, minor_r, axis="X", major_segs=14, minor_segs=6):
    """Build a clean octagonal/hexagonal forged iron ring centered at `center`."""
    cx, cy, cz = center
    if axis == "X":
        rot = Matrix.Rotation(math.pi / 2, 4, "Y")
    elif axis == "Y":
        rot = Matrix.Rotation(math.pi / 2, 4, "X")
    else:
        rot = Matrix.Identity(4)

    rings = []
    for i in range(major_segs):
        u = (i / major_segs) * math.tau
        cu, su = math.cos(u), math.sin(u)
        ring = []
        for j in range(minor_segs):
            v = (j / minor_segs) * math.tau
            r = major_r + minor_r * math.cos(v)
            local = Vector((r * cu, r * su, minor_r * math.sin(v)))
            p = Vector((cx, cy, cz)) + (rot @ local)
            ring.append(bm.verts.new(p))
        rings.append(ring)

    for i in range(major_segs):
        ni = (i + 1) % major_segs
        for j in range(minor_segs):
            nj = (j + 1) % minor_segs
            bm.faces.new((rings[i][j], rings[ni][j], rings[ni][nj], rings[i][nj]))


def build_strongbox(spec, mats):
    d = {k: v / 100.0 for k, v in spec["dimensions_cm"].items()}
    rng = random.Random(42)

    W = d["core_w"]  # 1.24
    D = d["core_d"]  # 0.80
    skid_h = d["skid_h"]  # 0.06
    skid_w = d["skid_w"]  # 0.12
    skid_l = d["skid_l"]  # 0.84
    skid_x = d["skid_x"]  # 0.43
    Hb = d["body_h"]  # 0.56
    Hrim = d["lid_rim_h"]  # 0.07
    Hl = d["lid_side_h"]  # 0.12
    Htop = d["lid_top_h"]  # 0.038
    pt = d["plank_t"]  # 0.032
    pgap = d["plank_gap"]  # 0.006
    bw = d["batten_w"]  # 0.084
    bt = d["batten_t"]  # 0.028
    it = d["iron_t"]  # 0.010
    sw = d["strap_w"]  # 0.062

    n_body = int(spec["dimensions_cm"]["body_plank_count"])
    n_lid = int(spec["dimensions_cm"]["lid_plank_count"])
    n_top = int(spec["dimensions_cm"]["top_plank_count"])

    z_skid_top = skid_h
    z_body_top = z_skid_top + Hb  # 0.62
    z_rim_top = z_body_top + Hrim  # 0.69
    z_lid_top = z_rim_top + Hl  # 0.81
    z_cap_top = z_lid_top + Htop  # 0.848

    # Core outer face before planks
    core_w = W - 2 * pt
    core_d = D - 2 * pt
    half_w = W * 0.5
    half_d = D * 0.5

    parts = {}

    # 1. Skids (grounded at z = 0)
    bm = bmesh.new()
    for sx in (-1, 1):
        add_box(bm, sx * skid_x, 0.0, skid_h * 0.5, skid_w, skid_l, skid_h)
    parts["skids"] = prop_kit.finalize_bmesh("skids", bm, mats["wood_trim"], bevel_width=0.006, bevel_segments=1)

    # 2. Dark inner core seated flush on skids (z = skid_h to z_lid_top)
    bm = bmesh.new()
    core_h = z_lid_top - z_skid_top
    add_box(bm, 0.0, 0.0, z_skid_top + core_h * 0.5, core_w + 0.004, core_d + 0.004, core_h)
    parts["inner_core"] = prop_kit.finalize_bmesh("inner_core", bm, mats["wood_core"], bevel_width=0.0)

    # 3. Body planks (4 courses on front/back and left/right, mixed salvaged oak planks + hand-hewn distress)
    bm = bmesh.new()
    bh = Hb / n_body
    for i in range(n_body):
        zc = z_skid_top + (i + 0.5) * bh
        ph = bh - pgap
        for sy in (-1, 1):
            proud = rng.uniform(-0.003, 0.0045)
            tilt = rng.uniform(-0.006, 0.006)
            m_idx = 1 if (i + (1 if sy > 0 else 0)) % 2 == 1 else 0
            add_box(bm, 0.0, sy * (half_d - pt * 0.5 + proud), zc, W, pt, ph, ry=tilt, mat_index=m_idx)
        for sx in (-1, 1):
            proud = rng.uniform(-0.003, 0.0045)
            tilt = rng.uniform(-0.006, 0.006)
            m_idx = 1 if (i + (1 if sx > 0 else 0)) % 2 == 0 else 0
            add_box(bm, sx * (half_w - pt * 0.5 + proud), 0.0, zc, pt, D - 2 * pt + 0.004, ph, rx=tilt, mat_index=m_idx)
    distress_timber(bm, rng, cuts=2, wobble=0.003, chip_chance=0.22, chip_depth=0.0065)
    parts["body_planks"] = prop_kit.finalize_bmesh("body_planks", bm, mats["wood_oak"], bevel_width=0.0045, bevel_segments=1)
    parts["body_planks"].data.materials.append(mats["wood_oak_aged"])

    # 4. Vertical corner posts wrapping the 4 corners of the body (chipped vertical edges)
    bm = bmesh.new()
    post_z = z_skid_top + Hb * 0.5
    for sx in (-1, 1):
        for sy in (-1, 1):
            add_box(bm, sx * (half_w - bw * 0.5 + bt), sy * (half_d + bt * 0.5 - 0.002), post_z, bw + bt, bt + 0.002, Hb)
            add_box(bm, sx * (half_w + bt * 0.5 - 0.002), sy * (half_d - bw * 0.5), post_z, bt + 0.002, bw, Hb)
    distress_timber(bm, rng, cuts=1, wobble=0.0028, chip_chance=0.26, chip_depth=0.007)
    parts["corner_posts"] = prop_kit.finalize_bmesh("corner_posts", bm, mats["wood_trim"], bevel_width=0.0045, bevel_segments=1)

    # 5. Mid battens on front (-Y) and back (+Y)
    bm = bmesh.new()
    for sy in (-1, 1):
        for bx in (-0.30, 0.0, 0.30):
            w_cur = bw * 1.15 if bx == 0.0 else bw
            add_box(bm, bx, sy * (half_d + bt * 0.5 - 0.002), post_z, w_cur, bt + 0.002, Hb - 0.004)
    distress_timber(bm, rng, cuts=1, wobble=0.0022, chip_chance=0.20, chip_depth=0.005)
    parts["mid_battens"] = prop_kit.finalize_bmesh("mid_battens", bm, mats["wood_trim"], bevel_width=0.0045, bevel_segments=1)

    # 6. Lid rim collar (proud frame separating body from lid, chewed corners from dock handling)
    bm = bmesh.new()
    rim_out = bt + 0.014
    rim_w = W + 2 * rim_out
    rim_d = D + 2 * rim_out
    rim_thick = pt + rim_out
    rim_z = z_body_top + Hrim * 0.5
    for sy in (-1, 1):
        add_box(bm, 0.0, sy * (half_d + rim_out - rim_thick * 0.5), rim_z, rim_w, rim_thick, Hrim)
    for sx in (-1, 1):
        add_box(bm, sx * (half_w + rim_out - rim_thick * 0.5), 0.0, rim_z, rim_thick, rim_d - 2 * rim_thick + 0.004, Hrim)
    distress_timber(bm, rng, cuts=2, wobble=0.0032, chip_chance=0.28, chip_depth=0.008)
    parts["lid_rim"] = prop_kit.finalize_bmesh("lid_rim", bm, mats["wood_trim"], bevel_width=0.0055, bevel_segments=1)

    # 7. Lid side planks (2 courses above lid_rim)
    bm = bmesh.new()
    lh = Hl / n_lid
    for i in range(n_lid):
        zc = z_rim_top + (i + 0.5) * lh
        ph = lh - pgap * 0.8
        for sy in (-1, 1):
            add_box(bm, 0.0, sy * (half_d - pt * 0.5), zc, W, pt, ph, mat_index=i % 2)
        for sx in (-1, 1):
            add_box(bm, sx * (half_w - pt * 0.5), 0.0, zc, pt, D - 2 * pt + 0.004, ph, mat_index=(i + 1) % 2)
    distress_timber(bm, rng, cuts=1, wobble=0.0024, chip_chance=0.18, chip_depth=0.005)
    parts["lid_sides"] = prop_kit.finalize_bmesh("lid_sides", bm, mats["wood_oak"], bevel_width=0.004, bevel_segments=1)
    parts["lid_sides"].data.materials.append(mats["wood_oak_aged"])

    # 8. Lid top planks (5 overhanging weathered oak planks with chipped edges & varied tone)
    bm = bmesh.new()
    top_w = W + 2 * bt + 0.04
    top_d = D + 2 * bt + 0.03
    pw = top_d / n_top
    for i in range(n_top):
        yc = -top_d * 0.5 + (i + 0.5) * pw
        dz = rng.uniform(-0.0025, 0.003)
        dx = rng.uniform(-0.005, 0.005)
        tilt = rng.uniform(-0.005, 0.005)
        add_box(bm, dx, yc, z_lid_top + Htop * 0.5 + dz, top_w, pw - pgap, Htop, rx=tilt, mat_index=1 if i in (1, 3) else 0)
    distress_timber(bm, rng, cuts=2, wobble=0.0032, chip_chance=0.28, chip_depth=0.008)
    parts["lid_top"] = prop_kit.finalize_bmesh("lid_top", bm, mats["wood_oak"], bevel_width=0.005, bevel_segments=1)
    parts["lid_top"].data.materials.append(mats["wood_oak_aged"])

    # 9. Forged iron corner brackets + domed rivets (bevel plates first, then add rivets!)
    bm = bmesh.new()
    rivets = []
    arm_len = 0.115
    for sx in (-1, 1):
        for sy in (-1, 1):
            for zc, bh_plate in ((z_skid_top + 0.085, 0.115), (z_body_top - 0.075, 0.110)):
                py = sy * (half_d + bt + it * 0.5 - 0.002)
                px_edge = sx * (half_w + bt + it)
                add_box(bm, px_edge - sx * (arm_len * 0.5), py, zc, arm_len, it, bh_plate)
                px = sx * (half_w + bt + it * 0.5 - 0.002)
                py_edge = sy * (half_d + bt + it)
                add_box(bm, px, py_edge - sy * (arm_len * 0.5), zc, it, arm_len, bh_plate)
                for dz in (-bh_plate * 0.28, bh_plate * 0.28):
                    rivets.append((px_edge - sx * (arm_len * 0.65), sy * (half_d + bt + it - 0.002), zc + dz, "Y", sy, 0.011))
                    rivets.append((sx * (half_w + bt + it - 0.002), py_edge - sy * (arm_len * 0.65), zc + dz, "X", sx, 0.011))

            zc = z_rim_top + Hl * 0.5
            bh_lid = Hl - 0.012
            py = sy * (half_d + it * 0.5 - 0.002)
            px_edge = sx * (half_w + it)
            add_box(bm, px_edge - sx * (arm_len * 0.45), py, zc, arm_len * 0.9, it, bh_lid)
            px = sx * (half_w + it * 0.5 - 0.002)
            py_edge = sy * (half_d + it)
            add_box(bm, px, py_edge - sy * (arm_len * 0.45), zc, it, arm_len * 0.9, bh_lid)
            rivets.append((px_edge - sx * (arm_len * 0.58), sy * (half_d + it - 0.002), zc, "Y", sy, 0.010))
            rivets.append((sx * (half_w + it - 0.002), py_edge - sy * (arm_len * 0.58), zc, "X", sx, 0.010))

    bevel_current(bm, 0.002, segments=1)
    for rx, ry, rz, ax, sg, rad in rivets:
        add_rivet(bm, rx, ry, rz, ax, sg, radius=rad)
    parts["iron_corner_brackets"] = prop_kit.finalize_bmesh("iron_corner_brackets", bm, mats["iron_forged"], bevel_width=0.0)

    # 10. Forged iron straps hugging lid_top, lid_sides, lid_rim, and mid_battens
    bm = bmesh.new()
    rivets = []
    for sx in (-0.30, 0.30):
        strap_top_z = z_cap_top + it * 0.5 - 0.002
        add_box(bm, sx, 0.0, strap_top_z, sw, top_d + 2 * it, it)
        for k in range(5):
            ry = -top_d * 0.40 + (k / 4.0) * (top_d * 0.80)
            rivets.append((sx, ry, z_cap_top + it - 0.002, "Z", 1.0, 0.011))

        for sy in (-1, 1):
            # Fold down outer edge of overhanging lid_top
            top_edge_y = sy * (top_d * 0.5 + it * 0.5 - 0.002)
            add_box(bm, sx, top_edge_y, z_lid_top + Htop * 0.5, sw, it, Htop + it)
            # Step inward under overhang to hug lid_sides cleanly
            side_y = sy * (half_d + it * 0.5 - 0.002)
            add_box(bm, sx, (top_edge_y + side_y) * 0.5, z_lid_top - it * 0.5 + 0.002, sw, abs(top_edge_y - side_y) + it, it)
            add_box(bm, sx, side_y, z_rim_top + Hl * 0.5, sw, it, Hl + 0.004)
            rivets.append((sx, sy * (half_d + it - 0.002), z_rim_top + Hl * 0.5, "Y", sy, 0.010))
            # Step out over lid_rim
            rim_y = sy * (half_d + rim_out + it * 0.5 - 0.002)
            add_box(bm, sx, (side_y + rim_y) * 0.5, z_rim_top + it * 0.5 - 0.002, sw, abs(rim_y - side_y) + it, it)
            add_box(bm, sx, rim_y, z_body_top + Hrim * 0.5, sw, it, Hrim + 0.004)
            rivets.append((sx, sy * (half_d + rim_out + it - 0.002), z_body_top + Hrim * 0.5, "Y", sy, 0.010))
            # Step in onto mid_batten tail
            tail_h = 0.20
            batten_y = sy * (half_d + bt + it * 0.5 - 0.002)
            add_box(bm, sx, (rim_y + batten_y) * 0.5, z_body_top + 0.002, sw, abs(rim_y - batten_y) + it, it + 0.004)
            add_box(bm, sx, batten_y, z_body_top - tail_h * 0.5 + 0.004, sw, it, tail_h)
            rivets.append((sx, sy * (half_d + bt + it - 0.002), z_body_top - 0.055, "Y", sy, 0.010))
            rivets.append((sx, sy * (half_d + bt + it - 0.002), z_body_top - 0.145, "Y", sy, 0.010))

    bevel_current(bm, 0.002, segments=1)
    for rx, ry, rz, ax, sg, rad in rivets:
        add_rivet(bm, rx, ry, rz, ax, sg, radius=rad)
    parts["iron_straps"] = prop_kit.finalize_bmesh("iron_straps", bm, mats["iron_forged"], bevel_width=0.0)

    # 11. Front center iron hasp, escutcheon plate, and staple (front is -Y!)
    bm = bmesh.new()
    front_rim_y = -(half_d + rim_out)
    front_batten_y = -(half_d + bt)

    add_box(bm, 0.0, front_rim_y - it * 0.5 + 0.002, z_body_top + Hrim * 0.55, 0.095, it, Hrim * 0.92)
    hinge_y = front_rim_y - it - 0.004
    hinge_z = z_body_top + 0.008
    add_box(bm, 0.0, hinge_y, hinge_z, 0.078, 0.018, 0.018)

    hasp_top_z = hinge_z
    hasp_bot_z = z_body_top - 0.145
    hasp_y = front_batten_y - it - 0.006
    add_box(bm, 0.0, (hinge_y + hasp_y) * 0.5, (hasp_top_z + hasp_bot_z) * 0.5, 0.056, 0.012, hasp_top_z - hasp_bot_z + 0.008, rx=0.04)

    lock_plate_z = z_body_top - 0.13
    add_box(bm, 0.0, front_batten_y - it * 0.5 + 0.002, lock_plate_z, 0.125, it + 0.002, 0.135)

    bevel_current(bm, 0.0018, segments=1)
    for rx in (-0.030, 0.030):
        add_rivet(bm, rx, front_rim_y - it + 0.002, z_body_top + Hrim * 0.62, "Y", -1.0, radius=0.009)
    for rx in (-0.044, 0.044):
        for rz in (-0.048, 0.048):
            add_rivet(bm, rx, front_batten_y - it + 0.002, lock_plate_z + rz, "Y", -1.0, radius=0.009)

    staple_z = z_body_top - 0.125
    staple_y = front_batten_y - it - 0.016
    add_torus_ring(bm, (0.0, staple_y, staple_z), major_r=0.020, minor_r=0.0065, axis="X", major_segs=10, minor_segs=6)
    parts["iron_hasp"] = prop_kit.finalize_bmesh("iron_hasp", bm, mats["iron_forged"], bevel_width=0.0)

    # 12. Heavy medieval forged padlock hanging snugly through the staple (0 mm contact!)
    bm = bmesh.new()
    shackle_r = 0.023
    shackle_thick = 0.007
    shackle_cy = staple_y - 0.009
    shackle_cz = staple_z - 0.032

    body_w, body_d, body_h = 0.086, 0.034, 0.094
    body_cz = shackle_cz - shackle_r - body_h * 0.36
    add_box(bm, 0.0, shackle_cy, body_cz, body_w, body_d, body_h)
    add_box(bm, 0.0, shackle_cy - body_d * 0.5 - 0.0025, body_cz, body_w * 0.72, 0.007, body_h * 0.68)

    bevel_current(bm, 0.003, segments=1)
    add_torus_ring(bm, (0.0, shackle_cy, shackle_cz), major_r=shackle_r, minor_r=shackle_thick, axis="Y", major_segs=12, minor_segs=6)
    for rx in (-0.025, 0.025):
        for rz in (-0.026, 0.026):
            add_rivet(bm, rx, shackle_cy - body_d * 0.5 - 0.005, body_cz + rz, "Y", -1.0, radius=0.0055, height=0.0045)
    parts["iron_padlock"] = prop_kit.finalize_bmesh("iron_padlock", bm, mats["iron_forged"], bevel_width=0.0)

    # 13. Left and right forged iron side drop-ring handles
    bm = bmesh.new()
    handle_z = z_skid_top + Hb * 0.68
    for sx in (-1, 1):
        plate_x = sx * (half_w + it * 0.5 - 0.002)
        add_box(bm, plate_x, 0.0, handle_z, it + 0.002, 0.135, 0.088)
    bevel_current(bm, 0.002, segments=1)
    for sx in (-1, 1):
        for ry in (-0.048, 0.048):
            add_rivet(bm, sx * (half_w + it - 0.002), ry, handle_z, "X", sx, radius=0.009)
        eye_x = sx * (half_w + it + 0.012)
        add_torus_ring(bm, (eye_x, 0.0, handle_z), major_r=0.018, minor_r=0.0065, axis="Y", major_segs=8, minor_segs=5)
        ring_r = 0.068
        ring_x = sx * (half_w + it + 0.024)
        add_torus_ring(bm, (ring_x, 0.0, handle_z - ring_r + 0.006), major_r=ring_r, minor_r=0.010, axis="X", major_segs=12, minor_segs=5)

    parts["iron_handles"] = prop_kit.finalize_bmesh("iron_handles", bm, mats["iron_forged"], bevel_width=0.0)

    return parts


def main():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    strict = "--strict" in argv
    no_render = "--no-render" in argv
    no_bake = "--no-bake" in argv

    bpy.ops.wm.read_factory_settings(use_empty=True)
    spec = prop_kit.load_spec(HERE)
    mats = prop_kit.build_materials(spec)
    parts = build_strongbox(spec, mats)

    # 1. Run measured assembly check BEFORE joining/baking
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

    # 2. Bake 1K PBR textures and export lod0.glb + lod1.glb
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
