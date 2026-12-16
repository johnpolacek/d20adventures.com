"""Bake a padded hand atlas. Use each source triangle's own UVs at old seams."""
import numpy as np
import xatlas
from PIL import Image
from scipy.interpolate import CubicSpline
from scipy.ndimage import distance_transform_edt, map_coordinates
from scipy.spatial import cKDTree
from hands import step, unit


def unwrap(path, ids, pos):
    points, reverse = np.unique(pos[ids.ravel()], axis=0, return_inverse=True)
    atlas = xatlas.Atlas()
    atlas.add_mesh(points.astype("f"), reverse.reshape(-1, 3).astype("I"))
    pack = xatlas.PackOptions()
    pack.resolution = 1024
    pack.padding = 5
    charts = xatlas.ChartOptions()
    charts.max_cost = 1.4
    charts.max_iterations = 3
    atlas.generate(chart_options=charts, pack_options=pack)
    vertices, triangles, uv = atlas[0]
    assert np.array_equal(vertices[triangles], reverse.reshape(-1, 3))
    # One concave web folds over its chart in each close mesh. Give
    # that face an independent island in a padded strip along the edge.
    stray = {"work/0": 1508, "work/1": 674}.get(path)
    if stray is not None:
        uv[:, 0] *= 0.94
        triangles[stray] = np.arange(len(uv), len(uv) + 3)
        uv = np.vstack([uv, [[0.954, 0.02], [0.99, 0.02], [0.971, 0.061]]])
    uv = np.rint(uv * 65535.) / 65535.
    # Retain original per-corner weights, normals, tints and corrective shapes.
    pairs, faces = np.unique(np.stack([ids.ravel(), triangles.ravel()], axis=1), axis=0, return_inverse=True)
    pairs[:, 0].astype("I").tofile(path + "original")
    faces.astype("I").tofile(path + "faces")
    uv[pairs[:, 1]].astype("f").tofile(path + "uv")
    return uv[triangles].astype(float)


def raster(uv, width):
    face = np.full((width, width), -1, int)
    weights = np.zeros((width, width, 3), "f")
    for i, corners in enumerate(uv * width - 0.5):
        x, y = np.maximum(0, np.floor(corners.min(0)).astype(int))
        u, v = np.minimum(width, np.ceil(corners.max(0)).astype(int) + 1)
        row, col = np.mgrid[y:v, x:u]
        bary = (np.stack([col, row], axis=2) - corners[0]) @ np.linalg.inv(corners[1:] - corners[0])
        bary = np.dstack([1 - bary.sum(axis=2), bary])
        mask = bary.min(axis=2) >= -1e-8
        r, c = row[mask], col[mask]
        assert np.all(face[r, c] < 0), f"overlap on triangle {i}"
        face[r, c] = i
        weights[r, c] = bary[mask]
    fill = distance_transform_edt(face < 0, return_distances=False, return_indices=True)
    valid = face >= 0
    print("atlas coverage", round(valid.mean(), 3))
    return valid, face[valid], weights[valid], tuple(fill)


def frame(x, uv, n):
    # Change of tangent basis for a new unwrap. The web repair's single-texel
    # islands have no tangent and contribute no relief.
    a, b = (x[:, 1:] - x[:, :1]).transpose(1, 0, 2)
    (s, t), (u, v) = (uv[:, 1:] - uv[:, :1]).transpose(1, 2, 0)
    sign = np.sign(s * v - t * u)[:, None]
    axis = (a * v[:, None] - b * t[:, None]) * sign
    tangent = unit(axis - n * (axis * n).sum(1, keepdims=True))
    return tangent, np.cross(n, tangent) * sign


def detail(points, side, curves):
    # Work in the original wrist frame so the nail beds follow the fingertips
    # across changes of topology and the curl/open animation.
    nail, border, crease, warmth, tendon = np.zeros((5, len(points)))
    for hand, rows in enumerate(curves):
        mask = side == hand
        pts = points[mask]
        t = np.linspace(-0.4, 4.25, 180)
        lines = CubicSpline(np.arange(5), np.array(rows), axis=1)
        centers = lines(t)
        along = unit(lines(t, 1))
        inward = unit(np.cross([1, 0, 0], along))
        across = np.cross(along, inward)
        near = cKDTree(centers.reshape(-1, 3)).query(pts)[1]
        i, j = np.divmod(near, len(t))
        d = pts - centers[i, j]
        x = (d * across[i, j]).sum(1)
        y = t[j] + (d * along[i, j]).sum(1) / np.linalg.norm(lines(t, 1)[i, j], axis=1)
        z = (d * inward[i, j]).sum(1)
        back = step(-0.5, -5, z)
        width = np.array([6.8, 5.4, 5.6, 5.1, 4.4])[i]
        # Rounded rectangle, slightly narrower at the cuticle.
        a = (y - 3.57) / 0.31
        radius = ((x / (width * np.clip(1 + 0.08*a, 0.85, 1.1)))**4 + a**4)**0.25
        nail[mask] = step(1.06, 0.87, radius) * back
        border[mask] = np.exp(-((radius - 1.04) / 0.115)**2) * back * step(1.1, 0.45, a)
        joint = np.minimum.reduce([abs(y - k) for k in (0.18, 1.93, 2.98)])
        warmth[mask] = np.exp(-(joint / 0.32)**2) + step(3.3, 3.94, y)
        fold = joint + 0.025 * np.cos(x * 0.45) + 0.008 * np.sin(x * 1.8)
        crease[mask] = np.exp(-(fold / 0.035)**2) * back * step(10, 4, abs(x))
        tendon[mask] = back * step(0.85, -0.05, y) * np.exp(-(x / 4)**2)
    return nail, border, crease, warmth, tendon


def bake(path, lod, ids, pos, normals, base, local, side, curves):
    width = 512 if lod == 2 else 1024
    uv = unwrap(path, ids, pos)
    valid, face, bary, fill = raster(uv, width)
    vertices = ids[face]
    def interp(a):
        return np.einsum("ijk,ij->ik", a[vertices], bary)
    def sample(name):
        src = np.asarray(Image.open("work/0" + name + ".webp").convert("RGB"))
        coord = (interp(base)[:, ::-1] * src.shape[:2] - 0.5).T
        return np.stack([map_coordinates(c, coord, order=1, mode="nearest") for c in src.transpose(2, 0, 1)], 1).astype("f")
    def pad(a):
        image = np.zeros(valid.shape + a.shape[1:], "f")
        image[valid] = a
        return image[fill]
    def save(name, data, size, quality):
        image = Image.fromarray(np.clip(np.rint(pad(data)), 0, 255).astype("B"))
        if size != width:
            image = image.resize((size, size), Image.Resampling.LANCZOS)
        image.save(path + name + ".webp", quality=quality, method=5)

    n = unit(interp(normals))
    tx, ty = frame(pos[vertices], base[vertices], n)
    nx, ny = frame(pos[vertices], uv[face], n)
    old = sample("Normal") / 127.5 - 1
    world = old[:, :1]*tx + old[:, 1:2]*ty
    normal = np.stack([(world * nx).sum(1), (world * ny).sum(1), old[:, 2]], axis=1)
    del tx, ty, nx, ny, world
    points = interp(local)
    fade = step(54, 80, points[:, 1])
    nail, border, crease, warmth, tendon = detail(points, side[vertices[:, 0]], curves)
    color = sample("BaseColor")
    grain = np.random.default_rng(194).normal(size=len(face))
    paint = (warmth[:, None] * [8, -3, -3] + tendon[:, None] * [6, 5, 4]
             + nail[:, None] * [25, 21, 18] - border[:, None] * [30, 25, 22]
             - crease[:, None] * [24, 21, 18] + grain[:, None] * 2.5)
    save("color", color + paint * fade[:, None], width, 94)
    mr = sample("MetallicRoughness")
    mr[:, 1] += fade * (255 * (0.68 - 0.24 * nail) + grain * 5 - mr[:, 1])
    mr[:, 2] *= 1 - fade
    save("mr", mr, width // 2, 91)
    height = 0.28*nail - 0.11*border - 0.10*crease + 0.15*tendon + grain*0.035*(1 - 0.75*nail)
    dy, dx = np.gradient(pad(height))
    normal[:, :2] -= np.stack([dx[valid], dy[valid]], 1) * fade[:, None]
    save("normal", 127.5 * (1 + unit(normal)), width, 94)
