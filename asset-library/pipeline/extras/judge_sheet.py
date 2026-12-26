"""One sheet for each of the two people judge.sh photographed: three looks at the body over three at the face.

py judge_sheet.py <folder of pictures> <folder for one.jpg and two.jpg>
"""

import sys

from PIL import Image

source, out = sys.argv[1:3]
TALL = 900


def thirds(picture, share):
    """The three looks on a strip, each cut to the middle share of its width."""
    wide = picture.width // 3
    keep = int(wide * share)
    return [picture.crop((i * wide + (wide - keep) // 2, 0, i * wide + (wide + keep) // 2, picture.height)) for i in range(3)]


for name in ("one", "two"):
    body, face = (Image.open(f"{source}/{name}-{part}.jpg").convert("RGB") for part in ("body", "face"))
    bodies = [p.resize((round(p.width * TALL / p.height), TALL), Image.LANCZOS) for p in thirds(body, 0.62)]
    faces = thirds(face, 0.8)
    wide = sum(p.width for p in bodies)
    tall = round(wide / sum(p.width for p in faces) * faces[0].height)
    sheet = Image.new("RGB", (wide, TALL + tall))
    x = 0
    for p in bodies:
        sheet.paste(p, (x, 0))
        x += p.width
    for i, p in enumerate(faces):
        sheet.paste(p.resize((wide // 3, tall), Image.LANCZOS), (i * (wide // 3), TALL))
    sheet.save(f"{out}/{name}.jpg", quality=92)
