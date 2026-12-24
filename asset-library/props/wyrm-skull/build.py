# Headless Blender builder for the Dragonbone Inn's wyrm skull, the trophy over the hearth.
# The bone is carved as a signed distance field on a voxel grid (cranium, snout, cheek arches, brows,
# sockets, and the one old split where a spear went in), then meshed, thinned to the budget and baked
# with the shared kit. Horns and teeth are tapered sweeps seated in the bone.
#
# Run:
#   pnpm props:build wyrm-skull [--check]

import json
import math
import os
import random
import sys

import bmesh
import bpy
import numpy as np
import openvdb
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
PROPS_DIR = os.path.dirname(HERE)
if PROPS_DIR not in sys.path:
    sys.path.insert(0, PROPS_DIR)

import prop_kit
import wear_library as wear

# --- distance fields -------------------------------------------------------------------------------


class Field:
    """A distance field over a box, joined and cut shape by shape. Forward is -Y, up is Z."""

    def __init__(self, lo, hi, cell):
        self.lo = np.array(lo, np.float32)
        self.cell = cell
        n = np.ceil((np.array(hi) - np.array(lo)) / cell).astype(int) + 1
        axes = [np.float32(lo[i]) + np.arange(n[i], dtype=np.float32) * np.float32(cell) for i in range(3)]
        self.x, self.y, self.z = np.meshgrid(*axes, indexing="ij", copy=False)
        self.ax = np.abs(self.x)
        self.d = np.full(tuple(n), 9.0, np.float32)

    def ellipsoid(self, c, r, mirror=True, rot=0.0):
        """rot turns the ellipsoid about the vertical, in radians."""
        px, py, pz = (self.ax if mirror else self.x) - c[0], self.y - c[1], self.z - c[2]
        if rot:
            k, s = math.cos(rot), math.sin(rot)
            px, py = px * k + py * s, py * k - px * s
        q = np.sqrt((px / r[0]) ** 2 + (py / r[1]) ** 2 + (pz / r[2]) ** 2)
        g = np.sqrt((px / r[0] ** 2) ** 2 + (py / r[1] ** 2) ** 2 + (pz / r[2] ** 2) ** 2)
        return q * (q - 1.0) / np.maximum(g, 1e-5)

    def capsule(self, a, b, ra, rb, mirror=True, flat=1.0):
        """A rod from a to b that tapers from ra to rb. flat below 1 squashes it in height."""
        px, py, pz = (self.ax if mirror else self.x) - a[0], self.y - a[1], (self.z - a[2]) / flat
        d = (b[0] - a[0], b[1] - a[1], (b[2] - a[2]) / flat)
        n = d[0] ** 2 + d[1] ** 2 + d[2] ** 2
        t = np.clip((px * d[0] + py * d[1] + pz * d[2]) / n, 0.0, 1.0)
        q = np.sqrt((px - d[0] * t) ** 2 + (py - d[1] * t) ** 2 + (pz - d[2] * t) ** 2)
        return (q - (ra + (rb - ra) * t)) * min(1.0, flat)

    def score(self, a, b, r, depth):
        """A wandering crack across the skin, seen from above, cut to a depth."""
        px, py = self.x - a[0], self.y - a[1]
        dx, dy = b[0] - a[0], b[1] - a[1]
        t = np.clip((px * dx + py * dy) / (dx * dx + dy * dy), 0.0, 1.0)
        wander = 0.004 * np.sin(self.x * 90 + self.y * 130)
        line = np.sqrt((px - dx * t + wander) ** 2 + (py - dy * t) ** 2) - r
        self.cut(np.maximum(line, -(self.d + depth)), 0.003)

    def join(self, s, k=0.03):
        h = np.maximum(k - np.abs(self.d - s), 0.0) / k
        self.d = np.minimum(self.d, s) - h * h * k * 0.25

    def cut(self, s, k=0.015):
        h = np.maximum(k - np.abs(self.d + s), 0.0) / k
        self.d = np.maximum(self.d, -s) + h * h * k * 0.25

    def noise(self, rng, size, amount, stretch=(1, 1, 1)):
        """Smooth lumps `size` across, pushed into the skin only."""
        band = np.nonzero(np.abs(self.d) < 0.04)
        dims = [int(math.ceil(self.d.shape[i] * self.cell / (size * stretch[i]))) + 3 for i in range(3)]
        g = rng.uniform(-1.0, 1.0, dims).astype(np.float32)
        q = [band[i].astype(np.float32) * self.cell / (size * stretch[i]) for i in range(3)]
        i0 = [np.floor(v).astype(int) for v in q]
        f = [v - i for v, i in zip(q, i0)]
        f = [v * v * (3 - 2 * v) for v in f]
        out = np.zeros_like(q[0])
        for a in (0, 1):
            for b in (0, 1):
                for c in (0, 1):
                    w = (f[0] if a else 1 - f[0]) * (f[1] if b else 1 - f[1]) * (f[2] if c else 1 - f[2])
                    out += w * g[i0[0] + a, i0[1] + b, i0[2] + c]
        self.d[band] += out * amount

    def mesh(self, name):
        grid = openvdb.FloatGrid()
        w = self.cell * 3
        grid.background = w
        grid.copyFromArray(np.clip(self.d, -w, w).astype(np.float32))
        pts, quads = grid.convertToQuads(isovalue=0.0)
        pts = pts * self.cell + self.lo
        me = bpy.data.meshes.new(name)
        me.from_pydata(pts.tolist(), [], quads[:, ::-1].tolist())
        me.update()
        return me


def between(a, b, t):
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))


def path(points, t):
    """A smooth curve through the points."""
    n = len(points) - 1
    i = min(int(t * n), n - 1)
    f = t * n - i
    p = [points[max(0, min(n, i + k))] for k in (-1, 0, 1, 2)]
    return Vector(
        [
            0.5
            * (
                2 * p[1][k]
                + (p[2][k] - p[0][k]) * f
                + (2 * p[0][k] - 5 * p[1][k] + 4 * p[2][k] - p[3][k]) * f * f
                + (3 * p[1][k] - p[0][k] - 3 * p[2][k] + p[3][k]) * f**3
            )
            for k in range(3)
        ]
    )


def sweep(bm, points, radius, rings, sides, lump=None):
    """A closed tapering rod along the curve. lump(t, angle) scales the radius."""
    pts = [path(points, i / rings) for i in range(rings + 1)]
    tan = (pts[1] - pts[0]).normalized()
    side = tan.orthogonal().normalized()
    loops = []
    for i, p in enumerate(pts):
        nxt = (pts[min(rings, i + 1)] - pts[max(0, i - 1)]).normalized()
        side = tan.rotation_difference(nxt) @ side
        tan = nxt
        up = tan.cross(side)
        t = i / rings
        loop = []
        for j in range(sides):
            a = math.tau * j / sides
            r = radius(t) * (lump(t, a) if lump else 1.0)
            loop.append(bm.verts.new(p + (side * math.cos(a) + up * math.sin(a)) * r))
        loops.append(loop)
    for i in range(rings):
        for j in range(sides):
            k = (j + 1) % sides
            bm.faces.new((loops[i][j], loops[i][k], loops[i + 1][k], loops[i + 1][j]))
    bm.faces.new(loops[0][::-1])
    bm.faces.new(loops[-1])


# --- the skull ---------------------------------------------------------------------------------------

JAW_HINGE = Vector((0.0, 0.27, 0.36))
JAW_SWING = Matrix.Translation(JAW_HINGE) @ Matrix.Rotation(math.radians(17), 4, "X") @ Matrix.Translation(-JAW_HINGE)


def carve_upper(cell):
    f = Field((-0.36, -0.72, 0.22), (0.36, 0.50, 0.86), cell)
    rng = np.random.default_rng(41)
    J, C = f.join, f.cut
    # The brain case, narrow and low, with a crest along the top.
    J(f.ellipsoid((0, 0.16, 0.55), (0.150, 0.215, 0.135)), 0.04)
    J(f.capsule((0, 0.02, 0.645), (0, 0.36, 0.655), 0.034, 0.045), 0.06)
    J(f.capsule((0.0, 0.36, 0.62), (0.15, 0.33, 0.56), 0.055, 0.05), 0.05)
    # The snout, a long wedge with a raised nasal ridge and heavy jaw margins.
    J(f.capsule((0, 0.02, 0.51), (0, -0.52, 0.415), 0.118, 0.062, flat=0.9), 0.07)
    J(f.capsule((0.120, 0.05, 0.425), (0.058, -0.55, 0.375), 0.048, 0.043), 0.05)
    J(f.capsule((0.0, -0.06, 0.615), (0.0, -0.48, 0.475), 0.032, 0.022), 0.06)
    J(f.ellipsoid((0.036, -0.585, 0.395), (0.052, 0.062, 0.056)), 0.05)
    J(f.capsule((0.045, -0.40, 0.49), (0.05, -0.53, 0.455), 0.018, 0.024), 0.04)
    for i in range(5):
        J(f.ellipsoid((0, -0.12 - i * 0.075, 0.640 - i * 0.0315), (0.020 - i * 0.0015, 0.030, 0.026 - i * 0.002)), 0.03)
    # Brows that sweep back and up into the horn cores.
    J(f.capsule((0.068, -0.165, 0.575), (0.182, 0.015, 0.665), 0.034, 0.052), 0.045)
    J(f.capsule((0.182, 0.015, 0.665), (0.205, 0.20, 0.690), 0.052, 0.070), 0.05)
    J(f.capsule((0.165, 0.20, 0.655), (0.235, 0.265, 0.735), 0.080, 0.054), 0.05)
    # The cheek: a bar under the eye, an arch behind it, and the post the jaw hangs from.
    J(f.capsule((0.105, -0.13, 0.430), (0.215, 0.09, 0.425), 0.034, 0.036, flat=1.25), 0.04)
    J(f.capsule((0.215, 0.09, 0.425), (0.225, 0.29, 0.455), 0.036, 0.048, flat=1.2), 0.04)
    J(f.capsule((0.205, 0.10, 0.44), (0.195, 0.10, 0.63), 0.030, 0.032), 0.045)
    J(f.capsule((0.215, 0.29, 0.40), (0.20, 0.27, 0.66), 0.050, 0.050), 0.05)
    # The palate, so the mouth is not a hole through to the brow.
    J(f.capsule((0, 0.20, 0.42), (0, -0.50, 0.395), 0.085, 0.045, flat=0.35), 0.04)
    # Eye sockets, looking forward and out, deep enough to stay black.
    C(f.ellipsoid((0.168, -0.030, 0.545), (0.078, 0.088, 0.066), rot=0.55), 0.018)
    C(f.ellipsoid((0.105, 0.02, 0.535), (0.070, 0.070, 0.052)), 0.02)
    # The window ahead of the eye, and the temple hole behind it.
    C(f.ellipsoid((0.152, -0.215, 0.482), (0.068, 0.088, 0.040), rot=0.12), 0.014)
    C(f.ellipsoid((0.128, -0.350, 0.452), (0.046, 0.038, 0.022)), 0.010)
    C(f.ellipsoid((0.225, 0.195, 0.540), (0.090, 0.066, 0.062)), 0.018)
    C(f.ellipsoid((0.120, 0.215, 0.700), (0.040, 0.065, 0.060)), 0.02)
    # Nostrils.
    C(f.ellipsoid((0.050, -0.565, 0.437), (0.020, 0.044, 0.021), rot=-0.45), 0.010)
    C(f.ellipsoid((0.030, -0.51, 0.45), (0.016, 0.05, 0.018)), 0.010)
    # Furrows down the snout and pits along the gum.
    for a, b in (((0.040, -0.18, 0.60), (0.045, -0.44, 0.507)), ((0.074, -0.20, 0.565), (0.083, -0.38, 0.497))):
        C(f.capsule(a, b, 0.007, 0.005), 0.014)
    for i in range(9):
        t = i / 8
        C(f.ellipsoid((0.160 - 0.062 * t, -0.06 - 0.46 * t, 0.432 - 0.034 * t), (0.012, 0.007, 0.007)), 0.006)
    f.noise(rng, 0.075, 0.0065)
    f.noise(rng, 0.030, 0.0030)
    f.noise(rng, 0.013, 0.0016, (1, 1.9, 1))
    # The spear: one cleft through the brow, off centre, its lips lifted and cracks running from it.
    J(f.capsule((0.060, -0.155, 0.618), (0.082, 0.045, 0.672), 0.021, 0.021, mirror=False), 0.03)
    along = f.y + 0.055
    across = f.x - (0.071 + 0.11 * along) + 0.008 * np.sin(f.y * 55)
    cleft = np.abs(across) - np.maximum(0.0150 * (1 - (along / 0.118) ** 2), -0.02)
    C(np.maximum(cleft, 0.545 - f.z), 0.004)
    f.score((0.084, 0.055), (0.135, 0.150), 0.0042, 0.011)
    f.score((0.135, 0.150), (0.118, 0.240), 0.0034, 0.010)
    f.score((0.060, -0.165), (0.020, -0.255), 0.0042, 0.011)
    f.score((0.020, -0.255), (0.030, -0.345), 0.0032, 0.009)
    f.score((0.078, -0.030), (0.012, 0.030), 0.0036, 0.010)
    f.score((0.012, 0.030), (-0.045, 0.012), 0.0030, 0.008)
    return f.mesh("skull")


def carve_jaw(cell):
    f = Field((-0.32, -0.70, 0.12), (0.32, 0.42, 0.62), cell)
    rng = np.random.default_rng(17)
    J, C = f.join, f.cut
    J(f.capsule((0.195, 0.27, 0.36), (0.170, 0.05, 0.335), 0.046, 0.040, flat=1.35), 0.04)
    J(f.capsule((0.170, 0.05, 0.335), (0.062, -0.50, 0.325), 0.040, 0.030, flat=1.3), 0.05)
    J(f.ellipsoid((0.030, -0.530, 0.315), (0.056, 0.052, 0.046)), 0.05)
    J(f.capsule((0.0, -0.50, 0.305), (0.0, -0.33, 0.325), 0.034, 0.014, flat=0.7), 0.05)
    J(f.capsule((0.182, 0.17, 0.36), (0.176, 0.20, 0.47), 0.030, 0.018), 0.05)
    J(f.capsule((0.195, 0.27, 0.35), (0.205, 0.37, 0.33), 0.038, 0.022), 0.04)
    J(f.capsule((0.0, -0.555, 0.285), (0.0, -0.60, 0.245), 0.026, 0.010), 0.04)
    C(f.ellipsoid((0.205, 0.10, 0.345), (0.022, 0.060, 0.022)), 0.010)
    C(f.capsule((0.200, 0.02, 0.322), (0.098, -0.44, 0.312), 0.006, 0.004), 0.012)
    f.noise(rng, 0.065, 0.0055)
    f.noise(rng, 0.026, 0.0026)
    f.noise(rng, 0.012, 0.0014, (1, 1.9, 1))
    me = f.mesh("jaw")
    me.transform(JAW_SWING)
    return me


def thin(me, tris, mat):
    """Keep only the largest island and bring it down to the budget."""
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    seen, best = set(), []
    for v in bm.verts:
        if v in seen:
            continue
        stack, group = [v], []
        seen.add(v)
        while stack:
            q = stack.pop()
            group.append(q)
            for e in q.link_edges:
                o = e.other_vert(q)
                if o not in seen:
                    seen.add(o)
                    stack.append(o)
        if len(group) > len(best):
            best = group
    keep = set(best)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v not in keep], context="VERTS")
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(me.name, me)
    bpy.context.collection.objects.link(ob)
    mod = ob.modifiers.new("Thin", "DECIMATE")
    mod.ratio = min(1.0, tris / len(me.polygons))
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.modifier_apply(modifier=mod.name)
    for p in ob.data.polygons:
        p.use_smooth = True
    ob.data.materials.append(mat)
    return ob


def fang(bm, base, length, r, lean, up):
    """A curved tooth. up is -1 for the upper row and 1 for the lower."""
    b = Vector(base)
    out = Vector((math.copysign(0.10, base[0]) * length, 0, 0))
    root = b - Vector((0, 0, up * 0.022))
    mid = b + Vector((0, -lean * 0.35, up * length * 0.5)) + out
    end = b + Vector((0, lean, up * length)) + out * 0.7
    sweep(bm, [tuple(root), tuple(b), tuple(mid), tuple(end)], lambda t: r * (1 - t**2.1) + 0.0012, 9, 7)


# Along the gum from the front: how far back, length, girth.
UPPER = [
    (-0.625, 0.050, 0.0120), (-0.585, 0.082, 0.0165), (-0.530, 0.118, 0.0205), (-0.470, 0.060, 0.0140),
    (-0.420, 0.074, 0.0155), (-0.365, 0.088, 0.0170), (-0.305, 0.066, 0.0150), (-0.250, 0.052, 0.0135),
    (-0.200, 0.044, 0.0120), (-0.150, 0.035, 0.0110), (-0.105, 0.030, 0.0100),
]  # fmt: skip
LOWER = [
    (-0.560, 0.050, 0.0125), (-0.515, 0.095, 0.0185), (-0.460, 0.052, 0.0135), (-0.400, 0.064, 0.0145), (-0.340, 0.070, 0.0150),
    (-0.280, 0.054, 0.0135), (-0.220, 0.045, 0.0120), (-0.160, 0.036, 0.0110), (-0.100, 0.030, 0.0100),
]  # fmt: skip
LOST = {("upper", 1, 7), ("upper", -1, 4), ("lower", 1, 3)}
BROKEN = {("upper", -1, 5)}


def build_skull(spec, mats):
    d = spec["dimensions"]
    parts = {
        "skull": thin(carve_upper(d["cell"]), d["skull_tris"], mats["bone"]),
        "jaw": thin(carve_jaw(d["cell"]), d["jaw_tris"], mats["bone"]),
    }
    rng = random.Random(9)

    bm = bmesh.new()
    for side in (-1, 1):

        def lump(t, a, side=side):
            ring = 1 + 0.045 * (1 - t) * math.sin(t * 74 + 0.8 * math.sin(a))
            return ring * (1 + 0.07 * math.cos(3 * a + side))

        def horn(pts, r, rings, sides, tip=0.004):
            sweep(bm, [(side * x, y, z) for x, y, z in pts], lambda t: r * (1 - t) ** 0.82 + tip, rings, sides, lump)

        # The great horns, back and out and then up. The left one broke long ago and wore to a blunt point.
        great = [(0.205, 0.22, 0.700), (0.305, 0.335, 0.790), (0.430, 0.405, 0.905), (0.515, 0.375, 1.040), (0.530, 0.275, 1.160)]
        if side < 0:
            great[-1] = between(great[-2], great[-1], 0.72)
        horn(great, 0.074, 46, 12, 0.005)
        # Smaller ones behind the cheek and along the brow.
        horn([(0.215, 0.29, 0.44), (0.290, 0.37, 0.42), (0.345, 0.435, 0.44)], 0.038, 14, 9)
        horn([(0.200, 0.30, 0.55), (0.275, 0.40, 0.565), (0.325, 0.475, 0.61)], 0.034, 14, 9)
        horn([(0.170, -0.005, 0.665), (0.205, 0.035, 0.725), (0.222, 0.085, 0.765)], 0.027, 10, 8, 0.003)
        horn([(0.118, -0.085, 0.620), (0.140, -0.060, 0.668), (0.152, -0.020, 0.695)], 0.018, 8, 7, 0.0025)
    parts["horns"] = prop_kit.finalize_bmesh("horns", bm, mats["horn"], auto_smooth_deg=70)

    for row, teeth, up in (("upper", UPPER, -1), ("lower", LOWER, 1)):
        bm = bmesh.new()
        for side in (-1, 1):
            for i, (y, n, r) in enumerate(teeth):
                k = 0.45 if (row, side, i) in BROKEN else rng.uniform(0.9, 1.08)
                if (row, side, i) in LOST:
                    continue
                if up < 0:
                    t = (y + 0.55) / 0.60
                    x = 0.058 + 0.062 * t if t > 0 else 0.058 + (y + 0.55) * 0.55
                    z = 0.345 + 0.045 * max(0, t)
                else:
                    t = (y + 0.50) / 0.55
                    x = 0.062 + 0.108 * t if t > 0 else 0.052 + (y + 0.50) * 0.35
                    z = 0.358 + 0.020 * max(0, t)
                fang(bm, (side * x, y, z), n * k, r, 0.27 * n, up)
        if up > 0:
            bmesh.ops.transform(bm, matrix=JAW_SWING, verts=bm.verts)
        parts[f"teeth_{row}"] = prop_kit.finalize_bmesh(f"teeth_{row}", bm, mats["tooth"], auto_smooth_deg=70)

    # Stand it on zero and centre it, as the kit asks.
    bpy.context.view_layer.update()
    lo, hi = prop_kit._world_bbox(list(parts.values()))
    shift = Matrix.Translation((-(lo.x + hi.x) / 2, -(lo.y + hi.y) / 2, -lo.z))
    for ob in parts.values():
        ob.data.transform(shift)
        ob.data.update()
    return parts


# --- the bone ------------------------------------------------------------------------------------------


def build_bone_group():
    """Old bone over a fire: ivory where light reaches, brown in the hollows, soot from above and below."""
    ng, gi, go = wear.new_group("D20_Wear_Bone")
    for name, kind, value in (
        ("Base Color", "Color", (0.50, 0.38, 0.24, 1)),
        ("Edge Color", "Color", (0.78, 0.66, 0.47, 1)),
        ("Crevice Color", "Color", (0.055, 0.030, 0.015, 1)),
        ("Soot Color", "Color", (0.030, 0.022, 0.017, 1)),
        ("Wear", "Float", 0.8),
        ("Grime", "Float", 0.8),
        ("Soot", "Float", 0.6),
        ("Polish", "Float", 0.4),
        ("Seed", "Float", 0.0),
    ):
        wear.add_socket(ng, name, "INPUT", f"NodeSocket{kind}", value)
    N, L = ng.nodes, ng.links
    given = gi.outputs

    def put(v, socket):
        if hasattr(v, "is_linked") or hasattr(v, "links"):
            L.new(v, socket)
        else:
            socket.default_value = v

    def calc(op, a, b, clamp=False):
        n = N.new("ShaderNodeMath")
        n.operation = op
        n.use_clamp = clamp
        put(a, n.inputs[0])
        put(b, n.inputs[1])
        return n.outputs["Value"]

    def times(*v):
        out = v[0]
        for w in v[1:]:
            out = calc("MULTIPLY", out, w, True)
        return out

    def ramp(v, a, b, lo=0.0, hi=1.0):
        n = N.new("ShaderNodeMapRange")
        n.clamp = True
        n.interpolation_type = "SMOOTHSTEP"
        for key, val in (("From Min", a), ("From Max", b), ("To Min", lo), ("To Max", hi), ("Value", v)):
            put(val, n.inputs[key])
        return n.outputs["Result"]

    def mix(fac, a, b, blend="MIX"):
        n = wear.make_mix_color(ng, blend)
        put(fac, n.inputs["Factor"])
        put(a, n.inputs["A"])
        put(b, n.inputs["B"])
        return n.outputs["Result"]

    def vec(op, *v):
        n = N.new("ShaderNodeVectorMath")
        n.operation = op
        for i, w in enumerate(v):
            put(w, n.inputs[i])
        return n.outputs["Vector"]

    seed = N.new("ShaderNodeCombineXYZ")
    for ax in "XYZ":
        L.new(given["Seed"], seed.inputs[ax])
    pos = vec("ADD", N.new("ShaderNodeTexCoord").outputs["Object"], seed.outputs["Vector"])

    def noise(scale, detail, rough, squash=(1, 1, 1), out="Fac"):
        n = N.new("ShaderNodeTexNoise")
        n.inputs["Scale"].default_value = scale
        n.inputs["Detail"].default_value = detail
        n.inputs["Roughness"].default_value = rough
        L.new(vec("MULTIPLY", pos, squash), n.inputs["Vector"])
        return n.outputs[out]

    broad = noise(5.5, 5, 0.6)
    blotch = noise(17, 8, 0.68)
    grain = noise(60, 6, 0.65, (1.0, 0.20, 1.0))
    fine = noise(210, 4, 0.6, (1.0, 0.45, 1.0))

    pores = N.new("ShaderNodeTexVoronoi")
    pores.inputs["Scale"].default_value = 135
    L.new(pos, pores.inputs["Vector"])
    solid = calc("ADD", ramp(pores.outputs["Distance"], 0.05, 0.28), ramp(blotch, 0.66, 0.50), True)

    split = N.new("ShaderNodeTexVoronoi")
    split.feature = "DISTANCE_TO_EDGE"
    split.inputs["Scale"].default_value = 9.5
    warp = vec("MULTIPLY_ADD", noise(26, 5, 0.5, out="Color"), (0.055, 0.055, 0.055), vec("MULTIPLY", pos, (1.0, 0.42, 1.0)))
    L.new(warp, split.inputs["Vector"])
    whole = calc("ADD", ramp(split.outputs["Distance"], 0.0, 0.022), ramp(broad, 0.60, 0.50), True)

    ao = N.new("ShaderNodeAmbientOcclusion")
    ao.samples = 12
    ao.inputs["Distance"].default_value = 0.11
    open_air = calc("POWER", ao.outputs["AO"], 1.6)
    hollow = calc("SUBTRACT", 1.0, open_air)
    edge, _ = wear.add_edge_curvature_mask(ng, radius=0.014, lo_val=0.012, hi_val=0.16)

    col = mix(1.0, given["Base Color"], ramp(blotch, 0.28, 0.74, 0.52, 1.30), "MULTIPLY")
    col = mix(1.0, col, mix(times(ramp(broad, 0.42, 0.68), 0.6), (1, 1, 1, 1), (0.66, 0.50, 0.36, 1)), "MULTIPLY")
    col = mix(1.0, col, mix(times(ramp(grain, 0.50, 0.70), 0.6), (1, 1, 1, 1), (0.42, 0.33, 0.26, 1)), "MULTIPLY")
    col = mix(times(edge, blotch, given["Wear"]), col, given["Edge Color"])
    col = mix(times(ramp(hollow, 0.10, 0.72), given["Grime"]), col, given["Crevice Color"])
    col = mix(times(calc("SUBTRACT", 1.0, solid), 0.75), col, given["Crevice Color"])
    col = mix(times(calc("SUBTRACT", 1.0, whole), 0.90), col, given["Crevice Color"])
    # Soot settles on what faces up, and licks the underside where the smoke first meets it.
    faces = N.new("ShaderNodeSeparateXYZ")
    L.new(N.new("ShaderNodeNewGeometry").outputs["Normal"], faces.inputs["Vector"])
    lay = calc("ADD", times(ramp(faces.outputs["Z"], 0.35, 1.0), 0.55), times(ramp(faces.outputs["Z"], -0.30, -0.95), 0.80), True)
    col = mix(times(lay, ramp(blotch, 0.30, 0.62, 0.35, 1.0), given["Soot"]), col, given["Soot Color"])

    rough = calc("SUBTRACT", ramp(blotch, 0.3, 0.7, 0.58, 0.86), times(edge, given["Polish"], 0.6), True)

    h = calc("MULTIPLY", blotch, 0.55)
    for part, share in ((grain, 0.42), (fine, 0.10), (solid, 0.30), (whole, 0.75)):
        h = calc("ADD", h, calc("MULTIPLY", part, share))
    bump = N.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.85
    bump.inputs["Distance"].default_value = 0.0065
    L.new(h, bump.inputs["Height"])

    zero = N.new("ShaderNodeValue")
    zero.outputs[0].default_value = 0.0
    for name, socket in (
        ("Base Color", col),
        ("Metallic", zero.outputs["Value"]),
        ("Roughness", rough),
        ("AO", open_air),
        ("Normal", bump.outputs["Normal"]),
    ):
        L.new(socket, go.inputs[name])
    return ng


def main():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    bpy.ops.wm.read_factory_settings(use_empty=True)
    spec = prop_kit.load_spec(HERE)
    build_bone_group()
    mats = prop_kit.build_materials(spec)
    parts = build_skull(spec, mats)

    report = prop_kit.check_assembly(parts, spec)
    print(f"\n=== Assembly Report: {report['id']} ===")
    print(f"Bounds (m): actual={report['bounds_m']['actual']} expected={report['bounds_m']['expected']}")
    print(f"Triangles:  {report['total_tris']} / {report['tri_budget']}  |  Max gap: {report['max_part_gap_mm']:.2f} mm")
    for p in report["parts"]:
        print(f"{p['id']:14s} {str(p['parent']):18s} {p['tris']:6d} {p['size_cm']} {p['gap_mm']:.2f} {'OK' if p['ok'] else 'FAIL'}")
    for f in report["failures"]:
        print(f"  FAIL {f}")
    if "--strict" in argv and not report["ok"]:
        sys.exit(1)
    if "--no-bake" in argv:
        return

    hero, info = prop_kit.bake_and_export(parts, spec, HERE)
    report["export"] = info
    with open(os.path.join(HERE, "report.json"), "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2)
    print(f"Exported lod0.glb ({info['lod0']['tris']} tris, {info['lod0']['bytes'] // 1024} KB)")
    if "--no-render" not in argv:
        prop_kit.render_preview_sheet(hero, HERE)


if __name__ == "__main__":
    main()
