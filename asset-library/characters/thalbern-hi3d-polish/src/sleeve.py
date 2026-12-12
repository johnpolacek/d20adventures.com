"""Preserve the folds around the heavily flexed right elbow in Shoot."""

import numpy as np
from scipy.interpolate import CubicSpline


def sleeve(bind, pose, points, pos, joints, weights, adj, unit, step, lod):
    # Use the bisectors of the two segments as the local reference for
    # the bend. Coordinates below are in mm, relative to the joint.
    def frame(T):
        a, e, w = T[26:29, :3, 3] * 1000
        u, v = unit(e - a), unit(w - e)
        return e, unit(u + v), unit(u - v), unit(np.cross(u, v))

    e, line, _, _ = frame(bind)
    joint, tangent, back, hinge = frame(pose)
    # RightArm, RightForeArm and their two twist helpers on this skin.
    arm = (((joints == 26) | (joints == 27) | (joints == 53) | (joints == 55)) * weights).sum(1)
    rel = points * 1000 - e
    length = rel @ line
    offset = rel - length[:, None] * line
    radius = np.linalg.norm(offset, axis=1)
    mask = (arm > 0.7) & (length > -88) & (length < 92) & (radius < 100)
    s = length[mask]
    radial = offset[mask]

    # Follow the weave from the upper arm to the bracer. Project the
    # hinge into each bind frame before distributing roll along the cloth.
    def across(i):
        axis = bind[i, :3, :3] @ pose[i, :3, :3].T @ hinge
        return unit(axis - line * (axis @ line))

    mix = step(-88, 88, s)[:, None]
    wide = unit((1 - mix) * across(26) + mix * across(27))
    out = np.cross(line, wide)
    y = (radial * out).sum(1)
    z = (radial * wide).sum(1)
    # Art-directed sections. The outside describes a long arc, the
    # inside compresses into the crook. Keep the scanned fabric relief.
    stations = [-90, -65, -42, -22, 0, 22, 42, 65, 92]

    def profile(values):
        return CubicSpline(stations, values, bc_type="natural")(s)

    cx = profile([-48, -36, -25, -14, 0, 16, 28, 36, 43])
    cy = profile([-95, -58, -34, -17, -8, -16, -32, -56, -90])
    outer_x = profile([-105, -78, -55, -31, 0, 31, 53, 66, 78])
    outer_y = profile([-74, -35, 4, 30, 44, 30, 0, -35, -61])
    inner_x = profile([0, -6, -7, -4, 0, 4, 7, 5, -7])
    inner_y = profile([-112, -91, -71, -55, -49, -55, -70, -91, -117])
    f = np.maximum(0, y / 57)
    g = np.maximum(0, -y / 57)
    x = cx + (outer_x - cx) * f + (inner_x - cx) * g
    r = cy + (outer_y - cy) * f + (inner_y - cy) * g
    # The seam draws in along the point of the elbow. Leave a pair of
    # shorter creases where the fabric gathers on the inside.
    crease = np.exp(-(((s + 0.22 * z + 9) / 5.7) ** 2)) + 0.79 * np.exp(-(((s - 0.06 * z - 14) / 5) ** 2))
    gather = step(36, -7, y) * crease
    width = z * (0.94 - 0.14 * np.exp(-((s / 40) ** 2)) - 0.12 * gather) + profile(
        [-20, -12, -7, -3, -1, -1, 0, 0, 0]
    )
    r += 4.2 * gather
    # Broad raised folds towards each cuff, easing out at the point.
    ridges = np.exp(-(((s + 0.21 * z - 33) / 8) ** 2)) + 0.7 * np.exp(-(((s - 0.09 * z + 31) / 7) ** 2))
    width += 0.055 * z * ridges
    r += 2.8 * ridges * f
    sculpt = joint + x[:, None] * tangent + r[:, None] * back + width[:, None] * hinge
    fade = (step(-87, -29, s) * step(91, 28, s) * step(97, 68, radius[mask]))[:, None]
    dst = pos.copy()
    dst[mask] += fade * (sculpt * 0.001 - pos[mask])
    # Coarse triangles span the folds at lower levels. Smoothing those
    # rings flattens the outer contour, especially on the last reduction.
    for _ in range(2 if lod == 0 else 0):
        dst[mask] += 0.23 * fade * ((adj @ dst)[mask] - dst[mask])
    # Relax excessive edge strain without smoothing away the creases.
    local = adj[mask][:, mask]
    i, j = local.nonzero()
    rest = points[mask]
    limits = np.linalg.norm(rest[i] - rest[j], axis=1)
    current = dst[mask]
    count = local.getnnz(axis=1)[:, None]
    for _ in range(3 if lod == 2 else 8):
        edge = current[j] - current[i]
        stretch = np.linalg.norm(edge, axis=1)
        error = stretch - np.clip(stretch, 0.64 * limits, 1.34 * limits)
        force = np.zeros_like(current)
        np.add.at(force, i, unit(edge) * error[:, None])
        current += 0.65 * fade * force / np.maximum(1, count)
    dst[mask] = current
    assert np.linalg.norm(current - pos[mask], axis=1).max() < 0.06, "Sleeve displaced more than 6 cm"
    # Contact shade in the crook. The room has no self-shadow here.
    occlusion = step(0, -48, y) * step(76, 27, abs(s)) * fade[:, 0]
    shade = np.zeros((len(dst), 4))
    shade[mask, :3] = -occlusion[:, None] * [0.87, 0.88, 0.84]
    return mask, dst, fade, shade
