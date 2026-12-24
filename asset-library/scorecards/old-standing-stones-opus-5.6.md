# Opus 5.6's Old Standing Stones

2026-12-24. A fresh build of the glade at midnight. It stands beside the current version in the Asset Library. The game still plays the current one until John picks.

## What it is

- Five oath stones, each cut to its own outline, in silver-lichened granite with moss on the damp side. A faint star is carved in the tallest, as the story tells it.
- A glade of deep turf with sunken flags, heather, yarrow and ferns. The night wood stands behind it and an oak wood across the water.
- A full moon over the river lays a broken path on it. Snow peaks close the valley.
- `asset-library/alternatives/oath-stones.ts` holds the look, the materials and the layout of what grows. `packages/stage/src/builders/oath.ts` holds the shapes, with the trees of the forest trail from `wild.ts`.
- `scripts/stage-textures-oath.mjs` makes the textures. `scripts/stage-mountains.mjs` raises a range and wears it down with its own streams, then draws it for a backdrop. It can make others.
- Marks, cameras, solids and the plan match the set. `asset-library/oath-stones.test.ts` checks this.
- The clues stay hidden: the drag marks, the snapped clasp, the skull under the cairn and the spell.

## Scores

Scored against the glade's own paintings (`public/stage/paintings/old-standing-stones`). A fresh judge each round. The bar is 8, and five rounds did not reach it.

| Shot | Round 0 | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|---|
| Stones | 5.6 | 5.4 | 5.6 | 6.0 | 5.6 | 5.8 |
| River | 4.9 | 4.6 | 4.9 | 5.8 | 5.6 | 5.8 |
| Meeting | 4.9 | 4.6 | 4.7 | 5.4 | 5.2 | 5.6 |

- Blind, each round to the fourth beat the one before in all three shots. Round 5 won two and lost the meeting, where thinning had taken out a fern.
- Afterwards the fern went back and the mountain's snow was drawn again, in fields and ledges in place of speckle. Blind, that build won all three shots. It is not scored.
- Blind against the version the game plays, the finished build won all three shots, both as the closer match to the paintings and as the better game.

Passing at round 5: the tall stone, the smaller stones and the great stones up close, and the flags in the meeting shot.

Still failing: the oaks as a wall of single trees, the turf's cover between tufts, the moon's path, and the boulder and long grass by the water.

## Cost

`scripts/stage-verify.ts`, every camera with the cast and motion. Other work shared the Mac.

| Tier | Slowest | Most calls | Most triangles | Lowest light |
|---|---|---|---|---|
| Balanced | 41.1 fps, stones | 145 | 1.66M | 63 |
| High | 22.2 fps, river | 149 | 2.49M | 66 |

The two heroes are 0.95M of the High count, since each is drawn in the picture, the river and the shadow map. `scripts/stage-passes.mjs` shows this for any shot. There is little room for a third hero.

## Remaining flaws

- The oaks are round clumps of leaf on bare poles. They need forked trunks, long limbs that show, and sky between the leaves.
- Flat ground shows between the tufts of grass. Short fine blades should fill it.
- The moon's path breaks into even lines far off.
- Moss stretches at the right end of the near boulder.
