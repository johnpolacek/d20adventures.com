"""Clay passes of frozen Blender frames. Camera from skeleton only, fixed across takes."""

import json
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

kind, *tags = sys.argv[sys.argv.index("--") + 1 :]
root = Path("work") / kind
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = 4
scene.cycles.max_bounces = 1
scene.cycles.use_denoising = False
if "--studio" in tags:
    tags.remove("--studio")
    scene.render.engine = "BLENDER_WORKBENCH"
    shade = scene.display.shading
    shade.light = "STUDIO"
    shade.studio_light = "paint.sl"
    shade.color_type = "SINGLE"
    shade.single_color = (0.58, 0.52, 0.44)
    shade.show_cavity = True
    shade.cavity_type = "BOTH"
    shade.curvature_ridge_factor = 0.65
    shade.curvature_valley_factor = 1.1
    scene.display.render_aa = "16"
scene.render.resolution_x = scene.render.resolution_y = 480
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.render.film_transparent = True
scene.world = bpy.data.worlds.new("Studio")
scene.world.color = (0.31, 0.36, 0.44)
bpy.ops.object.camera_add(location=(0, 0, 3))
cam = scene.camera = bpy.context.object
cam.data.type = "ORTHO"
cam.data.ortho_scale = 1
mat = bpy.data.materials.new("Clay")
mat.diffuse_color = (0.49, 0.44, 0.38, 1)
mat.roughness = 0.76
for direction, power in [((-0.55, 0.82, 0.61), 2.55), ((1, 0.45, -0.72), 2.4), ((0.5, -0.2, 1), 0.48)]:
    bpy.ops.object.light_add(type="SUN")
    light = bpy.context.object
    light.rotation_euler = Vector(direction).to_track_quat("Z", "Y").to_euler()
    light.data.energy = power
    light.data.angle = 0.115

m = dict(np.load(root / "mesh.npz"))
plan = json.loads((root / "plan.json").read_text())
poses = json.loads((root / "joints.json").read_text())
for i, (e, pose) in enumerate(zip(plan["poses"], poses)):
    p = {k: Vector(v) for k, v in pose.items()}
    site = e["site"]
    bone = e["bone"]
    side = bone[:4] if bone.startswith("Left") else "Right"
    arm, elbow, hand, hip, knee, foot = [
        p[side + k] for k in ["Arm", "ForeArm", "Hand", "UpLeg", "Leg", "Foot"]
    ]
    up = (p["Spine2"] - p["Hips"]).normalized()
    lateral = (p["LeftArm"] - p["RightArm"]).normalized()
    front = lateral.cross(up).normalized()
    out = (1 if side == "Left" else -1) * lateral
    ctr = p[bone]
    if site == "shoulder":
        eye = (out + 0.79 * front + 0.25 * up).normalized()
        ctr = ctr + (elbow - arm) * 0.085
    elif site == "hip":
        out = (hip - p["Hips"]).normalized()
        eye = (0.86 * out + 0.52 * front + 0.23 * up).normalized()
        ctr = ctr + (knee - hip) * 0.08
    else:
        a, b = (hip, foot) if site == "knee" else (arm, hand)
        u, v = (a - ctr).normalized(), (b - ctr).normalized()
        eye = u.cross(v).normalized()
        # The elbow plane can face the torso. Look from the outer
        # side of the plane and keep both limb segments in profile.
        if site == "elbow":
            radial = (elbow - p["Spine2"]).normalized()
            if eye.dot(radial) < 0:
                eye = -eye
            eye = (eye + 0.5 * radial).normalized()
        elif eye.dot(out) < 0:
            eye = -eye
        eye = (eye + 0.13 * (u + v)).normalized()
        up = u
        ctr = ctr + (u + v) * (0.021 * np.ptp(m["rest"][:, 2]))
    x = up.cross(eye).normalized()
    y = eye.cross(x)
    width = (
        {"shoulder": 0.46, "elbow": 0.41, "hip": 0.51, "knee": 0.43}[site] * np.ptp(m["rest"][:, 2]) / 1.82
    )
    basis = np.array([x, y, eye]) / width
    # Hide distant limbs that cover the joint in a tuck. No smoothing,
    # remeshing or subdivision. Apply only a shared camera transformation.
    near = np.linalg.norm(m["rest"] - m[bone], axis=1) < width * 1.8
    region = m["tri"][near[m["tri"]].all(1)]
    vertices, indices = np.unique(region, return_inverse=True)
    faces = indices.reshape(-1, 3).tolist()
    for tag in tags:
        positions = np.load(root / (tag + ".npy"), mmap_mode="r")[i]
        xyz = (positions[vertices] - np.array(ctr)) @ basis.T
        mesh = bpy.data.meshes.new(bone)
        mesh.from_pydata(xyz.tolist(), [], faces)
        mesh.polygons.foreach_set("use_smooth", np.ones(len(faces), dtype=bool))
        mesh.materials.append(mat)
        ob = bpy.data.objects.new(bone, mesh)
        scene.collection.objects.link(ob)
        scene.render.filepath = str((root / f"{i}-{tag}.png").resolve())
        bpy.ops.render.render(write_still=True)
        bpy.data.objects.remove(ob, do_unlink=True)
        bpy.data.meshes.remove(mesh)
