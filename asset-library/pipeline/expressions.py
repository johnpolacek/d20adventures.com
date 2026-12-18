# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy", "scipy", "opencv-python-headless", "ai-edge-litert"]
# ///
"""uv run --python 3.12 asset-library/pipeline/expressions.py

Offline trial on the polished Hi3D UV layout. The original portrait still has
both eyes, unlike the final face-card atlas with the two socket holes.
"""
import datetime
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import urllib.request

import cv2
import numpy as np
from scipy.interpolate import RBFInterpolator
from scipy.spatial import cKDTree

import face

LIB = Path(__file__).resolve().parents[1] / "characters"
SOURCE = LIB / "thalbern-hand-sculpt"
TRIAL = LIB / "thalbern-hi3d-expr"
PORTRAIT = LIB / "thalbern-hi3d-polish/art/portrait.png"
HELPER = Path(__file__).with_name("expression-glb.mjs")
MODEL = "gnm_openxr_head.npz"
SHA = "92b12b276fa9612c529ff58ff68847691ba31ec3551f498f8f7e32a5dc544229"
# OpenXR muscle groups. Combine both sides and all four lip quadrants.
POSES = {
    "blink": dict(eyes_closed=1, lid_tightener=0.25),
    "smile": dict(lip_corner_puller=0.8, cheek_raiser=0.55),
    "angry": dict(brow_lowerer=0.95, lip_pressor=0.5, lip_corner_depressor=0.45),
    "surprise": dict(inner_brow_raiser=0.8, outer_brow_raiser=0.9, upper_lid_raiser=0.6, jaw_drop=0.28),
    "wince": dict(cheek_raiser=0.8, nose_wrinkler=0.75, brow_lowerer=0.65, upper_lip_raiser=0.45),
    "jawOpen": dict(jaw_drop=0.36, lower_lip_depressor=0.13),
    "mouthFunnel": dict(lip_funneler=0.68, lip_pucker=0.35),
    "browLift": dict(inner_brow_raiser=0.7, outer_brow_raiser=0.75),
}


def cached(path, url):
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        with urllib.request.urlopen(url, timeout=120) as src, tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as dst:
            shutil.copyfileobj(src, dst)
        Path(dst.name).replace(path)
    return path


def landmarks():
    model = cached(Path.home() / ".cache/gnm/models/v4_0" / MODEL,
                   "https://huggingface.co/google/gnm-v4/resolve/main/v4_0/" + MODEL)
    if hashlib.sha256(model.read_bytes()).hexdigest() != SHA:
        raise ValueError(f"Unexpected GNM Head weights in {model}")
    meta = cached(face.model_path().with_name("metadata.json"), face.GLR_MODEL_URL.replace("model.tflite", "metadata.json"))
    ids = json.loads(meta.read_text())["signatures"][0]["tasks"][0]["landmarks"]["landmark_indices"]
    assert len(ids) == 729 and ids[face.NOSE_TIP] == 12296
    surface = list(face.FACE_SURFACE)
    indices = np.asarray(ids)[surface]
    image = cv2.imread(str(PORTRAIT))
    points = face.points(image)
    if points is None:
        raise ValueError("No GLR fit on the uncut portrait")
    # At zero identity and rest rotations the NumPy GNM forward pass reduces
    # to template + coefficients @ expression_basis. Remove translation
    # over the full head before selecting the densely sampled mouth and eyes.
    with np.load(model) as head:
        neutral = head["template_vertex_positions"] * 1000
        basis = head["expression_basis"] * 1000
        names = head["expression_names"]
        weights = np.zeros((len(POSES), len(names)))
        for i, pose in enumerate(POSES.values()):
            for group, amount in pose.items():
                match = [n == group or n.startswith(group + "_") for n in names]
                assert any(match), group
                weights[i, match] = amount
        posed = neutral + np.einsum("pe,evc->pvc", weights, basis)
    deltas = posed - neutral
    deltas -= deltas.mean(axis=1, keepdims=True)
    assert np.abs(deltas.mean(axis=1)).max() < 1e-8
    return points[surface] / image.shape[1::-1], neutral[indices], deltas[:, indices]


def sample_card(uv, xyz, tri, points):
    # Barycentric projection in the portrait UVs. Across the eye holes, fit
    # the neighbouring rim locally. No new eye or mouth geometry is made.
    a, b, c = uv[tri].transpose(1, 0, 2)
    matrix = np.stack([b - a, c - a], axis=2)
    good = np.abs(np.linalg.det(matrix)) > 1e-10
    inv = np.linalg.inv(matrix[good])
    tree = cKDTree(uv)
    samples = []
    for p in points:
        w = np.einsum("ijk,ik->ij", inv, p - a[good])
        bary = np.column_stack([1 - w.sum(axis=1), w])
        k = bary.min(axis=1).argmax()
        if bary[k].min() >= -1e-6:
            samples.append(bary[k] @ xyz[tri[good][k]])
        else:
            _, ix = tree.query(p, k=16)
            samples.append(np.linalg.lstsq(np.c_[uv[ix] - p, np.ones(len(ix))], xyz[ix], rcond=None)[0][2])
    return np.asarray(samples)


def boundary(xyz, tri):
    # Weld only for the distance calculation. A split UV or normal may
    # duplicate one position many times in the exported index buffer.
    unique, inverse = np.unique(xyz, axis=0, return_inverse=True)
    corners = inverse[tri]
    edges = np.sort(np.vstack([corners[:, [i, (i + 1) % 3]] for i in range(3)]), axis=1)
    edge, count = np.unique(edges, axis=0, return_counts=True)
    pins = np.unique(edge[count != 2])
    return cKDTree(unique[pins]).query(xyz)[0]


def guard_folds(xyz, tri, unit, raw, distance):
    # Check the decoded shorts, including blended speech. A few sliver
    # triangles amplify even one quantization step. Move just their corners
    # together, propagating the correction across coincident UV splits.
    _, first, inverse = np.unique(xyz, axis=0, return_index=True, return_inverse=True)
    corners = inverse[tri]
    v = xyz[first]
    q = np.rint(raw[first] / unit).astype(np.int16)
    pins = distance[first] == 0

    def normals(p):
        a, b, c = p[corners].transpose(1, 0, 2)
        return np.cross(b - a, c - a)

    n = normals(v)
    area = (n * n).sum(axis=1)
    blends = list(np.eye(len(POSES)))
    for mouth in [(1, 0), (0, 1), (1, 1)]:
        for blink in [0, 1]:
            for brow in [-0.22, 0.77]:
                blends.append([blink, 0, 0, 0, 0, *mouth, brow])
    for _ in range(24):
        bad = np.zeros(len(corners), dtype=bool)
        for weights in blends:
            posed = v + np.einsum("vpc,p->vc", q, weights) * unit
            bad |= (normals(posed) * n).sum(axis=1) < 0.08 * area
        if not bad.any():
            return q[inverse]
        for ids in corners[bad]:
            q[ids] = 0 if pins[ids].any() else np.rint(q[ids].mean(axis=0))
    raise ValueError("Folded card after quantization")


def transfer(card, points, neutral, deltas):
    unit = card["scale"] / 32767
    xyz = np.array(card["xyz"]) * unit
    tri = np.array(card["triangles"]).reshape(-1, 3)
    sample = sample_card(np.array(card["uv"]) / 65535, xyz, tri, points)
    # Proper similarity fit, then use the corresponding hero surface points
    # as the centres of a regularized thin plate spline for all poses at once.
    a, b = neutral - neutral.mean(0), sample - sample.mean(0)
    u, s, vt = np.linalg.svd(a.T @ b)
    rot = u @ vt
    scale = s.sum() / (a * a).sum()
    error = np.linalg.norm(a @ rot * scale - b, axis=1)
    if np.linalg.det(rot) < 0 or np.median(error) > 12:
        raise ValueError("Wrong portrait or unsupported UV layout")
    field = RBFInterpolator(sample, (deltas @ rot * scale).transpose(1, 0, 2), smoothing=45)
    distance = boundary(xyz, tri)
    t = np.clip((distance - 1.5) / 15, 0, 1)
    fade = t * t * (3 - 2 * t)
    raw = field(xyz) * fade[:, None, None]
    # Suppress extrapolation behind the cheeks and into the hairline.
    nearest = cKDTree(sample).query(xyz)[0]
    raw *= np.clip((31 - nearest) / 22, 0, 1)[:, None, None]
    raw[np.linalg.norm(raw, axis=2) < 0.075] = 0
    out = guard_folds(xyz, tri, unit, raw, distance)
    assert not out[distance == 0].any()
    print(f"{len(xyz)} vertices, {(distance == 0).sum()} pinned, median fit {np.median(error):.2f} mm")
    for name, delta in zip(POSES, out.transpose(1, 0, 2)):
        print(name, "peak mm", round(float(np.linalg.norm(delta * unit, axis=1).max()), 2))
    return {name: out[:, i].tolist() for i, name in enumerate(POSES)}


def main():
    TRIAL.mkdir(exist_ok=True)
    figure = json.loads((SOURCE / "figure.json").read_text())
    figure.update(id=TRIAL.name, name="Thalbern (GNM expressions)", compareLabel="GNM expressions", previous=SOURCE.name, note="Eight face-card shapes")
    figure["source"]["built"] = datetime.date.today().isoformat()
    data = landmarks()
    with tempfile.TemporaryDirectory(dir=TRIAL) as folder:
        tmp = Path(folder)
        for level in figure["lods"][:2]:
            file = level["file"]
            card = json.loads(subprocess.check_output(["node", HELPER, SOURCE / file]))
            packet = json.dumps(dict(source=card, targets=transfer(card, *data))).encode()
            for name in (file, file.replace(".glb", ".ktx2.glb")):
                if name != file and not (SOURCE / name).exists():
                    if (TRIAL / name).exists():
                        raise ValueError(f"Missing {SOURCE / name}, cannot refresh trial KTX2")
                    continue
                subprocess.run(["node", HELPER, SOURCE / name, tmp / name], input=packet, check=True)
            level["megabytes"] = round((tmp / file).stat().st_size / 2**20, 2)
        for file in ("lod2.glb", figure["front"], figure["thumb"]):
            shutil.copyfile(SOURCE / file, tmp / file)
        for file in tmp.iterdir():
            file.replace(TRIAL / file.name)
    (TRIAL / "character.json").write_text(json.dumps(dict(id=TRIAL.name, body=SOURCE.name, trialOf=SOURCE.name), indent=2) + "\n")
    (TRIAL / "figure.json").write_text(json.dumps(figure, indent=2) + "\n")


if __name__ == "__main__":
    main()
