# /// script
# requires-python = ">=3.10"
# dependencies = ["fonttools", "brotli"]
# ///
"""Builds the display face, packages/ui/fonts/d20-display.woff2, from Cinzel Decorative. Run it with `pnpm font:display`.

Cinzel Decorative is kerned for words set tight. Our titles are tracked out, and two things then show:

- A and V leave more white beside them than an upright letter does. Each pair with an A or a V, accented or not, is
  tightened until it reads as wide as the same neighbour beside an upright stem, and no closer than FLOOR.
- H locks into a following E, sharing a stem. Those pairs get the kerning N has instead.

Nothing is ever loosened, and no outline changes. The licence reserves the name Cinzel, so the face is renamed.
"""
import statistics
import string
import sys
import unicodedata
from pathlib import Path

from fontTools.otlLib import builder
from fontTools.pens.basePen import BasePen
from fontTools.ttLib import TTFont

FONTS = Path(__file__).resolve().parent.parent / "packages/ui/fonts"
SOURCE = FONTS / "source/CinzelDecorative-Regular.ttf"
OUT = FONTS / "d20-display.woff2"
NAME = "D20 Display"

CAP = 320  # One scanline counts no more white than this, so an open counter does not swamp the mean.
FLOOR = 25  # Two glyphs never come closer than this, serif to serif.
STEMS = "hinmu"  # Upright letters, as the designer spaced them. A and V are matched to these.
SUBJECTS = "avAV"
LOCKED = -330  # A pair kerned this far or further shares a stem.
BAND = range(5, 700, 10)  # The cap height, where spacing is read.
FULL = range(-295, 1000, 10)  # Tails and flourishes too, where glyphs must not touch.


class Outline(BasePen):
    """Collects a glyph's outline as straight segments."""

    def __init__(self, glyphs):
        super().__init__(glyphs)
        self.segments = []
        self.at = self.start = None

    def _moveTo(self, p):
        self.at = self.start = p

    def _lineTo(self, p):
        self.segments.append((self.at, p))
        self.at = p

    def _curveToOne(self, a, b, c):
        p0 = self.at
        for i in range(1, 13):
            t = i / 12
            u = 1 - t
            self._lineTo((u**3 * p0[0] + 3 * u * u * t * a[0] + 3 * u * t * t * b[0] + t**3 * c[0], u**3 * p0[1] + 3 * u * u * t * a[1] + 3 * u * t * t * b[1] + t**3 * c[1]))

    def _closePath(self):
        if self.at != self.start:
            self._lineTo(self.start)


font = TTFont(SOURCE, recalcTimestamp=False)
cmap, glyphs, widths, glyf = font.getBestCmap(), font.getGlyphSet(), font["hmtx"], font["glyf"]
lookup = font["GPOS"].table.LookupList.Lookup[0]
pairs, classes = {}, None
for table in lookup.SubTable:
    if table.Format == 1:
        for first, record in zip(table.Coverage.glyphs, table.PairSet):
            for r in record.PairValueRecord:
                pairs[(first, r.SecondGlyph)] = r.Value1.XAdvance or 0
    else:
        classes = table


def kern(a, b):
    """The kerning a shaper applies: the pair if it is listed, or else its classes."""
    if (a, b) in pairs:
        return pairs[(a, b)]
    if a in classes.Coverage.glyphs:
        value = classes.Class1Record[classes.ClassDef1.classDefs.get(a, 0)].Class2Record[classes.ClassDef2.classDefs.get(b, 0)].Value1
        return (value.XAdvance or 0) if value else 0
    return 0


sides = {}


def side(glyph):
    """The white to the left and right of a glyph's ink on each scanline, or None where it has no ink."""
    if glyph not in sides:
        pen = Outline(glyphs)
        glyphs[glyph].draw(pen)
        rows = {}
        for y in FULL:
            xs = [a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1]) for a, b in pen.segments if (a[1] - y) * (b[1] - y) < 0]
            rows[y] = (min(xs), widths[glyph][0] - max(xs)) if xs else None
        sides[glyph] = rows
    return sides[glyph]


def gap(a, b, y):
    left, right = side(a)[y], side(b)[y]
    return None if left is None or right is None else left[1] + right[0]


def white(a, b, k):
    """How wide the pair reads: the mean white between the two across the cap height."""
    return sum(CAP if gap(a, b, y) is None else min(CAP, max(0, gap(a, b, y) + k)) for y in BAND) / len(BAND)


def closest(a, b, k):
    return min((gap(a, b, y) + k for y in FULL if gap(a, b, y) is not None), default=CAP)


def fit(a, b, target):
    """The kerning that makes the pair read as wide as the target, stopped at FLOOR."""
    low, high = -400, 200
    for _ in range(30):
        k = (low + high) / 2
        if white(a, b, k) > target:
            high = k
        else:
            low = k
    k = round(k / 5) * 5
    while closest(a, b, k) < FLOOR:
        k += 5
    return k


def plain(letter):
    """The unaccented letter an accented one is built on, or None for anything else."""
    base, *marks = unicodedata.normalize("NFD", letter)
    return base if base in string.ascii_letters and all(unicodedata.category(mark) == "Mn" for mark in marks) else None


named = lambda letter: cmap[ord(letter)]
stems = [named(letter) for letter in STEMS]
between_stems = statistics.median(white(a, b, kern(a, b)) for a in stems for b in stems)
changed = {}

released = 0
for a in font.getGlyphOrder():
    for b in font.getGlyphOrder():
        if kern(a, b) <= LOCKED:
            changed[(a, b)] = kern(named("n"), b)
            released += 1

tightened = 0
letters = [chr(code) for code in cmap if plain(chr(code))]
subjects = [letter for letter in letters if plain(letter) in SUBJECTS]
for first, second in sorted({(x, s) for x in letters for s in subjects} | {(s, x) for s in subjects for x in letters}):
    a, b = named(first), named(second)
    if first in subjects and second in subjects:
        target = between_stems
    elif second in subjects:
        target = statistics.median(white(a, stem, kern(a, stem)) for stem in stems if kern(a, stem) > LOCKED)
    else:
        target = statistics.median(white(stem, b, kern(stem, b)) for stem in stems if kern(stem, b) > LOCKED)
    old = kern(a, b)
    new = min(old, fit(a, b, target))
    if new < old:
        changed[(a, b)] = new
        tightened += 1

pairs.update(changed)
value = lambda k: builder.buildValue({"XAdvance": k})
lookup.SubTable = [*builder.buildPairPosGlyphs({pair: (value(k), None) for pair, k in pairs.items()}, font.getReverseGlyphMap()), classes]
lookup.SubTableCount = len(lookup.SubTable)

names = font["name"]
for record in list(names.names):
    if record.nameID in (1, 4, 16):
        names.setName(NAME, record.nameID, record.platformID, record.platEncID, record.langID)
    elif record.nameID in (3, 6):
        names.setName(NAME.replace(" ", ""), record.nameID, record.platformID, record.platEncID, record.langID)

font.flavor = "woff2"
font.save(OUT)
print(f"{OUT.relative_to(FONTS.parent.parent.parent)}: {tightened} A and V pairs tightened, {released} locked pairs released, {OUT.stat().st_size // 1024} KB")
if "--pairs" in sys.argv:
    back = {glyph: chr(code) for code, glyph in sorted(cmap.items(), reverse=True)}
    print(" ".join(f"{back.get(a, a)}{back.get(b, b)}:{k}" for (a, b), k in sorted(changed.items())))
