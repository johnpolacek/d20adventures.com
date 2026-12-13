"""Apply decoded weight fields only. Verify everything else byte for byte."""

import hashlib
import json
import shutil
import sys
from pathlib import Path

import numpy as np

from raw import Source


def unchanged(s):
    sha = hashlib.sha256()
    b = np.memmap(s.file, dtype="u1", mode="r")
    cursor = 0
    attrs = [s.attr(k) for k in ("JOINTS_0", "JOINTS_1", "WEIGHTS_0", "WEIGHTS_1")]
    for a in sorted(attrs, key=lambda a: a.offset):
        assert a.offset >= cursor
        sha.update(b[cursor : a.offset])
        cursor = a.offset + a.nbytes
    sha.update(b[cursor:])
    return sha.hexdigest()


def top(w, k):
    indices = np.argsort(-w, axis=1, kind="stable")[:, :k]
    values = np.take_along_axis(w, indices, axis=1)
    assert np.isfinite(values).all() and values.min() >= 0 and values.sum(1).min() > 0
    values /= values.sum(1, keepdims=True)
    return indices.astype("u1"), values


if __name__ == "__main__":
    src = Source()
    base = unchanged(src)
    pos, inv = np.unique(src.v, axis=0, return_inverse=True)
    seeds = [int(v) for v in sys.argv[1:]]
    records = {}
    for seed in seeds:
        with np.load(f"work/runs/skin{seed}.npz") as file:
            assert np.array_equal(file["verts"], pos)
            w = file["weights"]
        assert w.shape == (len(pos), 52)
        # Use the existing two VEC4 sets for Blender, matching the source's
        # eight available slots. The runtime export uses its four slots.
        idx, val = top(w, 8)
        target = f"work/runs/seed{seed}.glb"
        shutil.copyfile(src.file, target)
        s = Source(target)
        for m in range(2):
            for attr, a in [("JOINTS_", idx), ("WEIGHTS_", val)]:
                dest = s.attr(attr + str(m), "r+")
                dest[:] = a[inv.reshape(-1), 4 * m : 4 * m + 4]
                dest.flush()
        assert np.allclose((s.attr("WEIGHTS_0") + s.attr("WEIGHTS_1")).sum(1), 1)
        assert s.names == src.names and np.array_equal(s.bind, src.bind) and unchanged(s) == base
        assert s.doc == src.doc
        head = pos[:, 1] > 0.41
        records[seed] = {
            "digest": hashlib.sha256(Path(target).read_bytes()).hexdigest(),
            "headShare": round(float(((val * (idx == 5)).sum(1))[head].mean()), 5),
            "tokens": np.load(f"work/runs/tokens{seed}.npy").reshape(-1).tolist(),
        }
        print(seed, base, records[seed]["headShare"], flush=True)
    Path("work/samples.json").write_text(
        json.dumps({"nonInfluenceBytes": base, "runs": records}, indent=1) + "\n"
    )
