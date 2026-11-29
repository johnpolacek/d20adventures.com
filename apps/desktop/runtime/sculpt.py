# Standalone headless Blender helper for Phase 4 host-run bespoke 3D sculpts.
# Runs with `blender -b --factory-startup -P sculpt.py -- <spec.json>`.
#
# Modes:
# - "split-sheet": normalizes a landscape front+back A-pose sheet into sheet.png, apose-front.png, and apose-back.png.
# - "compress-textures": converts GLB images to compact WebP for lod0 (<=2048px) and lod1 (<=1024px) + crops thumb.webp.

import json
import os
import sys

import bpy
import numpy as np


def load_rgba_u8(path):
    img = bpy.data.images.load(path, check_existing=False)
    w, h = img.size[0], img.size[1]
    buf = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(buf)
    bpy.data.images.remove(img)
    arr = np.clip(np.rint(buf.reshape(h, w, 4) * 255.0), 0, 255).astype(np.uint8)
    return arr[::-1].copy()


def save_image(rgba_u8, out_path, fmt="PNG", quality=90, max_dim=None, exact_size=None):
    h, w = rgba_u8.shape[0], rgba_u8.shape[1]
    img = bpy.data.images.new("_d20_sculpt_out", width=w, height=h, alpha=True)
    flat = (rgba_u8[::-1].astype(np.float32) / 255.0).reshape(-1)
    img.pixels.foreach_set(flat)
    if exact_size is not None:
        img.scale(int(exact_size[0]), int(exact_size[1]))
    elif max_dim is not None and max(w, h) > int(max_dim):
        scale = float(max_dim) / float(max(w, h))
        img.scale(max(1, int(round(w * scale))), max(1, int(round(h * scale))))
    scene = bpy.context.scene
    scene.render.image_settings.file_format = fmt
    scene.render.image_settings.color_mode = "RGBA"
    if fmt == "WEBP":
        scene.render.image_settings.quality = int(quality)
    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    img.save_render(out_path, scene=scene)
    bpy.data.images.remove(img)


def split_sheet(spec):
    rgba = load_rgba_u8(spec["input"])
    h, w = rgba.shape[0], rgba.shape[1]
    if w < 128 or h < 128:
        raise RuntimeError("A-pose sheet image is too small.")

    # Estimate flat studio backdrop color from the image border.
    border = np.concatenate([rgba[0, ::4, :3], rgba[-1, ::4, :3], rgba[::4, 0, :3], rgba[::4, -1, :3]], axis=0)
    bg = np.median(border.astype(np.float32), axis=0)
    dist = np.linalg.norm(rgba[..., :3].astype(np.float32) - bg[None, None, :], axis=2)
    fg = dist > 26.0

    # Find the emptiest vertical column near the center (35%..65%) to split front (left) and back (right).
    col_counts = fg.sum(axis=0)
    lo, hi = int(w * 0.35), int(w * 0.65)
    split_x = lo + int(np.argmin(col_counts[lo:hi]))

    def crop_half(x0, x1):
        sub_fg = fg[:, x0:x1]
        ys, xs = np.nonzero(sub_fg)
        if xs.size < 50:
            return rgba[:, x0:x1]
        pad = max(16, int(min(h, x1 - x0) * 0.04))
        y_min = max(0, int(ys.min()) - pad)
        y_max = min(h, int(ys.max()) + pad)
        x_min = max(x0, x0 + int(xs.min()) - pad)
        x_max = min(x1, x0 + int(xs.max()) + pad)
        return rgba[y_min:y_max, x_min:x_max]

    front = crop_half(0, split_x)
    back = crop_half(split_x, w)

    save_image(rgba, spec["outSheet"], fmt="PNG", max_dim=1536)
    save_image(front, spec["outFront"], fmt="PNG", max_dim=1536)
    save_image(back, spec["outBack"], fmt="PNG", max_dim=1536)
    print("SCULPT_OK " + json.dumps({"splitX": split_x, "width": w, "height": h}))


def compress_textures(spec):
    out_textures = []
    for tex in spec.get("textures", []):
        rgba = load_rgba_u8(tex["input"])
        lod0_max = int(tex.get("lod0Max", 2048))
        lod1_max = int(tex.get("lod1Max", 1024))
        save_image(rgba, tex["outLod0"], fmt="WEBP", quality=90, max_dim=lod0_max)
        save_image(rgba, tex["outLod1"], fmt="WEBP", quality=86, max_dim=lod1_max)
        out_textures.append({"index": tex["index"], "width": rgba.shape[1], "height": rgba.shape[0]})

    if spec.get("frontImage") and spec.get("outThumb") and os.path.isfile(spec["frontImage"]):
        front = load_rgba_u8(spec["frontImage"])
        fh, fw = front.shape[0], front.shape[1]
        # Crop square upper-body portrait centered horizontally from top of head down ~42%.
        side = min(fw, max(64, int(fh * 0.42)))
        cx = fw // 2
        x0 = max(0, min(fw - side, cx - side // 2))
        crop = front[0:side, x0 : x0 + side]
        save_image(crop, spec["outThumb"], fmt="WEBP", quality=88, exact_size=(512, 512))

    print("SCULPT_OK " + json.dumps({"textures": out_textures}))


def main():
    spec_path = sys.argv[sys.argv.index("--") + 1]
    with open(spec_path, "r", encoding="utf-8") as f:
        spec = json.load(f)
    mode = spec.get("mode")
    if mode == "split-sheet":
        split_sheet(spec)
    elif mode == "compress-textures":
        compress_textures(spec)
    else:
        raise RuntimeError(f"Unknown sculpt.py mode: {mode}")


if __name__ == "__main__":
    main()
