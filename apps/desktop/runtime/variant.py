# Standalone headless Blender worker for $0 hosted hero 3D variants (Phase 3).
# Runs with `blender -b --factory-startup -P variant.py -- <spec.json>`.
#
# Uses Blender's built-in image codecs (WebP/PNG/JPEG) + numpy for vectorized HSL/tint recoloring
# (matching asset-library/pipeline/variant.ts) and optional 3D front-head face projection onto UV space.
# Outputs WebP textures for lod0 and lod1 (plus a recolored or portrait thumb.webp) so Node can swap
# BaseColor bytes losslessly into the rigged GLBs without touching bones, skin weights, or animation clips.

import json
import os
import sys

import bpy
import numpy as np


def load_rgba_u8(path, target_size=None):
    img = bpy.data.images.load(path, check_existing=False)
    if target_size is not None and (img.size[0] != target_size[0] or img.size[1] != target_size[1]):
        img.scale(target_size[0], target_size[1])
    w, h = img.size[0], img.size[1]
    buf = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(buf)
    bpy.data.images.remove(img)
    arr = np.clip(np.rint(buf.reshape(h, w, 4) * 255.0), 0, 255).astype(np.uint8)
    # Blender stores pixels bottom-to-top; flip to top-to-bottom for standard image/UV work.
    return arr[::-1].copy()


def save_webp(rgba_u8, out_path, quality=92, resize_to=None):
    h, w = rgba_u8.shape[0], rgba_u8.shape[1]
    img = bpy.data.images.new("_d20_out", width=w, height=h, alpha=True)
    # Flip back to Blender bottom-to-top layout.
    flat = (rgba_u8[::-1].astype(np.float32) / 255.0).reshape(-1)
    img.pixels.foreach_set(flat)
    if resize_to is not None and (w != resize_to[0] or h != resize_to[1]):
        img.scale(resize_to[0], resize_to[1])
    scene = bpy.context.scene
    scene.render.image_settings.file_format = "WEBP"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.quality = int(quality)
    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    img.save_render(out_path, scene=scene)
    bpy.data.images.remove(img)


def parse_hex(hex_str):
    clean = hex_str.lstrip("#")
    if len(clean) == 3:
        clean = "".join(c * 2 for c in clean)
    n = int(clean, 16)
    return ((n >> 16) & 255) / 255.0, ((n >> 8) & 255) / 255.0, (n & 255) / 255.0


def rgb_to_hsl_np(r, g, b):
    mx = np.maximum(np.maximum(r, g), b)
    mn = np.minimum(np.minimum(r, g), b)
    l = (mx + mn) * 0.5
    d = mx - mn
    s = np.zeros_like(l)
    nz = d > 1e-6
    denom = np.where(l > 0.5, 2.0 - mx - mn, mx + mn)
    s[nz] = d[nz] / np.maximum(denom[nz], 1e-6)
    h = np.zeros_like(l)
    rm = nz & (mx == r)
    gm = nz & (~rm) & (mx == g)
    bm = nz & (~rm) & (~gm)
    h[rm] = (60.0 * (((g[rm] - b[rm]) / d[rm]) + np.where(g[rm] < b[rm], 6.0, 0.0))) % 360.0
    h[gm] = (60.0 * (((b[gm] - r[gm]) / d[gm]) + 2.0)) % 360.0
    h[bm] = (60.0 * (((r[bm] - g[bm]) / d[bm]) + 4.0)) % 360.0
    return h, s, l


def hsl_to_rgb_np(h, s, l):
    hn = np.mod(h, 360.0) / 360.0
    q = np.where(l < 0.5, l * (1.0 + s), l + s - l * s)
    p = 2.0 * l - q

    def chan(t):
        u = np.mod(t, 1.0)
        out = np.full_like(u, 0.0)
        m1 = u < (1.0 / 6.0)
        m2 = (~m1) & (u < 0.5)
        m3 = (~m1) & (~m2) & (u < (2.0 / 3.0))
        m4 = (~m1) & (~m2) & (~m3)
        out[m1] = p[m1] + (q[m1] - p[m1]) * 6.0 * u[m1]
        out[m2] = q[m2]
        out[m3] = p[m3] + (q[m3] - p[m3]) * (2.0 / 3.0 - u[m3]) * 6.0
        out[m4] = p[m4]
        return out

    gray = s < 1e-6
    r = np.where(gray, l, chan(hn + 1.0 / 3.0))
    g = np.where(gray, l, chan(hn))
    b = np.where(gray, l, chan(hn - 1.0 / 3.0))
    return np.clip(r, 0.0, 1.0), np.clip(g, 0.0, 1.0), np.clip(b, 0.0, 1.0)


def in_hue_band_np(h, lo, hi):
    a = lo % 360.0
    b = hi % 360.0
    return (h >= a) & (h <= b) if a <= b else (h >= a) | (h <= b)


def apply_recolor(rgba_u8, rules, metal_mask=None, face_mask=None):
    if not rules:
        return rgba_u8, 0
    rgb = rgba_u8[..., :3].astype(np.float32) / 255.0
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    changed_any = np.zeros(r.shape, dtype=bool)
    alpha_ok = rgba_u8[..., 3] > 8

    for rule in rules:
        keep_skin = rule.get("keepSkin", True)
        keep_metal = rule.get("keepMetal", True)
        keep_face = rule.get("keepFace", True)
        min_sat = float(rule.get("minSat", 0.08 if rule.get("hue") is not None else 0.0))

        h, s, l = rgb_to_hsl_np(r, g, b)
        mask = alpha_ok & (s >= min_sat)
        if keep_face and face_mask is not None:
            mask &= ~face_mask
        if keep_metal and metal_mask is not None:
            mask &= ~metal_mask
        if keep_skin:
            skin = (h >= 5.0) & (h <= 42.0) & (s >= 0.12) & (s <= 0.68) & (l >= 0.18) & (l <= 0.86)
            mask &= ~skin
        if rule.get("hue") is not None:
            lo, hi = rule["hue"]
            mask &= in_hue_band_np(h, float(lo), float(hi))
        if rule.get("lightness") is not None:
            lo, hi = rule["lightness"]
            mask &= (l >= float(lo)) & (l <= float(hi))

        if not np.any(mask):
            continue

        nh = h[mask]
        ns = s[mask]
        nl = l[mask]

        if rule.get("shift"):
            nh = np.mod(nh + float(rule["shift"]), 360.0)
        if rule.get("sat") is not None:
            ns = np.clip(ns * float(rule["sat"]), 0.0, 1.0)
        if rule.get("light") is not None:
            nl = np.clip(nl * float(rule["light"]), 0.0, 1.0)
        if rule.get("tint"):
            tr, tg, tb = parse_hex(rule["tint"])
            th, ts, _ = rgb_to_hsl_np(
                np.array([tr], dtype=np.float32),
                np.array([tg], dtype=np.float32),
                np.array([tb], dtype=np.float32),
            )
            strength = float(np.clip(rule.get("strength", 0.65), 0.0, 1.0))
            dh = np.mod(th[0] - nh + 540.0, 360.0) - 180.0
            nh = np.mod(nh + dh * strength, 360.0)
            ns = np.clip(ns + (ts[0] - ns) * strength, 0.0, 1.0)

        nr, ng, nb = hsl_to_rgb_np(nh, ns, nl)
        r[mask] = nr
        g[mask] = ng
        b[mask] = nb
        changed_any |= mask

    out = rgba_u8.copy()
    out[..., 0] = np.clip(np.rint(r * 255.0), 0, 255).astype(np.uint8)
    out[..., 1] = np.clip(np.rint(g * 255.0), 0, 255).astype(np.uint8)
    out[..., 2] = np.clip(np.rint(b * 255.0), 0, 255).astype(np.uint8)
    return out, int(np.count_nonzero(changed_any))


def project_face_onto_head(lod0_path, base_rgba, face_path):
    """Projects a front portrait PNG onto front-facing head triangles in UV space and returns (rgba, face_mask, painted_px)."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=lod0_path)
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    if not meshes:
        return base_rgba, None, 0

    face_rgba = load_rgba_u8(face_path)
    fh, fw = face_rgba.shape[0], face_rgba.shape[1]
    th, tw = base_rgba.shape[0], base_rgba.shape[1]

    # Collect world-space vertices across all meshes to find overall character height and front head box.
    all_verts = []
    for obj in meshes:
        mesh = obj.data
        mat = np.array(obj.matrix_world, dtype=np.float32)
        co = np.empty(len(mesh.vertices) * 3, dtype=np.float32)
        mesh.vertices.foreach_get("co", co)
        co = co.reshape(-1, 3)
        ones = np.ones((co.shape[0], 1), dtype=np.float32)
        world = (np.hstack([co, ones]) @ mat.T)[:, :3]
        all_verts.append(world)
    pts = np.vstack(all_verts)
    z_min, z_max = float(pts[:, 2].min()), float(pts[:, 2].max())
    tall = z_max - z_min
    if tall < 0.2:
        return base_rgba, None, 0

    # In Blender glTF import (Y-up -> Z-up), characters facing +Z in glTF face -Y in Blender.
    head_z_lo = z_max - 0.145 * tall
    head_z_hi = z_max - 0.015 * tall
    head_pts = pts[pts[:, 2] >= head_z_lo]
    if head_pts.shape[0] < 10:
        return base_rgba, None, 0
    cx = float(head_pts[:, 0].mean())
    cy = float(head_pts[:, 1].mean())
    # Determine whether the character faces -Y or +Y by checking where the front of the feet/head extends.
    feet = pts[pts[:, 2] <= z_min + 0.05 * tall]
    shins = pts[(pts[:, 2] > z_min + 0.15 * tall) & (pts[:, 2] < z_min + 0.30 * tall)]
    front_sign = -1.0
    if feet.shape[0] > 5 and shins.shape[0] > 5 and float(feet[:, 1].mean()) > float(shins[:, 1].mean()):
        front_sign = 1.0

    # Face horizontal span is roughly 0.048 * tall on each side of head center.
    half_w = max(0.042 * tall, float(np.percentile(np.abs(head_pts[:, 0] - cx), 75)) * 0.78)
    face_z_lo = z_max - 0.125 * tall
    face_z_hi = z_max - 0.032 * tall
    face_z_mid = 0.5 * (face_z_lo + face_z_hi)
    half_h = 0.5 * (face_z_hi - face_z_lo)

    out = base_rgba.copy()
    mask = np.zeros((th, tw), dtype=bool)
    painted = 0

    for obj in meshes:
        mesh = obj.data
        uv_layer = mesh.uv_layers.active
        if uv_layer is None:
            continue
        mesh.calc_loop_triangles()
        mat = np.array(obj.matrix_world, dtype=np.float32)
        rot = mat[:3, :3]
        co = np.empty(len(mesh.vertices) * 3, dtype=np.float32)
        mesh.vertices.foreach_get("co", co)
        co = co.reshape(-1, 3)
        ones = np.ones((co.shape[0], 1), dtype=np.float32)
        world = (np.hstack([co, ones]) @ mat.T)[:, :3]

        uvs = np.empty(len(mesh.loops) * 2, dtype=np.float32)
        uv_layer.data.foreach_get("uv", uvs)
        uvs = uvs.reshape(-1, 2)

        for tri in mesh.loop_triangles:
            n = np.array(tri.normal, dtype=np.float32) @ rot.T
            n_len = float(np.linalg.norm(n))
            if n_len < 1e-6:
                continue
            ny = (n[1] / n_len) * front_sign
            if ny < 0.35:
                continue
            v_ids = tri.vertices
            p0, p1, p2 = world[v_ids[0]], world[v_ids[1]], world[v_ids[2]]
            # Only front-side head triangles within the face box.
            z_tri_max = max(p0[2], p1[2], p2[2])
            z_tri_min = min(p0[2], p1[2], p2[2])
            if z_tri_max < face_z_lo or z_tri_min > face_z_hi:
                continue
            if max((p0[1] - cy) * front_sign, (p1[1] - cy) * front_sign, (p2[1] - cy) * front_sign) < 0.0:
                continue
            l_ids = tri.loops
            u0, u1, u2 = uvs[l_ids[0]], uvs[l_ids[1]], uvs[l_ids[2]]
            px0 = np.array([u0[0] * tw, (1.0 - u0[1]) * th], dtype=np.float32)
            px1 = np.array([u1[0] * tw, (1.0 - u1[1]) * th], dtype=np.float32)
            px2 = np.array([u2[0] * tw, (1.0 - u2[1]) * th], dtype=np.float32)

            x0 = max(0, int(np.floor(min(px0[0], px1[0], px2[0]))))
            x1 = min(tw - 1, int(np.ceil(max(px0[0], px1[0], px2[0]))))
            y0 = max(0, int(np.floor(min(px0[1], px1[1], px2[1]))))
            y1 = min(th - 1, int(np.ceil(max(px0[1], px1[1], px2[1]))))
            if x1 < x0 or y1 < y0:
                continue
            denom = (px1[1] - px2[1]) * (px0[0] - px2[0]) + (px2[0] - px1[0]) * (px0[1] - px2[1])
            if abs(denom) < 1e-5:
                continue

            xs = np.arange(x0, x1 + 1, dtype=np.float32) + 0.5
            ys = np.arange(y0, y1 + 1, dtype=np.float32) + 0.5
            gx, gy = np.meshgrid(xs, ys)
            w0 = ((px1[1] - px2[1]) * (gx - px2[0]) + (px2[0] - px1[0]) * (gy - px2[1])) / denom
            w1 = ((px2[1] - px0[1]) * (gx - px2[0]) + (px0[0] - px2[0]) * (gy - px2[1])) / denom
            w2 = 1.0 - w0 - w1
            inside = (w0 >= -0.001) & (w1 >= -0.001) & (w2 >= -0.001)
            if not np.any(inside):
                continue

            wx = w0[inside] * p0[0] + w1[inside] * p1[0] + w2[inside] * p2[0]
            wz = w0[inside] * p0[2] + w1[inside] * p1[2] + w2[inside] * p2[2]

            # Normalized elliptical coordinates in [-1, 1] across the face.
            nx = ((wx - cx) * (-front_sign)) / half_w
            nz = (wz - face_z_mid) / half_h
            rad = np.sqrt(nx * nx + nz * nz)
            keep = rad < 1.0
            if not np.any(keep):
                continue

            # Soft feather from r=0.65 to r=1.0, modulated by front-facing normal strength.
            feather = np.clip((1.0 - rad[keep]) / 0.35, 0.0, 1.0)
            feather = feather * feather * (3.0 - 2.0 * feather)
            blend = feather * float(np.clip((ny - 0.35) / 0.45, 0.0, 1.0))

            # Map [-1, 1] face coords into the portrait's center face box (x: 0.25..0.75, y: 0.18..0.72).
            fu = np.clip(0.5 + nx[keep] * 0.26, 0.0, 0.999) * (fw - 1)
            fv = np.clip(0.45 - nz[keep] * 0.27, 0.0, 0.999) * (fh - 1)
            fx = np.rint(fu).astype(np.int32)
            fy = np.rint(fv).astype(np.int32)
            sampled = face_rgba[fy, fx, :3].astype(np.float32)

            iy_all, ix_all = np.nonzero(inside)
            iy = y0 + iy_all[keep]
            ix = x0 + ix_all[keep]
            orig = out[iy, ix, :3].astype(np.float32)
            b3 = blend[:, None]
            out[iy, ix, :3] = np.clip(np.rint(orig * (1.0 - b3) + sampled * b3), 0, 255).astype(np.uint8)
            mask[iy, ix] |= blend > 0.25
            painted += int(np.count_nonzero(blend > 0.05))

    return out, mask if painted > 0 else None, painted


def main():
    spec_path = sys.argv[sys.argv.index("--") + 1]
    with open(spec_path, "r", encoding="utf-8") as f:
        spec = json.load(f)

    rules = spec.get("rules", [])
    lod0_path = spec.get("lod0")
    face_path = spec.get("faceImage")
    report = {"textures": [], "faceProjectedPx": 0, "thumbWritten": False}

    for i, tex in enumerate(spec.get("textures", [])):
        base_rgba = load_rgba_u8(tex["base"])
        h, w = base_rgba.shape[0], base_rgba.shape[1]

        metal_mask = None
        if tex.get("metal") and os.path.isfile(tex["metal"]):
            mr = load_rgba_u8(tex["metal"], target_size=(w, h))
            # glTF metallicRoughness stores metallic in the blue channel (index 2).
            metal_mask = mr[..., 2] >= 128

        face_mask = None
        if i == 0 and face_path and os.path.isfile(face_path) and lod0_path and os.path.isfile(lod0_path):
            base_rgba, face_mask, px = project_face_onto_head(lod0_path, base_rgba, face_path)
            report["faceProjectedPx"] = px

        recolored, touched = apply_recolor(base_rgba, rules, metal_mask=metal_mask, face_mask=face_mask)
        save_webp(recolored, tex["outLod0"], quality=92)
        if tex.get("outLod1"):
            lod1_size = int(tex.get("lod1Size", 1024))
            save_webp(recolored, tex["outLod1"], quality=90, resize_to=(min(w, lod1_size), min(h, lod1_size)))
        report["textures"].append({"index": tex["index"], "width": w, "height": h, "touched": touched})

    out_thumb = spec.get("outThumb")
    if out_thumb:
        if face_path and os.path.isfile(face_path):
            thumb_rgba = load_rgba_u8(face_path)
            save_webp(thumb_rgba, out_thumb, quality=88, resize_to=(512, 512))
            report["thumbWritten"] = True
        elif spec.get("baseThumb") and os.path.isfile(spec["baseThumb"]):
            thumb_rgba = load_rgba_u8(spec["baseThumb"])
            thumb_recolored, _ = apply_recolor(thumb_rgba, rules)
            save_webp(thumb_recolored, out_thumb, quality=88)
            report["thumbWritten"] = True

    print("VARIANT_OK " + json.dumps(report))


if __name__ == "__main__":
    main()
