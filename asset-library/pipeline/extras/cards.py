"""The two card pictures of an extra, front.webp and back.webp, 768 by 1024, from its paintings.

uv run -q --no-project --with pillow --with numpy python cards.py <refs> <characters/id>

The painting is widened with its own ground and never squeezed.
"""

import sys

import numpy as np
from PIL import Image

refs, figure = sys.argv[1:3]
for view in ("front", "back"):
    picture = Image.open(f"{refs}/{view}.png").convert("RGB")
    a = np.asarray(picture)
    ground = np.median(np.r_[a[:, :6].reshape(-1, 3), a[:, -6:].reshape(-1, 3)], 0)
    wide = round(picture.height * 768 / 1024)
    card = Image.new("RGB", (wide, picture.height), tuple(int(v) for v in ground))
    column = np.arange(picture.width)
    fade = np.minimum(1, np.minimum(column, column[::-1]) / 40)  # the sides melt into the ground, so no seam shows
    mask = Image.fromarray(np.uint8(np.tile(fade, (picture.height, 1)) * 255))
    card.paste(picture, ((wide - picture.width) // 2, 0), mask)
    card.resize((768, 1024), Image.LANCZOS).save(f"{figure}/{view}.webp", quality=88, method=6)
