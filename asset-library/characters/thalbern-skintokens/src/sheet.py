"""Label Blender output. Each row is a fixed view of one joint at peak flexion."""

import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

folder, *tags = sys.argv[1:]
root = Path("work") / folder
source = folder == "source"
poses = json.loads((root / "plan.json").read_text())["poses"]


def font(size, bold=False):
    family = "/System/Library/Fonts/Supplemental/Arial" + (" Bold" if bold else "") + ".ttf"
    try:
        return ImageFont.truetype(family, size)
    except OSError:
        return ImageFont.load_default(size)


w = 480
bg = "#12161b"
paper = "#eeebe4"
accent = "#ecbb75"


def sheet(take, leaf):
    img = Image.new("RGB", ((w + 8) * len(tags) + 24, 64 + len(take) * (w + 54) + 8), bg)
    g = ImageDraw.Draw(img)
    for k, tag in enumerate(tags):
        x = 16 + k * (w + 8)
        label = (
            ("Original 52 bones" if source else "Polished")
            if tag == "base"
            else ("SkinTokens" if source else "SkinTokens joint pass") + "  /  " + tag
        )
        g.text((x + 6, 17), label, fill=paper if k == 0 else accent, font=font(24, True))
    for row, i in enumerate(take):
        y = 64 + row * (w + 54)
        e = poses[i]
        side = "Left" if e["bone"].startswith("Left") else "Right"
        g.text(
            (21, y),
            f"{side} {e['site']}    /    {e['clip']}    /    frame {e['frame']}    /    {e['angle']:.1f}°",
            font=font(20),
            fill="#d1d8dc",
        )
        for k, tag in enumerate(tags):
            x = 16 + k * (w + 8)
            view = Image.open(root / f"{i}-{tag}.png").convert("RGBA")
            g.rectangle((x, y + 36, x + w - 1, y + 35 + w), fill="#262d34")
            img.paste(view, (x, y + 36), view.getchannel("A"))
    img.save(f"proof/{folder}-{leaf}.png")


for i in range(4):
    sheet([i, i + 4], poses[i]["site"])
sheet([max([i, i + 4], key=lambda j: poses[j]["angle"]) for i in (0, 3, 1, 2)], "comparison")
