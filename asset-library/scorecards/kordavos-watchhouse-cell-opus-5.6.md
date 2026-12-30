# Opus 5.6's watchhouse cell

2026-12-25. A fresh build of the cell under the Kordavos watchhouse. The game has played it since 27 December 2026.

## What it is

- An undercroft of big damp stones under black oak beams, with one tallow lamp on a chain in front of the bars.
- The bars are forged and riveted, with a hammered lock plate. They throw their shadows over wet flagstones.
- Beyond them the captain sits at a heavy desk with his book of tallies, in blue night from one barred window. The city’s arms hang behind.
- The party’s side has a pallet, a slops bucket, straw against the walls and scratched counts in the stone.
- The loose drain is under the pallet. It shows once somebody finds it, and the scene then opens on it.
- `asset-library/alternatives/cell.ts` holds the look, the materials and the layout. The shapes are in `packages/stage/src/builders/cell.ts`.
- Its iron, brass, hide, paper, banner and night are painted by `scripts/stage-textures-cell.mjs`. Stone, oak, planks and cloth come from the quay and the taverns.
- Marks, cameras, solids and the plan match the version in play. `asset-library/cell.test.ts` checks this.

## Changes outside the place

- A build may now name the view its encounter opens on. The older cell did this in its own code in `asset-library/play.ts`.

## Scores

Scored on two views, each against the picture the page already shows for it. A fresh judge each round. The bar is 8, and five rounds did not reach it.

| Shot | Round 1 | 2 | 3 | 4 | 5 | Polish |
|---|---|---|---|---|---|---|
| The cell | 5.9 | 6.3 | 6.6 | Not scored | Not scored | Not scored |
| The captain | 5.8 | 7.2 | 6.8 | Not scored | Not scored | Not scored |

- Rounds 4 and 5 and the polish each lost to round 3 side by side in the cell. In the captain’s view one of them won and two lost.
- So round 3 is the build that was kept, with a heavier lamp chain, round pegs in the desk and a little more light on the people.

Blind against the version the game plays, with the finished build:

| View | Closer to the painting | The better game |
|---|---|---|
| The cell | Opus 5.6 | Opus 5.6 |
| The captain | Opus 5.6 | Opus 5.6 |

The final judge's worst flaws here were the lamp, a blown white flare beside its own flame, and the captain’s banner, which reads grey-black and not navy.

## Scored again, 29 December 2026

The cell as it plays now, after the lighting changes of 26 December. Fresh judges, blind to the round, against a painting of each camera. Then it went back through the loop. The bar is 8.

| View | As it played | Now |
|---|---|---|
| Cell | 7.1 | 8.1 |
| Captain | 7.3 | 8.1 |

- It took five rounds and a polish. Rounds 3 and 4 each beat the look that played, and round 4 was the first to lose nothing that should have stayed.
- Round 5 split its readers against round 4. The polish joins the best of both. Two readers preferred it to round 4 on the captain, and split on the cell.
- The look before this is kept as 29 December in the Asset Library.
- The bars and lock plate are old iron and dull brass, no longer copper. The lamp burns an open flame behind clear panes, and a candle stands on the desk.
- The banner is navy wool with braided gold, torn and frayed. Night comes in at the captain’s far corner, on its stone, cloak and rack.
- The iron, brass, grit, wet flags and banner have finishes of their own: `cellBars`, `cellGold`, `cellMud`, `cellWet` and `cellColours` in `asset-library/alternatives/harvest-fair-surfaces.ts`.

Still short, worst first:

- Cell: the front edges of the flags glint blue-white. The flame is a white column with no tongues. The beams’ undersides and strap ends turn lilac. The bars are a little yellow, and the joints are dark and coarse.
- Captain: the desk wants darker grain and red-gold along its worn edges. The holes in the banner are smooth, and its trim is flat. The cloak on the wall is nearly black, and so is the floor at lower left.

## Cost

`scripts/stage-verify.ts --interior`, every camera, with the cast and motion. Other work shared the Mac.

| Tier | Slowest | Most calls | Most triangles | Lowest light |
|---|---|---|---|---|
| Balanced | 59.8 fps | 107 | 0.72M | 48 |
| High | 45.3 fps | 113 | 0.72M | 47 |

## Remaining flaws

- The lamp’s flame is a bright white column. It wants two or three tongues with an amber edge.
- The bars’ shadows hardly show on the floor.
- The cool light in the guardroom reaches the undersides of the beams.
- The pallet’s corner is close to black.
