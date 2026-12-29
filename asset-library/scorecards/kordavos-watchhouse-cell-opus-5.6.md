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

The cell as it plays now, after the lighting changes of 26 December. Fresh judges, blind, against a painting of each camera. It has not been looped since. The bar is 8.

| View | Score |
|---|---|
| Cell | 7.1 |
| Captain | 7.3 |

- Cell, worst first: the bars look like copper, the lantern shows no flame behind milky panes, the lock plate is washed out, the joints in the floor are smooth mud, and the guardroom is near black at its left wall.
- Captain, worst first: the right third is crushed to black and wants cool light, the banner reads brown where it should be navy, the stone has little relief, and the inkpot shines like copper.

## Cost

`scripts/stage-verify.ts --interior`, every camera, with the cast and motion. Other work shared the Mac.

| Tier | Slowest | Most calls | Most triangles | Lowest light |
|---|---|---|---|---|
| Balanced | 59.8 fps | 93 | 0.59M | 47 |
| High | 43.5 fps | 99 | 0.59M | 47 |

## Remaining flaws

- The lamp’s glow is a white flare off to one side of its flame. It wants an amber core inside darker panes.
- The banner is grey-black. It wants a deep navy with old gold.
- The wall behind the captain is an even grey-brown. It wants one gold pool and blue shade beyond it.
- The bars’ shadows hardly show on the floor.
- The flags are smooth and regular. They want chips, sunk joints and puddles.
