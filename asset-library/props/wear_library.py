# Builds asset-library/props/wear-library.blend with five shared procedural PBR wear node groups:
#   - D20_Wear_Wood    (aged timber grain, deep split cracks, vertical water-drip stains, bilge-damp base, chipped pale edges)
#   - D20_Wear_Iron    (heavy hammered forged iron, deep scale pitting, crusty crevice rust + drip streaks, bright rubbed edges)
#   - D20_Wear_Stone   (hewn ashlar stone, mineral speckle & pitting, chipped pale edges, crevice moss/soot)
#   - D20_Wear_Steel   (honed forged weapon steel, directional grind sheen, fine combat nicks, dark oil patina in fullers/crevices)
#   - D20_Wear_Leather (oiled dark grip leather, fine pebble grain, burnished palm ridges, dark cord-groove grime)
#
# Also renders asset-library/props/swatches.png showing all three materials on chamfered test blocks
# so the procedural shaders can be inspected directly.
#
# Run:
#   /Applications/Blender.app/Contents/MacOS/Blender -b -P asset-library/props/wear_library.py -- [--no-render]

import math
import os
import sys

import bmesh
import bpy
from mathutils import Vector

OUT_DIR = os.path.dirname(os.path.abspath(__file__))
BLEND_PATH = os.path.join(OUT_DIR, "wear-library.blend")
SWATCH_PATH = os.path.join(OUT_DIR, "swatches.png")


def add_socket(group, name, in_out, socket_type, default=None, min_val=None, max_val=None):
    sock = group.interface.new_socket(name=name, in_out=in_out, socket_type=socket_type)
    if default is not None and hasattr(sock, "default_value"):
        sock.default_value = default
    if min_val is not None and hasattr(sock, "min_value"):
        sock.min_value = min_val
    if max_val is not None and hasattr(sock, "max_value"):
        sock.max_value = max_val
    return sock


def new_group(name):
    if name in bpy.data.node_groups:
        bpy.data.node_groups.remove(bpy.data.node_groups[name])
    ng = bpy.data.node_groups.new(name=name, type="ShaderNodeTree")
    ng.use_fake_user = True
    gi = ng.nodes.new("NodeGroupInput")
    gi.location = (-1400, 0)
    go = ng.nodes.new("NodeGroupOutput")
    go.location = (1100, 0)
    add_socket(ng, "Base Color", "OUTPUT", "NodeSocketColor")
    add_socket(ng, "Metallic", "OUTPUT", "NodeSocketFloat")
    add_socket(ng, "Roughness", "OUTPUT", "NodeSocketFloat")
    add_socket(ng, "AO", "OUTPUT", "NodeSocketFloat")
    add_socket(ng, "Normal", "OUTPUT", "NodeSocketVector")
    return ng, gi, go


def make_mix_color(ng, blend_type="MIX", clamp_factor=True):
    n = ng.nodes.new("ShaderNodeMix")
    n.data_type = "RGBA"
    n.blend_type = blend_type
    n.clamp_factor = clamp_factor
    return n


def make_mix_float(ng, clamp_factor=True):
    n = ng.nodes.new("ShaderNodeMix")
    n.data_type = "FLOAT"
    n.clamp_factor = clamp_factor
    return n


def add_edge_curvature_mask(ng, radius, lo_val, hi_val):
    """Per-pixel geometric edge mask via 1 - dot(Bevel.Normal, Geometry.Normal).
    Unlike vertex Pointiness, this hugs edges tightly even on low-poly game geometry."""
    N, L = ng.nodes, ng.links
    geom = N.new("ShaderNodeNewGeometry")
    bev = N.new("ShaderNodeBevel")
    bev.samples = 4
    bev.inputs["Radius"].default_value = radius

    dot = N.new("ShaderNodeVectorMath")
    dot.operation = "DOT_PRODUCT"
    L.new(bev.outputs["Normal"], dot.inputs[0])
    L.new(geom.outputs["Normal"], dot.inputs[1])

    inv = N.new("ShaderNodeMath")
    inv.operation = "SUBTRACT"
    inv.inputs[0].default_value = 1.0
    L.new(dot.outputs["Value"], inv.inputs[1])

    rng = N.new("ShaderNodeMapRange")
    rng.clamp = True
    rng.inputs["From Min"].default_value = lo_val
    rng.inputs["From Max"].default_value = hi_val
    rng.inputs["To Min"].default_value = 0.0
    rng.inputs["To Max"].default_value = 1.0
    L.new(inv.outputs["Value"], rng.inputs["Value"])
    return rng.outputs["Result"], bev.outputs["Normal"]


def build_wood_group():
    ng, gi, go = new_group("D20_Wear_Wood")
    add_socket(ng, "Base Color", "INPUT", "NodeSocketColor", (0.14, 0.078, 0.038, 1.0))
    add_socket(ng, "Dark Color", "INPUT", "NodeSocketColor", (0.030, 0.016, 0.008, 1.0))
    add_socket(ng, "Edge Color", "INPUT", "NodeSocketColor", (0.34, 0.24, 0.13, 1.0))
    add_socket(ng, "Scale", "INPUT", "NodeSocketFloat", 6.0, 0.5, 40.0)
    add_socket(ng, "Wear", "INPUT", "NodeSocketFloat", 0.85, 0.0, 1.0)
    add_socket(ng, "Grime", "INPUT", "NodeSocketFloat", 0.80, 0.0, 1.0)
    add_socket(ng, "Seed", "INPUT", "NodeSocketFloat", 0.0, -100.0, 100.0)

    L = ng.links
    N = ng.nodes

    tex = N.new("ShaderNodeTexCoord")
    seed_vec = N.new("ShaderNodeCombineXYZ")
    L.new(gi.outputs["Seed"], seed_vec.inputs["X"])
    L.new(gi.outputs["Seed"], seed_vec.inputs["Y"])
    L.new(gi.outputs["Seed"], seed_vec.inputs["Z"])

    add_seed = N.new("ShaderNodeVectorMath")
    add_seed.operation = "ADD"
    L.new(tex.outputs["Object"], add_seed.inputs[0])
    L.new(seed_vec.outputs["Vector"], add_seed.inputs[1])

    # Wood grain space stretched along X (long horizontal planks)
    mapping = N.new("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = (0.9, 9.5, 9.5)
    L.new(add_seed.outputs["Vector"], mapping.inputs["Vector"])

    # Primary warped oak rings
    wave = N.new("ShaderNodeTexWave")
    wave.wave_type = "BANDS"
    wave.bands_direction = "Z"
    wave.wave_profile = "SAW"
    wave.inputs["Distortion"].default_value = 9.5
    wave.inputs["Detail"].default_value = 7.0
    wave.inputs["Detail Scale"].default_value = 2.4
    L.new(mapping.outputs["Vector"], wave.inputs["Vector"])
    L.new(gi.outputs["Scale"], wave.inputs["Scale"])

    # Deep dry-wood splits / checks along the grain (stretched Voronoi Distance to Edge)
    split_map = N.new("ShaderNodeMapping")
    split_map.inputs["Scale"].default_value = (1.6, 14.0, 14.0)
    L.new(add_seed.outputs["Vector"], split_map.inputs["Vector"])

    splits = N.new("ShaderNodeTexVoronoi")
    splits.feature = "DISTANCE_TO_EDGE"
    splits.inputs["Scale"].default_value = 3.2
    L.new(split_map.outputs["Vector"], splits.inputs["Vector"])

    # Sharp thin dark cracks where distance-to-edge < 0.045
    split_mask = N.new("ShaderNodeMapRange")
    split_mask.clamp = True
    split_mask.inputs["From Min"].default_value = 0.0
    split_mask.inputs["From Max"].default_value = 0.055
    split_mask.inputs["To Min"].default_value = 0.0
    split_mask.inputs["To Max"].default_value = 1.0
    L.new(splits.outputs["Distance"], split_mask.inputs["Value"])

    # Fine splintery wood fibers
    fibers = N.new("ShaderNodeTexNoise")
    fibers.inputs["Scale"].default_value = 42.0
    fibers.inputs["Detail"].default_value = 12.0
    fibers.inputs["Roughness"].default_value = 0.78
    L.new(mapping.outputs["Vector"], fibers.inputs["Vector"])

    # Combine rings + fine fibers, then carve dark checks in
    grain_base = make_mix_float(ng)
    grain_base.inputs["Factor"].default_value = 0.42
    L.new(wave.outputs["Fac"], grain_base.inputs["A"])
    L.new(fibers.outputs["Fac"], grain_base.inputs["B"])

    grain_cracked = N.new("ShaderNodeMath")
    grain_cracked.operation = "MULTIPLY"
    L.new(grain_base.outputs["Result"], grain_cracked.inputs[0])
    L.new(split_mask.outputs["Result"], grain_cracked.inputs[1])

    # Contrast boost on wood grain so planks read rich and weathered
    grain_contrast = N.new("ShaderNodeMapRange")
    grain_contrast.clamp = True
    grain_contrast.inputs["From Min"].default_value = 0.14
    grain_contrast.inputs["From Max"].default_value = 0.86
    L.new(grain_cracked.outputs["Value"], grain_contrast.inputs["Value"])

    wood_col = make_mix_color(ng, "MIX")
    L.new(grain_contrast.outputs["Result"], wood_col.inputs["Factor"])
    L.new(gi.outputs["Dark Color"], wood_col.inputs["A"])
    L.new(gi.outputs["Base Color"], wood_col.inputs["B"])

    # Per-plank / broad organic stain variation + vertical rain/river drip streaks
    drip_map = N.new("ShaderNodeMapping")
    drip_map.inputs["Scale"].default_value = (12.0, 12.0, 1.3)
    L.new(add_seed.outputs["Vector"], drip_map.inputs["Vector"])

    drips = N.new("ShaderNodeTexNoise")
    drips.inputs["Scale"].default_value = 2.6
    drips.inputs["Detail"].default_value = 8.0
    drips.inputs["Roughness"].default_value = 0.68
    L.new(drip_map.outputs["Vector"], drips.inputs["Vector"])

    drip_ramp = N.new("ShaderNodeMapRange")
    drip_ramp.clamp = True
    drip_ramp.inputs["From Min"].default_value = 0.34
    drip_ramp.inputs["From Max"].default_value = 0.70
    drip_ramp.inputs["To Min"].default_value = 0.48
    drip_ramp.inputs["To Max"].default_value = 1.24
    L.new(drips.outputs["Fac"], drip_ramp.inputs["Value"])

    wood_stained = make_mix_color(ng, "MULTIPLY")
    wood_stained.inputs["Factor"].default_value = 0.85
    L.new(wood_col.outputs["Result"], wood_stained.inputs["A"])
    L.new(drip_ramp.outputs["Result"], wood_stained.inputs["B"])

    # Damp bilge / ground-splash darkening near z = 0..0.28 m
    sep_xyz = N.new("ShaderNodeSeparateXYZ")
    L.new(tex.outputs["Object"], sep_xyz.inputs["Vector"])

    damp_z = N.new("ShaderNodeMapRange")
    damp_z.clamp = True
    damp_z.inputs["From Min"].default_value = 0.02
    damp_z.inputs["From Max"].default_value = 0.30
    damp_z.inputs["To Min"].default_value = 1.0
    damp_z.inputs["To Max"].default_value = 0.0
    L.new(sep_xyz.outputs["Z"], damp_z.inputs["Value"])

    damp_noise = N.new("ShaderNodeMath")
    damp_noise.operation = "MULTIPLY"
    L.new(damp_z.outputs["Result"], damp_noise.inputs[0])
    L.new(drips.outputs["Fac"], damp_noise.inputs[1])

    damp_fac = N.new("ShaderNodeMath")
    damp_fac.operation = "MULTIPLY"
    damp_fac.use_clamp = True
    L.new(damp_noise.outputs["Value"], damp_fac.inputs[0])
    L.new(gi.outputs["Grime"], damp_fac.inputs[1])

    wood_damp = make_mix_color(ng, "MIX")
    wood_damp.inputs["B"].default_value = (0.018, 0.013, 0.009, 1.0)
    L.new(damp_fac.outputs["Value"], wood_damp.inputs["Factor"])
    L.new(wood_stained.outputs["Result"], wood_damp.inputs["A"])

    # Deep Ambient Occlusion cavity grime (wide radius so brackets/battens bleed shadow/dirt into wood)
    ao = N.new("ShaderNodeAmbientOcclusion")
    ao.samples = 8
    ao.inputs["Distance"].default_value = 0.22
    ao_pow = N.new("ShaderNodeMath")
    ao_pow.operation = "POWER"
    ao_pow.inputs[1].default_value = 2.4
    L.new(ao.outputs["AO"], ao_pow.inputs[0])

    cav_inv = N.new("ShaderNodeMath")
    cav_inv.operation = "SUBTRACT"
    cav_inv.inputs[0].default_value = 1.0
    L.new(ao_pow.outputs["Value"], cav_inv.inputs[1])

    cav_fac = N.new("ShaderNodeMath")
    cav_fac.operation = "MULTIPLY"
    cav_fac.use_clamp = True
    L.new(cav_inv.outputs["Value"], cav_fac.inputs[0])
    L.new(gi.outputs["Grime"], cav_fac.inputs[1])

    grime_col = make_mix_color(ng, "MIX")
    grime_col.inputs["B"].default_value = (0.016, 0.011, 0.007, 1.0)
    L.new(cav_fac.outputs["Value"], grime_col.inputs["Factor"])
    L.new(wood_damp.outputs["Result"], grime_col.inputs["A"])

    # Heavy chipped/splintered pale edge wear via Bevel curvature + gouge scratches
    curv, _ = add_edge_curvature_mask(ng, radius=0.019, lo_val=0.018, hi_val=0.17)

    chip = N.new("ShaderNodeTexNoise")
    chip.inputs["Scale"].default_value = 20.0
    chip.inputs["Detail"].default_value = 9.0
    chip.inputs["Roughness"].default_value = 0.72
    L.new(add_seed.outputs["Vector"], chip.inputs["Vector"])

    chip_rng = N.new("ShaderNodeMapRange")
    chip_rng.clamp = True
    chip_rng.inputs["From Min"].default_value = 0.28
    chip_rng.inputs["From Max"].default_value = 0.68
    L.new(chip.outputs["Fac"], chip_rng.inputs["Value"])

    # Occasional surface scuffs / dock scrapes even on flat plank faces
    scuff = N.new("ShaderNodeMapRange")
    scuff.clamp = True
    scuff.inputs["From Min"].default_value = 0.73
    scuff.inputs["From Max"].default_value = 0.86
    scuff.inputs["To Min"].default_value = 0.0
    scuff.inputs["To Max"].default_value = 0.35
    L.new(chip.outputs["Fac"], scuff.inputs["Value"])

    edge_noisy = N.new("ShaderNodeMath")
    edge_noisy.operation = "MULTIPLY"
    L.new(curv, edge_noisy.inputs[0])
    L.new(chip_rng.outputs["Result"], edge_noisy.inputs[1])

    edge_plus_scuff = N.new("ShaderNodeMath")
    edge_plus_scuff.operation = "ADD"
    edge_plus_scuff.use_clamp = True
    L.new(edge_noisy.outputs["Value"], edge_plus_scuff.inputs[0])
    L.new(scuff.outputs["Result"], edge_plus_scuff.inputs[1])

    edge_boost = N.new("ShaderNodeMath")
    edge_boost.operation = "MULTIPLY"
    edge_boost.use_clamp = True
    L.new(edge_plus_scuff.outputs["Value"], edge_boost.inputs[0])
    L.new(gi.outputs["Wear"], edge_boost.inputs[1])

    edge_col = make_mix_color(ng, "MIX")
    L.new(edge_boost.outputs["Value"], edge_col.inputs["Factor"])
    L.new(grime_col.outputs["Result"], edge_col.inputs["A"])
    L.new(gi.outputs["Edge Color"], edge_col.inputs["B"])

    # Roughness: strong specular breakup (rubbed smooth patches 0.48 vs dry splintered grain 0.94)
    rough_base = N.new("ShaderNodeMapRange")
    rough_base.clamp = True
    rough_base.inputs["From Min"].default_value = 0.0
    rough_base.inputs["From Max"].default_value = 1.0
    rough_base.inputs["To Min"].default_value = 0.52
    rough_base.inputs["To Max"].default_value = 0.93
    L.new(grain_contrast.outputs["Result"], rough_base.inputs["Value"])

    rough_grime = make_mix_float(ng)
    rough_grime.inputs["B"].default_value = 0.96
    L.new(cav_fac.outputs["Value"], rough_grime.inputs["Factor"])
    L.new(rough_base.outputs["Result"], rough_grime.inputs["A"])

    rough_edge = make_mix_float(ng)
    rough_edge.inputs["B"].default_value = 0.44
    L.new(edge_boost.outputs["Value"], rough_edge.inputs["Factor"])
    L.new(rough_grime.outputs["Result"], rough_edge.inputs["A"])

    # Deep tactile bump: wood grain + deep split cracks + chipped edges
    fine_bevel = N.new("ShaderNodeBevel")
    fine_bevel.samples = 2
    fine_bevel.inputs["Radius"].default_value = 0.0035

    bump_height = make_mix_float(ng)
    bump_height.inputs["Factor"].default_value = 0.22
    L.new(grain_cracked.outputs["Value"], bump_height.inputs["A"])
    L.new(chip.outputs["Fac"], bump_height.inputs["B"])

    bump = N.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.72
    bump.inputs["Distance"].default_value = 0.011
    L.new(bump_height.outputs["Result"], bump.inputs["Height"])
    L.new(fine_bevel.outputs["Normal"], bump.inputs["Normal"])

    metal_zero = N.new("ShaderNodeValue")
    metal_zero.outputs[0].default_value = 0.0

    L.new(edge_col.outputs["Result"], go.inputs["Base Color"])
    L.new(metal_zero.outputs["Value"], go.inputs["Metallic"])
    L.new(rough_edge.outputs["Result"], go.inputs["Roughness"])
    L.new(ao_pow.outputs["Value"], go.inputs["AO"])
    L.new(bump.outputs["Normal"], go.inputs["Normal"])
    return ng


def build_iron_group():
    ng, gi, go = new_group("D20_Wear_Iron")
    add_socket(ng, "Base Color", "INPUT", "NodeSocketColor", (0.036, 0.039, 0.045, 1.0))
    add_socket(ng, "Edge Color", "INPUT", "NodeSocketColor", (0.50, 0.52, 0.56, 1.0))
    add_socket(ng, "Rust Color", "INPUT", "NodeSocketColor", (0.16, 0.048, 0.014, 1.0))
    add_socket(ng, "Wear", "INPUT", "NodeSocketFloat", 0.90, 0.0, 1.0)
    add_socket(ng, "Rust", "INPUT", "NodeSocketFloat", 0.75, 0.0, 1.0)
    add_socket(ng, "Seed", "INPUT", "NodeSocketFloat", 0.0, -100.0, 100.0)

    L = ng.links
    N = ng.nodes

    tex = N.new("ShaderNodeTexCoord")
    seed_vec = N.new("ShaderNodeCombineXYZ")
    L.new(gi.outputs["Seed"], seed_vec.inputs["X"])
    L.new(gi.outputs["Seed"], seed_vec.inputs["Y"])
    L.new(gi.outputs["Seed"], seed_vec.inputs["Z"])

    pos = N.new("ShaderNodeVectorMath")
    pos.operation = "ADD"
    L.new(tex.outputs["Object"], pos.inputs[0])
    L.new(seed_vec.outputs["Vector"], pos.inputs[1])

    # Deep hand-forged hammer dimples + coarse scale pitting
    hammer = N.new("ShaderNodeTexVoronoi")
    hammer.feature = "SMOOTH_F1"
    hammer.inputs["Scale"].default_value = 34.0
    hammer.inputs["Smoothness"].default_value = 0.32
    L.new(pos.outputs["Vector"], hammer.inputs["Vector"])

    pitting = N.new("ShaderNodeTexNoise")
    pitting.inputs["Scale"].default_value = 22.0
    pitting.inputs["Detail"].default_value = 11.0
    pitting.inputs["Roughness"].default_value = 0.76
    L.new(pos.outputs["Vector"], pitting.inputs["Vector"])

    # Vertical rust-streak noise (water running off iron straps & rivets)
    drip_map = N.new("ShaderNodeMapping")
    drip_map.inputs["Scale"].default_value = (14.0, 14.0, 2.2)
    L.new(pos.outputs["Vector"], drip_map.inputs["Vector"])

    rust_drip = N.new("ShaderNodeTexNoise")
    rust_drip.inputs["Scale"].default_value = 3.2
    rust_drip.inputs["Detail"].default_value = 7.0
    rust_drip.inputs["Roughness"].default_value = 0.70
    L.new(drip_map.outputs["Vector"], rust_drip.inputs["Vector"])

    # AO crevices -> heavy rust collector
    ao = N.new("ShaderNodeAmbientOcclusion")
    ao.samples = 8
    ao.inputs["Distance"].default_value = 0.14
    ao_pow = N.new("ShaderNodeMath")
    ao_pow.operation = "POWER"
    ao_pow.inputs[1].default_value = 2.4
    L.new(ao.outputs["AO"], ao_pow.inputs[0])

    cav = N.new("ShaderNodeMath")
    cav.operation = "SUBTRACT"
    cav.inputs[0].default_value = 1.0
    L.new(ao_pow.outputs["Value"], cav.inputs[1])

    # Combine crevices + crusty corrosion blisters + vertical rust streaks
    rust_patch = N.new("ShaderNodeMapRange")
    rust_patch.clamp = True
    rust_patch.inputs["From Min"].default_value = 0.50
    rust_patch.inputs["From Max"].default_value = 0.72
    L.new(pitting.outputs["Fac"], rust_patch.inputs["Value"])

    streak_patch = N.new("ShaderNodeMapRange")
    streak_patch.clamp = True
    streak_patch.inputs["From Min"].default_value = 0.54
    streak_patch.inputs["From Max"].default_value = 0.76
    streak_patch.inputs["To Max"].default_value = 0.65
    L.new(rust_drip.outputs["Fac"], streak_patch.inputs["Value"])

    cav_boost = N.new("ShaderNodeMath")
    cav_boost.operation = "MULTIPLY"
    cav_boost.inputs[1].default_value = 1.65
    L.new(cav.outputs["Value"], cav_boost.inputs[0])

    patch_sum = N.new("ShaderNodeMath")
    patch_sum.operation = "ADD"
    patch_sum.use_clamp = True
    L.new(rust_patch.outputs["Result"], patch_sum.inputs[0])
    L.new(streak_patch.outputs["Result"], patch_sum.inputs[1])

    patch_scaled = N.new("ShaderNodeMath")
    patch_scaled.operation = "MULTIPLY"
    patch_scaled.inputs[1].default_value = 0.62
    L.new(patch_sum.outputs["Value"], patch_scaled.inputs[0])

    rust_sum = N.new("ShaderNodeMath")
    rust_sum.operation = "ADD"
    rust_sum.use_clamp = True
    L.new(cav_boost.outputs["Value"], rust_sum.inputs[0])
    L.new(patch_scaled.outputs["Value"], rust_sum.inputs[1])

    rust_mask = N.new("ShaderNodeMath")
    rust_mask.operation = "MULTIPLY"
    rust_mask.use_clamp = True
    L.new(rust_sum.outputs["Value"], rust_mask.inputs[0])
    L.new(gi.outputs["Rust"], rust_mask.inputs[1])

    # Two-tone rust (dark crust brown + burnt orange oxide flecks)
    rust_tone = make_mix_color(ng, "MIX")
    rust_tone.inputs["A"].default_value = (0.055, 0.022, 0.009, 1.0)
    L.new(pitting.outputs["Fac"], rust_tone.inputs["Factor"])
    L.new(gi.outputs["Rust Color"], rust_tone.inputs["B"])

    # Per-pixel bright rubbed metallic edges via Bevel curvature
    curv, _ = add_edge_curvature_mask(ng, radius=0.012, lo_val=0.018, hi_val=0.17)

    edge_break = N.new("ShaderNodeMapRange")
    edge_break.clamp = True
    edge_break.inputs["From Min"].default_value = 0.25
    edge_break.inputs["From Max"].default_value = 0.68
    L.new(pitting.outputs["Fac"], edge_break.inputs["Value"])

    edge_noisy = N.new("ShaderNodeMath")
    edge_noisy.operation = "MULTIPLY"
    L.new(curv, edge_noisy.inputs[0])
    L.new(edge_break.outputs["Result"], edge_noisy.inputs[1])

    edge_mask = N.new("ShaderNodeMath")
    edge_mask.operation = "MULTIPLY"
    edge_mask.use_clamp = True
    L.new(edge_noisy.outputs["Value"], edge_mask.inputs[0])
    L.new(gi.outputs["Wear"], edge_mask.inputs[1])

    # Base blackened iron with forge-scale variation
    iron_tone = N.new("ShaderNodeMapRange")
    iron_tone.inputs["From Min"].default_value = 0.22
    iron_tone.inputs["From Max"].default_value = 0.80
    iron_tone.inputs["To Min"].default_value = 0.50
    iron_tone.inputs["To Max"].default_value = 1.50
    L.new(pitting.outputs["Fac"], iron_tone.inputs["Value"])

    iron_base = make_mix_color(ng, "MULTIPLY")
    iron_base.inputs["Factor"].default_value = 0.75
    L.new(gi.outputs["Base Color"], iron_base.inputs["A"])
    L.new(iron_tone.outputs["Result"], iron_base.inputs["B"])

    col_rust = make_mix_color(ng, "MIX")
    L.new(rust_mask.outputs["Value"], col_rust.inputs["Factor"])
    L.new(iron_base.outputs["Result"], col_rust.inputs["A"])
    L.new(rust_tone.outputs["Result"], col_rust.inputs["B"])

    col_final = make_mix_color(ng, "MIX")
    L.new(edge_mask.outputs["Value"], col_final.inputs["Factor"])
    L.new(col_rust.outputs["Result"], col_final.inputs["A"])
    L.new(gi.outputs["Edge Color"], col_final.inputs["B"])

    # Metallic: 0.90 forged iron, 0.04 crusty rust, 0.98 rubbed steel edges
    metal_rust = make_mix_float(ng)
    metal_rust.inputs["A"].default_value = 0.90
    metal_rust.inputs["B"].default_value = 0.04
    L.new(rust_mask.outputs["Value"], metal_rust.inputs["Factor"])

    metal_final = make_mix_float(ng)
    metal_final.inputs["B"].default_value = 0.98
    L.new(edge_mask.outputs["Value"], metal_final.inputs["Factor"])
    L.new(metal_rust.outputs["Result"], metal_final.inputs["A"])

    # Roughness: 0.36..0.60 forged iron, 0.94 crusty rust, 0.18 bright rubbed edge
    rough_var = N.new("ShaderNodeMapRange")
    rough_var.inputs["To Min"].default_value = 0.36
    rough_var.inputs["To Max"].default_value = 0.62
    L.new(pitting.outputs["Fac"], rough_var.inputs["Value"])

    rough_rust = make_mix_float(ng)
    rough_rust.inputs["B"].default_value = 0.94
    L.new(rust_mask.outputs["Value"], rough_rust.inputs["Factor"])
    L.new(rough_var.outputs["Result"], rough_rust.inputs["A"])

    rough_final = make_mix_float(ng)
    rough_final.inputs["B"].default_value = 0.18
    L.new(edge_mask.outputs["Value"], rough_final.inputs["Factor"])
    L.new(rough_rust.outputs["Result"], rough_final.inputs["A"])

    # Heavy forged hammer dimples + corrosion pitting bump
    fine_bevel = N.new("ShaderNodeBevel")
    fine_bevel.samples = 2
    fine_bevel.inputs["Radius"].default_value = 0.0022

    h_mix = make_mix_float(ng)
    h_mix.inputs["Factor"].default_value = 0.50
    L.new(hammer.outputs["Distance"], h_mix.inputs["A"])
    L.new(pitting.outputs["Fac"], h_mix.inputs["B"])

    bump = N.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.65
    bump.inputs["Distance"].default_value = 0.008
    L.new(h_mix.outputs["Result"], bump.inputs["Height"])
    L.new(fine_bevel.outputs["Normal"], bump.inputs["Normal"])

    L.new(col_final.outputs["Result"], go.inputs["Base Color"])
    L.new(metal_final.outputs["Result"], go.inputs["Metallic"])
    L.new(rough_final.outputs["Result"], go.inputs["Roughness"])
    L.new(ao_pow.outputs["Value"], go.inputs["AO"])
    L.new(bump.outputs["Normal"], go.inputs["Normal"])
    return ng


def build_stone_group():
    ng, gi, go = new_group("D20_Wear_Stone")
    add_socket(ng, "Base Color", "INPUT", "NodeSocketColor", (0.20, 0.195, 0.175, 1.0))
    add_socket(ng, "Edge Color", "INPUT", "NodeSocketColor", (0.42, 0.40, 0.36, 1.0))
    add_socket(ng, "Crevice Color", "INPUT", "NodeSocketColor", (0.055, 0.075, 0.042, 1.0))
    add_socket(ng, "Scale", "INPUT", "NodeSocketFloat", 8.0, 0.5, 40.0)
    add_socket(ng, "Wear", "INPUT", "NodeSocketFloat", 0.75, 0.0, 1.0)
    add_socket(ng, "Grime", "INPUT", "NodeSocketFloat", 0.80, 0.0, 1.0)
    add_socket(ng, "Seed", "INPUT", "NodeSocketFloat", 0.0, -100.0, 100.0)

    L = ng.links
    N = ng.nodes

    tex = N.new("ShaderNodeTexCoord")
    seed_vec = N.new("ShaderNodeCombineXYZ")
    L.new(gi.outputs["Seed"], seed_vec.inputs["X"])
    L.new(gi.outputs["Seed"], seed_vec.inputs["Y"])
    L.new(gi.outputs["Seed"], seed_vec.inputs["Z"])

    pos = N.new("ShaderNodeVectorMath")
    pos.operation = "ADD"
    L.new(tex.outputs["Object"], pos.inputs[0])
    L.new(seed_vec.outputs["Vector"], pos.inputs[1])

    macro = N.new("ShaderNodeTexNoise")
    macro.inputs["Detail"].default_value = 10.0
    macro.inputs["Roughness"].default_value = 0.72
    L.new(pos.outputs["Vector"], macro.inputs["Vector"])
    L.new(gi.outputs["Scale"], macro.inputs["Scale"])

    cracks = N.new("ShaderNodeTexVoronoi")
    cracks.feature = "DISTANCE_TO_EDGE"
    cracks.inputs["Scale"].default_value = 9.0
    L.new(pos.outputs["Vector"], cracks.inputs["Vector"])

    speckle = N.new("ShaderNodeTexVoronoi")
    speckle.inputs["Scale"].default_value = 48.0
    L.new(pos.outputs["Vector"], speckle.inputs["Vector"])

    stone_var = N.new("ShaderNodeMapRange")
    stone_var.inputs["From Min"].default_value = 0.25
    stone_var.inputs["From Max"].default_value = 0.78
    stone_var.inputs["To Min"].default_value = 0.55
    stone_var.inputs["To Max"].default_value = 1.28
    L.new(macro.outputs["Fac"], stone_var.inputs["Value"])

    base_mod = make_mix_color(ng, "MULTIPLY")
    base_mod.inputs["Factor"].default_value = 0.85
    L.new(gi.outputs["Base Color"], base_mod.inputs["A"])
    L.new(stone_var.outputs["Result"], base_mod.inputs["B"])

    ao = N.new("ShaderNodeAmbientOcclusion")
    ao.samples = 8
    ao.inputs["Distance"].default_value = 0.18
    ao_pow = N.new("ShaderNodeMath")
    ao_pow.operation = "POWER"
    ao_pow.inputs[1].default_value = 2.0
    L.new(ao.outputs["AO"], ao_pow.inputs[0])

    cav = N.new("ShaderNodeMath")
    cav.operation = "SUBTRACT"
    cav.inputs[0].default_value = 1.0
    L.new(ao_pow.outputs["Value"], cav.inputs[1])

    grime_fac = N.new("ShaderNodeMath")
    grime_fac.operation = "MULTIPLY"
    grime_fac.use_clamp = True
    L.new(cav.outputs["Value"], grime_fac.inputs[0])
    L.new(gi.outputs["Grime"], grime_fac.inputs[1])

    col_grime = make_mix_color(ng, "MIX")
    L.new(grime_fac.outputs["Value"], col_grime.inputs["Factor"])
    L.new(base_mod.outputs["Result"], col_grime.inputs["A"])
    L.new(gi.outputs["Crevice Color"], col_grime.inputs["B"])

    curv, _ = add_edge_curvature_mask(ng, radius=0.018, lo_val=0.025, hi_val=0.22)

    edge_noisy = N.new("ShaderNodeMath")
    edge_noisy.operation = "MULTIPLY"
    L.new(curv, edge_noisy.inputs[0])
    L.new(macro.outputs["Fac"], edge_noisy.inputs[1])

    edge_fac = N.new("ShaderNodeMath")
    edge_fac.operation = "MULTIPLY"
    edge_fac.use_clamp = True
    L.new(edge_noisy.outputs["Value"], edge_fac.inputs[0])
    L.new(gi.outputs["Wear"], edge_fac.inputs[1])

    col_final = make_mix_color(ng, "MIX")
    L.new(edge_fac.outputs["Value"], col_final.inputs["Factor"])
    L.new(col_grime.outputs["Result"], col_final.inputs["A"])
    L.new(gi.outputs["Edge Color"], col_final.inputs["B"])

    rough = N.new("ShaderNodeMapRange")
    rough.inputs["To Min"].default_value = 0.78
    rough.inputs["To Max"].default_value = 0.96
    L.new(macro.outputs["Fac"], rough.inputs["Value"])

    fine_bevel = N.new("ShaderNodeBevel")
    fine_bevel.samples = 2
    fine_bevel.inputs["Radius"].default_value = 0.004

    crack_ramp = N.new("ShaderNodeMapRange")
    crack_ramp.clamp = True
    crack_ramp.inputs["From Min"].default_value = 0.0
    crack_ramp.inputs["From Max"].default_value = 0.08
    L.new(cracks.outputs["Distance"], crack_ramp.inputs["Value"])

    h1 = make_mix_float(ng)
    h1.inputs["Factor"].default_value = 0.25
    L.new(macro.outputs["Fac"], h1.inputs["A"])
    L.new(speckle.outputs["Distance"], h1.inputs["B"])

    h2 = make_mix_float(ng)
    h2.inputs["Factor"].default_value = 0.28
    L.new(h1.outputs["Result"], h2.inputs["A"])
    L.new(crack_ramp.outputs["Result"], h2.inputs["B"])

    bump = N.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.65
    bump.inputs["Distance"].default_value = 0.010
    L.new(h2.outputs["Result"], bump.inputs["Height"])
    L.new(fine_bevel.outputs["Normal"], bump.inputs["Normal"])

    metal_zero = N.new("ShaderNodeValue")
    metal_zero.outputs[0].default_value = 0.0

    L.new(col_final.outputs["Result"], go.inputs["Base Color"])
    L.new(metal_zero.outputs["Value"], go.inputs["Metallic"])
    L.new(rough.outputs["Result"], go.inputs["Roughness"])
    L.new(ao_pow.outputs["Value"], go.inputs["AO"])
    L.new(bump.outputs["Normal"], go.inputs["Normal"])
    return ng


def make_material(mat_name, group_name):
    mat = bpy.data.materials.new(mat_name)
    mat.use_fake_user = True
    nt = mat.node_tree
    nt.nodes.clear()
    grp = nt.nodes.new("ShaderNodeGroup")
    grp.node_tree = bpy.data.node_groups[group_name]
    grp.location = (-250, 0)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (100, 0)
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (420, 0)
    nt.links.new(grp.outputs["Base Color"], bsdf.inputs["Base Color"])
    nt.links.new(grp.outputs["Metallic"], bsdf.inputs["Metallic"])
    nt.links.new(grp.outputs["Roughness"], bsdf.inputs["Roughness"])
    nt.links.new(grp.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_beveled_box(name, size_xyz, loc_xyz, bevel_w, mat):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=size_xyz, verts=bm.verts)
    bmesh.ops.bevel(
        bm,
        geom=list(bm.edges),
        offset=bevel_w,
        offset_type="OFFSET",
        segments=2,
        profile=0.5,
        affect="EDGES",
        clamp_overlap=True,
    )
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = True
    ob = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(ob)
    ob.location = loc_xyz
    ob.data.materials.append(mat)
    wn = ob.modifiers.new("WeightedNormal", "WEIGHTED_NORMAL")
    wn.keep_sharp = False
    return ob


def render_swatches(mats):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 20
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = "OPENIMAGEDENOISE"
    scene.cycles.denoising_prefilter = "FAST"
    scene.render.resolution_x = 1080
    scene.render.resolution_y = 400
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "AgX"

    world = bpy.data.worlds.new("SwatchWorld")
    scene.world = world
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.045, 0.048, 0.055, 1.0)
        bg.inputs[1].default_value = 0.75

    bpy.ops.mesh.primitive_plane_add(size=8.0, location=(0, 0, 0))
    floor = bpy.context.active_object
    fmat = bpy.data.materials.new("Floor")
    fmat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.055, 0.057, 0.064, 1.0)
    fmat.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.88
    floor.data.materials.append(fmat)

    for idx, (label, mat) in enumerate(mats):
        x = (idx - 1) * 0.56
        make_beveled_box(f"Swatch_{label}", (0.36, 0.36, 0.36), (x, 0.0, 0.18), 0.012, mat)
        make_beveled_box(f"Swatch_{label}_cap", (0.28, 0.14, 0.08), (x, 0.0, 0.40), 0.008, mat)

    def add_light(name, loc, target, energy, size, color=(1, 1, 1)):
        ld = bpy.data.lights.new(name, "AREA")
        ld.energy = energy
        ld.size = size
        ld.color = color
        lo = bpy.data.objects.new(name, ld)
        bpy.context.collection.objects.link(lo)
        lo.location = Vector(loc)
        lo.rotation_euler = (Vector(target) - lo.location).to_track_quat("-Z", "Y").to_euler()

    add_light("Key", (1.8, -2.0, 2.0), (0, 0, 0.2), 200, 1.3, (1.0, 0.94, 0.85))
    add_light("Fill", (-2.0, -1.6, 1.1), (0, 0, 0.2), 55, 2.0, (0.78, 0.88, 1.0))
    add_light("Rim", (0.0, 2.0, 1.6), (0, 0, 0.2), 110, 1.6, (1.0, 0.96, 0.90))

    cam_d = bpy.data.cameras.new("Cam")
    cam_d.lens = 50
    cam = bpy.data.objects.new("Cam", cam_d)
    bpy.context.collection.objects.link(cam)
    cam.location = (0.0, -2.25, 0.82)
    direction = Vector((0.0, 0.0, 0.21)) - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam

    scene.render.filepath = SWATCH_PATH
    bpy.ops.render.render(write_still=True)


def build_steel_group():
    """Honed weapon steel: directional grind sheen along Z, subtle forge mottling, bright bevels, dark fuller patina."""
    ng, gi, go = new_group("D20_Wear_Steel")
    add_socket(ng, "Base Color", "INPUT", "NodeSocketColor", (0.60, 0.62, 0.66, 1.0))
    add_socket(ng, "Edge Color", "INPUT", "NodeSocketColor", (0.86, 0.88, 0.92, 1.0))
    add_socket(ng, "Patina Color", "INPUT", "NodeSocketColor", (0.12, 0.125, 0.135, 1.0))
    add_socket(ng, "Wear", "INPUT", "NodeSocketFloat", 0.65, 0.0, 1.0)
    add_socket(ng, "Patina", "INPUT", "NodeSocketFloat", 0.45, 0.0, 1.0)
    add_socket(ng, "Roughness", "INPUT", "NodeSocketFloat", 0.24, 0.05, 0.8)
    add_socket(ng, "Seed", "INPUT", "NodeSocketFloat", 0.0, -100.0, 100.0)

    L = ng.links
    N = ng.nodes

    tex = N.new("ShaderNodeTexCoord")
    seed_vec = N.new("ShaderNodeCombineXYZ")
    L.new(gi.outputs["Seed"], seed_vec.inputs["X"])
    L.new(gi.outputs["Seed"], seed_vec.inputs["Y"])
    L.new(gi.outputs["Seed"], seed_vec.inputs["Z"])

    pos = N.new("ShaderNodeVectorMath")
    pos.operation = "ADD"
    L.new(tex.outputs["Object"], pos.inputs[0])
    L.new(seed_vec.outputs["Vector"], pos.inputs[1])

    # Directional whetstone grind streaks running along blade length (Z)
    grind_map = N.new("ShaderNodeMapping")
    grind_map.inputs["Scale"].default_value = (48.0, 48.0, 6.0)
    L.new(pos.outputs["Vector"], grind_map.inputs["Vector"])

    grind = N.new("ShaderNodeTexNoise")
    grind.inputs["Scale"].default_value = 3.6
    grind.inputs["Detail"].default_value = 10.0
    grind.inputs["Roughness"].default_value = 0.62
    L.new(grind_map.outputs["Vector"], grind.inputs["Vector"])

    # Subtle forged heat-treat mottling & micro-scratches
    mottle = N.new("ShaderNodeTexNoise")
    mottle.inputs["Scale"].default_value = 14.0
    mottle.inputs["Detail"].default_value = 8.0
    mottle.inputs["Roughness"].default_value = 0.68
    L.new(pos.outputs["Vector"], mottle.inputs["Vector"])

    # Tight AO so fullers, ricasso, and guard junctions collect dark oil/tarnish
    ao = N.new("ShaderNodeAmbientOcclusion")
    ao.samples = 8
    ao.inputs["Distance"].default_value = 0.045
    ao_pow = N.new("ShaderNodeMath")
    ao_pow.operation = "POWER"
    ao_pow.inputs[1].default_value = 2.0
    L.new(ao.outputs["AO"], ao_pow.inputs[0])

    cav = N.new("ShaderNodeMath")
    cav.operation = "SUBTRACT"
    cav.inputs[0].default_value = 1.0
    L.new(ao_pow.outputs["Value"], cav.inputs[1])

    patina_noise = N.new("ShaderNodeMapRange")
    patina_noise.clamp = True
    patina_noise.inputs["From Min"].default_value = 0.42
    patina_noise.inputs["From Max"].default_value = 0.78
    L.new(mottle.outputs["Fac"], patina_noise.inputs["Value"])

    patina_raw = N.new("ShaderNodeMath")
    patina_raw.operation = "MAXIMUM"
    L.new(cav.outputs["Value"], patina_raw.inputs[0])
    L.new(patina_noise.outputs["Result"], patina_raw.inputs[1])

    patina_mask = N.new("ShaderNodeMath")
    patina_mask.operation = "MULTIPLY"
    patina_mask.use_clamp = True
    L.new(patina_raw.outputs["Value"], patina_mask.inputs[0])
    L.new(gi.outputs["Patina"], patina_mask.inputs[1])

    # Crisp honed edge highlight along blade ridges, fuller edges, and bevels
    edge_raw, _ = add_edge_curvature_mask(ng, 0.006, 0.025, 0.24)
    edge_mask = N.new("ShaderNodeMath")
    edge_mask.operation = "MULTIPLY"
    edge_mask.use_clamp = True
    L.new(edge_raw, edge_mask.inputs[0])
    L.new(gi.outputs["Wear"], edge_mask.inputs[1])

    # Base color modulated slightly by directional grind
    grind_mod = N.new("ShaderNodeMapRange")
    grind_mod.clamp = True
    grind_mod.inputs["From Min"].default_value = 0.25
    grind_mod.inputs["From Max"].default_value = 0.75
    grind_mod.inputs["To Min"].default_value = 0.84
    grind_mod.inputs["To Max"].default_value = 1.12
    L.new(grind.outputs["Fac"], grind_mod.inputs["Value"])

    col_base = make_mix_color(ng, "MULTIPLY")
    col_base.inputs["Factor"].default_value = 0.65
    L.new(gi.outputs["Base Color"], col_base.inputs["A"])
    L.new(grind_mod.outputs["Result"], col_base.inputs["B"])

    col_patina = make_mix_color(ng, "MIX")
    L.new(patina_mask.outputs["Value"], col_patina.inputs["Factor"])
    L.new(col_base.outputs["Result"], col_patina.inputs["A"])
    L.new(gi.outputs["Patina Color"], col_patina.inputs["B"])

    col_final = make_mix_color(ng, "MIX")
    L.new(edge_mask.outputs["Value"], col_final.inputs["Factor"])
    L.new(col_patina.outputs["Result"], col_final.inputs["A"])
    L.new(gi.outputs["Edge Color"], col_final.inputs["B"])

    # Metallic: 0.98 clean steel, dips to 0.78 in oily patina crevices, 1.0 on honed edge
    metal_pat = make_mix_float(ng)
    metal_pat.inputs["A"].default_value = 0.98
    metal_pat.inputs["B"].default_value = 0.78
    L.new(patina_mask.outputs["Value"], metal_pat.inputs["Factor"])

    metal_final = make_mix_float(ng)
    metal_final.inputs["B"].default_value = 1.0
    L.new(edge_mask.outputs["Value"], metal_final.inputs["Factor"])
    L.new(metal_pat.outputs["Result"], metal_final.inputs["A"])

    # Roughness: base roughness +-0.08 from grind, rougher in patina crevices, mirror-honed on edges
    r_off = N.new("ShaderNodeMapRange")
    r_off.clamp = True
    r_off.inputs["From Min"].default_value = 0.2
    r_off.inputs["From Max"].default_value = 0.8
    r_off.inputs["To Min"].default_value = -0.06
    r_off.inputs["To Max"].default_value = 0.09
    L.new(grind.outputs["Fac"], r_off.inputs["Value"])

    r_base = N.new("ShaderNodeMath")
    r_base.operation = "ADD"
    r_base.use_clamp = True
    L.new(gi.outputs["Roughness"], r_base.inputs[0])
    L.new(r_off.outputs["Result"], r_base.inputs[1])

    r_pat = make_mix_float(ng)
    r_pat.inputs["B"].default_value = 0.56
    L.new(patina_mask.outputs["Value"], r_pat.inputs["Factor"])
    L.new(r_base.outputs["Value"], r_pat.inputs["A"])

    r_final = make_mix_float(ng)
    r_final.inputs["B"].default_value = 0.14
    L.new(edge_mask.outputs["Value"], r_final.inputs["Factor"])
    L.new(r_pat.outputs["Result"], r_final.inputs["A"])

    # Subtle grind + bevel normal
    fine_bevel = N.new("ShaderNodeBevel")
    fine_bevel.samples = 2
    fine_bevel.inputs["Radius"].default_value = 0.0012

    bump = N.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.14
    bump.inputs["Distance"].default_value = 0.0015
    L.new(grind.outputs["Fac"], bump.inputs["Height"])
    L.new(fine_bevel.outputs["Normal"], bump.inputs["Normal"])

    L.new(col_final.outputs["Result"], go.inputs["Base Color"])
    L.new(metal_final.outputs["Result"], go.inputs["Metallic"])
    L.new(r_final.outputs["Result"], go.inputs["Roughness"])
    L.new(ao_pow.outputs["Value"], go.inputs["AO"])
    L.new(bump.outputs["Normal"], go.inputs["Normal"])
    return ng


def build_leather_group():
    """Oiled wrapped grip leather: fine pebble grain, burnished palm highlights on ridges, dark cord-groove grime."""
    ng, gi, go = new_group("D20_Wear_Leather")
    add_socket(ng, "Base Color", "INPUT", "NodeSocketColor", (0.085, 0.038, 0.018, 1.0))
    add_socket(ng, "Edge Color", "INPUT", "NodeSocketColor", (0.22, 0.115, 0.055, 1.0))
    add_socket(ng, "Crevice Color", "INPUT", "NodeSocketColor", (0.016, 0.009, 0.005, 1.0))
    add_socket(ng, "Scale", "INPUT", "NodeSocketFloat", 120.0, 10.0, 400.0)
    add_socket(ng, "Wear", "INPUT", "NodeSocketFloat", 0.72, 0.0, 1.0)
    add_socket(ng, "Grime", "INPUT", "NodeSocketFloat", 0.75, 0.0, 1.0)
    add_socket(ng, "Seed", "INPUT", "NodeSocketFloat", 0.0, -100.0, 100.0)

    L = ng.links
    N = ng.nodes

    tex = N.new("ShaderNodeTexCoord")
    seed_vec = N.new("ShaderNodeCombineXYZ")
    L.new(gi.outputs["Seed"], seed_vec.inputs["X"])
    L.new(gi.outputs["Seed"], seed_vec.inputs["Y"])
    L.new(gi.outputs["Seed"], seed_vec.inputs["Z"])

    pos = N.new("ShaderNodeVectorMath")
    pos.operation = "ADD"
    L.new(tex.outputs["Object"], pos.inputs[0])
    L.new(seed_vec.outputs["Vector"], pos.inputs[1])

    # Fine leather pebble cells
    pebble = N.new("ShaderNodeTexVoronoi")
    pebble.feature = "SMOOTH_F1"
    pebble.inputs["Smoothness"].default_value = 0.25
    L.new(pos.outputs["Vector"], pebble.inputs["Vector"])
    L.new(gi.outputs["Scale"], pebble.inputs["Scale"])

    # Macro oil/palm darkening
    oil = N.new("ShaderNodeTexNoise")
    oil.inputs["Scale"].default_value = 18.0
    oil.inputs["Detail"].default_value = 6.0
    oil.inputs["Roughness"].default_value = 0.65
    L.new(pos.outputs["Vector"], oil.inputs["Vector"])

    # Tight AO so grooves between cord risers sit deep and dark
    ao = N.new("ShaderNodeAmbientOcclusion")
    ao.samples = 8
    ao.inputs["Distance"].default_value = 0.024
    ao_pow = N.new("ShaderNodeMath")
    ao_pow.operation = "POWER"
    ao_pow.inputs[1].default_value = 2.2
    L.new(ao.outputs["AO"], ao_pow.inputs[0])

    cav = N.new("ShaderNodeMath")
    cav.operation = "SUBTRACT"
    cav.inputs[0].default_value = 1.0
    L.new(ao_pow.outputs["Value"], cav.inputs[1])

    grime_mask = N.new("ShaderNodeMath")
    grime_mask.operation = "MULTIPLY"
    grime_mask.use_clamp = True
    L.new(cav.outputs["Value"], grime_mask.inputs[0])
    L.new(gi.outputs["Grime"], grime_mask.inputs[1])

    # Burnished palm highlight on raised cord ridges
    edge_raw, _ = add_edge_curvature_mask(ng, 0.004, 0.02, 0.24)
    edge_mask = N.new("ShaderNodeMath")
    edge_mask.operation = "MULTIPLY"
    edge_mask.use_clamp = True
    L.new(edge_raw, edge_mask.inputs[0])
    L.new(gi.outputs["Wear"], edge_mask.inputs[1])

    oil_mod = N.new("ShaderNodeMapRange")
    oil_mod.clamp = True
    oil_mod.inputs["From Min"].default_value = 0.25
    oil_mod.inputs["From Max"].default_value = 0.78
    oil_mod.inputs["To Min"].default_value = 0.68
    oil_mod.inputs["To Max"].default_value = 1.20
    L.new(oil.outputs["Fac"], oil_mod.inputs["Value"])

    col_base = make_mix_color(ng, "MULTIPLY")
    col_base.inputs["Factor"].default_value = 0.75
    L.new(gi.outputs["Base Color"], col_base.inputs["A"])
    L.new(oil_mod.outputs["Result"], col_base.inputs["B"])

    col_grime = make_mix_color(ng, "MIX")
    L.new(grime_mask.outputs["Value"], col_grime.inputs["Factor"])
    L.new(col_base.outputs["Result"], col_grime.inputs["A"])
    L.new(gi.outputs["Crevice Color"], col_grime.inputs["B"])

    col_final = make_mix_color(ng, "MIX")
    L.new(edge_mask.outputs["Value"], col_final.inputs["Factor"])
    L.new(col_grime.outputs["Result"], col_final.inputs["A"])
    L.new(gi.outputs["Edge Color"], col_final.inputs["B"])

    # Roughness: 0.42 burnished palm ridges, 0.66 leather body, 0.88 cord-groove grime
    rough_base = N.new("ShaderNodeMapRange")
    rough_base.clamp = True
    rough_base.inputs["To Min"].default_value = 0.56
    rough_base.inputs["To Max"].default_value = 0.76
    L.new(pebble.outputs["Distance"], rough_base.inputs["Value"])

    rough_grime = make_mix_float(ng)
    rough_grime.inputs["B"].default_value = 0.88
    L.new(grime_mask.outputs["Value"], rough_grime.inputs["Factor"])
    L.new(rough_base.outputs["Result"], rough_grime.inputs["A"])

    rough_final = make_mix_float(ng)
    rough_final.inputs["B"].default_value = 0.42
    L.new(edge_mask.outputs["Value"], rough_final.inputs["Factor"])
    L.new(rough_grime.outputs["Result"], rough_final.inputs["A"])

    bump = N.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.34
    bump.inputs["Distance"].default_value = 0.0022
    L.new(pebble.outputs["Distance"], bump.inputs["Height"])

    metal_zero = N.new("ShaderNodeValue")
    metal_zero.outputs[0].default_value = 0.0

    L.new(col_final.outputs["Result"], go.inputs["Base Color"])
    L.new(metal_zero.outputs["Value"], go.inputs["Metallic"])
    L.new(rough_final.outputs["Result"], go.inputs["Roughness"])
    L.new(ao_pow.outputs["Value"], go.inputs["AO"])
    L.new(bump.outputs["Normal"], go.inputs["Normal"])
    return ng


def main():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    no_render = "--no-render" in argv

    bpy.ops.wm.read_factory_settings(use_empty=True)
    build_wood_group()
    build_iron_group()
    build_stone_group()
    build_steel_group()
    build_leather_group()

    m_wood = make_material("D20_Mat_Wood", "D20_Wear_Wood")
    m_iron = make_material("D20_Mat_Iron", "D20_Wear_Iron")
    m_stone = make_material("D20_Mat_Stone", "D20_Wear_Stone")
    m_steel = make_material("D20_Mat_Steel", "D20_Wear_Steel")
    m_leather = make_material("D20_Mat_Leather", "D20_Wear_Leather")

    bpy.ops.wm.save_as_mainfile(filepath=BLEND_PATH)
    print(f"[wear_library] saved {BLEND_PATH} with D20_Wear_Wood, D20_Wear_Iron, D20_Wear_Stone, D20_Wear_Steel, D20_Wear_Leather")

    if not no_render:
        render_swatches([("Wood", m_wood), ("Iron", m_iron), ("Stone", m_stone), ("Steel", m_steel), ("Leather", m_leather)])
        print(f"[wear_library] rendered {SWATCH_PATH}")


if __name__ == "__main__":
    main()
