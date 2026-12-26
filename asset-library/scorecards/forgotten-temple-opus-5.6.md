# Opus 5.6's Forgotten Temple

2026-12-25. A fresh build of the Forgotten Temple. The game has played it since 2026-12-26. Codex 6’s temple stays in the Asset Library beside it.

## What it is

- A cold marble hall. Eight pillars are carved as ancient oaks, with roots, furrowed bark and leaves. Their boughs carry the ribs of the vault.
- The vault is painted with the heavens on cracked blue plaster. The great signs, their frames and the stars are worn gold leaf. The constellations are the ones the set first laid out.
- Five arches of leaded alabaster down each side, each with a sign in its ring. A great window fills the far wall behind a carved oak. Beams of daylight cross the mist from the left.
- An altar on three round steps, with a carved tree at each corner, six signs and silver runes. Its top has a worn hollow, and the last line of runes is chiselled away.
- The Key hangs over the altar where the set puts it.
- `asset-library/alternatives/temple-look.ts` holds the look, the materials and the air. `temple.ts` beside it holds the room’s lights and the layout.
- `packages/stage/src/builders/temple.ts` holds the walls, windows, vault, floor and altar. `temple-oaks.ts` beside it holds the trees.
- The marble, its wear, the gold leaf and the lit panes are finishes in `asset-library/alternatives/harvest-fair-surfaces.ts`.
- `scripts/stage-textures-temple.mjs` draws the marble, bark, leaf, gold leaf, heavens, alabaster, knotwork and runes from nothing.
- The runes and the rings round the altar are a picture since 26 December. As carved strokes they were thinner than a pixel from the party’s place, and broke into flickering specks.
- Marks, cameras and the ground each solid stands on match Codex 6’s version. The trunks are 7 m tall in the floor plan, so they give cover. Codex 6’s pillars were 5 cm, the height of the sunken slab that marks them.
- `asset-library/temple.test.ts` checks this.

## Scores

Scored on three views, each against the picture the page already shows for it. Those are pictures from the adventure, not of this room, so they set the standard and not the layout. A fresh judge each round. The bar to pass is 8 on every shot with every critical feature passing.

| Shot | First try | Round 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|---|
| Hall | 5.6 | 6.0 | 6.9 | 7.4 | 7.0 | 7.9 |
| Oak pillar | 4.9 | 5.0 | 5.6 | 6.2 | 6.5 | 7.0 |
| Altar | | 5.7 | 6.9 | 7.5 | 7.3 | 8.1 |

- It did not reach the bar. It stopped after round 5, the last allowed. The altar passed in round 5, with every feature passing.
- Two features failed in round 5. In the hall the painted vault failed narrowly, because boughs hide its signs. In the pillar view the trunk failed, for flat plates of bark and a wet shine.
- Round 4 scored lower than round 3 in the hall and at the altar, but beat it blind on all three.
- Round 5 first lost the pillar view, because a beam of light lay in front of the trunk. The two beams nearest the door were taken out, and it then beat round 4 on all three.
- Preservation passed on all three views in rounds 3, 4 and 5.
- Three things were mended after round 5 and not scored again. The sun fades out lower on the left trunks, where its edge looked like a join. The vault's gold and the silver runes are a little brighter.
- On 26 December the light was turned down for a darker, colder room, and not scored again. The scores and the cost table are of the brighter one. The hall is now lit from over the altar, with the runes as the brightest thing low down, and the mist is thicker. The darkest face in the four stagings reads 59 against a bar of 45.

Blind against Codex 6’s, which the game played then:

| Shot | Closer to the picture | The better game |
|---|---|---|
| Hall | Opus 5.6 | Opus 5.6 |
| Oak pillar | Opus 5.6 | Opus 5.6 |
| Altar | Opus 5.6 | Opus 5.6 |

The final judge's worst flaws here: trunks and walls are mid grey, so the marble does not glow, the near trunk has wet highlights, and the runes barely read as silver.

## Cost

`scripts/stage-verify.ts`, every camera of both encounters, with the cast and motion. Other work shared the Mac.

| Tier | Slowest | Most calls | Most triangles | Lowest light |
|---|---|---|---|---|
| Balanced | 25.4 fps, hall | 137, hall | 2.01M | 111 |
| High | 31.7 fps, hall | 142, hall | 2.01M | 108 |

- The room uses ten lights, the most allowed. It first had twelve, and the two faintest were taken out.

## Remaining flaws

- The bark of the near trunk is wide flat plates with thin cracks. It wants deep furrows running up from the roots into the boughs.
- The bark has a wet shine. Polish belongs on the worn ridges only.
- From the door the boughs hide most of the painted vault, and its gold is dull.
- The walls read as mid grey stone. The story calls for marble that glows.
- The silver of the runes is thin and grey.
- The hacked line on the altar looks like scattered chips. Stumps of runes should show under the chisel marks.
- The wall under the two narrow windows at the far end is a plain panel, with no joints or stains.
- Mist lies as an even veil. It wants banks that drift round the roots.
