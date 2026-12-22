"""Looks at the rigged figure without a browser: every side of the body, then of the head.

py view.py <out prefix> [level]    writes <prefix>-body.png and <prefix>-head.png from <work>/raw<level>.glb
"""

import sys

import trimesh

from raster import raster, frame
from shape import *


def meshes(level):
    for g in trimesh.load(W + f"raw{level}.glb", process=False).geometry.values():
        m = g.visual.material
        tex = lambda t: cv2.cvtColor(np.array(t.convert("RGB")), cv2.COLOR_RGB2BGR).astype(np.float32)
        yield np.array(g.vertices) * 1000, np.array(g.vertex_normals), np.array(g.faces), np.array(g.visual.uv), tex(m.baseColorTexture), tex(m.normalTexture)


def shot(parts, turn, scale, at, h, w):
    c, s = np.cos(np.radians(turn)), np.sin(np.radians(turn))
    R_ = np.array([[c, 0, -s], [0, 1, 0], [s, 0, c]])
    out, deep = np.full((h, w, 3), 74.0, np.float32), np.full((h, w), -1e9, np.float32)
    for V, N, T, uv, colour, slope in parts:
        P, n_ = V @ R_.T, N @ R_.T
        x, y = w / 2 + P[:, 0] * scale, h / 2 - (P[:, 1] - at) * scale
        front = np.flatnonzero((x[T[:, 1]] - x[T[:, 0]]) * (y[T[:, 2]] - y[T[:, 0]]) < (x[T[:, 2]] - x[T[:, 0]]) * (y[T[:, 1]] - y[T[:, 0]]))
        T_ = T[front]
        Z, I = zbuf(np.stack([x, y, P[:, 2]], 1), T_, np.concatenate([uv, np.zeros((len(uv), 1))], 1).astype(np.float32), h, w)
        _, Nn = zbuf(np.stack([x, y, P[:, 2]], 1), T_, n_.astype(np.float32), h, w)
        m = Z > deep
        look = lambda t: cv2.remap(
            t,
            (I[..., 0] * t.shape[1] - 0.5).astype(np.float32),
            (I[..., 1] * t.shape[0] - 0.5 if FLIP else (1 - I[..., 1]) * t.shape[0] - 0.5).astype(np.float32),
            cv2.INTER_LINEAR,
            borderMode=cv2.BORDER_REPLICATE,
        )
        n = unit(Nn)
        up = np.array([0, 1.0, 0])
        bump = look(cv2.GaussianBlur(slope, (0, 0), 0.7))[..., ::-1] / 127.5 - 1
        light = unit(np.array([-0.45, 0.55, 0.75]))
        lit = 0.42 + 0.72 * np.clip(n @ light, 0, 1) + 0.12 * np.clip(n @ up, 0, 1) + 0.18 * (bump[..., 1] - bump[..., 0])
        out = np.where(m[..., None], look(colour) * lit[..., None], out)
        deep = np.where(m, Z, deep)
    return out.clip(0, 255).astype(np.uint8)


FLIP = False
if __name__ == "__main__":
    parts = list(meshes(sys.argv[2] if len(sys.argv) > 2 else 0))
    turns = (0, -45, -90, 180, 90)
    cv2.imwrite(sys.argv[1] + "-body.png", np.hstack([shot(parts, a, 0.72 * 1640 / H, H / 2, 1300, 800) for a in turns]))
    at = Yr(C["head"]["chin"] - 20)
    cv2.imwrite(sys.argv[1] + "-head.png", np.hstack([shot(parts, a, 2.6, at, 1000, 800) for a in turns]))
