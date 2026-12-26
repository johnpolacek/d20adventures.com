# River Sailor

A patron of the Dragonbone Inn and the Silver Serpent Tavern in Welcome to Kordavos. He sits in both. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-23. He cost no money.

His front was painted from his own card, `public/stage/fixtures/welcome-to-kordavos/photoreal/patron-sailor-front.webp`, which shows him on a stool. He was painted standing, at 1.8 m, and is seated again by a clip. His sash was taken out of the side picture and the back, where it was drawn in another place.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 62,000 | 2.79 MB | 4096 | `bd1481f31658c2d9d829c37c960e5672551ca08632db80f4a5afe17ed6611b2e` |
| `lod1.glb` | 22,399 | 1.50 MB | 2048 | `b7c496952c4c3323a534d3bcdfa3978166892b41563cd09d8d3ce9708384dd8a` |
| `lod2.glb` | 6,590 | 0.58 MB | 512 | `7a436d8c00dffd9143b2190a57a2e386421eeb1e8fe5ceb5a4217d19d4ea5a4e` |

Clips: Idle, Walk, Talk, Run, Hit, Fall, Sword Idle, Swing, Block, Sidestep, Seated.

## What he added to the method

- `leg.melt`: how softly the legs grow together at the top. Trousers need far more than legs that come out from under a hem. Without it there was a black gash between his thighs.
- `arm.sink`: draws the shared hand’s wrist in, so its rim hides inside a bare forearm.
- `gear` with `hand`: his tankard, its handle and the ale are fixed in his left hand.
- `pose.seat`: he sits 1.389 m tall.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh patron-sailor
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/patron-sailor/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 207 of 3,753 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 11 clips |
| Weapons | Passes, Sword Idle, Swing and Block with a sword |
| Arms | 23 over a limit, at both shoulders in most clips, as `merchant` and Barok are |
| Legs | 2 over a limit: Run has a 27.8° kink where it repeats, and his head goes 9.1 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1.3 mm from the front and 1.4 mm from the side. The head’s outline is 6.1 mm off from the side, over the limit of 6, at his cap |
| In play, `look=play` | Sits right on his own stool in both of his encounters |

Two blind judges scored him beside `silas`, a figure from a paid model maker, with names hidden and the order swapped. Both put him first, 57% and 60% sure. The first gave 8, 7, 6, 6, 5 for face, body, clothes, hands and finish against 5, 6, 8, 5, 6. The second gave 8, 7, 6, 6, 6 against 5, 7, 7, 4, 6. They named a black gash at the crotch and a smeared sash, which were mended after. John has not yet looked at it.

Known faults:

- His face does not move when he talks.
- The tankard looks stuck to his fist from close by.
- His waistcoat stands off the shoulder as a hard ledge with a dark slot under it.
- The stripes break into a plain cream patch on top of each sleeve.
