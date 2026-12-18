"""Shared paper, leather and metalwork for the Kordavos story props. Dimensions in metres."""
import json
import math
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector
from pathlib import Path

import prop_kit


def loft(bm, loops):
    rings = [[bm.verts.new(v) for v in row] for row in loops]
    bm.faces.new(rings[0][::-1])
    for a, b in zip(rings, rings[1:]):
        for i in range(len(a)):
            bm.faces.new((a[i-1], a[i], b[i], b[i-1]))
    bm.faces.new(rings[-1])


def chart(bm, part, material, folder):
    # Curl both margins around a dowel, leaving a small gap inside the roll.
    radius = part["curl"]
    half = part["width"]/2 - radius
    d = part["depth"]/2
    loops = []
    for side in (-1, 1):
        for i in (range(20, -1, -1) if side < 0 else range(21)):
            a = i*math.pi/12
            loops.append([(side*(half+r*math.sin(a)), y, radius-r*math.cos(a))
                          for r, y in [(radius,-d),(radius,d),(radius-part["thick"],d),(radius-part["thick"],-d)]])
    loft(bm, loops)
    # Use the auction's actual chart. Object coordinates survive the bake's UV repack.
    group = material.node_tree.nodes["WearGroup"].node_tree
    coords = group.nodes.new("ShaderNodeTexCoord")
    uv = group.nodes.new("ShaderNodeVectorMath")
    uv.operation = "MULTIPLY_ADD"
    uv.inputs[1].default_value = (1/part["width"], 1/part["depth"], 0)
    uv.inputs[2].default_value = (.5,.5,0)
    image = group.nodes.new("ShaderNodeTexImage")
    image.image = bpy.data.images.load(str(folder.parents[2]/"public/stage/textures"/part["texture"]))
    output = next(n for n in group.nodes if n.type == "GROUP_OUTPUT")
    group.links.new(coords.outputs["Object"], uv.inputs[0])
    group.links.new(uv.outputs[0], image.inputs[0])
    group.links.new(image.outputs[0], output.inputs["Base Color"])


def model(p, material, folder):
    bm = bmesh.new()
    origin = Vector(p.get("at", [0,0,0]))
    if "texture" in p:
        chart(bm, p, material, folder)
    elif "size" in p:
        bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation(origin) @ Matrix.Diagonal((*p["size"],1)))
    elif "outline" in p:
        loft(bm, [[(x,y,z) for x,y in p["outline"]] for z in [p["base"],p["base"]+p["thick"]]])
    elif "strokes" in p:
        for line in p["strokes"]:
            for a,b in zip(line, line[1:]):
                start, end = Vector((*a,p["z"])), Vector((*b,p["z"]))
                delta = end-start
                frame = Matrix.Translation((start+end)/2) @ delta.to_track_quat("Z","Y").to_matrix().to_4x4()
                r = p["radius"]
                bmesh.ops.create_cone(bm, cap_ends=True, segments=p.get("sides", 8), radius1=r, radius2=r,
                                      depth=delta.length+r*.8, matrix=frame)
    else:
        rotation = Matrix.Rotation(math.pi/2 if p.get("alongX") else 0, 3, "Y")
        angles = [math.tau*i/p["sides"] for i in range(p["sides"])]
        def point(a, r, z):
            r *= 1 + p.get("wobble",0)*math.sin(5*a)
            return origin + rotation @ Vector((r*math.cos(a),r*math.sin(a),z))
        loft(bm, [[point(a,r,z) for a in angles] for z,r in p["profile"]])
    return prop_kit.finalize_bmesh(p["id"], bm, material, bevel_width=p.get("bevel",0))


def build(folder):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    spec = prop_kit.load_spec(folder)
    materials = prop_kit.build_materials(spec)
    parts = {p["id"]: model(p, materials[p["material"]], folder) for p in spec["parts"]}
    report = prop_kit.check_assembly(parts, spec)
    print(spec["id"], report["total_tris"], report["failures"], report["warnings"])
    if not report["ok"]:
        sys.exit(1)
    if "--no-bake" in sys.argv:
        return
    hero, report["export"] = prop_kit.bake_and_export(parts, spec, str(folder))
    if "--no-render" not in sys.argv:
        report["preview"] = Path(prop_kit.render_preview_sheet(hero, str(folder))).name
    (folder/"report.json").write_text(json.dumps(report, indent=2))
