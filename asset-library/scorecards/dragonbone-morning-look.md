# Morning at the Dragonbone, played look: scorecard

Date: 2026-12-12 · Target: the inn's three night paintings (`room`, `hearth`, `table`), each from its painting point, for form and materials only · Judged by: a fresh agent a round, shown the target, the live frame and nine matched crops at native pixels, and told nothing of what changed
Evidence: `~/Desktop/dragonbone-morning-look/`: `target-*`, `morning-r0-*` to `morning-r2c-*`, `-cast-` frames, and `crops/`. Frames are 2700 by 1800, empty of people.

The morning room is the night room in daylight, so no new target was painted. The night paintings set the form and the materials, and the judges scored the light against a written morning brief: sun from the windows as the key, a soft cool fill, warm wood, pale panes that do not blow out, corners deep but readable, the fire burnt low, candles out, and no staged beams.

The look and the night look share one `DRAGONBONE_ROOM` const in `asset-library/looks.ts`. The night entry and the night set were proven unchanged after every round.

## Scores (out of 10)

| Shot | Round 0 | Round 1 | Round 2 | Round 2b | Round 2c, shipped |
|---|---:|---:|---:|---:|---:|
| `room` | n/a | 5.0 | 5.5 | 5.0 | **5.5** |
| `hearth` | n/a | 3.0 | 3.5 | 4.0 | **5.0** |
| `table` | n/a | 5.5 | 6.0 | 6.0 | **6.0** |

Round 0 was the set as built, with four staged sunbeams, floating dust and a red-soaked hearth. It was not scored, only compared.

## What each round did and how it was read

- Round 1: the night room's materials copied in, the beams and dust taken out, a cool fill. Better than round 0 on all three shots, but it lost the plank lines on the wainscot and table tops, and the panes went near white. Not shipped.
- Round 2: the set's own painted boards put back with tints. Better again, but the ceiling and firebox crushed to black. Not shipped.
- Round 2b: a lamp near the hearth and the environment light removed. The ceiling and wainscot read as bright stripes, and the firebox stayed black. Not shipped.
- Round 2c: the cause of the stripes was the wood shader's lift on each board's worn edge, plus too much tone change board to board. Lowered on the ceiling, wainscot and tables. The firebox got a stone-block back, a cauldron that takes light, and mottled embers.

Round 2c against round 0, blind and in coin-flip order: better on `room` (clearly), `hearth` (much) and `table` (much). Preservation: yes on all three. It shipped on that.

Round 2c against round 2b: better on all three, but the embers read as pale grey gravel rather than coals. Round 2b never shipped, so this is a note, not a gate.

## Light check and cost

`stage-verify` at the top tier, look `play`, in three parts: 29 pass, 0 fail. Lowest cast light is the old farmer at 60 (floor 45). Empty frames run 23 to 24 fps, 46 to 77 calls, 0.12M to 0.25M triangles. With the cast in, the opening view runs 12 to 14 fps, 98 to 108 calls, 0.40M triangles.

## Still short

- The dragon skull is cones and spheres. The chandelier has no spokes. These are shared pieces, not the look's to fix.
- The table tops still read as striped orange wood.
- The firebox back is a block tile, not stone, and the embers read as gravel.
- The view through the windows is grey boxes.
- The foreground door fills a fifth of the `room` frame.
