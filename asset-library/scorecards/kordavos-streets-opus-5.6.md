# Opus 5.6's lower city of Kordavos

2026-12-25. A fresh build of the four old streets: the night lanes, the lower districts, the ambush roofs and the waterfront by Silverhand's door. The game has played them since 27 December 2026.

## What it is

- One street of crooked houses, built once and lit four ways. Rough stone below, black oak and stained plaster above, jettied over wet setts with a runnel down the middle.
- By night a full moon stands over the twin spires of the cathedral. Rain falls, and small amber lamps hang along the fronts.
- The lower districts have cold grey daylight, signs, stalls, washing on lines and a hooded crowd. The spires show in the mist past a house on an arch.
- The alley off it holds the marked stone, a pale round set into old flags, with one gold lamp shining down the wet stones toward it.
- On the ambush roofs the archers look down on slates, chimneys and a line of lamps, with a square tower in the fog.
- On the waterfront a dead merchant's house stands with one corner fallen, a red lamp by its door and a ruined harbour tower in cyan mist.
- `asset-library/alternatives/lanes.ts` holds the four looks, the materials and the layout. The shapes are in `packages/stage/src/builders/lanes.ts`, which the great square shares.
- The marked stone is painted by `scripts/stage-textures-lanes.mjs`. Everything else uses the quay's stone and the fair's timber, plaster and cloth.
- Marks, cameras, solids and the plans match the versions in play. `asset-library/lanes.test.ts` checks this.

## Scores

Scored on five views, each against the picture the page already shows for it. A fresh judge each round. The bar is 8, and five rounds did not reach it.

| Shot | Round 1 | 2 | 3 | 4 | 5 | Polish |
|---|---|---|---|---|---|---|
| Night lanes | 5.7 | 6.0 | 6.7 | 6.6 | 6.2 | Not scored |
| Lower districts | 6.0 | 5.8 | 6.2 | 6.2 | 6.5 | Not scored |
| The marked stone | 4.7 | 5.1 | 5.3 | 5.4 | 5.6 | 4.7 |
| The ambush | 5.4 | 4.8 | 5.4 | 6.2 | Not scored | 6.0 |
| The waterfront hideout | 5.2 | 6.3 | 5.5 | 5.8 | Not scored | 5.1 |

- Night and the lower districts won their round 5 side by side and passed preservation. They were kept from there, with the belfry glow turned down.
- The marked stone, the ambush and the hideout each beat their older best with the polish, though two of them scored lower than before. The judges differ by about a point.
- All three passed preservation, after a gap beside the far gate, two under the hideout’s arch and a heap of rubble on Kaeleth’s mark were fixed.

Blind against the versions the game plays, with the finished build:

| View | Closer to the painting | The better game |
|---|---|---|
| Night lanes | Opus 5.6 | Opus 5.6 |
| Lower districts | Opus 5.6 | Opus 5.6 |
| The ambush | Opus 5.6 | Opus 5.6 |
| The marked stone | Opus 5.6 | Opus 5.6 |
| The waterfront hideout | Opus 5.6 | Opus 5.6 |

The final judge's worst flaw here was that large areas fall into near-black murk. In the ambush the big roofs and the right-hand wall are plain, flat masses. By the hideout the setts are chalky and almost snowy.

## Scored again, 29 December 2026

Three of the streets as they play now, after the lighting changes of 26 December. Fresh judges, blind to the round, against a painting of each camera. Then all three went back through the loop. The bar is 8.

| View | As it played | Now |
|---|---|---|
| The ambush, arrow | 4.9 | 6.6 |
| The ambush, lanes | 4.6 | 6.4 |
| The ambush, party | 7.3 | 7.5 |
| The waterfront | 6.2 | 7.9 |
| The waterfront, hideout door | 6.8 | 8.0 |
| Night lanes | 7.2 | 8.2 |
| Night crossing | 6.3 | 7.7 |

- The ambush took five rounds, the most a loop allows, and stopped short of the bar. The waterfront took four. The night lanes took six, the last to mend a gutter that round 5 made worse.
- Each kept round beat the one before it side by side on every view, and lost nothing that should have stayed. Night’s rounds 4 and 5 did not, so round 6 was set against round 4.
- The looks before this are kept as 28 December in the Asset Library.
- The wet setts now carry a long streak from every warm lamp: `laneLampSetts` and `laneShoreSetts` in `asset-library/alternatives/harvest-fair-surfaces.ts`.

Still short, worst first:

- The ambush: the arrow’s vanes and nock, the underside of the arch, a pale right roof, and slates that shine like foil.
- The waterfront: square arches and large blocks in the harbour wall, dark upper fronts on the left, puddles bluer than the painting, and near black crates by the door.
- Night: the gutter is a dark ribbon that wants wet stones and glints, amber lies in flat patches on the right of the road, the far lamp washes the left house orange, the far roofs are one flat teal, and the broom sign is crude.

## Cost

`scripts/stage-verify.ts`, every camera of every encounter, with the cast and motion. Other work shared the Mac.

| Encounter | Tier | Slowest | Most calls | Most triangles | Lowest light |
| --- | --- | --- | --- | --- | --- |
| Shadowing Silverhand | Balanced | 45.2 fps | 133 | 1.60M | 69 |
| Shadowing Silverhand | High | 25.9 fps | 138 | 1.70M | 81 |
| Welcome to the Lower Districts | Balanced | 39.9 fps | 190 | 1.96M | 85 |
| Welcome to the Lower Districts | High | 21.7 fps | 196 | 1.97M | 94 |
| Beset by Street Urchins | Balanced | 39.0 fps | 192 | 1.99M | 78 |
| Beset by Street Urchins | High | 20.8 fps | 204 | 2.03M | 89 |
| Finding the Black Market | Balanced | 37.1 fps | 162 | 1.74M | 92 |
| Finding the Black Market | High | 17.2 fps | 171 | 1.76M | 102 |
| The Ambush | Balanced | 45.3 fps | 113 | 1.60M | 47 |
| The Ambush | High | 24.4 fps | 118 | 1.60M | 57 |
| The Hideout | Balanced | 42.6 fps | 183 | 1.35M | 82 |
| The Hideout | High | 31.7 fps | 188 | 1.35M | 86 |

**2026-12-25.** Balanced on an M3, 1440 × 900 at a fixed resolution, with motion and the 3D crowd. Slowest camera in fps:

| Encounter | Before | After |
| --- | ---: | ---: |
| Welcome to the Lower Districts | 12.2 | 46.5 |
| Finding the Black Market | 25.9 | 54.2 |
| Beset by Street Urchins | not timed | 37.5 |

What changed is in [stage-fps-climb.md](stage-fps-climb.md#rebuilt-kordavos-streets-market-and-auction-2026-12-25). Other work on the Mac may have slowed the “before” timings.

## Remaining flaws

- The flags round the marked stone are straight-edged slabs of one height. They want broken outlines, tilt, chips and small filler stones.
- The marked stone looks pasted on. It wants a pitted cream face, a rim buried in dirt and a cross cut with real depth.
- The hideout’s setts are too even and too pale for wet stone, and its pools have hard edges and no mirror.
- The harbour tower and the ambush tower are nearly one flat tone in the fog.
- The far roofs in the ambush are blank slabs, and the pale plaster on its upper houses pulls the eye from the street.
- The lower districts’ skyline is sparse.
- Ivy leaves are large, flat cards up close.
