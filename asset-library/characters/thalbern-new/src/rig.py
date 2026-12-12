"""Rest skeleton and weights. Dimensions are in millimetres, +Z toward viewer."""

from mesh import bone, pos, ramp
import numpy as np
from numpy import abs

sides = [("Left", 1), ("Right", -1)]
fingers = ["Index", "Middle", "Ring", "Pinky", "Thumb"]


def finger_path(side, s, i):
    w = pos(side + "Hand")
    if i == 4:
        return w + np.array([[-13 * s, -23, 27], [-27 * s, -46, 45], [-34 * s, -68, 57], [-38 * s, -87, 62]])
    axis = np.array([s * (0.05 - i * 0.012), -1, 0.115 - i * 0.078])
    first = w + np.array([s * (3 - abs(i - 1) * 2), -94 + abs(i - 1) * 5, 32 - 21 * i])
    return first + np.array([0, 39, 65, 86])[:, None] * axis * [0.94, 1, 0.94, 0.78][i]


def skeleton():
    bone("Root", [0, 0, 0])
    for n, y, z, p in [
        ("Hips", 948, 0, "Root"),
        ("Spine", 1070, 0, "Hips"),
        ("Spine1", 1200, -2, "Spine"),
        ("Spine2", 1332, -7, "Spine1"),
        ("Neck", 1490, 0, "Spine2"),
        ("Head", 1605, 12, "Neck"),
    ]:
        bone(n, [0, y, z], p)
    bone("PackStrap", [-65, 1341, -185], "Spine2")
    bone("BackSling", [44, 1341, -169], "Spine2")
    # Lid controls move in the frame of the head, shared bilaterally.
    for name, loc in {
        "LidTravel": [0, 1684, 107],
        "LidOuter": [0, 1680, 102],
        "LidInner": [0, 1677, 97],
        "LeftBrow": [30, 1697, 104],
        "RightBrow": [-30, 1697, 104],
        "MouthCorner": [22, 1606, 115],
    }.items():
        bone(name, loc, "Head")
    for side, s in sides:
        for n, x, y, z, p in [
            ("Shoulder", 50, 1442, 0, "Spine2"),
            ("Arm", 201, 1441, 0, "Shoulder"),
            ("ForeArm", 323, 1140, -17, "Arm"),
            ("Hand", 383, 881, 29, "ForeArm"),
            ("UpLeg", 91, 948, 0, "Hips"),
            ("Leg", 115, 519, 12, "UpLeg"),
            ("Foot", 125, 90, -16, "Leg"),
            ("ToeBase", 125, 38, 126, "Foot"),
        ]:
            bone(side + n, [s * x, y, z], side + p if p not in ("Spine2", "Hips") else p)
        for i, f in enumerate(fingers):
            prefix = side + "Hand" + f
            for j, p in enumerate(finger_path(side, s, i)[:3]):
                bone(prefix + str(j + 1), p, prefix + str(j) if j else side + "Hand")
        bone(side + "ArmHalf", pos(side + "Arm"), side + "Shoulder")
        bone(side + "ForeArmMid", pos(side + "ForeArm"), side + "ForeArm")
        bone(side + "ForeArmRoll", pos(side + "ForeArm"), side + "ForeArm")


def trunk(y):
    a, b, c = [ramp(i, j, y) for i, j in [(985, 1110), (1110, 1230), (1230, 1330)]]
    return {"Hips": 1 - a, "Spine": a - b, "Spine1": b - c, "Spine2": c}


def limb(side, t):
    k = ramp(0.81, 1.17, t)
    mid = ramp(1.17, 1.52, t)
    roll = ramp(1.52, 1.9, t)
    half = 1 - ramp(0.04, 0.38, t)
    return {
        side + "ArmHalf": half,
        side + "Arm": 1 - k - half,
        side + "ForeArm": k - mid,
        side + "ForeArmMid": mid - roll,
        side + "ForeArmRoll": roll,
    }


def leg(side, y):
    a, b, c = [ramp(i, j, y) for i, j in [(73, 150), (453, 590), (860, 1000)]]
    return {"Hips": c, side + "UpLeg": b - c, side + "Leg": a - b, side + "Foot": 1 - a}
