# Opus 5.6's Blackthorn corridor

2026-12-25. A fresh build of the lavish corridor, with Lord Thaddeus's guarded door halfway down it and Astrid's carved door at its end. It stands beside the current version in the Asset Library. The game still plays the current one until John picks.

## What it is

- Thirty metres of old blue-grey painted panelling, edged in gilt and slick with damp, between fluted pilasters. Paintings and hangings line it, and crystal lamps hang down the middle.
- Astrid's door stands under a low stone arch. Carved boughs climb both sides of it and meet over the top, with fine twigs, in the amber light of two wall lamps.
- Thaddeus's door carries the house's tree, grown round until its boughs and roots close in a ring.
- Cold light rakes back along the walls from the far end through haze, and the waxed oak floor mirrors it.
- `asset-library/alternatives/blackthorn-house.ts` holds the look, the finishes and the lamps, for this passage and the stair hall. `packages/stage/src/builders/blackthorn-house.ts` holds the shapes. `scripts/stage-textures-blackthorn.mjs` makes the textures.
- Marks, cameras, solids and the plan match the set. `asset-library/blackthorn-house.test.ts` checks this.

## Scores

Scored against the adventure's own paintings of the two scenes. A fresh judge each round. The painting of Astrid's door is from further back, and the corridor's from another spot in it, and the judges were told so.

| Shot | Round 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| Astrid's door | 5.8 | 6.9 | 6.9 | 7.1 | 6.9 |
| Thaddeus's door | 5.0 | 6.4 | 7.0 | 7.4 | 7.2 |

- Rounds 2 and 3 beat the frame before them in every blind pair. Round 4 lost both, mainly for warmer light and thinner haze.
- Round 5 won Astrid's door and lost Thaddeus's to round 3. Round 3's haze, gilt, crystal and lamps were put back afterwards, and two more blind pairs were run on that door. The first try lost, and the finished build won. None of that was scored.
- Neither door reached 8. Five rounds is the limit, so scoring stopped there.
- The preservation check passed on both doors in rounds 2 and 5. It failed on both in round 3, for a lamp height and a backplate the judge had not been told of and for darker people. It failed on Astrid's door in round 4, for boughs that had been grown again.
- Blind against the version the game plays, the finished build won both doors and the long view, as the closer match to the paintings and as the better finished place.

## Cost

`scripts/stage-verify.ts`, every camera of both scenes with the cast. Other work shared the Mac.

| Tier | Slowest | Most calls | Most triangles |
|---|---|---|---|
| Balanced | 58.8 fps, the guards up close | 119 | 1.44M |
| High | 43.6 fps, Astrid's door | 126 | 1.46M |

Light on every speaker is 65 or more.

## Remaining flaws

- The candle glow by Astrid's door is an even tan wash. It needs a near white core and a ragged spill.
- The grain of her door is too even and too red, its panels are plain, and the flutes beside it are too clean. The backplates of her lamps read as dark lumps.
- The haze by Thaddeus's door is a flat veil. It greys the far door and its boughs.
- The light there is too even, the gilt is a dull olive and one edge of the door's moulding is pale.
- The cut glass on the wall lamps read as flat white chips. It was made denser after the last score.
- In the long view the near walls fall almost to black and hide the hangings and the big painting on the right.
- In the close view of the guards a wall lamp fills the top corner.
