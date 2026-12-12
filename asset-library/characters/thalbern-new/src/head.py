"""The sculpt in card space. Keys in the first column are rows of face.png.
Outer cranial curve, sagittal sections and the pinna use side.png as a depth ruler."""

from mesh import V, bead, curve, grid, mix, norm, ramp, surface, tube
import numpy as np
from numpy import sin, cos, pi, exp, abs, where, maximum as mx, minimum as mn
from scipy.interpolate import CubicSpline, PchipInterpolator

# row, half-width, then depth at the midline, philtrum, ala, tear duct,
# orbital floor, pupil, canthus, cheek, temporal ridge, sideburn, ear and nape.
levels = [
    [-60, 4, 480, 480, 480, 480, 480, 480, 480, 480, 480, 480, 480, 480, 481],
    [-35, 176, 320, 321, 324, 328, 335, 346, 363, 382, 405, 437, 473, 560, 765],
    [25, 316, 238, 239, 242, 247, 254, 269, 289, 317, 354, 399, 462, 600, 990],
    [106, 406, 178, 178, 178, 179, 181, 190, 204, 231, 278, 345, 437, 643, 1100],
    [185, 462, 155, 155, 156, 157, 158, 162, 174, 198, 243, 328, 448, 688, 1167],
    [266, 478, 165, 166, 168, 169, 172, 177, 186, 202, 240, 314, 439, 711, 1200],
    [332, 473, 202, 202, 203, 204, 207, 213, 223, 235, 256, 311, 427, 718, 1206],
    [380, 461, 203, 203, 204, 206, 209, 216, 226, 241, 277, 333, 443, 726, 1208],
    [460, 457, 193, 193, 195, 197, 200, 206, 221, 245, 293, 359, 456, 734, 1211],
    [540, 449, 170, 171, 174, 177, 182, 193, 212, 248, 310, 378, 469, 735, 1211],
    [600, 431, 151, 153, 153, 156, 162, 173, 196, 236, 314, 397, 493, 726, 1209],
    [646, 419, 141, 144, 149, 151, 156, 166, 183, 227, 320, 402, 509, 726, 1196],
    [677, 410, 144, 149, 165, 179, 184, 189, 204, 247, 321, 402, 510, 724, 1182],
    [698, 409, 155, 165, 192, 220, 237, 230, 241, 281, 331, 406, 520, 719, 1174],
    [719, 404, 165, 176, 212, 243, 260, 250, 265, 300, 338, 402, 503, 719, 1160],
    [742, 401, 161, 173, 212, 244, 257, 247, 260, 289, 321, 391, 495, 714, 1154],
    [765, 397, 150, 166, 214, 240, 246, 238, 248, 265, 293, 378, 491, 713, 1141],
    [803, 395, 130, 151, 203, 228, 237, 237, 234, 239, 276, 370, 479, 708, 1124],
    [850, 392, 108, 128, 189, 211, 224, 222, 229, 244, 287, 374, 497, 698, 1108],
    [900, 387, 86, 101, 158, 172, 201, 217, 234, 260, 312, 383, 494, 686, 1082],
    [936, 383, 67, 76, 119, 126, 165, 206, 230, 265, 317, 390, 497, 674, 1056],
    [961, 382, 61, 68, 105, 112, 150, 189, 224, 267, 316, 389, 493, 653, 1024],
    [979, 381, 67, 76, 120, 123, 154, 180, 219, 261, 314, 381, 478, 639, 1000],
    [994, 380, 79, 91, 158, 152, 165, 177, 209, 254, 309, 373, 470, 630, 966],
    [1010, 379, 102, 111, 142, 150, 161, 170, 201, 249, 306, 369, 458, 617, 919],
    [1035, 375, 117, 117, 124, 134, 140, 161, 195, 245, 305, 362, 445, 607, 876],
    [1078, 370, 108, 106, 108, 118, 129, 146, 185, 234, 292, 349, 432, 582, 820],
    [1105, 366, 112, 110, 112, 119, 131, 146, 175, 221, 278, 341, 415, 564, 771],
    [1132, 361, 127, 124, 127, 132, 143, 157, 178, 215, 264, 329, 402, 542, 714],
    [1148, 358, 146, 146, 144, 146, 153, 164, 181, 211, 260, 320, 387, 525, 686],
    [1175, 352, 131, 132, 133, 139, 151, 167, 181, 208, 251, 311, 377, 499, 647],
    [1193, 344, 136, 137, 142, 150, 161, 172, 185, 209, 246, 308, 368, 473, 615],
    [1218, 333, 151, 152, 155, 158, 161, 172, 187, 207, 242, 294, 353, 447, 588],
    [1260, 308, 135, 135, 136, 140, 150, 164, 181, 204, 232, 279, 333, 410, 543],
    [1310, 264, 115, 116, 119, 124, 133, 152, 173, 194, 223, 259, 304, 366, 489],
    [1360, 208, 111, 112, 115, 118, 126, 140, 159, 180, 203, 232, 266, 320, 447],
    [1399, 147, 132, 133, 135, 138, 143, 153, 169, 189, 210, 233, 256, 298, 382],
    [1427, 78, 180, 180, 181, 182, 185, 192, 201, 213, 225, 239, 253, 273, 333],
    [1435, 4, 250, 250, 250, 250, 250, 250, 250, 250, 250, 250, 250, 251, 252],
]
profile = PchipInterpolator(np.array(levels)[:, 0], np.array(levels)[:, 1:])
cols = np.array([0, 32, 60, 90, 114, 169, 213, 265, 314, 354, 381, 400]) / 400
angles = np.r_[np.arcsin(cols), pi]
# For each y, spline the distances as a function of polar angle. Tangents
# vanish at the sagittal plane, like a periodic cubic reflected at either end.
bases = CubicSpline(angles, np.eye(len(angles)), bc_type="clamped")


def sculpt(a, y):
    row = profile(y)
    w = row[..., 0]
    x = w * sin(a)
    d = np.sum(bases(abs(a)) * row[..., 1:], axis=-1)
    # Brow crease, tear trough and convex lids around a recessed globe.
    X = abs(x)
    G = lambda c, r, h, k: exp(-(((X - c) / r) ** 2) - ((y - h) / k) ** 2)
    d += 4 * G(21, 6, 645, 51) - 4 * G(0, 14, 640, 46) + 4 * G(159, 68, 785, 8)
    d += 8 * G(64, 22, 987, 9) + 7 * G(121, 8, 967, 35) - 5 * G(0, 39, 944, 34)
    d += 5 * G(150 + (y - 1000) * 0.46, 10, 1016, 85) + 4 * G(129, 17, 1151, 11)
    d += 6 * G(102, 22, 734, 11) - 5 * G(260, 96, 847, 64)
    # Round the occiput down into the nape.
    d += ramp(1.58, 2.81, abs(a)) * ramp(809, 1115, y) * ramp(1240, 1010, y) * mx(0, 1085 - d)
    # A few mm of wave, more pronounced across the forelock and temples.
    # As both sides meet, flatten the relief beneath the hair to avoid
    # crossing the tiny sagittal sections at the pole.
    pole = ramp(88, -32, y)
    d = (1 - pole) * d + pole * (row[..., 1] + (row[..., -1] - row[..., 1]) * (1 - cos(a)) * 0.5)
    mask = hair(x, y, d) * (1 - pole)
    wave = sin(x * 0.042 - y * 0.021 + 2.6 * sin(y * 0.016 + x * 0.005) + d * 0.008) + 0.45 * sin(
        x * 0.082 + y * 0.032 + d * 0.01
    )
    x *= 1 + mask * 0.009 * wave
    d += mask * 5 * wave * cos(a)
    return x, d


def hair(x, y, d):
    return mx(
        ramp(370, 285, y + mx(abs(x) - 240, 0) * 0.53),
        ramp(330, 470, d) * ramp(715, 480, y) + ramp(865, 950, d) * ramp(1150, 930, y),
    )


def point(x, y, d):
    # Soften the transition into the nape, with a slightly irregular skyline.
    crown = ramp(368, -10, y)
    x = x * (1 - crown * 0.076)
    lift = crown * (2.6 * sin(x * 0.019 + d * 0.005) + 1.9 * sin(0.035 * x - 0.011 * d))
    return V(0.183 * x, 1810 - (y + 60) * 0.167 + lift - 7 * crown, (710 - d) * 0.202 + 18)


def front(x, y):
    w = profile(y)[..., 0]
    return point(x, y, sculpt(np.arcsin(np.clip(x / w, -1, 1)), y)[1])


def eye(x, s):
    # Iris and sclera on a rotated asphere with lid contact at the boundary.
    dx = (x - 174) / 77
    cy = 721 + dx * (-3 if s > 0 else -2)
    k = mx(0, 1 - dx**2)
    top = cy - 22 * k**0.68 + 5 * mx(-dx, 0)
    bottom = cy + 19 * k**0.76 + 8 * mx(-dx, 0)
    return top, bottom


def mix_scalar(a, b, w):
    return a + (b - a) * w


def atlas():
    # Bake correspondences into an unwrapped scalp sheet. Sharp does the sampling.
    with open("work/wrap.f32", "wb") as f:
        for j in range(0, 1536, 24):
            a, y = np.meshgrid((np.arange(3584) - 1792) * pi / 1780, np.arange(j, j + 24) - 78.0)
            y = np.clip(y, -60, 1435)
            a = np.clip(a, -pi, pi)
            x, d = sculpt(a, y)
            sy = np.interp(y, [-60, 340, 720, 980, 1148, 1420], [6, 280, 582, 789, 925, 1153])
            # Fade at the temples. Never sample the ear twice.
            side = ramp(0.91, 1.54, abs(a)) * ramp(1428, 1200, y)
            sx = mn(d, 1182 - 0.00093 * (sy - 415) ** 2)
            # Curl the upper projection around the crown without clamping
            # whole rows of UVs to a single sample at the temple.
            sx = mix_scalar(sx, 240 + 0.69 * d, ramp(332, 90, sy))
            sx = mix_scalar(
                sx,
                536 + 0.48 * (d - 290) + 19 * sin(y * 0.06),
                ramp(619, 479, y) * ramp(0.94, 1.28, abs(a)) * ramp(2.33, 1.89, abs(a)),
            )
            side = mx(side, ramp(0.84, 1.22, abs(a)) * ramp(606, 448, y))
            sx = where(sy < 250, mx(sx, 410 - sy), sx)
            sx = where(sy > 530, mx(320, sx), sx)
            ear = ramp(568, 622, sx) * ramp(911, 829, sx) * ramp(472, 511, sy) * ramp(839, 808, sy)
            sx += ear * (np.where(sx < 715, 535 + (sx - 578) * 0.37, 917 + (sx - 800) * 0.37) - sx)
            sy += ear * 19 * sin(sx * 0.029)
            # Frame the nape with short dark strands.
            back = ramp(1.55, 2.02, abs(a))
            # Cross-fade into a second hair projection above and
            # behind the ear instead of stretching pixels over the pinna.
            cap = ramp(1.54, 1.96, abs(a)) * ramp(1020, 772, y)
            back = mx(cap, back)
            rx = 543 - np.clip(x * 0.96, -382, 382)
            ry = np.clip(y * 0.964 + 6, 46, 1201)
            rx = 543 + np.clip(rx - 543, -232 - ry * 0.62, 232 + ry * 0.62)
            rx = mix_scalar(rx, 543 - 0.62 * x + 18 * sin(0.026 * y + 5 * a), cap)
            fx = mn(
                543 + abs(x) + 7 * ramp(360, 0, abs(x)),
                np.interp(
                    y,
                    [0, 90, 250, 490, 700, 990, 1140, 1260, 1380, 1435],
                    [742, 876, 952, 967, 942, 908, 888, 824, 696, 610],
                ),
            )
            fx = where(x < 0, 1086 - fx + 14 * ramp(360, 0, abs(x)), fx)
            fy = mx(38 + sin(x * 0.016) * 10, y)
            # Open the gaze slightly. Keep the wet line in register.
            fy = fy - 4.1 * np.tanh((fy - 721) / 22) * exp(-(((fy - 720) / 51) ** 2) - ((abs(x) - 174) / 105) ** 4)
            # Use interior curls for the portion hidden at the crown in all cameras.
            crown = ramp(243, 12, y)
            rx = rx * (1 - crown) + crown * (535 + 270 * sin(a) + 85 * sin(a * 3 + y * 0.019))
            ry = ry * (1 - crown) + crown * (241 + 122 * cos(a) + 84 * sin(a * 3 - y * 0.014))
            back = mx(back, crown)
            side = mx(side, crown)
            V(fx, fy, sx, sy, side, rx, ry, back).astype("f").tofile(f)


def expression(a, x, y):
    # Brow and glabella share less motion than the outer brow. Localize
    # the slight pull at his left mouth corner to the lip and cheek.
    b = exp(-(((abs(x) - 146) / 132) ** 2) - ((y - 621) / 63) ** 2) * ramp(690, 650, y) * ramp(1.44, 0.86, abs(a))
    m = exp(-(((x - 118) / 74) ** 2) - ((y - 1154) / 67) ** 2) * ramp(1.2, 0.75, abs(a))
    return {"Head": 1 - b - m, "LeftBrow": b * (x >= 0), "RightBrow": b * (x < 0), "MouthCorner": m}


def blink(s, X, top, bot, u, v):
    # Model the upper lid twice. The travel and depth controls encode
    # the distance between the two positions. The moving edge bows out
    # midway through closure so it can pass in front of the cornea.
    width = sin(u * pi) ** 0.56
    start = top - 3.9 * width
    end = bot + 3.9 * width
    y = start - 24 * (1 - v)
    y1 = y + (end + 1 - start) * v
    initial = front(s * X, y)
    initial[..., 2] += -0.48 + 0.72 * v**5
    shut = front(s * X, y1)
    k = np.clip((y1 - start) / (end - start), 0, 1)
    shut[..., 2] += (
        2.22 * sin(k * pi) ** 0.72 * sin(u * pi) ** 0.5 + 0.62 * ramp(0, 0.33, v) - 0.48 * (1 - ramp(0, 0.33, v))
    )
    delta = (shut - initial) / 20
    down = mx(-delta[..., 1], 0)
    z = delta[..., 2]
    W = {"LidTravel": down, "LidOuter": mx(z, 0), "LidInner": mx(-z, 0), "Head": 1 - down - abs(z)}
    # Wrap the crease below the eye in reverse over the moving lid.
    # Address face.png in the same kit texture as the pinna.
    uv = V(550 + s * X - 1624, bot + 57 - 43 * v + 1938 - 1312)
    surface("08 • Upper lid", "Profile", initial, uv, W, s > 0)
    return {name: weights[-1, :, None] for name, weights in W.items()}


def head():
    import sys

    if "--cloth" not in sys.argv:
        atlas()
    # Concentrate rings at the nose, eyelids and jawline.
    a, y = np.meshgrid(
        np.r_[
            np.linspace(-pi, -1.32, 23, endpoint=False), np.linspace(-1.32, 1.32, 107), np.linspace(1.32, pi, 24)[1:]
        ],
        np.unique(
            np.r_[
                np.array(levels)[:, 0],
                np.arange(-27, 600, 23),
                np.arange(606, 810, 7),
                np.arange(816, 1020, 8),
                np.arange(1022, 1220, 9),
                np.arange(1222, 1428, 16),
            ]
        ),
    )
    x, d = sculpt(a, y)
    surface("01 • Visage", "Skin", point(x, y, d), V(1792 + a * 1780 / pi, y + 78), expression(a, x, y))
    for s in [-1, 1]:
        u, v = grid(32, 12)
        X = 174 + (u - 0.5) * 152
        top, bot = eye(X, s)
        Y0 = top + (bot - top) * v
        Y = Y0 + (v - 0.5) * 7.8 * sin(u * pi) ** 0.56
        P = front(s * X, Y)
        P[..., 2] += 0.18 + 2.15 * (sin(v * pi) ** 0.72) * sin(u * pi) ** 0.5
        surface("02 • Wetline", "Eye", P, V(550 + s * X, Y0), "Head", s > 0)
        edge_weights = blink(s, X, top, bot, u, v)
        # Small curved specular crest over the cornea.
        P[..., 2] += 0.06
        bead("02 • Glints", "Eye", P[4, 16 + s] + [0.02, 0, 0.11], [0.37, 0.28, 0.15], (375, 708, 380, 712), "Head", 7)
        for edge, h in [(0, -1), (1, 1)]:
            line = P[edge * 12].copy()
            line[:, 2] += 0.12
            tube(
                "02 • Lids",
                "Fibre",
                line,
                0.12 + (0.42 if edge == 0 else 0.29) * sin(np.linspace(0, pi, 33)),
                V(550 + s * X[0, :, None], Y0[edge * 12, :, None] + h * 2),
                edge_weights if not edge else "Head",
                6,
                (0, 1, 0),
            )
        # Individually tapered upper lashes and a narrow catch light.
        for j in range(4, 31):
            root = P[0, j]
            t = np.array([0, 0.33, 0.73, 1])[:, None]
            centre = root + t * [s * (j * 0.075), -0.94, 2.8] + t * t * [0, 1.8, -0.6]
            width = (1 - 0.94 * t) * [0.13, 0, 0]
            surface(
                "04 • Lashes",
                "Fibre",
                np.stack([centre - width, centre + width], 1),
                [528, 1068],
                {n: w[j, 0] for n, w in edge_weights.items()},
            )
        ear(s)
    groom()


def ear(s):
    u, v = grid(40, 16)
    a = (u - 0.5) * 2 * pi
    # Pinch lobe and turn the helix back into the concha.
    r, l = curve(
        v,
        [
            [0, 0.006, 5],
            [0.27, 0.35, 5],
            [0.52, 0.55, 8],
            [0.62, 0.63, 3],
            [0.73, 0.75, 6],
            [0.84, 0.9, 13],
            [0.935, 0.985, 10],
            [1, 1.01, 5],
        ],
    )
    D = 726 + 94 * sin(a) * r - 46 * cos(a) * r
    Y = 662 + 143 * r * cos(a)
    X = 367 + (0.55 * (D - 642) + l * 3.7) - mx(Y - 740, 0) * 0.28
    X -= 7 * exp(-(((D - 690) / 40) ** 2) - ((Y - 650) / 60) ** 2)
    P = point(X * s, (Y - 582) * 1.18 + 720, D)
    surface("03 • Pinna", "Profile", P, V(D, Y), "Head", s < 0)
    # Return the helix into the scalp instead of a flat closure.
    q = P[-1]
    centre = point(340 * s, 822, 713)
    tt = np.linspace(0, 1, 7)[:, None, None]
    rear = q + (centre - q) * tt**1.3 + np.array([-s * 5, 0, -6]) * sin(tt * pi)
    surface(
        "03 • Pinna",
        "Profile",
        rear,
        V(767 + 52 * sin(a[-1]) + tt[..., 0] * 43, 739 + 28 * cos(a[-1]) + tt[..., 0] * 69),
        "Head",
        s < 0,
    )


def groom():
    rng = np.random.default_rng(71)
    # Individual tapered whiskers over the full resolution beard undercoat.
    for s in [-1, 1]:
        n = 1320
        a = rng.uniform(0.002, 1.58, n)
        y = rng.uniform(926, 1410, n)
        x, d = sculpt(s * a, y)
        q = abs(x)
        lower = np.interp(q, [0, 50, 109, 147, 194, 250, 310, 400], [1198, 1218, 1260, 1190, 1100, 1152, 1055, 761])
        valid = (y > lower) | ((y > 1018 + q * 0.30) & (y < 1100 + q * 0.14) & (q < 166))
        a = a[valid]
        Y = y[valid]
        x = x[valid]
        d = d[valid]
        n = len(x)
        t = np.linspace(0, 1, 4)[None, :, None]
        p = point(x, Y, d)
        normal = V(s * sin(a), -0.12, cos(a))
        tip = V(
            s * (rng.normal(0.2, 0.29, n) - 0.44 * (Y > 1190)), -rng.uniform(0.73, 1.2, n), rng.normal(-0.15, 0.19, n)
        )
        strand = (
            p[:, None]
            + normal[:, None] * (sin(t * pi * 0.84) * 1.64 - 0.41)
            + tip[:, None] * t * rng.uniform(3, 8, (n, 1, 1))
        )
        width = V(cos(a), 0, -s * sin(a))[:, None] * rng.uniform(0.046, 0.14, (n, 1, 1)) * (1 - 0.93 * t)
        # Texture a whisker from a single tuft, sometimes a single silver strand.
        px = np.where(rng.random(n) < (0.03 + 0.18 * (Y > 1280)), rng.uniform(506, 620, n), rng.uniform(462, 636, n))
        py = np.where(px < 495, 1056, np.where(Y > 1280, 1332, 1073))
        surface(
            "04 • Salt and pepper",
            "Fibre",
            np.stack((strand - width, strand + width), 2),
            V(px, py)[:, None, None],
            "Head",
        )
    locks(rng)
    undercoat(rng)


def locks(rng):
    """Follow the scalp along irregular guides, smoothing before extrusion.
    Give each bundle a varying width and tuck both ends beneath the hairline."""
    from scipy.ndimage import gaussian_filter1d

    for j in range(133):
        u, t = grid(5, 14)
        v = t[:, 0]
        side = j >= 50
        s = 1 if j % 2 else -1
        if j >= 113:
            # Long wavy groups hugging the scalp behind the temples.
            layer = (j - 113) // 2
            a0 = rng.uniform(1.01, 1.46)
            a = s * (a0 + v * rng.uniform(1.01, 1.76))
            y = 183 + layer * 32 + 189 * v + 49 * sin(8 * v + layer * 0.53) + 18 * sin(v * 14 + layer)
        elif j >= 85:
            # Crown, flowing over the sides and breaking the rim of the back.
            a0 = rng.uniform(0.87, 2.85)
            y0 = rng.uniform(-46, 65)
            a = s * (a0 + 0.48 * v + 0.08 * sin(10 * v + a0 * 2))
            y = y0 + v * rng.uniform(230, 581)
        elif not side:
            a0 = rng.uniform(-1.14, 1.14)
            wave = rng.uniform(0.13, 0.35)
            origin = 333 - 29 * sin(3 * a0) ** 2 + 73 * a0**6 - rng.uniform(0, 68)
            a = a0 + wave * sin(4.6 * v) - 0.26 * v + 0.045 * sin(12 * v + a0 * 6)
            y = origin - (origin + 50) * sin(1.5 * v)
        else:
            a0 = rng.uniform(0.83, 1.59)
            origin = rng.uniform(80, 428)
            a = s * (a0 + v * rng.uniform(0.9, 1.71))
            y = origin + v * (520 - origin) + 56 * sin(7 * v + origin * 0.017)
        x, d = sculpt(a, y)
        p = point(x, y, d)
        axis = norm(V(sin(a), mx(0, 0.9 - y / 321), cos(a)))
        axis = norm(gaussian_filter1d(axis, 1.1, axis=0))
        p = gaussian_filter1d(p, 0.95, axis=0)
        profile = mx(0, sin(pi * v)) ** 0.64
        lift = rng.uniform(2, 5) if side else rng.uniform(6, 13)
        if j % 6 == 2:
            lift += 3.2
        root = ramp(0.26, 0, v)
        lift = lift if j < 113 else 7.8
        p += axis * ((lift + 1.65 * sin(v * 11 + j)) * profile - 4 - root * 5)[:, None]
        tangent = norm(np.gradient(p, axis=0))
        across = norm(np.cross(tangent, axis))
        up = norm(np.cross(across, tangent))
        radius = (0.11 + profile) * rng.uniform(2.6, 9.2)
        # This tight forelock turns back on itself before the crown.
        if j == 23:
            radius *= 0.43
        start = rng.uniform(7, 1187)
        tex = V(start + t * 525, rng.uniform(632, 676) + 55 * u)
        sh = (u - 0.5) * 2
        P = (
            p[:, None]
            + across[:, None] * (sh * radius[:, None])[..., None]
            - up[:, None] * (radius[:, None] * (0.6 * sh**2 + 0.16 * sin(u * pi * 3)))[:, :, None]
        )
        surface("05 • Waves", "Hair", P, tex, "Head")
        for i in range(3):
            drift = rng.uniform(-0.75, 0.75) * radius + 0.6 * sin(10 * v + j)
            fine = p + across * drift[:, None] + up * (profile * rng.uniform(0.3, 3.1))[:, None]
            width = across * (0.03 + 0.077 * profile[:, None])
            surface(
                "04 • Loose strands", "Hair", np.stack([fine - width, fine + width], axis=1), tex[:, i : i + 1], "Head"
            )


def undercoat(rng):
    # Fill the spaces between the forelocks and continue the grain over
    # the crown. Broad strips underneath, thin tapered curls at the outline.
    for i in range(86):
        u, t = grid(4, 13)
        k = (i % 43 - 21) / 21
        layer = i // 43
        a0 = k * (1.29 if not layer else pi)
        a = a0 + 0.18 * sin(5 * t + 0.64) + 0.11 * t * k + 0.07 * sin(9 * t + 4 * k)
        y0 = (
            (281 - 44 * sin(5 * k) ** 2 + 61 * k**6 + 16 * sin(19 * k))
            if not layer
            else (233 - 38 * cos(a0 * 2) + 19 * sin(a0 * 7))
        )
        y = y0 - (y0 + 46) * sin(t * 1.5)
        if layer:
            a += 0.11 * sin(y * 0.016)
        flourish = sin(pi * t) ** 0.63
        a += (u - 0.5) * (0.035 + (0.165 + 0.1 * layer) * flourish)
        x, d = sculpt(a, y)
        p = point(x, y, d)
        axis = norm(V(sin(a), mx(0, 1 - y / 242), cos(a)))
        width = rng.uniform(0.73, 1.21)
        p += axis * ((1.4 + width * 4 * sin(u * pi)) * flourish - 1.62)[..., None]
        tex = V(rng.uniform(6, 1255) + 430 * t, rng.uniform(632, 671) + 59 * u)
        surface("05 • Undercoat", "Hair", p, tex, "Head", False)
    # The nape tapers below the skull onto the narrower neck.
    u, t = grid(50, 11)
    a = (u - 0.5) * 2.88
    x = (68 - 19 * t) * sin(a)
    z = 11 - (93 - 24 * t) * cos(a) + 5 * t * sin(15 * a + 3 * t)
    y = 1688 - 98 * t + 9 * cos(6 * a) * t + 9 * sin(14 * a) * t + 11 * abs(sin(a))
    p = V(x, y, z)
    T = V(2880 + 542 - 328 * sin(a), 1240 + 670 + 494 * t)
    surface("06 • Nape", "Hide", p, T, mix("Head", "Neck", ramp(0, 1, t) * 0.52), False)
