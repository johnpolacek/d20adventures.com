from mesh import V, bead, curve, grid, mix, pos, ramp, surface, tube
from rig import finger_path, fingers, limb
from wardrobe import brass, edge, hide, panel, ring, trim
import numpy as np
from numpy import sin, cos, pi, exp, abs, maximum as mx


def shaft(side, s, t, a, w, h):
    x, y, z = curve(
        t,
        [
            [-0.35, 165, 1532, 0],
            [0, 201, 1441, 0],
            [0.75, 297, 1212, -16],
            [1, 323, 1140, -17],
            [1.35, 347, 1049, -6],
            [2, 383, 881, 29],
            [2.3, 389, 798, 38],
        ],
    )
    angle = (0.37 - 0.16 * ramp(0.69, 1.4, t)) * s
    X = w * sin(a)
    return V(x * s + X * cos(angle), y + X * sin(angle) + h * cos(a) * 0.16 * ramp(0.93, 1.33, t), z + h * cos(a))


def sleeves(side, s):
    u, t = grid(32, 46)
    t = t * 2.14 - 0.16
    a = 2 * pi * (u - 0.5)
    (w,) = curve(
        t,
        [
            [-0.2, 39],
            [0, 69],
            [0.32, 64],
            [0.67, 61],
            [0.94, 54],
            [1.07, 56],
            [1.19, 53],
            [1.45, 43],
            [1.92, 33],
            [1.98, 32],
        ],
    )
    # Padded diamonds yield to the bunched fabric at the elbow.
    fold = ramp(0.51, 0.98, t) * ramp(1.45, 1.17, t)
    quilt = (abs(sin(a * 4 + t * 19) * sin(a * 4 - t * 19)) ** 0.6 - 0.5) * 7
    w = w + quilt * (1 - fold) + (6 * sin(52 * t + 1.7 * cos(a * 2)) + 2 * sin(86 * t + sin(a * 5))) * fold
    p = shaft(side, s, t, a, w, w * 1.09)
    tex = V(
        812 + np.interp(t, [0, 0.75, 0.98, 1.4], [612, 636, 667, 698]) + 37 * sin(a),
        np.interp(t, [-0.16, 0.6, 1, 1.4, 2], [549, 602, 654, 700, 664]),
    )
    surface("30 • Gambeson", "Hide", p, panel(646 + 573 * u, 18 + 593 * (t + 0.16) / 2.14), limb(side, t))
    # A round gusset underneath the floating shoulder cap.
    bead(
        "30 • Gambeson",
        "Hide",
        pos(side + "Arm") - np.array([12 * s, 8, 0]),
        [80, 74, 76],
        (3510, 120, 3950, 519),
        side + "ArmHalf",
        18,
    )
    for y, r, width in [(0.576, 66, 0.08), (1.91, 38, 0.096), (1.25, 61, 0.13)]:
        u, v = grid(25, 4)
        a = (u - 0.5) * 2 * pi
        t = y + v * width
        p = shaft(side, s, t, a, r + sin(pi * v), r * 1.08 + sin(pi * v))
        surface("32 • Laces", "Hide", p, trim(u, v, 1, 22, 1200), limb(side, t))
        for j in (0, -1):
            ring("32 • Laces", "Hide", p[j], 2.7, hide, {k: w[j, :, None] for k, w in limb(side, t).items()}, 5)
    for j in range(5 if s > 0 else 3):
        # Asymmetric descending lames, long on the left arm.
        u, v = grid(27, 8)
        a = s * (-0.71 + 4.56 * u)
        end = (
            0.206
            + j * (0.127 if s > 0 else 0.196)
            + 0.045 * sin(pi * u) ** 2
            + 0.043 * exp(-(((u - 0.25) / 0.11) ** 2))
        )
        begin = -0.295 if not j else end - (0.238 if s > 0 else 0.295)
        t = begin + (end - begin) * v + 0.04 * cos(a * 3)
        if not j:
            w = 40 + 62 * sin(v * 1.61) + 2 * sin(4 * a) * v + 4 * v**9
            t -= 0.026 * sin(v * pi)
        else:
            w = 94 - 5 * j + 3 * sin(a * 3) + 4 * v + 5 * v**8
        p = shaft(side, s, t, a, w, w * 1.025)
        if not j:
            p[..., 1] += 6 * mx(0, 1 - 5 * v)
            # Rounded crown, not an open tube looking down from above.
            p = p + (np.array([-32 * s, -23, 0]) - V(27 * s * sin(a), 0, 27 * cos(a))) * mx(0, 1 - v * 4)[..., None]
        tex = panel(12 + 596 * abs(sin(pi * u)), 15 + 599 * v) if not j else trim(u, v, 3, 16 + j * 87, 1223 + j * 80)
        # Rigid upper cap follows a partial shoulder rotation. The lower
        # lames follow the bicep, sliding under the preceding rim.
        W = side + "ArmHalf" if not j else side + "Arm"
        surface("31 • Lames", "Steel", p, tex, W, s > 0)
        for edgepoints in [p[:, 0], p[:, -1], p[-1]]:
            tube("31 • Lames", "Steel", edgepoints, 3.45 if not j else 2.35, edge, W, 6)
        for i in [2, -3]:
            bead("33 • Studs", "Bronze", p[-2, i], 4.8, brass, W, 8)
    u, v = grid(30, 11)
    a = (u - 0.5) * 2 * pi
    t = 1.26 + 0.632 * v + 0.042 * sin(a * 2 + 0.8) * sin(2.6 * pi * v)
    w = 61 - 24 * v + 2 * sin(a * 3) - 4 * sin(v * pi)
    P = shaft(side, s, t, a, w, w * 1.05)
    surface("34 • Bracers", "Hide", P, trim(u, v, 6, 42, 709), limb(side, t))
    u, v = grid(17, 12)
    a = s * (-0.48 + 3.6 * u)
    t = 1.275 + 0.61 * v + 0.074 * cos(a) * (0.41 - v) + 0.066 * sin(3 * a) * (0.5 - v)
    w = 68 - 24 * v + 2 * sin(a * 4) - 5 * sin(v * pi)
    P = shaft(side, s, t, a, w, w * 1.08)
    surface("35 • Vambrace", "Steel", P, panel(26 + 557 * u, 16 + 586 * v), limb(side, t), s > 0)
    for xx, tt in [(P[:, 0], t[:, 0]), (P[:, -1], t[:, -1]), (P[0], t[0]), (P[-1], t[-1])]:
        tube("35 • Vambrace", "Steel", xx, 2.85, edge, limb(side, tt[:, None]), 6)
    for at in [1.41, 1.775]:
        u, v = grid(24, 3)
        t = at + 0.071 * v
        a = 2 * pi * (u - 0.5)
        w = 70 - 36 * (t - 1.26)
        P = shaft(side, s, t, a, w, w * 1.09)
        surface("32 • Laces", "Hide", P, trim(u, v, 1, 22, 953), limb(side, t))
        for j in [12, 14, 10]:
            bead("33 • Studs", "Bronze", P[2, j], 3.8, brass, limb(side, at), 7)
    hand(side, s)


def hand(side, s):
    # A bare palm in an open rest. The thenar pad is fuller on the thumb side.
    n = side + "Hand"
    u, v = grid(22, 14)
    a = 2 * pi * u
    y, w, h = curve(
        v,
        [
            [0, 23, 26, 30],
            [0.16, -5, 25, 29],
            [0.4, -32, 23, 38],
            [0.54, -46, 23, 42],
            [0.76, -73, 18, 43],
            [0.88, -91, 16, 42],
            [0.96, -96, 11, 39],
            [1, -98, 2, 28],
        ],
    )
    off = sin(a) * w + s * (3 * v - 7 * mx(0, cos(a)) * sin(v * pi))
    p = pos(n) + V(off, y + 6 * abs(cos(a)) * v, cos(a) * h + 4 * sin(pi * v))
    W = mix(side + "ForeArmRoll", n, ramp(10, -20, y))
    skin = V(721 + sin(a) * 19, 982 + 47 * v)
    surface("36 • Palm", "Hands", p, skin, W)
    bead("36 • Palm", "Hands", pos(n) + [-s * 10, -45, 22], [18, 32, 22], (699, 984, 730, 1024), n, 11)
    for i, f in enumerate(fingers):
        path = finger_path(side, s, i)
        prefix = n + f
        u, t = grid(11, 17)
        t = t * 3.35 - 0.35
        x, y, z = curve(t, list(zip([0, 1, 2, 3], *path.T)))
        a = 2 * pi * u
        (r,) = curve(
            t,
            [
                [-0.35, 11.2],
                [0, 11.9],
                [0.6, 9.8],
                [1, 10.5],
                [1.42, 9.3],
                [2, 9.4],
                [2.38, 8.8],
                [2.73, 8.4],
                [2.91, 6.6],
                [3, 0.81],
            ],
        )
        r *= [0.93, 0.97, 0.9, 0.81, 1.14][i]
        X = sin(a) * r
        Z = cos(a) * r * 0.98
        p = V(x + X, y + (-s * 0.29 * X + 0.39 * Z if i == 4 else 0), z + Z)
        h, j, k = [ramp(a - 0.29, a + 0.29, t) for a in [0, 1, 2]]
        W = {n: 1 - h, prefix + "1": h - j, prefix + "2": j - k, prefix + "3": k}
        T = V(710 + 4 * i + 8 * sin(a), 991 + 10 * t)
        surface("37 • Fingers", "Hands", p, T, W)
        tip = path[-1] + [s * 7, 12, 0]
        bead("38 • Nails", "Hands", tip, [1.6, 7, 5.6], (702, 994, 718, 1005), prefix + "3", 8)
