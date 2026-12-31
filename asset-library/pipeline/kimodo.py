"""A clip NVIDIA's Kimodo made, as a looping, in-place file for asset-library/moves, on the bone names retarget.ts reads.

    python3 -I asset-library/pipeline/kimodo.py <clip.npz> asset-library/moves/kimodo/low-creep.glb

The sneak is `crouch_sneak.npz` from AssetFurnace (github.com/Bingeljell/image-to-3dlab, Apache-2.0, credit asked for in
its NOTICE), image_to_3dlab/motions at commit 0d213f087209, sha256 4455256d...ef224b. Made with Kimodo-SOMA-RP-v1.1, whose
licence leaves what it makes to whoever made it. Its clips are packed: each joint's turn in the world by frame, the first
frame's joints and where the hips go. The best loop in the clip is found, the way across the ground is taken out, and
the end is eased into the start.

The hands of the clip are clasped at the belt. The owner chose them lower and apart (2026-12-31), so each arm is eased
part of the way to how it hangs in the library's idle.
"""
import json
import struct
import sys

import numpy as np

J = ["Hips", "Spine1", "Spine2", "Chest", "Neck1", "Neck2", "Head", "HeadEnd", "Jaw", "LeftEye", "RightEye"]
P = [-1, 0, 1, 2, 3, 4, 5, 6, 6, 6, 6]


def joint(name, parent):
    J.append(name)
    P.append(parent)
    return len(J) - 1


# Kimodo's 77 joints in its own order (SOMASkeleton77).
for a in ("Left", "Right"):
    up = 3
    for part in ("Shoulder", "Arm", "ForeArm", "Hand"):
        up = joint(a + part, up)
    hand = up
    for f in ("Thumb", "Index", "Middle", "Ring", "Pinky"):
        up = hand
        for part in (*range(1, 4 if f == "Thumb" else 5), "End"):
            up = joint(f"{a}Hand{f}{part}", up)
for a in ("Left", "Right"):
    up = 0
    for part in ("Leg", "Shin", "Foot", "ToeBase", "ToeEnd"):
        up = joint(a + part, up)
I = {n: i for i, n in enumerate(J)}

# How far each arm bone is turned on its parent in ual1:Idle_Loop, from arms straight out (w, x, y, z), and how much of
# the way there it is eased.
IDLE = {
    "LeftArm": (0.4, (0.8177, -0.0098, 0.0622, -0.5722)),
    "LeftForeArm": (0.35, (0.9636, 0.0429, -0.2638, -0.0049)),
    "LeftHand": (0.5, (0.9931, 0.0066, -0.1146, -0.0256)),
    "RightArm": (0.4, (0.8247, -0.0096, -0.0891, 0.5585)),
    "RightForeArm": (0.35, (0.9214, 0.1537, 0.3515, 0.0617)),
    "RightHand": (0.5, (0.9911, -0.0025, 0.1253, 0.0448)),
}
FPS = 30
# Frames eased from the end of the loop onto the ones just before its start.
SEAM = 8
# A loop's length in frames, and the least it moves (m/s) and its feet part (m): the clip stands still at both ends.
LOOP, MOVING, STRIDE = range(24, 80), 0.25, 0.35

# The library's name for each joint.
L = {"Hips": "pelvis", "Spine1": "spine_01", "Spine2": "spine_02", "Chest": "spine_03", "Neck1": "neck_01", "Head": "Head"}
for a, s in (("Left", "l"), ("Right", "r")):
    for ours, theirs in (("Shoulder", "clavicle"), ("Arm", "upperarm"), ("ForeArm", "lowerarm"), ("Hand", "hand"), ("Leg", "thigh"), ("Shin", "calf"), ("Foot", "foot"), ("ToeBase", "ball")):
        L[a + ours] = f"{theirs}_{s}"
    # Kimodo's fingers start in the palm. The thumb does not.
    for f in ("Thumb", "Index", "Middle", "Ring", "Pinky"):
        for i in (1, 2, 3):
            L[f"{a}Hand{f}{i + (f != 'Thumb')}"] = f"{f.lower()}_0{i}_{s}"


def mul(a, b):
    w, x, y, z = np.moveaxis(a, -1, 0)
    W, X, Y, Z = np.moveaxis(b, -1, 0)
    return np.stack([w * W - x * X - y * Y - z * Z, w * X + x * W + y * Z - z * Y, w * Y - x * Z + y * W + z * X, w * Z + x * Y - y * X + z * W], -1)


def inv(q):
    return q * np.array([1, -1, -1, -1.0])


def rot(q, v):
    return mul(mul(q, np.concatenate([np.zeros(v.shape[:-1] + (1,)), v], -1)), inv(q))[..., 1:]


def mix(a, b, w):
    b = b * np.where((a * b).sum(-1, keepdims=True) < 0, -1, 1)
    angle = np.arccos(np.clip((a * b).sum(-1, keepdims=True), -1, 1))
    small = angle < 1e-5
    s = np.where(small, 1, np.sin(angle))
    q = np.where(small, a * (1 - w) + b * w, (a * np.sin((1 - w) * angle) + b * np.sin(w * angle)) / s)
    return q / np.linalg.norm(q, axis=-1, keepdims=True)


def loop(Q, H, X):
    """The start and length of the stretch whose two ends are most alike, in pose and in how they move."""
    R, V = X - X[:, :1], np.gradient(X, axis=0)
    going = np.gradient(H[:, 2]) * FPS
    apart = X[:, I["LeftFoot"], 2] - X[:, I["RightFoot"], 2]
    keep = [I[k] for k in L if "Hand" not in k or k.endswith("Hand")]
    miss = lambda a, n: np.abs(R[a, keep] - R[a + n, keep]).mean() + 3 * np.abs(V[a, keep] - V[a + n, keep]).mean() + abs(H[a, 1] - H[a + n, 1])
    fits = [(miss(a, n), a, n) for n in LOOP for a in range(12, len(Q) - n - 6) if going[a : a + n].min() > MOVING and np.ptp(apart[a : a + n]) > STRIDE]
    if not fits:
        raise SystemExit("No loop in this clip")
    return min(fits)


def main(source, target):
    d = np.load(source, allow_pickle=False)
    Q, H, first = d["quats"].astype(float), d["hips"].astype(float), d["joints0"].astype(float)
    Q /= np.linalg.norm(Q, axis=-1, keepdims=True)
    T = len(Q)
    # Where each joint is from its parent at rest, arms straight out.
    off = np.zeros((77, 3))
    for j, p in enumerate(P):
        if p >= 0:
            off[j] = rot(inv(Q[0, p]), first[j] - first[p])
    # Turned to face the way it goes.
    way = H[int(T * 0.85)] - H[int(T * 0.2)]
    yaw = -np.arctan2(way[0], way[2])
    turn = np.array([np.cos(yaw / 2), 0, np.sin(yaw / 2), 0])
    Q = mul(np.broadcast_to(turn, Q.shape), Q)
    H = rot(np.broadcast_to(turn, (T, 4)), H)
    X, rest = np.zeros((T, 77, 3)), np.zeros((77, 3))
    X[:, 0] = H
    for j, p in enumerate(P):
        if p >= 0:
            X[:, j] = X[:, p] + rot(Q[:, p], np.broadcast_to(off[j], (T, 3)))
            rest[j] = rest[p] + off[j]
    seam, a, n = loop(Q, H, X)
    q, h = Q[a : a + n + 1].copy(), H[a : a + n + 1].copy()
    step = (h[-1] - h[0]) / n
    h -= step * np.arange(n + 1)[:, None]
    h[:, [0, 2]] -= h[:, [0, 2]].mean(0)
    for i in range(1, SEAM + 1):
        k, w = n - SEAM + i, i / SEAM
        w = w * w * (3 - 2 * w)
        q[k] = mix(q[k], Q[a - SEAM + i], w)
        h[k] = h[k] * (1 - w) + (H[a - SEAM + i] - H[a] + h[0] - step * (i - SEAM)) * w
    h[:, 1] -= X[:, :, 1].min()

    nodes, at, chunks, views, accessors, channels, samplers = [], {}, [], [], [], [], []

    def put(values, kind, **more):
        data = values.astype("<f4").tobytes()
        views.append({"buffer": 0, "byteOffset": sum(map(len, chunks)), "byteLength": len(data)})
        chunks.append(data)
        accessors.append({"bufferView": len(views) - 1, "componentType": 5126, "count": len(values), "type": kind, **more})
        return len(accessors) - 1

    times = put(np.arange(n + 1) / FPS, "SCALAR", min=[0], max=[float(np.float32(n / FPS))])

    def key(node, path, values, kind):
        samplers.append({"input": times, "output": put(values, kind)})
        channels.append({"sampler": len(samplers) - 1, "target": {"node": node, "path": path}})

    kept = [i for i, name in enumerate(J) if name in L]
    for j in kept:
        p = P[j]
        while p >= 0 and p not in kept:
            p = P[p]
        at[j] = len(nodes)
        nodes.append({"name": L[J[j]], "translation": (rest[j] - (rest[p] if p >= 0 else [0, rest[:, 1].min(), 0])).tolist()})
        if p >= 0:
            nodes[at[p]].setdefault("children", []).append(at[j])
        own = q[:, j] if p < 0 else mul(inv(q[:, p]), q[:, j])
        if J[j] in IDLE:
            share, hangs = IDLE[J[j]]
            own = mix(own, np.broadcast_to(np.array(hangs) / np.linalg.norm(hangs), own.shape), share)
        for i in range(1, n + 1):
            if (own[i] * own[i - 1]).sum() < 0:
                own[i] *= -1
        key(at[j], "rotation", own[:, [1, 2, 3, 0]], "VEC4")
    key(0, "translation", h, "VEC3")
    data = b"".join(chunks)
    gltf = {
        "asset": {"version": "2.0", "copyright": "AssetFurnace (github.com/Bingeljell/image-to-3dlab), Apache-2.0. Made with NVIDIA Kimodo. Changed: looped, arms eased."},
        "scene": 0, "scenes": [{"nodes": [0]}], "nodes": nodes, "buffers": [{"byteLength": len(data)}], "bufferViews": views, "accessors": accessors,
        "animations": [{"name": "Sneak", "channels": channels, "samplers": samplers}],
    }
    text = json.dumps(gltf).encode()
    text += b" " * (-len(text) % 4)
    with open(target, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, 28 + len(text) + len(data)))
        f.write(struct.pack("<I4s", len(text), b"JSON") + text + struct.pack("<I4s", len(data), b"BIN\0") + data)
    print(f"{target}: frames {a} to {a + n}, {n / FPS:.2f} s, ends {seam * 100:.1f} cm apart before easing, {step[2] * FPS:.2f} m/s")


main(*sys.argv[1:3])
