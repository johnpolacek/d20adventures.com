# A character's face, close: the head of the pose sheet enlarged with real detail, and laid back in the sheet's place.
#
#   uv run --python 3.12 --with ai-edge-litert --with opencv-python-headless --with numpy asset-library/pipeline/face.py crop asset-library/characters/wollandora
#   (build.ts has the image tool paint face.png from head-crop.png)
#   uv run ... asset-library/pipeline/face.py warp asset-library/characters/wollandora
#
# The sheet gives a face about 130 pixels across, and a camera goes up to it. A head painted on its own has five times
# that, but it is another picture: its eyes are not where the sheet's are, and the model is the sheet's shape. So the
# close head is pulled onto the sheet's by the 398 exterior facial landmarks Google's GNM GLR (edge_xxs, Apache-2.0)
# finds in both, triangle by triangle, and what comes out is the sheet's head, four times the size, with the close
# head's detail where the sheet's features are.
#
#   uv run ... asset-library/pipeline/face.py fit asset-library/characters/wollandora [--eyes=painted]
#
# crop: <folder>/head-crop.png, the sheet's head enlarged, and face.json, where it was cut from.
# warp: <folder>/apose-face.png, for rig.py to paint the head from, in place of the sheet.
# fit:  <folder>/apose-face-fit.png, that head pulled onto the model's own face as rig.py drew it out (head-own.png),
#       delighted and tone-anchored to the model's PBR base colour, plus aligned 2D view-space PBR maps:
#       apose-face-rough.png (per-feature roughness: eyes, lips, T-zone, skin, brows/stubble) and
#       apose-face-normal.png (subtle high-pass skin/scar/stubble micro-normal, flat over eyes).
#       --eyes=painted keeps each eye as open as it was painted, for a model whose own are shut.

import json
import os
from pathlib import Path
import sys
import urllib.request

from ai_edge_litert.interpreter import Interpreter
import cv2
import numpy as np

K = 4

# Google GNM v4.0 Landmarks Regressor (GLR edge_xxs, Apache-2.0, ~33 MB TFLite).
# Output: 729 dense 2D facial + intraoral landmarks and per-point variances on a 448x448 ROI.
GLR_MODEL_URL = "https://huggingface.co/google/glr-v4/resolve/main/v4_0/tflite/glr_head_small/model.tflite"
GLR_ROI_SIZE = 448
GLR_EXPANSION = 0.2
GLR_MAX_STEPS = 3
GLR_CONVERGENCE_IOU = 0.95
# Real humanoid faces score face_sigma ~0.003..0.006, eye_sigma ~0.002..0.003; beasts/blanks score >0.09.
GLR_MAX_FACE_SIGMA = 0.04
GLR_MAX_EYE_SIGMA = 0.035

# Exterior facial surface subset (398 of the 729 GNM v4 landmarks): forehead-to-chin grid, eyelid rims,
# three periorbital skin rings per eye, and nostril rims. Excludes ears, scalp, neck, iris rings, and
# occluded intraoral teeth/tongue points that would expand the face oval or collapse Delaunay triangles.
FACE_SURFACE = (*range(0, 204), *range(213, 220), *range(395, 575), *range(584, 591))

# Ordered polygon contours among the 729 GNM v4 landmarks (image-left eye = actor's right first).
EYES = (
    [546, 545, 544, 543, 542, 541, 554, 555, 556, 557, 553, 552, 551, 550, 549, 548, 572, 547],
    [186, 185, 184, 183, 170, 171, 172, 173, 174, 175, 176, 201, 177, 178, 179, 180, 181, 182],
)
# Inner eyelid crease ring immediately surrounding each eye rim, moved together under --eyes=painted
# so opening a shut eye never crosses over its neighboring orbital crease.
EYE_INNER_RINGS = (
    list(range(558, 572)),
    list(range(187, 201)),
)
BROWS = (
    [399, 398, 397, 396, 395, 432, 429, 428, 427, 426, 573],
    [47, 9, 10, 11, 12, 13, 202, 41, 42, 43, 44],
)
LIPS = [
    510, 509, 508, 507, 506, 505, 504, 128, 129, 130, 131, 132, 133, 134,
    135, 136, 142, 141, 140, 139, 138, 137, 512, 513, 514, 515, 516, 511,
]
NOSE = [
    6, 47, 48, 49, 19, 51, 68, 69, 70, 150, 71, 151, 72, 117, 148,
    495, 456, 522, 455, 521, 454, 453, 452, 436, 405, 434, 433, 432,
]
FOREHEAD = [462, 78, 79, 65, 31, 10, 9, 2, 395, 396, 417, 450]
NOSE_TIP = 1  # GNM Head v4 canonical nose tip (mesh vertex 12296).
EYE_OUTER = (546, 175)  # Outer canthi (image-left, image-right).

_RUNNER = None


def model_path() -> Path:
    """Resolve the cached GLR edge_xxs TFLite checkpoint, downloading on first use."""
    override = os.environ.get("GNM_GLR_MODEL")
    if override:
        return Path(override).expanduser()
    if pred := os.environ.get("GNM_PREDICTION_CACHE_DIR"):
        cache_dir = Path(pred).expanduser()
    elif gnm_root := os.environ.get("GNM_CACHE_DIR"):
        cache_dir = Path(gnm_root).expanduser() / "prediction"
    else:
        xdg = Path(os.environ.get("XDG_CACHE_HOME", Path.home() / ".cache")).expanduser()
        cache_dir = xdg / "gnm" / "prediction"
    path = cache_dir / "glr_v4_0_head_edge_xxs" / "model.tflite"
    if path.is_file() and path.stat().st_size > 1_000_000:
        return path
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(f".tmp.{os.getpid()}")
    try:
        with urllib.request.urlopen(GLR_MODEL_URL, timeout=120) as resp, open(tmp, "wb") as out:
            while chunk := resp.read(1 << 20):
                out.write(chunk)
        os.replace(tmp, path)
    finally:
        if tmp.exists():
            tmp.unlink()
    return path


def _glr_runner():
    global _RUNNER
    if _RUNNER is None:
        interp = Interpreter(model_path=str(model_path()))
        _RUNNER = interp.get_signature_runner("serving_default")
    return _RUNNER


def _extract_roi(rgb: np.ndarray, sx: float, sy: float, sw: float, sh: float, dst: int = GLR_ROI_SIZE):
    """Extract a square aspect-preserving ROI matching GNM's ROI.extract_image (2x INTER_AREA prescale)."""
    side = max(sw, sh)
    cx, cy = sx + sw * 0.5, sy + sh * 0.5
    x0, y0 = cx - side * 0.5, cy - side * 0.5
    src_to_roi = np.array(
        [[dst / side, 0.0, -x0 * dst / side], [0.0, dst / side, -y0 * dst / side]],
        dtype=np.float32,
    )
    roi_to_src = np.array(
        [[side / dst, 0.0, x0], [0.0, side / dst, y0]],
        dtype=np.float32,
    )
    scale = (dst / side) * 2.0
    src = rgb
    T = src_to_roi
    if scale < 1.0:
        src = cv2.resize(rgb, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
        T = (src_to_roi @ np.diag([1.0 / scale, 1.0 / scale, 1.0])).astype(np.float32)
    crop = cv2.warpAffine(src, T, (dst, dst), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT)
    return crop, roi_to_src


def _box_iou(a: tuple[float, float, float, float], b: tuple[float, float, float, float]) -> float:
    ax0, ay0, ax1, ay1 = a
    bx0, by0, bx1, by1 = b
    ix0, iy0 = max(ax0, bx0), max(ay0, by0)
    ix1, iy1 = min(ax1, bx1), min(ay1, by1)
    inter = max(0.0, ix1 - ix0) * max(0.0, iy1 - iy0)
    union = max(0.0, ax1 - ax0) * max(0.0, ay1 - ay0) + max(0.0, bx1 - bx0) * max(0.0, by1 - by0) - inter
    return inter / union if union > 0.0 else 0.0


def points(image: np.ndarray | None) -> np.ndarray | None:
    """Predict 729 dense 2D GNM landmarks in image pixels via iterative ROI refinement, or None if no face."""
    if image is None or image.size == 0:
        return None
    rgb = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
    h, w = rgb.shape[:2]
    runner = _glr_runner()

    sx, sy, sw, sh = 0.0, 0.0, float(w), float(h)
    prev_box = None
    pts = None
    sigmas = None
    for _ in range(GLR_MAX_STEPS):
        crop, roi_to_src = _extract_roi(rgb, sx, sy, sw, sh, GLR_ROI_SIZE)
        out = runner(image=crop[None].astype(np.uint8))
        coords = np.asarray(out["landmarks_pixel"][0], dtype=np.float32)
        variances = np.asarray(out["landmarks_variances"][0], dtype=np.float32)
        if not np.all(np.isfinite(coords)) or not np.all(np.isfinite(variances)):
            return None
        pts = (coords @ roi_to_src[:, :2].T + roi_to_src[:, 2]).astype(np.float32)
        sigmas = np.sqrt(np.maximum(variances, np.float32(0.0))).reshape(-1)

        mn, mx = pts.min(axis=0), pts.max(axis=0)
        bw, bh = float(mx[0] - mn[0]), float(mx[1] - mn[1])
        if bw < 1.0 or bh < 1.0 or mx[0] <= 0.0 or mx[1] <= 0.0 or mn[0] >= w or mn[1] >= h:
            return None
        box = (float(mn[0]), float(mn[1]), float(mx[0]), float(mx[1]))
        if prev_box is not None and _box_iou(prev_box, box) >= GLR_CONVERGENCE_IOU:
            break
        prev_box = box
        pad_x, pad_y = bw * GLR_EXPANSION, bh * GLR_EXPANSION
        sx, sy, sw, sh = mn[0] - pad_x * 0.5, mn[1] - pad_y * 0.5, bw + pad_x, bh + pad_y

    if pts is None or sigmas is None:
        return None
    face_sigma = float(np.mean(sigmas[list(FACE_SURFACE)])) / GLR_ROI_SIZE
    eye_sigma = float(np.mean(sigmas[EYES[0] + EYES[1]])) / GLR_ROI_SIZE
    if face_sigma > GLR_MAX_FACE_SIGMA or eye_sigma > GLR_MAX_EYE_SIGMA:
        return None
    return pts


def pulled(picture: np.ndarray, have: np.ndarray, want: np.ndarray, size: tuple[int, int]):
    """A picture of a face pulled so that its facial surface points lie on another face's: whole, by size,
    turn and place, and the face itself triangle by triangle."""
    w, h = size
    M, _ = cv2.estimateAffinePartial2D(have, want, method=cv2.LMEDS)
    whole = cv2.warpAffine(picture, M, (w, h), flags=cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REFLECT)
    fine = whole.copy()
    tris = cv2.Subdiv2D((0, 0, w, h))
    inside = [(i, p) for i, p in enumerate(want) if 0 <= p[0] < w and 0 <= p[1] < h]
    for _, p in inside:
        tris.insert((float(p[0]), float(p[1])))
    index = {(round(float(p[0]), 2), round(float(p[1]), 2)): i for i, p in inside}
    for t in tris.getTriangleList():
        ids = [index.get((round(float(t[k]), 2), round(float(t[k + 1]), 2))) for k in (0, 2, 4)]
        if None in ids:
            continue
        dst, src = want[ids], have[ids]
        x, y, bw, bh = cv2.boundingRect(dst)
        if bw < 1 or bh < 1:
            continue
        to = cv2.getAffineTransform(src, dst - np.array([x, y], dtype=np.float32))
        patch = cv2.warpAffine(picture, to, (bw, bh), flags=cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REFLECT)
        mask = np.zeros((bh, bw), dtype=np.uint8)
        cv2.fillConvexPoly(mask, np.int32(np.round(dst - np.array([x, y]))), 255, lineType=cv2.LINE_AA)
        x0, y0, x1, y1 = max(x, 0), max(y, 0), min(x + bw, w), min(y + bh, h)
        m = (mask[y0 - y : y1 - y, x0 - x : x1 - x, None] / 255.0).astype(np.float32)
        fine[y0:y1, x0:x1] = (fine[y0:y1, x0:x1] * (1 - m) + patch[y0 - y : y1 - y, x0 - x : x1 - x] * m).astype(np.uint8)
    hull = cv2.convexHull(want).reshape(-1, 2)
    mid = hull.mean(axis=0)
    mask = np.zeros((h, w), dtype=np.float32)
    cv2.fillConvexPoly(mask, np.int32(mid + (hull - mid) * 0.96), 1.0, lineType=cv2.LINE_AA)
    mask = cv2.GaussianBlur(mask, (0, 0), w * 0.012)[..., None]
    return np.clip(whole.astype(np.float32) * (1 - mask) + fine.astype(np.float32) * mask, 0, 255).astype(np.uint8), hull, mid


def poly_mask(size, pts, blur=0.0, dilate=0):
    w, h = size
    m = np.zeros((h, w), dtype=np.float32)
    for p in pts if isinstance(pts, (list, tuple)) and len(pts) and isinstance(pts[0], np.ndarray) else [pts]:
        cv2.fillPoly(m, [np.int32(np.round(p))], 1.0, lineType=cv2.LINE_AA)
    if dilate > 0:
        k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (dilate * 2 + 1, dilate * 2 + 1))
        m = cv2.dilate(m, k)
    elif dilate < 0:
        k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (-dilate * 2 + 1, -dilate * 2 + 1))
        m = cv2.erode(m, k)
    if blur > 0:
        m = cv2.GaussianBlur(m, (0, 0), blur)
    return np.clip(m, 0.0, 1.0)


def norm_blur(img, mask, sigma):
    """Normalized Gaussian blur: averages only where mask > 0 so eyes, beard and background never bleed into skin."""
    m = mask[..., None] if img.ndim == 3 else mask
    num = cv2.GaussianBlur(img * m, (0, 0), sigma)
    den = cv2.GaussianBlur(mask, (0, 0), sigma)
    if img.ndim == 3:
        den = den[..., None]
    return num / np.maximum(den, 1e-4)


def delight_and_pbr(out, own, landmarks, hull):
    """Delight and tone-anchor the fitted close face against the model's own PBR albedo (head-own.png), then synthesize
    aligned 2D view-space roughness and subtle micro-normal maps from the GNM landmarks (borrowed from SUPRA-Tex's
    2D view-space material estimation before projection)."""
    h, w = out.shape[:2]
    face_w = max(float(np.ptp(hull[:, 0])), 1.0)
    mid = hull.mean(axis=0)

    face_m = poly_mask((w, h), mid + (hull - mid) * 1.04, blur=face_w * 0.03)
    eye_m = poly_mask((w, h), [landmarks[e] for e in EYES], blur=max(1.2, face_w * 0.006))
    eye_excl = poly_mask((w, h), [landmarks[e] for e in EYES], blur=max(2.0, face_w * 0.015), dilate=max(2, int(round(face_w * 0.012))))
    brow_m = poly_mask((w, h), [landmarks[b] for b in BROWS], blur=max(2.0, face_w * 0.012), dilate=max(1, int(round(face_w * 0.008))))
    lip_m = poly_mask((w, h), landmarks[LIPS], blur=max(1.5, face_w * 0.008))
    tzone_m = np.maximum(
        poly_mask((w, h), landmarks[NOSE], blur=face_w * 0.045),
        poly_mask((w, h), landmarks[FOREHEAD], blur=face_w * 0.06),
    )

    lab_out = cv2.cvtColor(out, cv2.COLOR_BGR2LAB).astype(np.float32)
    lab_own = cv2.cvtColor(own, cv2.COLOR_BGR2LAB).astype(np.float32)

    # Background pixels in head-own.png match its flat grey corners and must not pull the skin tone.
    bg = np.median(np.concatenate([own[:8, :8].reshape(-1, 3), own[:8, -8:].reshape(-1, 3)]), axis=0).astype(np.float32)
    fg = np.abs(own.astype(np.float32) - bg).sum(axis=2) > 18.0
    skin_base = (face_m > 0.5) & fg & (eye_excl < 0.2) & (brow_m < 0.2) & (lip_m < 0.2)
    skin_med_L = float(np.median(lab_out[..., 0][skin_base])) if skin_base.any() else 140.0
    # Exclude thick dark beards/stubble from the illumination average so cheek tone stays true.
    skin_sample = (skin_base & (lab_out[..., 0] > skin_med_L - 32.0)).astype(np.float32)
    if skin_sample.sum() < 100:
        skin_sample = (face_m > 0.5).astype(np.float32)

    sigma = max(14.0, face_w * 0.14)
    low_out = norm_blur(lab_out, skin_sample, sigma)
    low_own = norm_blur(lab_own, skin_sample, sigma)

    # Re-anchor low-frequency lighting and skin tone toward the model's own flat PBR base colour, preserving all 4x
    # high-frequency detail (pores, scars, eyes, brows, stubble).
    dL = np.clip(low_own[..., 0] - low_out[..., 0], -42.0, 42.0)
    da = np.clip(low_own[..., 1] - low_out[..., 1], -20.0, 20.0)
    db = np.clip(low_own[..., 2] - low_out[..., 2], -20.0, 20.0)

    apply_w = poly_mask((w, h), mid + (hull - mid) * 1.35, blur=face_w * 0.08)
    # Keep eye whites clean: do not push skin chroma into the sclera/iris.
    chroma_w = apply_w * (1.0 - eye_m * 0.85)
    delit = lab_out.copy()
    delit[..., 0] = lab_out[..., 0] + dL * (0.75 * apply_w)
    delit[..., 1] = lab_out[..., 1] + da * (0.70 * chroma_w)
    delit[..., 2] = lab_out[..., 2] + db * (0.70 * chroma_w)

    # Soft-knee suppression of studio specular glare on skin (nose bridge, forehead, cheeks), leaving eyes untouched.
    spec_mask = apply_w * (1.0 - eye_excl)
    target_L = low_own[..., 0] + 18.0
    excess = np.maximum(0.0, delit[..., 0] - target_L)
    delit[..., 0] = delit[..., 0] - excess * 0.50 * spec_mask

    delit = np.clip(delit, 0.0, 255.0).astype(np.uint8)
    albedo = cv2.cvtColor(delit, cv2.COLOR_LAB2BGR)

    # ── 2D view-space PBR roughness map (0..1 -> 0..255) ──
    # Eyes get a subtle corneal sheen (0.24), lips a natural sheen (0.48), T-zone 0.62, cheeks/skin 0.72, hair/brows 0.86.
    rough = np.full((h, w), 0.84, dtype=np.float32)
    rough = rough * (1.0 - face_m) + 0.72 * face_m
    rough = rough * (1.0 - tzone_m * face_m * 0.8) + 0.62 * (tzone_m * face_m * 0.8)
    # Dark facial hair / stubble on the face is rougher than bare skin.
    hair_dark = np.clip((low_out[..., 0] - lab_out[..., 0] - 16.0) / 28.0, 0.0, 1.0) * face_m * (1.0 - eye_excl) * (1.0 - lip_m)
    rough = np.maximum(rough, 0.72 + 0.14 * hair_dark)
    rough = rough * (1.0 - brow_m) + 0.86 * brow_m
    rough = rough * (1.0 - lip_m) + 0.48 * lip_m
    rough = rough * (1.0 - eye_m) + 0.24 * eye_m
    rough_u8 = np.clip(np.round(rough * 255.0), 0, 255).astype(np.uint8)

    # ── 2D view-space micro-normal map (OpenGL tangent-space view normal, flat over eyes) ──
    gray = cv2.cvtColor(albedo, cv2.COLOR_BGR2GRAY).astype(np.float32) / 255.0
    smooth = cv2.GaussianBlur(gray, (0, 0), 0.8)
    hp_fine = smooth - cv2.GaussianBlur(smooth, (0, 0), max(1.5, face_w * 0.008))
    hp_med = smooth - cv2.GaussianBlur(smooth, (0, 0), max(4.0, face_w * 0.024))
    height = hp_fine * 0.65 + hp_med * 0.45
    gx = cv2.Sobel(height, cv2.CV_32F, 1, 0, ksize=3) * 0.25
    gy = cv2.Sobel(height, cv2.CV_32F, 0, 1, ksize=3) * 0.25
    bump_w = face_m * (1.0 - eye_excl)
    strength = 1.8
    nx = np.clip(-gx * strength * bump_w, -0.45, 0.45)
    ny = np.clip(gy * strength * bump_w, -0.45, 0.45)
    nz = np.sqrt(np.clip(1.0 - nx * nx - ny * ny, 0.01, 1.0))
    # BGR order for OpenCV write: B=nz, G=ny, R=nx.
    normal_u8 = np.clip(np.round(np.stack([nz, ny, nx], axis=-1) * 127.5 + 127.5), 0, 255).astype(np.uint8)

    return albedo, rough_u8, normal_u8, {
        "deltaLMean": round(float(dL[skin_base].mean()), 1) if skin_base.any() else 0.0,
        "specPixels": int(((excess > 4.0) & (spec_mask > 0.5)).sum()),
    }


def _feathered(size: tuple[int, int], shape: np.ndarray, soft: float) -> np.ndarray:
    w, h = size
    mask = np.zeros((h, w), dtype=np.float32)
    cv2.fillConvexPoly(mask, np.int32(shape), 1.0, lineType=cv2.LINE_AA)
    return cv2.GaussianBlur(mask, (0, 0), soft)[..., None]


def main(argv: list[str]) -> None:
    mode, folder = argv[1], argv[2].rstrip("/")
    sheet = cv2.imread(f"{folder}/apose-front.png")
    with open(f"{folder}/joints.json") as f:
        J = json.load(f)["joints"]

    if mode == "crop":
        # The head and a margin: from above the crown to under the chin, as wide as it is tall.
        top, neck = J["headTop"][1], J["neck"][1]
        tall = (neck - top) * 1.12
        cx = J["head"][0]
        x0, y0 = int(round(cx - tall / 2)), int(round(top - tall * 0.04))
        x0, y0 = max(0, x0), max(0, y0)
        side = int(min(tall, sheet.shape[1] - x0, sheet.shape[0] - y0))
        crop = cv2.resize(sheet[y0 : y0 + side, x0 : x0 + side], (side * K, side * K), interpolation=cv2.INTER_LANCZOS4)
        cv2.imwrite(f"{folder}/head-crop.png", crop)
        with open(f"{folder}/face.json", "w") as f:
            json.dump({"rect": [x0, y0, x0 + side, y0 + side], "scale": K}, f, indent=2)
        print("FACE " + json.dumps({"crop": [x0, y0, side], "found": points(crop) is not None}))
        return

    with open(f"{folder}/face.json") as f:
        spec = json.load(f)
    surf = list(FACE_SURFACE)

    if mode == "fit":
        # The close head, already the sheet's, pulled onto the model's own face as the rig drew it out (head-own.png).
        own = cv2.imread(f"{folder}/head-own.png")
        sharp = cv2.imread(f"{folder}/apose-face.png")
        A, B = (points(own) if own is not None else None), points(sharp)
        if A is None or B is None:
            spec.pop("fitFace", None)
            with open(f"{folder}/face.json", "w") as f:
                json.dump(spec, f, indent=2)
            print("FACE " + json.dumps({"fitted": False, "why": "no face found in the model's own" if A is None else "no face found in the close head"}))
            return
        # The model's own eyes, where its lids are: the middle of each and half its width and height, in the sheet's pixels.
        # pilot.ts smooths the lids there for a brief with "lids": "smooth".
        x0, y0 = spec["rect"][:2]
        spec["ownEyes"] = [
            [
                float(x0 + A[eye][:, 0].mean() / K),
                float(y0 + A[eye][:, 1].mean() / K),
                float(np.ptp(A[eye][:, 0]) / 2 / K),
                float(np.ptp(A[eye][:, 1]) / 2 / K),
            ]
            for eye in EYES
        ]
        if "--eyes=painted" in argv:
            # A model can come with its eyes all but shut (Rodin's Thalbern), and an eye pulled onto those lids is a slit.
            # Each eye (and its inner lid crease ring) is set where the model's is, keeping the opening it was painted with.
            M, _ = cv2.estimateAffinePartial2D(B[surf], A[surf], method=cv2.LMEDS)
            placed = B @ M[:, :2].T + M[:, 2]
            for eye, ring in zip(EYES, EYE_INNER_RINGS):
                group = eye + ring
                A[group] = placed[group] - placed[eye].mean(axis=0) + A[eye].mean(axis=0)
        out, hull, mid = pulled(sharp, B[surf], A[surf], (own.shape[1], own.shape[0]))
        albedo, rough_map, normal_map, delit_stats = delight_and_pbr(out, own, A, hull)
        cv2.imwrite(f"{folder}/apose-face-fit.png", albedo)
        cv2.imwrite(f"{folder}/apose-face-rough.png", rough_map)
        cv2.imwrite(f"{folder}/apose-face-normal.png", normal_map)
        spec["fitFace"] = [float(x0 + mid[0] / K), float(y0 + mid[1] / K), float(np.ptp(hull[:, 0]) / 2 / K), float(np.ptp(hull[:, 1]) / 2 / K)]
        with open(f"{folder}/face.json", "w") as f:
            json.dump(spec, f, indent=2)
        moved = np.linalg.norm(A[surf] - B[surf], axis=1) / K
        print("FACE " + json.dumps({"fitted": True, "movedPxMean": round(float(moved.mean()), 1), "movedPxMost": round(float(moved.max()), 1), "delit": delit_stats}))
        return

    crop = cv2.imread(f"{folder}/head-crop.png")
    close = cv2.imread(f"{folder}/face.png")
    H, W = crop.shape[:2]
    A, B = points(crop), points(close)
    if A is None or B is None:
        sys.exit(f"No face found in {'the sheet' if A is None else 'face.png'}")

    As, Bs = A[surf], B[surf]
    # The close head as a whole, set on the sheet's by size, turn and place: for the hair about the face.
    M, _ = cv2.estimateAffinePartial2D(Bs, As, method=cv2.LMEDS)
    whole = cv2.warpAffine(close, M, (W, H), flags=cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REFLECT)
    fine, hull, middle = pulled(close, Bs, As, (W, H))

    face = _feathered((W, H), middle + (hull - middle) * 0.94, W * 0.012)
    # The close head's colour, brought to the sheet's inside the face: the two were lit alike and still differ a shade.
    inner = face[..., 0] > 0.5
    for c in range(3):
        a, b = crop[..., c][inner].astype(np.float32), fine[..., c][inner].astype(np.float32)
        fine[..., c] = np.clip((fine[..., c].astype(np.float32) - b.mean()) * (a.std() / max(b.std(), 1e-3)) + a.mean(), 0, 255).astype(np.uint8)
        whole[..., c] = np.clip((whole[..., c].astype(np.float32) - b.mean()) * (a.std() / max(b.std(), 1e-3)) + a.mean(), 0, 255).astype(np.uint8)
    # About the face, the close head as a whole, out to a head and a half: its hair has the detail the sheet's lacks. Past
    # that the sheet, so the picture's edges are the sheet's own.
    around = _feathered((W, H), middle + (hull - middle) * 1.45, W * 0.05)
    out = crop.astype(np.float32) * (1 - around) + whole.astype(np.float32) * around
    out = out * (1 - face) + fine.astype(np.float32) * face
    cv2.imwrite(f"{folder}/apose-face.png", np.clip(out, 0, 255).astype(np.uint8))
    # Where the face lies on the sheet, as an oval: its middle and its half width and half height, in the sheet's pixels.
    x0, y0 = spec["rect"][:2]
    spec["face"] = [float(x0 + middle[0] / K), float(y0 + middle[1] / K), float(np.ptp(hull[:, 0]) / 2 / K), float(np.ptp(hull[:, 1]) / 2 / K)]
    # The tip of the nose on the sheet: the one point of a face a model's shape gives away, to set the paint by (rig.py).
    spec["nose"] = [float(x0 + A[NOSE_TIP][0] / K), float(y0 + A[NOSE_TIP][1] / K)]
    with open(f"{folder}/face.json", "w") as f:
        json.dump(spec, f, indent=2)
    print(
        "FACE "
        + json.dumps(
            {
                "size": [W, H],
                "eyesApart": round(float(np.linalg.norm(A[EYE_OUTER[0]] - A[EYE_OUTER[1]])), 1),
                "closeEyesApart": round(float(np.linalg.norm(B[EYE_OUTER[0]] - B[EYE_OUTER[1]])), 1),
            }
        )
    )


if __name__ == "__main__":
    main(sys.argv)
