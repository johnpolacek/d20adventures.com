"""The ranger's patterns. Sizes in mm. Rectangles pick material swatches in the atlas."""

from mesh import V, bead, curve, grid, mix, ramp, surface, tube, uv
from rig import leg, sides, trunk
import numpy as np
from numpy import sin, cos, pi, exp, abs, where, maximum as mx, minimum as mn


def trim(u, v, row=0, x0=8, x1=1766):
    lo, hi = [(6, 132), (147, 258), (268, 382), (395, 498), (508, 619), (635, 740), (758, 879)][row]
    return V(1090 + x0 + u * (x1 - x0), 2570 + lo + v * (hi - lo))


def panel(x, y):
    return V(2880 + x * 1208 / 1254, y * 1208 / 1254)


brass = (375, 462, 383, 479)
hide = (1106, 3332, 1816, 3440)
edge = (1160, 2838, 1610, 2846)


def ring(name, mat, path, r, tex, w, n=7):
    tube(name, mat, path, r, tex, w, n, (0, 1, 0))


def leggings(side, s):
    # Gathered buckskin. Vary the long tension folds and stack wrinkles at the knee.
    curves = [
        [0, 995, 83, 110, 111, 0],
        [0.17, 878, 89, 106, 116, -5],
        [0.36, 746, 101, 94, 100, 1],
        [0.59, 614, 113, 75, 84, 2],
        [0.68, 557, 115, 77, 77, 9],
        [0.77, 508, 115, 72, 75, 14],
        [0.83, 476, 116, 68, 67, 12],
        [0.9, 431, 117, 71, 70, 8],
        [1, 374, 119, 56, 61, 3],
    ]
    u, t = grid(32, 51)
    a = (u - 0.5) * pi * 2
    y, x, w, h, z = curve(t, curves)
    q = 39 * t + 2 * sin(a * 3 + 7 * t) + a * s
    folds = (2.1 * sin(2 * q) + 3.3 * sin(5 * a + 4 * t) + 5.4 * sin(q) + 1.8 * sin(12 * a - t * 13)) * (
        0.37 + 0.65 * ramp(0.38, 0.7, t)
    )
    folds -= 3 * exp(-(((abs(a) - 1.63) * 13) ** 2))
    p = V(s * x + sin(a) * (w + folds), y + 3 * sin(a * 3 + t * 14), z + cos(a) * (h + folds))

    def trews(a, t):
        y = np.interp(t, [0, 0.36, 0.68, 0.89, 1], [1040, 1190, 1310, 1425, 1469])
        xc = np.interp(t, [0, 0.4, 1], [486, 496, 524])
        wi = np.interp(t, [0, 0.4, 1], [53, 65, 48])
        return V(xc + wi * sin(a) * s, y)

    surface("21 • Buckskin", "Hide", p, trews(a, t), leg(side, y))
    for i in (8, 24):
        tube("21 • Buckskin", "Hide", p[:, i], 1.9, hide, leg(side, y[:, i, None]), 6)
    # Cuffed riding boots. Cut the toe last along the shaft for a continuous instep.
    rows = [
        [0, 444, 63, 65, 0],
        [0.12, 378, 69, 74, 0],
        [0.23, 320, 66, 73, -3],
        [0.39, 227, 54, 58, -10],
        [0.48, 160, 49, 56, -13],
        [0.57, 112, 48, 61, -6],
        [0.65, 89, 49, 77, 10],
        [0.73, 72, 51, 105, 33],
        [0.8, 64, 54, 125, 55],
        [0.87, 52, 57, 133, 61],
        [0.95, 33, 58, 136, 62],
        [1, 19, 57, 136, 62],
    ]
    u, t = grid(32, 40)
    a = (u - 0.5) * 2 * pi
    y, w, h, z = curve(t, rows)
    wr = (
        (2 * sin(41 * t + 3 * cos(a)) + 3 * sin(65 * t + 4 * sin(2 * a)) + 1.4 * cos(7 * a + 4 * t))
        * ramp(0, 0.4, t)
        * ramp(0.9, 0.6, t)
    )

    def last(a, w, h, z, y, ex):
        k = 1 + 0.13 * cos(a) - 0.12 * cos(a * 2)
        X = (w + ex) * sin(a) * k
        Z = z + (h + ex) * cos(a)
        return V(125 * s + X + Z * s * 0.073, y, Z)

    p = last(a, w, h, z, y, wr)

    def bootW(p):
        y = p[..., 1]
        toe = ramp(77, 177, p[..., 2])
        a = ramp(74, 150, y)
        return {side + "Foot": mx(0, 1 - a - toe), side + "Leg": a, side + "ToeBase": toe}

    ty = np.interp(t, [0, 0.16, 0.39, 0.57, 0.75, 0.88, 1], [1532, 1582, 1694, 1792, 1851, 1883, 1901])
    tx = np.interp(t, [0, 0.48, 0.62, 1], [548, 551, 570, 591]) + s * sin(a) * np.interp(
        t, [0, 0.5, 0.72, 1], [35, 29, 27, 42]
    )
    surface("22 • Turned boots", "Hide", p, V(tx, ty), bootW(p))
    for i in (7, 25):
        tube("22 • Turned boots", "Hide", p[:, i], 1.75, hide, bootW(p[:, i : i + 1]), 6)
    for yy, extra, ma, tex in [
        ([31, 29, 23, 20], [0, 5, 6, 2], "Hide", hide),
        ([22, 19, 7, 4, 3], [2, 6, 6, 3, -51], "Hide", (181, 1912, 233, 1921)),
    ]:
        u, v = grid(36, len(yy) - 1)
        a = (u - 0.5) * 2 * pi
        P = last(a, 58, 136, 62, np.array(yy)[:, None] + ramp(0, 0.95, cos(a)) * 3, np.array(extra)[:, None])
        surface("22 • Turned boots", ma, P, uv(u, v, tex), bootW(P))
    # Separate heel and fore sole.
    for z, h in [(-22, 52), (138, 57)]:
        u, v = grid(28, 3)
        a = 2 * pi * u
        f = np.array([0.89, 1, 0.96, 0.001])[:, None]
        P = last(a, 53 * f, h * f, z, np.array([12, 7, 0, 0])[:, None], 0)
        surface("22 • Turned boots", "Hide", P, uv(u, v, (171, 1911, 239, 1919)), bootW(P))
    u, t = grid(36, 8)
    a = 2 * pi * u - pi
    y = 435 - t * 88 + 6 * sin(2 * a + 0.8 * s)
    w = 82 + 10 * t + 2 * sin(7 * a)
    P = V(122 * s + sin(a) * w, y, -4 + cos(a) * (w + 6))
    surface("23 • Cuffs", "Hide", P, V(543 + sin(a) * s * 54, 1455 + 82 * t), side + "Leg")
    for j in (0, -1):
        ring("23 • Cuffs", "Hide", P[j], 3.7, hide, side + "Leg")
    for j in (0, -1):
        lip = P[j][None] * np.array([[[1, 1, 1]], [[0.78, 1, 0.78]]]) + np.array([0, 0.22])[:, None, None] * [
            121 * s,
            0,
            0,
        ]
        surface("23 • Cuffs", "Hide", lip, uv(u[:2], t[:2], hide), side + "Leg", j == -1)


def dress():
    for side, s in sides:
        leggings(side, s)

    cuirass()
    scarf()
    straps()
    tassets()


# Chest contour used in turn by the plates, the two baldrics and their furniture.
def chest(a, y, extra=0):
    w, h, z = curve(
        np.clip(y, 977, 1510),
        [
            [977, 174, 131, 2],
            [1070, 168, 123, 1],
            [1150, 169, 126, -2],
            [1240, 181, 133, -3],
            [1320, 193, 149, 1],
            [1370, 195, 148, 2],
            [1430, 189, 124, -1],
            [1465, 174, 101, -4],
            [1493, 112, 78, -5],
            [1510, 85, 63, -2],
        ],
    )
    front = mx(0, cos(a))
    keel = (6 * exp(-((sin(a) / 0.11) ** 2)) + 6 * exp(-(((y - 1340) / 52) ** 2)) * sin(a * 3) ** 2) * front**2
    return V((w + extra) * sin(a), y, z + (h + extra + keel) * cos(a))


def seam(P, r=2.4, mat="Steel", tex=edge):
    tube("13 • Bindings", mat, P, r, tex, trunk(P[:, 1, None]), 6)


def cuirass():
    u, t = grid(72, 44)
    a = (u - 0.5) * pi * 2
    y = 1494 - 516 * t
    b = sin(a)
    lower = 1285 - 91 * abs(b) ** 0.79
    centre = exp(-((b / 0.02) ** 2))
    ex = 5 * ramp(lower - 5, lower + 3, y) + 2.8 * exp(-(((y - lower) / 10) ** 2)) - 4 * centre
    P = chest(a, y, ex)
    tx = 596 + np.interp(y, [990, 1080, 1230, 1360, 1490], [462, 449, 454, 432, 373]) * b
    ty = mn(1182, mx(45, (1493 - y) * 2.94 + 35)) - mx(1097 - y, 0) * 2.1
    ty = mx(ty, 294 - abs(b) * 365)
    surface("10 • Hammered iron", "Iron", P, V(tx, ty), trunk(y))
    # Polished lips delineate the articulation.
    for s in [-1, 1]:
        ang = np.linspace(0.032, 1.31, 30) * s
        y = 1285 - 91 * abs(sin(ang)) ** 0.79 + 5
        seam(chest(ang, y, 6), 2.6)
        y = 1479 - 81 * (1 - abs(sin(ang)) ** 0.85) * mx(cos(ang), 0)
        seam(chest(ang, y, 6), 3.5)
        y = np.linspace(1395, 1084, 29)
        seam(chest(s * 0.03, y, where(y > 1284, 7, 1)), 2.3)
        y = np.linspace(1447, 1090, 24)
        seam(chest(s * (1.01 + 0.15 * cos((y - 1250) / 76)), y, where(y > 1200, 6, 2)), 3.4, "Hide", hide)
        for yy in range(1130, 1430, 52):
            j = chest(s * (0.96 + 0.15 * cos((yy - 1250) / 76)), yy, 9 if yy > 1210 else 5)
            bead("13 • Rivets", "Bronze", j, [4, 4, 4], brass, trunk(yy), 8)


def scarf():
    u, t = grid(48, 23)
    a = pi * 2 * (u - 0.5)
    # Neck, thick cords descending behind the angle of the jaw.
    y = 1680 - 227 * t
    w = 54 + 19 * t**3 + 2 * cos(5 * a + 2 * t)
    p = V(w * sin(a), y, (w + 7) * cos(a) - 3 + 13 * t)
    # Map the area under each ear from a flat cheek sample with room at
    # the seam. Put the seam and change in UV direction below the scarf.
    T = V(1624 + 764 + 66 * cos(3 * a), 1312 + 858 + 209 * t)
    surface("06 • Neck", "Hide", p, T, mix("Neck", "Head", ramp(1555, 1650, y)))
    u, t = grid(76, 38)
    a = pi * 2 * (u - 0.5)
    b = cos(a)
    # A twisted bias cut. Each end rolls under the previous fold.
    phase = t * 8 * pi + 3 * sin(a * 2 + 3 * t) + 1.2 * cos(a * 5 - 4 * t)
    wr = (6 * sin(phase) + 1.6 * cos(phase * 2) + 2 * sin(12 * a + 2 * t)) * sin(pi * t) ** 0.45
    w, h = curve(t, [[0, 62, 63], [0.08, 87, 96], [0.35, 114, 125], [0.66, 144, 151], [0.88, 158, 142], [1, 119, 115]])
    y = 1615 - 167 * t - 32 * b - 14 * sin(a + 2 * t) - 12 * cos(2 * a - 1) * t - 23 * t * mx(0, -b)
    p = V((w + wr) * sin(a), y, (h + wr) * b + 3)
    W = mix("Spine2", "Neck", ramp(1508, 1602, y) * 0.55)
    surface("07 • Woad cowl", "Linen", p, trim(u, 0.04 + 0.92 * abs((t * 4) % 2 - 1), 4), W)
    for i in [7, 31]:
        ring(
            "07 • Woad cowl", "Linen", p[i], 1.7, (1111, 3102, 1890, 3175), {j: w[i, :, None] for j, w in W.items()}, 5
        )


def straps():
    # Crossing oxhide harness. Each follows the changing plate depth, front to rear.
    for s in [-1, 1]:
        for front in [True, False]:
            u, t = grid(8, 40)
            y = 1483 - 331 * t - (u - 0.5) * 28 + 19 * ramp(0.87, 1, t)
            a = s * (0.83 - 2.17 * t - 0.23 * ramp(0.87, 1, t) + (u - 0.5) * 0.183)
            if not front:
                a = pi - a
            gap = 12 + 6 * (s > 0) + 2.3 * sin(u * pi) + 2 * ramp(1270, 1330, y)
            p = chest(a, y, gap)
            surface("12 • Harness", "Hide", p, trim(t, u, 0, 18, 1490), trunk(y), front == (s > 0))
            for i in (0, -1):
                seam(p[:, i], 2.1, "Hide", hide)
                lip = np.stack([p[:, i], chest(a[:, i], y[:, i], gap[:, i] - 11)], 1)
                surface("12 • Harness", "Hide", lip, uv(t[:, :2], u[:, :2], hide), trunk(lip[..., 1]))
        # Shield stud at the top of each cross piece.
        for f in (0.115, 0.159):
            x = chest(s * (0.83 - 2.17 * f), 1483 - 331 * f, 20)
            bead("13 • Rivets", "Bronze", x, 5, brass, "Spine2", 9)
    # Stag brooch. Domed centre, gilt rolled bezel and applied studs.
    u, t = grid(48, 11)
    a = 2 * pi * u
    r, z = curve(t, [[0, 0.08, 16], [0.6, 30, 12], [0.7, 33, 10], [0.8, 36, 15], [0.9, 39, 13], [1, 40, -3]])
    p = V(r * sin(a), 1355 + r * cos(a), 164 + z)
    surface("14 • The stag", "Bronze", p, panel(313 + sin(a) * r * 7.6, 930 - cos(a) * r * 7.6), trunk(p[..., 1]))
    for j in [7, 10]:
        seam(p[j], 1.65, "Bronze", brass)
    for a in np.arange(0, 2 * pi, 0.52359878):
        bead("14 • The stag", "Bronze", np.array([36 * sin(a), 1355 + 36 * cos(a), 179]), 1.55, brass, "Spine2", 6)
    # Belts sit at different pitches.
    for i in range(2):
        u, t = grid(60, 6)
        a = 2 * pi * (u - 0.5)
        y = 1123 - 65 * i - t * 51 + (12 - 39 * i) * sin(a) - 14 * cos(a)
        p = chest(a, y, 7 + 5 * i + 2 * sin(t * pi))
        surface("15 • Belts", "Hide", p, trim(u, t, 1), trunk(y))
        for j in (0, -1):
            seam(p[j], 2.8, "Hide", hide)
        # Worn D buckle with central tongue.
        a = np.linspace(0, 2 * pi, 29)
        co = lambda f: np.sign(f) * abs(f) ** 0.46
        b = co(sin(a)) * 0.22 + 0.07 - 0.2 * i
        y = 1083 - 64 * i + co(cos(a)) * 25 + (12 - 39 * i) * b
        seam(chest(b, y, 17 + 6 * i), 4.4, "Bronze", brass)
        b = np.linspace(0.07 - 0.2 * i, 0.30 - 0.2 * i, 6)
        seam(chest(b, 1083 - 64 * i + (12 - 39 * i) * b, 19 + 6 * i), 3.1, "Bronze", brass)
        for aa in [-0.89, -0.39, 0.41, 0.98, 2.45, -2.45]:
            uu, vv = grid(4, 5)
            b = aa + (uu - 0.5) * 0.119
            y = 1128 - 65 * i - vv * 62 + (12 - 39 * i) * sin(b) - 14 * cos(b)
            surface(
                "15 • Belts", "Hide", chest(b, y, 14 + 6 * i + 6 * sin(vv * pi)), trim(vv, uu, 6, 58, 218), trunk(y)
            )


def tassets():
    for side, s in sides:
        for i in range(5):
            u, t = grid(9, 12)
            a = s * (0.012 + 0.628 * i + (u - 0.5) * (0.671 + 0.015 * t) + 0.34 + 0.055 * t)
            y = 1028 - t * (202 + 20 * sin(5 * a + 1) + 14 * cos(2 * a)) + 10 * abs(u - 0.5)
            w = 167 + 70 * t + 5 * sin(4 * a + 1) + 3 * sin(pi * u)
            h = 120 + 62 * t + 12 * sin(3 * a + 2) + 5 * sin(pi * u)
            p = V(w * sin(a), y, h * cos(a))
            # Front and back plates follow the corresponding thigh below the belt.
            weights = mix("Hips", side + "UpLeg", ramp(0, 0.94, t) * 0.88)
            surface("16 • Skirt", "Hide", p, panel(950 + 344 * (u - 0.5), 664 + 543 * t), weights, s > 0)
            for j in (0, -1):
                tube("16 • Skirt", "Steel", p[:, j], 2, edge, {n: w[:, j, None] for n, w in weights.items()}, 5)
            ring("16 • Skirt", "Steel", p[-1], 2.3, edge, {n: w[-1, :, None] for n, w in weights.items()}, 5)
    u, t = grid(52, 16)
    a = 2 * pi * u
    y = 1010 - t * (179 + 9 * sin(a * 4))
    w = 167 + 53 * t + 4 * sin(14 * a)
    p = V(w * sin(a), y, (w - 51) * cos(a))
    b = ramp(0, 1, t) * 0.75
    side = ramp(-0.3, 0.3, sin(a))
    surface(
        "17 • Lining", "Linen", p, trim(u, t, 6), {"Hips": 1 - b, "LeftUpLeg": b * side, "RightUpLeg": b * (1 - side)}
    )
