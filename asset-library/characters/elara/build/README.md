# Elara Antonov

Elara Antonov, Joran’s sister, in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. She cost no money.

The front was painted from her own card, `public/stage/fixtures/welcome-to-kordavos/elara-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 55,999 | 1.90 MB | 4096 | `366d36f58a66444a7a3832bf98bd73ba076f3fb42c8bb026ab18c5f7924e185c` |
| `lod1.glb` | 20,600 | 0.81 MB | 2048 | `e41feb2e7d8f70486f5994b12e9d6669d412070c754d1dd59277803d10df9a19` |
| `lod2.glb` | 6,089 | 0.38 MB | 512 | `f7aaf6e75256f618eb93d6e3bd9e708d22d64e2a9e92194468e30d4f6e8355eb` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

Plays `elara` in `morning-at-the-dragonbone`.

## What she added to the method

- `arm.join`: the end of each bare forearm runs in under the hand’s skin, bends with it and takes one colour with it, so no rim shows at the wrist.
- `arm.hand` 0.85 and `arm.young` 0.85: smaller, smoother hands.
- `touch` with `skirt-front`, `skirt-back`, `skirt-left` and `skirt-right`: the skirt was painted again as real cloth, a side at a time.
- `body.ragged` [46, 26]: the long hem is cut straight where its painted edge rounds in.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh elara
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/elara/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 104 of 3,924 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 9 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 7 over a limit: a 19.1° kink where Run repeats and the foot goes 11.4 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 0.9 mm from the front and 1. mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored her beside `larya-kinswoman`, with names hidden and the order swapped. One called it a tie, 55% sure and one put `larya-kinswoman` first, 55% sure. The first gave 8, 7, 7, 4, 6 for face, body, clothes, hands and finish against 7, 7, 8, 4, 6. The second gave 8, 7, 6, 4, 6 against 7, 7, 7, 5, 6. Before that: 0 to 2 beside `townswoman`, then 0 to 2 beside `townswoman`, then 0 to 2 beside `townswoman`, then 0 to 2 beside `townswoman`, then 0 to 2 beside `townswoman`, then 0 to 2 beside `wollandora`, then 0 to 2 beside `townswoman`. Some of what the judges named was mended after each. The rest is listed below. John has not yet looked at it.

Known faults:

- Her hands are coarse from close by, and the scroll tube sits against her palm more than it is gripped.
- Her hair hangs as one sheet and does not swing. A thin line crosses it at the back.
- Her boots are soft in shape.
- The face does not move in speech.
