# Opus 5.6's Dragonbone Inn

2026-12-24. A fresh build of the inn for its evening, its visitors and the next morning. It stands beside the current versions in the Asset Library. The game still plays the current ones until John picks.

## What it is

- A Valkaran drinking hall under the wyrm's own ribs. The beast's back hangs beneath the beams, and its neck comes down the chimney to the skull over the fire.
- John asked for a packed house, like the inn in a well-known film, and for square, solid tables. Forty-three patrons sit elbow to elbow in the evening and six in the morning.
- `asset-library/alternatives/wyrm-hall.ts` holds the looks, the materials and the lights. `wyrm-company.ts` seats the patrons, who are figures already on the shelf, dyed and hatted.
- `packages/stage/src/builders/wyrmhall*.ts` holds the shapes. `scripts/stage-textures-wyrm.mjs` makes the textures. `asset-library/props/wyrm-skull` is the skull, built in local Blender.
- Marks, cameras, solids and the plan match the set. `asset-library/wyrm-hall.test.ts` checks this.

## Scores

Scored against the inn's own paintings (`public/stage/paintings/dragonbone-inn`). A fresh judge each round. The bar is 8, and five rounds did not reach it.

| Shot | Round 0 | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|---|
| Room | 6.0 | 5.7 | 5.6 | 5.9 | 6.3 | 5.9 |
| Hearth | 6.1 | 5.4 | 5.7 | 5.3 | 5.5 | 5.6 |
| Table | 4.9 | 6.1 | 6.1 | 6.2 | 6.8 | 6.2 |

- Blind, round 5 beat the best earlier round in all three shots.
- Blind against the version the game plays, the finished build won all three shots, both as the closer match to the paintings and as the better tavern.
- Round 5's preservation check failed on an oval gap in a shadow by Branka's feet. The light was moved afterwards and the gap falls on lit floor. The finished frames were compared with the current build but not scored again.
- The morning has no painting and is not scored.

Still failing: the pools of light on the floor, the smoked ceiling, the hearth as the brightest thing in the room, the chimney, the fire and the lantern's pool.

## Cost

`scripts/stage-verify.ts --interior`, every camera with the cast and motion. Measured again on 2026-12-25, after the innkeeper's greeting moved to the door and the story's figures were made anew. Other work shared the Mac.

| Tier | Slowest | Most calls | Most triangles |
|---|---|---|---|
| Balanced, two evenings | 40.5 fps | 261, the whole room | 1.64M |
| High, two evenings | 29.0 fps | 269, the whole room | 1.68M |

Light on every speaker is 66 or more. The south table made way for the greeting, and a settle by the wall seats two of its guests. The story's own people throw lamp shadows only within 4.8 m of the camera, which keeps the full room inside 300 calls. The empty back room has no shadow-casting lamp, so the interior check marks it.

## Remaining flaws

- The fire is small and lights too little of its own firebox. It needs a layered flame and deeper embers.
- The chimney's stones sit a little far apart in smooth mortar.
- The dye on some patrons' clothes stops short at the sleeves and hems.
- A person's shadow can show a hard oval at their feet under a point light. This is in `three-kit/capsule-shadows.ts` and shows in the current inn too. A figure whose bounds reach below its soles sinks its shadow capsule into the floor. The fix is to start the capsule at the ground the figure stands on.
