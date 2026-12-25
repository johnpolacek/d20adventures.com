# Opus 5.6's Blackthorn Ballroom

2026-12-24. A fresh build of the masquerade, with the caged drake's hall as its second set. It stands beside the current versions in the Asset Library. The game still plays the current ones until John picks.

## What it is

- A gilded arcade runs down both sides of the hall, with paintings and red drapes in its aisles and a gallery of guests over it. Great lamps hang under a painted ceiling, and three tall windows hold the moon at the far end.
- John wants busy places packed with people. From 154 to 218 masked guests stand on the floor and along the gallery. They dance in couples at the ball, ring the bard for the song, and face the stage for the speech.
- The guests are cut from cloth in code and drawn in a few draws. None is a figure from the shelf, so nobody in the crowd can be taken for one of the story's people.
- The drake's curtain is drawn back on its line in the speech. Guests scatter from the murder on theirs, and the assassin's rope hangs from the balcony after its own.
- `asset-library/alternatives/blackthorn-ballroom.ts` holds the look, the materials and the lights. `blackthorn-company.ts` holds the guests, and `blackthorn-story.ts` what the story moves.
- `packages/stage/src/builders/blackthorn-kit.ts` holds what every room of the mansion will share. `blackthorn.ts` holds this room. `scripts/stage-textures-blackthorn.mjs` makes the textures.
- `packages/stage/src/materials/polish.ts` lets a floor mirror the hall. A material asks for it with `polish`, and no other set does.
- Marks, cameras, solids and the plan match the set. `asset-library/blackthorn-ballroom.test.ts` checks this.

## Scores

Scored against the adventure's own paintings of the ball. A fresh judge each round. The bar is 8, and five rounds did not reach it.

| Shot | Round 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| Ballroom | 6.8 | 6.6 | 6.7 | 6.4 | 6.9 |
| Astrid | 6.1 | 6.0 | 6.2 | 5.6 | 5.9 |
| Stage | 6.2 | 5.6 | 5.6 | 5.2 | 5.6 |

- Blind, round 2 beat round 1 in all three shots. Round 3 won only the stage, and round 4 won Astrid and the stage.
- Round 5 narrowly lost all three to the best earlier frames, mainly because its columns were too dark. They were lightened afterwards. That last change was not scored.
- Every preservation check passed.
- Blind against the version the game plays, the finished build won all five shots, both as the closer match to the paintings and as the better finished place. The speech and the drake were compared twice. The first time their curtain stood open too soon, so the two builds showed different moments. The judge was told to ignore people, so the crowd did not count.

Still failing: the crowd's smooth cloaks and bare centre in the ballroom, the guests' cloaks and the cooler upper hall behind Astrid, and the masked crowd and its cloth before the stage.

## Cost

`scripts/stage-verify.ts --interior`, every camera of all six encounters with the cast and motion. Measured again on 2026-12-25, when the room came down from twelve lights to the ten an interior may have. Other work shared the Mac.

| Tier | Slowest | Most calls | Most triangles |
|---|---|---|---|
| Balanced | 39.9 fps, the distraction | 278 | 2.27M |
| High | 29.9 fps, the distraction | 283 | 2.32M |

Light on every speaker is 48 or more. The sky's light hardly came indoors, so it went, and one lamp under the great chandeliers does the work of two. The moon stays: without it a blind reader found the balcony and the stage's west aisle worse. With it, the room read as good as before in two views and better in four. Guests far off are drawn in plainer bodies, and only one lamp throws true shadows, to stay inside 300 calls.

## Remaining flaws

- The guests' cloaks and skirts are smooth cones. They need real falling folds and the sheen of satin.
- Their arms are tubes, their gloves mittens and their masks egg-shaped. Too many clasp their hands.
- The middle of the dancing floor stays open for the marks and the heroes' ways, so it is barer than the paintings.
- The light is even and brown before the stage. It lacks haze and a strong light from the far windows.
- The far end is a wall of curtains with two flat banners, where the paintings have depth.
- The leaves on the capitals are soft, and the gold cord and fringe are thick.
- The musicians' three chairs are empty.
- The lowered masks of Seraphina Valtor and Bishop Nicolai are not shown. Their 3D figures have no second face in either build.
