"""Bake a Baku source scene with the same checks and maps as the bmesh props."""
import json
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(__file__))
import prop_kit


def bake(folder):
    spec = prop_kit.load_spec(folder)
    bpy.ops.wm.open_mainfile(filepath=os.path.join(folder, "baku-source.blend"))
    parts = {p["id"]: bpy.data.objects[p["id"]] for p in spec["parts"]}
    for obj in list(bpy.context.scene.objects):
        if obj.type in {"LIGHT", "CAMERA"}:
            bpy.data.objects.remove(obj, do_unlink=True)

    report = prop_kit.check_assembly(parts, spec)
    print(spec["id"], report["total_tris"], report["max_part_gap_mm"], report["failures"], report["warnings"])
    if not report["ok"]:
        sys.exit(1)
    if "--no-bake" in sys.argv:
        return
    hero, report["export"] = prop_kit.bake_and_export(parts, spec, folder)
    if "--no-render" not in sys.argv:
        report["preview"] = os.path.basename(prop_kit.render_preview_sheet(hero, folder))
    with open(os.path.join(folder, "report.json"), "w", encoding="utf-8") as out:
        json.dump(report, out, indent=2)


bake(sys.argv[sys.argv.index("--") + 1])
