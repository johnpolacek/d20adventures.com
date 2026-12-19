# Through the Banners, a dance in D Dorian for the South Gate.
# From the repo root, with ffmpeg installed:
#   uv run --no-project --with numpy --with scipy scripts/festival.py
from math import pi
from random import Random
from subprocess import run

import numpy as np
from scipy import signal as sig

r = Random(349)
noise = np.random.default_rng(475)
sr = 44100
unit = 0.2  # six eighths to the bar, dotted quarter = 100
N = round(64 * 6 * unit * sr)
mix = np.zeros((2, N))


def at(i):
    return unit * i + 0.018 * np.sin(i * pi / 12) + 0.012 * np.sin(i * pi / 3) + 0.013 * np.sin(i * pi / 48)


def time(d):
    return np.arange(round(d * sr)) / sr


def put(x, start, strength, pan):
    pos = round((start + r.gauss(0, 0.006)) * sr) % N
    n = min(len(x), N - pos)
    for ch, amp in enumerate((1 - pan, 1 + pan)):
        scale = strength * np.sqrt(amp)
        mix[ch, pos : pos + n] += x[:n] * scale
        mix[ch, : len(x) - n] += x[n:] * scale


def tone_filter(x, cutoff, mode="lowpass", order=2):
    return sig.sosfilt(sig.butter(order, cutoff, mode, fs=sr, output="sos"), x)


def hz(m):
    return 440 * 2 ** ((m - 69) / 12)


def pluck(m, start, v, pan, d=0.72):
    f = hz(m)
    t = time(d + 0.18)
    # Unison courses. Vary the plucking point and the delay between strings.
    for course in range(2):
        F = f * r.uniform(0.997, 1.003)
        p = r.uniform(0.15, 0.24)
        wave = 0
        for h in range(1, min(18, int(9900 / F))):
            amp = np.sin(pi * h * p) / h**1.26
            wave += (
                amp
                * np.sin(2 * pi * F * h * (1 + 0.000027 * h * h) * t)
                * np.exp(-(2.6 + h * 0.91 + F * 0.001) * t)
            )
        wave += tone_filter(noise.normal(size=len(t)), [450, 3900], "bandpass") * 0.14 * np.exp(-t * 94)
        wave *= (1 - np.exp(-t * 750)) * np.exp(-np.maximum(t - d, 0) * 33)
        put(wave, start + course * 0.006, v * r.uniform(0.78, 1), pan + course * 0.08)


def air(m, start, d, v, bowed=False):
    f = hz(m) * r.uniform(0.997, 1.003)
    t = time(d + 0.22)
    # Tongue and breath, small upward scoop, vibrato after the attack.
    vib = np.minimum(t * 4, 1) * np.sin(2 * pi * r.uniform(4.6, 5.6) * t + r.random() * 6)
    phase = 2 * pi * f / sr * np.cumsum(1 + 0.004 * vib - 0.017 * np.exp(-t * 43) + 0.0015 * np.sin(23 * t))
    harmonics = (
        [1, 0.58, 0.45, 0.23, 0.25, 0.17, 0.11, 0.09, 0.05, 0.06, 0.045, 0.025]
        if bowed
        else [1, 0.24, 0.14, 0.053, 0.029, 0.012, 0.01]
    )
    wave = sum(a * np.sin(phase * h + r.random() * 0.6) for h, a in enumerate(harmonics, 1))
    breath = tone_filter(noise.normal(size=len(t)), [800, 4300], "bandpass")
    wave += breath * (0.09 + 0.23 * np.exp(-t * 35))
    env = (1 - np.exp(-t * (32 if bowed else 90))) * np.exp(-np.maximum(t - d, 0) * (23 if bowed else 38))
    env *= 1 + 0.037 * vib + 0.034 * np.sin(15 * t)
    put(wave * env, start, v * r.uniform(0.87, 1.03), 0.23 if bowed else -0.12)


def drum(start, v, rim=False):
    t = time(0.56)
    f = r.uniform(163, 176) if rim else r.uniform(92, 98)
    phase = 2 * pi * f * (t + 0.002 * (1 - np.exp(-t * 116)))
    wave = sum(
        a * np.sin(phase * h) * np.exp(-t * h * 10)
        for h, a in [(1, 1), (1.59, 0.53), (2.14, 0.32), (2.65, 0.13), (3.16, 0.15)]
    )
    wave += tone_filter(noise.normal(size=len(t)), 3100 if rim else 1200) * np.exp(-t * 50) * 2
    put(wave * (1 - np.exp(-t * 1200)), start, v * r.uniform(0.82, 1.08), 0.09)


def bells(start, v):
    t = time(0.18)
    wave = tone_filter(noise.normal(size=len(t)), [4000, 11300], "bandpass")
    wave += sum(0.13 * np.sin(2 * pi * r.uniform(4100, 8600) * t) for _ in range(9))
    put(wave * (1 - np.exp(-t * 170)) * np.exp(-t * 31), start, v, 0.36)


# Uppercase is the lower octave. Hyphens hold a note, dots let the tune breathe.
notes = dict(zip("ABCDEFGabcdefg", [57, 59, 60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79]))
chords = {
    "d": [38, 50, 57, 62, 65],
    "g": [43, 50, 55, 59, 62],
    "c": [36, 48, 55, 60, 64],
    "f": [41, 48, 53, 57, 60],
    "a": [45, 52, 57, 60, 64],
    "e": [40, 47, 55, 59, 64],
}
score = [
    ("ddgcfdad", "D-Fa-G F-EDFG G-bd-b c-GE-C F-Ga-c d-aF-D E-GE-C D--.FG"),
    ("ddgcfdad", "DFGa-G F-ED-F G-ab-d c--GEC F-Ga-c d-cadF E-GE-C D---.."),
    ("fcgddcgd", "a-caGF G-EC-E G-ab-G a--.FG a-dc-a G-EC-E G-baGE D--.FA"),
    ("gcfdgecd", "b--d-b c-GE-G A-CA-C D-FaGF G-bd-b e-bG-E G-EC-E D---.."),
    ("ddgcfdad", "D--A-D F-EDFG G--b-G E-GE-C F-Ga-c d-aF-D E--C-A D--.FG"),
    ("fcgddcgd", "a-caGF G-EC-E G-ab-G a---FG a-dc-a G-EC-E G-baGE D--.FG"),
    ("ddgcfdad", "D-Fa-G F-EDFG G-bd-b c-GE-C F-Ga-c d-cadF E-GE-C D---FA"),
    ("gcfdgacd", "G-bd-- c--G-E F-ac-a d--a-F G-ab-G a-EC-A C-EG-E D--.AC"),
]

for section, (harmony, phrase) in enumerate(score):
    for bar, (ch, line) in enumerate(zip(harmony, phrase.split(), strict=True)):
        assert len(line) == 6, line
        i = 48 * section + 6 * bar
        bass, root, low, mid, top = chords[ch]
        level = [1, 1.02, 1, 0.91, 0.83, 1, 1.04, 0.94][section]
        for k, note in enumerate(line):
            if note in ".-":
                continue
            m = notes[note]
            end = k + 1
            while end < 6 and line[end] == "-":
                end += 1
            d = at(i + end) - at(i + k)
            v = [1, 0.68, 0.78, 0.94, 0.72, 0.82][k] * level
            start = at(i + k)
            if section in [3, 4] or (section == 7 and bar >= 6):
                pluck(m, start, 0.43 * v, -0.16, d)
                if k in [0, 3]:
                    pluck(m - 12, start, 0.18 * v, -0.13, d)
            if section != 4 and (section != 3 or bar >= 4):
                if d > 0.33 and r.random() < 0.28:
                    air(m + (1 if m % 12 in (4, 11) else 2), start - 0.052, 0.043, 0.095)
                air(m, start, d * r.uniform(0.79, 0.94), 0.182 * v)
            if section in [1, 2, 5, 6] and (section != 2 or bar >= 4):
                air(m - 12, start + 0.019, d * 0.86, 0.085 * v, True)
        # A bass viol and a broken chord, with a short upstroke on the weak beat.
        air(bass, at(i), 0.48, 0.136 * level, True)
        if section != 4 or bar % 2:
            air(bass + 7, at(i + 3), 0.33, 0.093 * level, True)
        pluck(root, at(i), 0.27 * level, -0.31)
        pattern = [
            [(2, low), (3, mid), (3, top), (5, low)],
            [(1, low), (2, mid), (3, top), (5, mid)],
            [(2, top), (2, mid), (3, low), (4, mid), (5, top)],
        ][(bar + section) % 3]
        for k, m in pattern:
            pluck(m, at(i + k) + 0.009 * (m - low) / 3, (0.16 if k == 3 else 0.105) * level, -0.33, 0.37)
        drum(at(i), 0.3 * level)
        if section != 4:
            drum(at(i + 3), 0.16, True)
            if bar % 2 == 1:
                drum(at(i + 5), 0.08, True)
            if bar % 4 == 3:
                drum(at(i + 4.5), 0.067, True)
            if section in [1, 2, 5, 6, 7]:
                for k in range(6):
                    bells(at(i + k), [0.065, 0.022, 0.036, 0.083, 0.025, 0.033][k])
# Early reflections off the walls, then the diffuse sound from the square.
for ch in range(2):
    t = time(1.83)
    ir = noise.normal(size=len(t)) * np.exp(-t * 3.75) * np.clip((t - 0.026) * 23, 0, 1)
    ir /= np.linalg.norm(ir)
    for sec, g in [(0.038, 0.26), (0.063, 0.22), (0.091, 0.17), (0.145, 0.12)]:
        ir[int((sec + r.uniform(-0.008, 0.008)) * sr)] += g
    wet = sig.oaconvolve(mix[ch], ir)
    wet[: len(ir) - 1] += wet[N:]
    mix[ch] += 0.64 * wet[:N]
    y = np.r_[mix[ch, -sr:], mix[ch]]
    mix[ch] = tone_filter(tone_filter(y, 86, "highpass"), 3250, "lowpass")[sr:]
mix *= 10 ** (-29.7 / 20) / np.sqrt(np.mean(mix**2))
# The engine overlaps each pass by 2.5s. Repeat that much of the first phrase.
out = np.hstack((mix, mix[:, : round(2.5 * sr)]))
run(
    [
        "ffmpeg",
        "-y",
        "-loglevel",
        "error",
        "-f",
        "f32le",
        "-ar",
        str(sr),
        "-ac",
        "2",
        "-i",
        "-",
        "-c:a",
        "libmp3lame",
        "-b:a",
        "128k",
        "-metadata",
        "title=Through the Banners",
        "-metadata",
        "artist=D20 Adventures",
        "-metadata",
        "album=Welcome to Kordavos",
        "public/stage/sounds/ambience/festival.mp3",
    ],
    input=out.T.astype("<f4").tobytes(),
    check=True,
)
