# How the head's plates sit in space: where a point falls on each, and how far each may be trusted there.
import numpy as np
from scipy.ndimage import map_coordinates
from scipy.interpolate import PchipInterpolator

S = (__import__("os").environ["THALBERN_WORK"] + "/")
SF, SL, YAW, UF, VF = 5.2, 4.65, np.radians(3.0), 511.0, 687.0
c, s = np.cos(YAW), np.sin(YAW)
ST, UT, VT = 5.75, 512.0, 684.0      # the hair from straight above, his brow to the foot of the picture
LV = PchipInterpolator([0, 102, 622, 848, 950, 1186, 1536], [-16, 99, 687, 945, 1065, 1304, 1694])
RV = PchipInterpolator([0, 96, 622, 842, 947, 1164, 1536], [-10, 99, 687, 945, 1065, 1304, 1712])
SIDE = {"left": (600.0, -1, LV, 1), "right": (415.0, 1, RV, -1)}
unit = lambda v: v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-9)


def sample(img, i, j, order=1):
    return np.stack([map_coordinates(img[..., k], [i, j], order=order, mode="nearest") for k in range(img.shape[-1])], -1)


def front_uv(v):
    """Row, column and depth of a point on the front plate."""
    return VF - v[:, 1] * SF, UF + (v[:, 0] * c + v[:, 2] * s) * SF, v[:, 2] * c - v[:, 0] * s


def side_uv(v, k):
    u0, sg, V, o = SIDE[k]
    r = np.arange(1536)
    return np.interp(VF - v[:, 1] * SF, V(r), r), u0 + sg * v[:, 2] * SL, v[:, 0] * o


def trust(v, n, slack=4.0, power=4):
    """How squarely each plate sees a point, nought where something stands before it."""
    F = np.load(S + "front.npz")
    i, j, d = front_uv(v)
    z = map_coordinates(np.nan_to_num(F["Zf"], nan=-999), [(i - 1.5) / 4, (j - 1.5) / 4], order=1)
    out = {"front": np.where(np.abs(z - d) < slack, 1.5 * np.clip((n[:, 2] * c - n[:, 0] * s - .2) / .8, 0, 1) ** 1.5, 0)}
    for k, (u0, sg, V, o) in SIDE.items():
        q = np.load(S + k + ".npz")
        i, j, d = side_uv(v, k)
        z = map_coordinates(np.nan_to_num(q["P"][..., 0] * o, nan=-999), [(i - 1.5) / 4, (j - 1.5) / 4], order=1)
        # On the face the front plate alone is heard, so a scar is not drawn twice.
        f = np.clip((n[:, 2] * c - n[:, 0] * s - .38) / .2, 0, 1) * (out["front"] > 0)
        out[k] = np.where(np.abs(z - d) < slack, np.clip(n[:, 0] * o, 0, 1) ** power, 0) * (1 - f * f * (3 - 2 * f))
    return out


def views(v, n):
    """The normal each plate gives a point, with its trust."""
    t = trust(v, n)
    i, j, _ = front_uv(v)
    N = unit(sample(np.load(S + "shaved-front-n.npy").astype(np.float32), i, j))
    out = [(np.stack([N[:, 0] * c - N[:, 2] * s, N[:, 1], N[:, 0] * s + N[:, 2] * c], -1), t["front"])]
    for k, (u0, sg, V, o) in SIDE.items():
        i, j, _ = side_uv(v, k)
        N = unit(sample(np.load(S + f"profile-{k}-shaved-n.npy").astype(np.float32), i, j))
        out.append((np.stack([N[:, 2] * o, N[:, 1], N[:, 0] * sg], -1), t[k]))
    return out
