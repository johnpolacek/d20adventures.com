# Sister Danica

Sister Danica, who keeps the Old Grand Library in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. She cost no money.

The front was painted from her own card, `public/stage/fixtures/welcome-to-kordavos/sister-danica-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 53,000 | 2.01 MB | 4096 | `7d7b4b9210ad776029eaf753b5115d267bbae915677c7c7f855040158cae8a24` |
| `lod1.glb` | 19,700 | 0.84 MB | 2048 | `acfeeba4c270bbca91127083fb766bb667c370b886f01a0f5ecb4a11ecd99bd9` |
| `lod2.glb` | 5,839 | 0.35 MB | 512 | `a02e9df0ea4b93b72bb7c2f91b6a30d2c15d8818847611b3b33605b35eb8a216` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

Plays `sister-danica` in `the-dust-settles` and `the-old-grand-library`.

## What she added to the method

- The body starts well up inside an open neck. Its top is drawn in, and made a groove round the neck when it started lower.
- `head.level`: the crease where head and neck meet is smoothed away on an open neck.
- `pose.stance`: the feet stand closer, so the robe is not pulled wide.
- `touch`: the shoulders and collar were painted again from above.
- `touch` with the four `skirt` names: the robe was painted again as real cloth.
- `arm.hand` 0.84 and `arm.young` 0.85: smaller, smoother hands.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh sister-danica
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/sister-danica/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 63 of 3,717 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 11 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 7 over a limit: a 19.3° kink where Run repeats and the foot goes 11.2 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 0.9 mm from the front and 1.2 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored her beside `sister-mira`, a figure from a paid model maker, with names hidden and the order swapped. Both put `sister-mira` first, 55% and 55% sure. The first gave 7, 7, 6, 5, 7 for face, body, clothes, hands and finish against 6, 7, 8, 4, 5. The second gave 8, 7, 6, 5, 7 against 7, 7, 8, 6, 5. Before that: 0 to 2 beside `sister-mira`, then 0 to 2 beside `sister-mira`, then 1 to 1 beside `borina`, then 0 to 2 beside `lyra-scholar`, then 0 to 2 beside `lyra-scholar`, then 0 to 2 beside `townswoman`, then 0 to 2 beside `townswoman`, then 0 to 2 beside `townswoman`, then 0 to 2 beside `sister-mira`, then 0 to 2 beside `wollandora`, then 0 to 2 beside `townswoman`. Some of what the judges named was mended after each. The rest is listed below. John has not yet looked at it.

Known faults:

- Her braid is part of the robe and does not swing.
- Her hands hang open. On her card they are folded.
- Her fingers are soft and roughly shaped from close by.
- The folds of her robe are even, and its trim is painted, not raised.
- Her shoes are large under the hem.
- The face does not move in speech.
