"""Extract only the visible MakeHuman skin, Mixamo weights and face test data."""

import json
from pathlib import Path

import addon_utils
import bpy
import numpy as np

if not addon_utils.enable("bl_ext.user_default.mpfb", default_set=True):
    raise RuntimeError("Enable MPFB as a Blender extension")

from bl_ext.user_default.mpfb.services.humanservice import HumanService
from bl_ext.user_default.mpfb.services.targetservice import TargetService

mesh = HumanService.create_human()
rig = HumanService.add_builtin_rig(mesh, "mixamo")
bones = list(rig.data.bones)
names = [b.name.removeprefix("mixamorig:") for b in bones]
groups = {mesh.vertex_groups[b.name].index: i for i, b in enumerate(bones)}
body = mesh.vertex_groups["body"].index
vertices = [v for v in mesh.data.vertices if any(g.group == body for g in v.groups)]
weights = np.zeros((len(vertices), len(bones)))
for row, v in enumerate(vertices):
    for g in v.groups:
        if g.group in groups:
            weights[row, groups[g.group]] = g.weight
# MPFB supplies relative bone weights. Normalize before interpolating.
assert weights.sum(1).min() > 0
weights /= weights.sum(1, keepdims=True)


# Blender to glTF axes, in metres.
def xyz(points):
    return np.array(list(points))[:, [0, 2, 1]] * [1, 1, -1]


def surface():
    bpy.context.view_layer.update()
    evaluated = mesh.evaluated_get(bpy.context.evaluated_depsgraph_get())
    assert len(evaluated.data.vertices) == len(mesh.data.vertices)
    return xyz(evaluated.data.vertices[v.index].co for v in vertices)


for modifier in mesh.modifiers:
    modifier.show_viewport = False
rest = surface()
face = {}
for target in sorted(Path("work/targets/faceunits").glob("*.target")):
    if target.stem.startswith(("eyeBlink", "brow")):
        key = TargetService.load_target(mesh, str(target.resolve()), weight=1, name=target.stem)
        delta = surface() - rest
        moved = np.linalg.norm(delta, axis=1) * 1000
        print(target.stem, (moved > 0.01).sum(), "points, max mm", moved.max())
        assert moved.max() > 1
        face[target.stem] = delta
        key.value = 0
assert len(face) == 7 and np.allclose(surface(), rest)
np.savez(
    "work/donor.npz",
    names=names,
    pos=rest,
    weights=weights,
    joints=xyz(b.head_local for b in bones),
    tails=xyz(b.tail_local for b in bones),
    **face,
)
print(bpy.app.version_string, len(bones), rest.shape)

# For the separate, in-memory viewer study only. Keep an eye-centred patch
# in millimetres and both brow poses. No face data enters the GLB writer.

up = face["browInnerUp"] + face["browOuterUpLeft"] + face["browOuterUpRight"]
down = face["browDownLeft"] + face["browDownRight"]
patch = (rest[:, 2] > 0.08) & (rest[:, 1] > 1.55) & (rest[:, 1] < 1.63)
samples = np.hstack((rest - [0, 1.554, 0.135], up, down))[patch] * 1000
Path("work/brows.json").write_text(json.dumps(samples.round(4).tolist()))
