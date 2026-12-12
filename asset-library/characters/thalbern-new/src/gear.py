"""Fixed costume accessories. Both hands remain bare for the game's own props."""

from mesh import V, bead, curve, grid, mix, surface, tube
from rig import sides
from wardrobe import brass, chest, hide, panel, trim
import numpy as np
from numpy import sin, cos, pi, abs


def section(name, mat, a, b, rows, tex, bone, n=18):
    a = np.array(a, float)
    b = np.array(b, float)
    P = a + (b - a) * np.array(rows)[:, 0, None]
    tube(name, mat, P, np.array(rows)[:, 1], tex, bone, n, depth=np.array(rows)[:, 2])


def accessories():
    back = "PackStrap"
    # A stitched quiver with a rolled lip, embossed cuff and a little fan of fletching.
    A = np.array([-182, 1571, -197])
    B = np.array([39, 1115, -194])
    u, t = grid(32, 22)
    path = A + (B - A) * np.linspace(0, 1, 23)[:, None]
    tex = panel(950 + 268 * sin(2 * pi * u + 0.8), 658 + 565 * t)
    tube("40 • Quiver", "Hide", path, np.linspace(53, 44, 23), tex, back, 32)
    section("40 • Quiver", "Hide", A, B, [[0.995, 44, 44], [1, 46, 44], [1.01, 1, 1]], hide, back, 24)
    for t, r, h in [(-0.004, 54, 0.016), (0.02, 54, 0.135), (0.157, 52, 0.017), (0.888, 48, 0.089), (0.977, 47, 0.021)]:
        path = A + (B - A) * np.linspace(t, t + h, 8)[:, None]
        tube("40 • Quiver", "Hide", path, r + 3, (1100, 2578, 2212, 2696), back, 32)
        for q in (t, t + h):
            section(
                "40 • Quiver", "Bronze", A, B, [[q - 0.002, r + 4, r + 4], [q + 0.002, r + 4, r + 4]], brass, back, 28
            )
    section("40 • Quiver", "Hide", A, B, [[0.008, 1, 1], [0.008, 54, 49]], (481, 1051, 502, 1072), back, 24)
    for j in range(8):
        phi = j * 2 * pi / 8
        x = np.array([cos(phi), 0, sin(phi)])
        a = A + [(-62 - 19 * cos(j * 9)) + x[0] * 57, 114 + 28 * sin(9 * j), x[2] * 55]
        b = A + [8 + 30 * x[0], -17, x[2] * 26]
        section(
            "41 • Fletching",
            "Hide",
            a,
            b,
            [[0, 1, 1], [0.008, 3.7, 3.7], [0.08, 3.4, 3.4], [0.1, 2.8, 2.8], [1, 2.8, 2.8]],
            (145, 148, 152, 186),
            back,
            7,
        )
        for k in range(3):
            ang = phi + k * 2 * pi / 3
            u, v = grid(2, 8)
            t = v * 0.52 + 0.08 + 0.12 * u
            w = 1.8 + u * 14 * sin(pi * (v * 0.84 + 0.08)) ** 0.62
            p = a + (b - a) * t[..., None] + w[..., None] * V(cos(ang + 0.15 * v), 0, sin(ang + 0.15 * v))
            surface("41 • Fletching", "Hide", p, V(171 - 10 * u + 28 * v, 145 + 64 * v), back)
    back = "BackSling"
    # Thin curved wood slung behind the right side of the harness.
    rows = [
        [0, 332, 1788, -118, 3],
        [0.04, 329, 1741, -126, 7],
        [0.14, 242, 1621, -146, 13],
        [0.28, 151, 1501, -150, 15],
        [0.42, 80, 1396, -164, 13],
        [0.6, -31, 1212, -176, 17],
        [0.77, -155, 1080, -172, 12],
        [0.95, -218, 992, -135, 7],
        [1, -259, 973, -126, 2],
    ]
    t = np.linspace(0, 1, 47)
    x, y, z, r = curve(t, rows)
    path = V(x, y, z)
    tube("42 • Yew", "Hide", path, r, (1457, 3337, 1504, 3439), back, 12, depth=r * 0.65)
    for j in [2, 4, 13, 15, 18, 28, 30, 42, 44]:
        tube(
            "42 • Yew",
            "Bronze",
            path[j] + np.array([-0.21, 0.21])[:, None] * (path[j + 1] - path[j]),
            r[j] + 1.9,
            brass,
            back,
            10,
            depth=r[j] * 0.67 + 2,
        )
    # Leather pouches and a pair of closed scabbards. Short on the right.
    for side, s in sides:
        top = np.array([138 * s, 1029, 180])
        end = top + [s * (161 if s > 0 else 91), -497 if s > 0 else -246, -33]
        root = top + (top - end) * (0.27 if s > 0 else 0.44) + [s * 15, 0, 26]
        w = mix("Hips", side + "UpLeg", 0.32 if s > 0 else 0.18)
        scale = 1 if s > 0 else 0.84
        u, v = grid(8, 8)
        anchor = chest(s * (0.79 + 0.22 * (u - 0.5)), 1089 + u * 5, 12)
        endtab = top + V(56 * (u - 0.5), -78 + 11 * s * u, -11)
        tab = anchor + (endtab - anchor) * v[..., None] + V(s * 27 * v, 0, 21 * sin(v * pi))
        surface("43 • Scabbards", "Hide", tab, trim(v, u, 1, 5, 457), w)
        section(
            "43 • Scabbards",
            "Hide",
            top,
            end,
            [[0, 35, 20], [0.07, 34, 18], [0.33, 29, 16], [0.84, 24, 15], [0.97, 16, 11], [1, 4, 4]],
            (3516, 626, 4087, 1191),
            w,
        )
        for t, h, r in [(0, 0.06, 36), (0.142, 0.033, 34), (0.87, 0.105, 25)]:
            section(
                "43 • Scabbards",
                "Steel",
                top,
                end,
                [[t, r - 1, r * 0.57], [t + 0.005, r + 2, r * 0.69], [t + h, r - (t * 10), r * 0.58]],
                (1112, 2840, 1767, 2947),
                w,
            )
        section(
            "43 • Scabbards",
            "Hide",
            root,
            top,
            [[0, 17, 18], [0.2, 16, 16], [0.7, 14, 14], [1, 18, 18]],
            (1203, 3333, 1244, 3451),
            w,
        )
        for t in np.arange(0.18, 0.97, 0.095):
            section("43 • Scabbards", "Bronze", root, top, [[t, 17, 17], [t + 0.009, 17, 17]], brass, w, 10)
        section(
            "43 • Scabbards",
            "Bronze",
            root,
            top,
            [[-0.08, 1, 1], [-0.025, 20, 18], [0.036, 20, 19], [0.111, 16, 16], [0.13, 12, 12]],
            (1109, 2847, 1554, 2940),
            w,
            9,
        )
        t = np.linspace(-1, 1, 13)
        p = top + V(t * scale * 64, 12 - t**2 * 16 + t * 14 * s, 0)
        tube(
            "43 • Scabbards",
            "Steel",
            p,
            scale * (7 + 2 * cos(t * 6)),
            (1236, 2976, 1549, 3056),
            w,
            8,
            depth=np.full(len(p), 20),
        )
    # Utility case with projecting flap, stud and tab.
    c = np.array([-205, 970, 63])
    u, t = grid(28, 12)
    a = 2 * pi * u
    rounded = lambda q: np.sign(q) * abs(q) ** 0.46
    w = sin(t * pi) ** 0.24
    p = c + V(45 * rounded(sin(a)) * w, 69 * rounded(cos(pi * t)), 71 * rounded(cos(a)) * w)
    surface("44 • Pouch", "Hide", p, trim(u, t, 6, 200, 1100), "Hips")
    u, t = grid(14, 12)
    a = pi * (0.18 + 1.02 * t)
    p = c + V(50 * cos(a) - 4, 74 * sin(a) + 9 * cos(u * pi * 2) * t, 133 * (u - 0.5))
    surface("44 • Pouch", "Hide", p, panel(710 + 455 * u, 642 + t * 584), "Hips")
    for line in (p[-1], p[:, 0], p[:, -1]):
        tube("44 • Pouch", "Hide", line, 2.6, hide, "Hips", 6)
    bead("44 • Pouch", "Bronze", c + [-57, 0, 0], [6, 11, 11], brass, "Hips")
    u, t = grid(7, 23)
    p = V(-47 - 25 * t + (u - 0.5) * 38, 1020 - 189 * t + abs(u - 0.5) * t * 24, 151 + 23 * t + 8 * sin(5 * t))
    surface("15 • Belts", "Hide", p, trim(t, u, 1, 174, 660), "Hips")
