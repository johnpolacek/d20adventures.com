"""Held weapons. Profiles in cm along the grip, or across it for guards and axe heads. `turn` swings a part about the grip
in degrees, and `phase` turns its cross-section, 45 for a square one that lies flat."""
import json
import math
import os
import sys

import bmesh
import bpy
import prop_kit


def part_mesh(part, material):
    bm = bmesh.new()
    n = part.get("sides", 16)
    for copy in range(part.get("repeat", 1)):
        turn = math.tau * copy / part.get("repeat", 1) + math.radians(part.get("turn", 0))
        rings = []
        profile = part["profile_cm"]
        if "ribs" in part:
            length, radius, _ = profile[-1]
            profile = []
            for i in range(part["ribs"] + 1):
                t = 2 * i / part["ribs"] - 1
                r = radius + .1 * (1 - t * t)
                profile.append([length * t, r, r])
        for row in profile:
            z, rx, ry, x, tilt = (row + [0, 0])[:5]
            if part["id"] == "grip" and len(rings) % 2:
                rx += .075
                ry += .075
            tilt = math.radians(tilt)
            loop = []
            for i in range(n):
                a = i * math.tau / n + math.radians(part.get("phase", 0))
                u, v = rx * math.cos(a), ry * math.sin(a)
                px, pz = x + u * math.cos(tilt), z - u * math.sin(tilt)
                if part.get("across"):
                    px, pz = pz, px
                loop.append(bm.verts.new(((px * math.cos(turn) - v * math.sin(turn)) / 100,
                                          (px * math.sin(turn) + v * math.cos(turn)) / 100, pz / 100)))
            rings.append(loop)
        bm.faces.new(list(reversed(rings[0])))
        for lower, upper in zip(rings, rings[1:]):
            for i in range(n):
                j = (i + 1) % n
                bm.faces.new((lower[i], lower[j], upper[j], upper[i]))
        bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    return prop_kit.finalize_bmesh(part["id"], bm, material, bevel_width=part.get("bevel_mm", 0) / 1000)


def build(folder):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    spec = prop_kit.load_spec(folder)
    materials = prop_kit.build_materials(spec)
    parts = {p["id"]: part_mesh(p, materials[p["material"]]) for p in spec["parts"]}
    report = prop_kit.check_assembly(parts, spec)
    print(spec["id"], report["bounds_m"], report["total_tris"], report["warnings"], flush=True)
    if not report["ok"]:
        raise ValueError(report["failures"])
    if "--no-bake" in sys.argv:
        return
    hero, report["export"] = prop_kit.bake_and_export(parts, spec, folder)
    if "--no-render" not in sys.argv:
        report["preview"] = os.path.basename(prop_kit.render_preview_sheet(hero, folder))
    with open(os.path.join(folder, "report.json"), "w") as out:
        json.dump(report, out, indent=2)
