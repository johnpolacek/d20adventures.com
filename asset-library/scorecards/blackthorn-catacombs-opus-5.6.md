# Opus 5.6's catacombs under Blackthorn

2026-12-25. A fresh build of four places under the mansion: the powder vault, the labyrinth, the sealed door and the great hall. They stand beside the current versions in the Asset Library. The game still plays the current ones until John picks.

## What it is

- The powder vault is a low way of old stone blocks, stacked with kegs. Green light comes up it from the far mouth.
- The labyrinth is worn, swirling rock with ringed mouths. One way is dark and one glows teal. Blue crystals stand in the wall with signs cut round them.
- The sealed door is bound in iron and covered in burning signs. Their fire runs out over the floor, between heaps of broken rock.
- The great hall is a huge folded cave. A small ringed way out far off fills it with blue light.
- `asset-library/alternatives/blackthorn-catacombs.ts` holds the look, the finishes and the lamps. `packages/stage/src/builders/blackthorn-catacombs.ts` holds the shapes. `scripts/stage-textures-blackthorn.mjs` makes the one new texture.
- Marks, cameras, solids and the plan match the four sets. `asset-library/blackthorn-catacombs.test.ts` checks this.

## Scores

Scored against the adventure's own paintings. A fresh judge each round. Each painting is close to the live camera, but not from the same spot, and the judges were told so.

| Shot | Round 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| Powder vault | 4.7 | 4.7 | 5.7 | 6.2 | not scored |
| Labyrinth | 5.3 | 5.7 | 5.8 | 6.3 | 6.6 |
| Sealed door | 6.1 | 6.4 | 6.4 | 6.2 | not scored |
| Great hall | 5.2 | not scored | not scored | 6.0 | not scored |

- From round 2 each frame met the one before it in a blind pair, and only frames that did not lose were scored. The great hall lost in rounds 2 and 3.
- All four won round 4. Only the labyrinth won round 5, so the finished build keeps its round 5 and the other three places' round 4.
- No shot reached 8. Five rounds is the limit, so scoring stopped there.
- The preservation check passed the powder vault in round 4 and the labyrinth in rounds 4 and 5. It failed the sealed door for a pale bar at the sill and the great hall for steps in the far arch. Neither had been named to the judge as a change.
- After the last scores, two lamps in the great hall moved to stand before the undead, who were too dark. The crystals in the labyrinth were closed at the tips and given three blues, and the broken rock's grain was made one size. None of that was scored.
- Blind against the version the game plays, the finished build won all four shots, as the closer match to the paintings and as the better finished game.

## Cost

`scripts/stage-verify.ts`, every camera with the cast, with the light count of a room. Other work shared the Mac.

| Tier | Slowest | Most calls | Most triangles |
|---|---|---|---|
| Balanced | 55.3 fps, Eamon at the sealed door | 205 | 1.67M |
| High | 44.4 fps, the party in the powder vault | 210 | 1.92M |

Light on every speaker is 49 or more. Each room has 10 lights or fewer.

## Remaining flaws

- The powder vault is cut short by a flat wall behind its arch. Its floor needs pools that mirror the green light, and the near part should fall to black.
- The bright mouth of the labyrinth is a hard pale pipe with a grey middle. The light should melt into the rock and catch the stones round it.
- The labyrinth's floor is one even crinkle, like wet foil. It needs broad smooth slabs, pools and ochre between.
- The crystals and signs in the labyrinth's wall look stuck on, not grown and cut.
- A tan bar shows at the sill of the sealed door, and the light on its floor lies in pale ribbons. The broken rock beside it is smooth and slab-like.
- The mouth of the great hall fills with grey white, where the painting has deep blue. The side walls are an even mid blue and the floor has no mounds.
