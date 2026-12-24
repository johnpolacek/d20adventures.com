# Opus 5.6's Forest Home

2026-12-24. A fresh build of Thalbern's cottage in the morning wood. It stands beside the current version in the Asset Library. The game still plays the current one until John picks.

## What it is

- A stone and board cottage under a steep roof of split shakes gone to moss, with arched windows, a plank door and a lit lantern. His wicker pack, bedroll, quiver and longbow wait by the steps.
- A broadleaf wood with the sun coming through it. A great oak stands by the house, with moss in its bark. Turf, ferns, bushes and a slab path fill the clearing.
- `asset-library/alternatives/homestead.ts` holds the look, the materials and the layout. The wood is in `packages/stage/src/builders/greenwood.ts` and the cottage in `homestead.ts` beside it. Both are made to be used again on roads and forest paths.
- `scripts/stage-textures-wood.mjs` makes the textures.
- Marks, cameras, solids and the plan match the set. `asset-library/homestead.test.ts` checks this.
- The one change to the engine is `edges: false` on leaves. It thins a leaf card as it turns edge on, where it used to smear.

## Scores

Scored against the home's own paintings (`public/stage/paintings/thalberns-forest-home`). A fresh judge each round. The bar is 8, and five rounds did not reach it.

| Shot | Round 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| Home | 5.6 | 5.8 | 6.4 | 6.2 | 6.3 |
| Porch | 5.1 | 5.1 | 5.6 | 5.6 | 5.9 |
| Woods | 4.1 | 4.5 | 4.6 | 5.1 | 5.4 |

- Blind, rounds 2 and 3 beat the one before in all three shots. Round 4 won the woods and lost the other two, where new trees shaded the house. Round 5 let the sun back in and won all three against the best so far.
- Preservation passed at rounds 4 and 5. Round 2 failed, with a root through Thalbern's boot. Roots now keep clear of where he stands.
- Blind against the version the game plays, the finished build won all three shots, both as the closer match to the paintings and as the better game.

Passing at round 5: the cottage front, the cottage at an angle, the cottage behind the forked oak, and the slab path.

Still failing: the roof's moss, the dapple on the front, the bush, the oak's roots, the packed gear up close, the tree crowns and the turf.

## Cost

`scripts/stage-verify.ts`, every camera in both encounters, with the cast and motion.

| Tier | Slowest | Most calls | Most triangles | Lowest light |
|---|---|---|---|---|
| Balanced | 41.5 fps, woods | 104 | 1.52M | 118 |
| High | 29.0 fps, porch | 108 | 1.92M | 118 |

## Remaining flaws

- Tree crowns are thick clumps of leaves of one size. They need layered sprays with gaps, and light coming through them.
- The bough over the porch roof reads as a sheet of scales. It needs separate twigs.
- The oak's roots look laid against it. They should run out of the trunk.
- Thin blades of grass break into bright dots far off.
- The bedroll and quiver look smooth up close.
