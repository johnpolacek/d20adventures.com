# Opus 5.6's Kordavos docks

2026-12-24. A fresh build of the docks, whole and after the drake has been through them. It stands beside the current version in the Asset Library. The game still plays the current one until John picks.

## What it is

- The Star of Faelendar lies at her berth in late sun, with a gilded prow, carved sides, lateen and square sails and full rigging.
- Stone arcades, a round tower and more ships close the harbour in. Cranes, tents, sheds and stacked cargo fill the quay.
- After the drake, the deck's round hatch is a torn iron ring with bent bars. Its green paint flakes, acid lies in pools and the sails hang in strips.
- The cage in the hold and the chest by it are whole in one version and melted in the other.
- `asset-library/alternatives/docks.ts` holds the look, the materials and the layout. The hatch, cage, sheds, jetty and wreckage are in `packages/stage/src/builders/dockside.ts`. The ships and houses are the riverfront's.
- `scripts/stage-textures-dock.mjs` makes the painted deck, and `scripts/stage-textures-carving.mjs` the carving.
- Marks, cameras, solids and the plan match the version in play. `asset-library/docks.test.ts` checks this.

## Changes outside the place

- The riverfront shares its ships and cargo (`quayships.ts`, `quayside.ts`). Torn sails now rip along their seams, and coils of rope and bales have more shape.
- The painted sky of the Opus 5.6 places can be turned, and its blue taken down (`turn` and `pale` in `harvest-fair-look.ts`).
- The far round towers no longer show a gap under the roof (`fairTower` in `fair.ts`).

## Scores

Scored against the encounters' own art, which the page already shows. A fresh judge each round. The bar is 8, and five rounds and a polish did not reach it.

| Shot | First pass | Round 1 | 2 | 3 | 4 | 5 | Polish |
|---|---|---|---|---|---|---|---|
| The quay | 5.3 | 6.2 | 6.0 | 6.4 | 6.4 | 6.6 | 7.2 |
| The standoff | 4.7 | 5.3 | 5.7 | 5.4 | 5.5 | 5.6 | 6.5 |
| The hatch | 4.7 | 3.9 | 5.1 | 6.1 | 6.8 | 6.2 | 6.5 |

- Rounds 2 and 4 were judged worse than the best before them and were not kept as they stood.
- The finished build beat round 3, the best kept until then, on all three shots. It passed preservation.
- The quay passes all four critical features. The standoff misses the wet planks catching gold light. The hatch misses the torn riveted ring with its bent grating.

Blind against the version the game plays:

| Shot | Closer to the painting | The better game |
|---|---|---|
| The quay | Opus 5.6 | Opus 5.6 |
| The standoff | Opus 5.6 | Opus 5.6 |
| The hatch | Opus 5.6 | Opus 5.6 |

The final judge's worst flaw here was the ship's bow, which leans so steeply that she looks warped and jammed against the quay.

## Cost

`scripts/stage-verify.ts`, every camera of the five encounters, with the cast and motion. Other work shared the Mac.

| Encounter | Tier | Slowest | Most calls | Most triangles | Lowest light |
|---|---|---|---|---|---|
| Arrival at the docks | Balanced | 43.5 fps | 212 | 2.04M | 92 |
| | High | 41.8 fps | 224 | 2.08M | 102 |
| Mystery cargo | Balanced | 59.8 fps | 238 | 2.23M | 45 |
| | High | 39.0 fps | 242 | 2.23M | 49 |
| The beast escapes | Balanced | 37.2 fps | 188 | 1.88M | 106 |
| | High | 41.7 fps | 195 | 1.91M | 111 |
| The aftermath | Balanced | 54.4 fps | 133 | 1.65M | 131 |
| | High | 42.6 fps | 200 | 1.93M | 135 |
| An invitation | Balanced | 53.4 fps | 182 | 1.86M | 135 |
| | High | 36.1 fps | 186 | 1.86M | 138 |

- One hero is hidden from the harbour camera in two encounters, so the light on them there was not measured.

## Remaining flaws

- The gilding on the bow is thin. It wants deep carving, not lines laid on.
- The city past the harbour is pale and flat, with repeating blocks under the haze. A thinner haze on the wrecked docks lost to this one, blind. It wants more shape in the far towers, not less haze.
- The standoff's planks are too orange and too dry. The near hull ends in a clean diagonal cut.
- The torn lip of the hatch is faceted, and the rust flakes lie like confetti.
- The rowing boats are near copies of each other, and the coils of rope are perfect rings.
