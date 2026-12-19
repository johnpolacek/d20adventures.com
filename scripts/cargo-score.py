"""Three linked cues for Covert Cargo. uv run --no-project --with numpy --with scipy scripts/cargo-score.py"""
from pathlib import Path
from subprocess import run
import numpy as np
from scipy import signal

sr = 44100
rng = np.random.default_rng(1712)
out = Path(__file__).resolve().parents[1] / "public/stage/sounds/music"
tau = 2 * np.pi


def note(key, beat, beats, gain, pan, voice):
    seconds = beats * unit
    t = np.arange(round((seconds + 1.2) * sr)) / sr
    freq = 440 * 2 ** ((key - 69) / 12)
    if voice == "drum":
        x = np.sin(tau * (freq * t - 1.7 * np.exp(-t * 42))) * np.exp(-t * 8)
        x += rng.normal(0, 0.21, len(t)) * np.exp(-t * 48)
    elif voice == "glass":
        x = sum(np.sin(tau * h * freq * t) * np.exp(-0.47 * h * t) / h
                for h in [1, 2.004, 3.02, 4.19, 6.81])
    elif voice == "gut":
        x = sum(np.sin(tau * h * freq * (1 + h ** 2 * 0.000023) * t)
                * np.sin(h * 0.72) / h * np.exp(-(2.6 + h * 1.2) * t)
                for h in range(1, 13))
        x += rng.normal(0, 0.085, len(t)) * np.exp(-t * 104)
    else:
        # Two bowed courses with independent drift, vibrato and bow noise.
        x = 0
        for ratio in [0.998, 1.002]:
            vib = np.sin(t * tau * rng.uniform(4.5, 5.1)) * 0.003 * np.minimum(1, t * 2)
            ph = tau * freq / sr * np.cumsum(ratio + vib + 0.0018 * np.sin(t * 3))
            x += sum(np.sin(h * ph) / h ** 1.34 for h in range(1, 10)) * 0.42
        x += signal.sosfilt(signal.butter(2, [420, 2300], 'bandpass', fs=sr, output='sos'),
                            rng.normal(0, 0.064, len(t)))
        x *= 1 - np.exp(-t * (4 if beats >= 2 else 18))
    x *= (1 - np.exp(-t * 330)) * np.exp(-np.maximum(t - seconds, 0) * 6)
    start = round(beat * unit * sr)
    mix[:, (np.arange(len(t)) + start) % mix.shape[1]] += gain * np.sqrt([[1 - pan], [1 + pan]]) * x


def write(name, loop=True):
    # Circular convolution carries the hall tail across both loop boundaries.
    t = np.arange(sr * 2) / sr
    for ch in range(2):
        ir = rng.normal(0, 0.006, len(t)) * np.exp(-t * 3)
        ir[:1250] = 0
        ir[1410 + ch * 341] = 0.21
        reverb = signal.fftconvolve(mix[ch], ir)
        mix[ch] += reverb[:mix.shape[1]]
        mix[ch, :len(ir) - 1] += reverb[mix.shape[1]:]
    if not loop:
        mix[:, -2 * sr:] *= np.linspace(1, 0, 2 * sr)
    data = np.tanh(mix / np.std(mix) * 0.17).T.astype('<f4')
    run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'f32le', '-ar', str(sr), '-ac', '2',
         '-i', '-', '-b:a', '160k', str(out / (name + '.mp3'))], input=data.tobytes(), check=True)


# The Mordava. A D pedal under three voices. The trade keeps circling D, Eb, A.
unit = 0.86
mix = np.zeros((2, round(unit * sr * 64)))
for bar, (bass, high) in enumerate([(38,57),(38,58),(34,60),(36,55),(38,57),(39,58),(31,53),(33,52)] * 2):
    b = bar * 4
    note(bass, b, 3.7, 0.25, -0.16, "bow")
    note(high, b + 0.24, 3.1, 0.09, 0.32, "bow")
    for pos, k in [(0, bass + 12), (1.5, high), (2.75, high - 5)]:
        note(k, b + pos, 1, 0.29 if pos == 0 else 0.14, -0.37, "gut")
    if bar in (1, 6, 9, 13):
        for j, k in enumerate([62, 63, 69] if bar < 9 else [69, 63, 62]):
            note(k, b + 0.7 * j, 2.3, 0.07, 0.44, "glass")
write("mordava")

# No Loose Ends. The same intervals compressed into a seven-eighth ostinato.
unit = 0.244
mix = np.zeros((2, round(unit * sr * 168)))
for bar, root in enumerate([38,38,39,38,34,36,31,33] * 3):
    b = bar * 7
    for pos, k in enumerate([0,12,7,0,13,7,12]):
        note(root + k, b + pos, 0.68, 0.30 if pos in (0,3,5) else 0.15, -0.33, "gut")
    for pos in (0,3,5):
        note(34 if pos == 0 else 40, b + pos, 1, 0.29 if pos == 0 else 0.14, 0, "drum")
    note(root, b, 5.5, 0.16, 0.14, "bow")
    if bar % 4 in (0, 1, 3):
        for pos, k in [(0, 62), (3, 63), (5, 69 if bar < 16 else 57)]:
            note(k, b + pos, 1.55, 0.15, 0.39, "bow")
write("betrayal")

# The Six Vows. A single answering phrase resolves the flat second.
unit = 0.83
mix = np.zeros((2, round(unit * sr * 18)))
for start, k in enumerate([38,45,53,57]):
    note(k, start * 0.33, 10 - start, 0.19, -0.4 + start * 0.24, "bow")
for j, k in enumerate([62,63,69,74,76,81]):
    note(k, [0,1,2,4,5,7][j], 6, 0.22, 0.32 * (-1)**j, "glass")
write("six-vows", False)
