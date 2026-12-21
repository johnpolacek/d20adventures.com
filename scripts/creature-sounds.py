"""Rebuild the creature voices from earshot and ffmpeg. Run at the repo root."""
from array import array
from math import sqrt
from pathlib import Path
from subprocess import check_output, run
from tempfile import TemporaryDirectory

RATE = 44100
PCM = ["-ar", str(RATE), "-ac", "1", "-f", "f32le"]
FF = ["ffmpeg", "-v", "error", "-y"]
OUT = Path("public/stage/sounds/fx")


def rms(samples):
    return sqrt(sum(x*x for x in samples) / len(samples))


def layer(design, start, end, speed, level, delay=0, fade=.08, low=70, high=6500):
    path = Path(work) / (design.replace("/", "-") + ".wav")
    if not path.exists():
        run(["earshot", "make", "--sound", design, "--seed", "17", "--mono", "-o", path], check=True)
    filters = (f"aresample={RATE},asetrate={round(RATE*speed)},aresample={RATE},"
               f"highpass=f={low},lowpass=f={high},afade=t=in:d=0.012,"
               f"afade=t=out:st={(end-start)/speed-fade}:d={fade}")
    samples = array("f", check_output([*FF, "-ss", str(start), "-to", str(end),
                                       "-i", path, "-af", filters, *PCM, "-"]))
    scale = level / rms(samples)
    return [0.] * round(delay * RATE) + [x*scale for x in samples]


def render(name, *layers):
    # Same level as scripts/sound-assets.ts, -24 dB RMS with 3 dB headroom.
    mix = [0.] * max(map(len, layers))
    for part in layers:
        for i, sample in enumerate(part):
            mix[i] += sample
    gain = min(10**(-24/20) / rms(mix), 10**(-3/20) / max(map(abs, mix)))
    run([*FF, *PCM, "-i", "-", "-b:a", "96k", OUT / f"{name}.mp3"],
        input=array("f", (x*gain for x in mix)).tobytes(), check=True)


with TemporaryDirectory() as work:
    bear, bird, owl = "bear/growl", "parrot/squawk", "owl/hoot"
    # The low growl leads into the higher, doubled bird call as the owlbear lunges.
    for i, rate in enumerate((.44, .51), 1):
        render(f"owlbear-shriek-{i}",
               layer("lion/roar", .015, 1.49, .87, .68, fade=.35),
               layer(owl, .02, .79, .68, .54, .12),
               layer(bird, .52, .905, rate, 1, .25),
               layer(bird, .53, .907, rate*.71, .66, .31, .18),
               layer(bear, 3.29, 4.23, .67, .65, .23, .23))
    for i, start in enumerate((2.24, 2.79), 1):
        render(f"owlbear-enter-{i}", layer(bear, start, 4.27, .82, 1, fade=.32),
               layer(owl, .01, .74, .52, .22, .16))
    for i, rate in enumerate((.68, .82), 1):
        render(f"owlbear-strike-{i}", layer(bear, 3.21, 3.84, rate, 1, fade=.2),
               layer(bird, .63, .905, rate, .42, .05))
        render(f"owlbear-hurt-{i}", layer("crow/caw", 0, .35, rate, .65),
               layer(bird, .59, .905, rate, 1), layer(bear, 3.67, 4.16, rate, .72))
    render("owlbear-retreat-1", layer(owl, .07, .82, .56, .28),
           layer(bear, 3.64, 4.66, .56, 1, fade=.93),
           layer(bird, .61, .905, .41, .82, .06),
           layer("crow/caw", .01, .34, .39, .43, .56, .34))
    for i, start in enumerate((.1, 3.12), 1):
        render(f"owlbear-idle-{i}", layer("breath/pant", start, start+.72, .48, .6, high=1500),
               layer(bear, 2.31 if i == 1 else 1.77, 2.91, .76, .78, .12, .25, high=1000))
    # A brief catch in the throat, then air forced out, without a spoken syllable.
    for i, (start, rate) in enumerate(((.1, .89), (1.58, 1.1), (3.12, .97)), 1):
        render(f"person-hurt-{i}", layer("gasp/breath", .09, .37, rate, .68 if i == 1 else .44, fade=.14, high=2600),
               layer("breath/pant", start, start+.49, rate*1.16, .65, .03, .22),
               layer("sigh/person", .08, .39, rate, .73 if i == 2 else .48, .04, .15))
