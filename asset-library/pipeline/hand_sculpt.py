"""Shared hand finishing in wrist space (+Y along hand, +Z into palm).

Use fitted centerlines in each actor's bind pose. All lengths use the same
units as the mesh. No joint numbers, skin colors or UVs are assumed here.
"""

import numpy as np
from scipy.interpolate import CubicSpline
from scipy.spatial import cKDTree


def step(a, b, t):
    u = np.clip((t - a) / (b - a), 0, 1)
    return u * u * (3 - 2 * u)


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-8)


def finger_profile(u, v, t, radius):
    """Radial scale from palm (0) to tip (4), with separate PIP and DIP bulges."""
    r = (abs(u) ** 2.35 + abs(v * 1.06) ** 2.35) ** (1 / 2.35)
    width = radius * (1 - 0.19 * step(1.35, 3.6, t))
    width *= 1 + 0.060 * np.exp(-(((t - 1.8) / 0.21) ** 2)) + 0.046 * np.exp(-(((t - 2.88) / 0.17) ** 2))
    cap = np.clip((t - 3.57) / 0.46, 0, 1)
    goal = width * np.sqrt(1 - 0.93 * cap**2)
    return np.clip(goal / np.maximum(r, 0.01 * radius), 0.72, 2.3)


def thumbnail(points, curve, roll):
    """One rigid nail bed around the distal thumb. Return the area to
    resurface, nail, cuticle and outward direction for geometry and PBR."""
    base, tip = np.asarray(curve[-2:], float)
    length = np.linalg.norm(tip - base)
    if not length or np.linalg.norm((tip - base)[1:]) < 0.1 * length:
        raise ValueError("Check the distal thumb axis in wrist coordinates")
    along = (tip - base) / length
    back = unit(np.cross(along, [1, 0, 0]))
    angle = np.deg2rad(roll)
    out = back * np.cos(angle) + np.cross(back, along) * np.sin(angle)
    d = (points - tip) / length
    x, y, z = (d @ np.stack([np.cross(out, along), along, out]).T).T
    # Replace the entire scanned tip, even where the old cuticle falls
    # outside the new bed or wraps around a UV seam.
    patch = step(2.05, 1.55, np.linalg.norm(d, axis=1))
    a = (y + 0.64) / 0.40
    r = ((x / (0.47 * np.clip(1 + 0.07 * a, 0.86, 1.1))) ** 4 + a**4) ** 0.25
    face = step(0.05, 0.32, z)
    nail = step(1.06, 0.87, r) * face
    cuticle = np.exp(-((r - 1.04) / 0.115) ** 2) * face * step(1.1, 0.45, a)
    return patch, nail, cuticle, out


def finger_frame(p, rolled, curves):
    """Project onto five digit curves, each sampled at five landmarks.
    Classify using the original mesh, measure offsets on the smoothed mesh.
    """
    lines = CubicSpline(np.arange(5), curves, axis=1, bc_type="natural")
    ts = np.linspace(-0.4, 4.32, 241)
    f, j = np.divmod(cKDTree(lines(ts).reshape(-1, 3)).query(p)[1], len(ts))
    t = ts[j]
    for _ in range(3):
        v = lines(t, 1)[f, np.arange(len(t))]
        t = np.clip(t + ((p - lines(t)[f, np.arange(len(t))]) * v).sum(1) / (v * v).sum(1), -0.4, 4.32)
    center = lines(t)[f, np.arange(len(t))]
    along = unit(lines(t, 1)[f, np.arange(len(t))])
    into = unit(np.cross([1, 0, 0], along))
    wide = np.cross(along, into)
    offset = rolled - center
    u, v = [(offset * d).sum(1) for d in (wide, into)]
    return lines, f, t, along, into, wide, u, v


def resurface_thumbs(points, side, curves, rolls, color, nail, border):
    """Blend a single nail into each thumb on a rasterized hand surface.
    Update RGB (0..255), nail and cuticle masks in place. Use the returned
    blend to remove the old normal and roughness detail over the same skin.
    """
    patch = np.zeros(len(points))
    for s, hand in enumerate(curves):
        mask = side == s
        fade_tip, bed, edge, _ = thumbnail(points[mask], hand[0], rolls[s])
        patch[mask] = fade_tip
        band = color[mask][(fade_tip > 0.05) & (fade_tip < 0.55)]
        if len(band) < 8 or (bed > 0.5).sum() < 10:
            raise ValueError("Check thumbnail placement and resolution")
        skin = np.median(band, axis=0)
        finish = skin + bed[:, None] * [22, 18, 16] - edge[:, None] * [26, 23, 20]
        color[mask] += fade_tip[:, None] * (finish - color[mask])
        nail[mask] = nail[mask] * (1 - fade_tip) + bed
        border[mask] = border[mask] * (1 - fade_tip) + edge
    return patch
