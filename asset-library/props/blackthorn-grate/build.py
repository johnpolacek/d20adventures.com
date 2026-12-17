"""Fixed-pitch forged lid. The hinge pin and socket stay on the stone surround."""
import json
import os
import sys
import bmesh
import bpy
from mathutils import Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
import prop_kit

bpy.ops.wm.read_factory_settings(use_empty=True)
spec = prop_kit.load_spec(HERE)
materials = prop_kit.build_materials(spec)
parts = {}
dims = {p["id"]: p for p in spec["parts"]}
bars = dims["bars"]
centers = [(i - (bars["count"] - 1) / 2) * bars["pitch"] for i in range(bars["count"])]
for name, p in dims.items():
    bm = bmesh.new()
    if name == "studs":
        for x in centers:
            for y in (-dims["straps"]["offset"], dims["straps"]["offset"]):
                matrix = Matrix.Translation((x, y, p["base"] + p["height"] / 2))
                bmesh.ops.create_cone(bm, cap_ends=True, segments=8, radius1=p["radius"],
                                      radius2=p["radius"] * 0.65, depth=p["height"], matrix=matrix)
    else:
        points = [(x, 0) for x in centers] if name == "bars" else [(0, s * p["offset"]) for s in (-1, 1)]
        w, d, h = p["size"]
        for x, y in points:
            center = (x, y, p.get("base", 0) + h / 2)
            matrix = Matrix.Translation(center) @ Matrix.Diagonal((w, d, h, 1))
            bmesh.ops.create_cube(bm, size=1, matrix=matrix)
    parts[name] = prop_kit.finalize_bmesh(name, bm, materials[p["material"]],
                                          bevel_width=0 if name == "studs" else 0.005)

report = prop_kit.check_assembly(parts, spec)
print(report)
if not report["ok"] and "--strict" in sys.argv:
    raise RuntimeError(report["failures"])
if "--no-bake" not in sys.argv:
    hero, report["export"] = prop_kit.bake_and_export(parts, spec, HERE)
    if "--no-render" not in sys.argv:
        report["preview"] = os.path.basename(prop_kit.render_preview_sheet(hero, HERE))
    with open(os.path.join(HERE, "report.json"), "w") as f:
        json.dump(report, f, indent=2)
