"""Read a conventional, single-primitive GLB. Patch only its influence streams."""

import json
import struct
from pathlib import Path

import numpy as np


class Source:
    def __init__(self, file="work/base/Thalbern.glb"):
        self.file = Path(file)
        with self.file.open("rb") as f:
            magic, version, size, n, typ = struct.unpack("<4s4I", f.read(20))
            assert (
                magic == b"glTF" and version == 2 and typ == 0x4E4F534A and size == self.file.stat().st_size
            )
            self.doc = j = json.loads(f.read(n))
            self.start = f.tell() + 8
        skin = j["skins"][0]
        js = skin["joints"]
        self.nodes = [j["nodes"][i] for i in js]
        self.names = [v["name"] for v in self.nodes]
        self.parents = np.array(
            [next((k for k, n in enumerate(self.nodes) if i in n.get("children", [])), -1) for i in js]
        )
        assert len(self.names) == 52 and (self.parents < np.arange(52)).all()
        self.bind = np.linalg.inv(
            self.array(skin["inverseBindMatrices"]).reshape(-1, 4, 4).transpose(0, 2, 1)
        )
        self.joint = self.bind[:, :3, 3]
        prim = j["meshes"][0]["primitives"][0]
        self.attrs = prim["attributes"]
        self.v = self.attr("POSITION")
        self.t = self.array(prim["indices"]).reshape(-1, 3)

    def array(self, i, mode="r"):
        a = self.doc["accessors"][i]
        v = self.doc["bufferViews"][a["bufferView"]]
        count = {"VEC2": 2, "VEC3": 3, "VEC4": 4, "SCALAR": 1, "MAT4": 16}[a["type"]]
        dtype = {5121: "u1", 5123: "<u2", 5125: "<u4", 5126: "<f4"}[a["componentType"]]
        offset = self.start + v.get("byteOffset", 0) + a.get("byteOffset", 0)
        assert not v.get("byteStride")
        return np.memmap(self.file, dtype=dtype, offset=offset, shape=(a["count"], count), mode=mode)

    def attr(self, name, mode="r"):
        return self.array(self.attrs[name], mode)


def order(limbs_first=False):
    # Same tree and bind positions. Try legs before spine and arms before neck.
    return [0, *range(44, 52), 1, 2, 3, *range(6, 44), 4, 5] if limbs_first else list(range(52))


def samples(seed, limbs_first=False):
    # glTF y-up to Blender edit space, using the inverse binds, without
    # resampling or replacing the source skeleton. The model takes a point
    # cloud of face samples with flat normals, plus a joint-token prefix.
    s = Source()
    centre = (s.v.min(0) + s.v.max(0)) / 2
    mul = 2 / np.ptp(s.v, axis=0).max()

    def normalize(v):
        return ((v - centre) * mul)[:, [0, 2, 1]] * np.array([1, -1, 1], "f")

    j = normalize(s.joint)
    q = np.rint((j + 1) * 128).clip(0, 255).astype(int)
    # TokenizerPart, articulation, unconstrained names. Use the known joint
    # array in topological order, including the branch parent each time.
    seq = [257, 266, 260]
    previous = -1
    for i in order(limbs_first):
        parent = s.parents[i]
        if parent != previous:
            seq.extend([256, *q[parent]])
        seq.extend(q[i])
        previous = i
    seq.append(258)
    rng = np.random.default_rng(seed)
    p = normalize(s.v)
    a, b, c = p[s.t].transpose(1, 0, 2)
    normals = np.cross(b - a, c - a)
    area = np.linalg.norm(normals, axis=-1)
    cum = area.astype(float).cumsum()
    take = cum.searchsorted(rng.random(54000) * cum[-1])
    uv = rng.random((len(take), 2))
    uv = np.where(uv.sum(1)[:, None] > 1, 1 - uv, uv)
    xyz = a[take] + (b - a)[take] * uv[:, :1] + (c - a)[take] * uv[:, 1:]
    unit = normals[take] / area[take, None]
    cloud = np.column_stack((xyz, unit)).astype("f")
    return cloud, seq, centre, mul


if __name__ == "__main__":
    s = Source()
    print(s.names[:9], s.parents)
    print(s.joint[[0, 3, 5, 7, 8, 9, 44, 45, 46]])
    print(samples(17)[1][:46])
