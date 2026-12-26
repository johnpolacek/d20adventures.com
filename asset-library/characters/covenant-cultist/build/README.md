# Covenant cultist

The cultists of the Covenant in the catacombs in Welcome to Kordavos, one figure for both. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. They cost no money.

On 2026-12-26 the candle was painted again, taller and slimmer, and put in a closed fist. It had stood on an open palm, balanced on the fingertips.

The front was painted from their own card, `public/stage/fixtures/welcome-to-kordavos/covenant-cultist-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 59,000 | 2.27 MB | 4096 | `4dc923a41a4dd43b3d444f31d8f7b18dfab2fce05d43c2eca139fed9a4c3a4c5` |
| `lod1.glb` | 21,499 | 1.17 MB | 2048 | `3c29d0acbc11193cba85ccf63cfe8bb33c8bdbca16266fdc58693bd6a3c8c83e` |
| `lod2.glb` | 6,340 | 0.42 MB | 512 | `b863c8d91570c4a6b09c7596f26da5fd78fd9509a364a8780062f00c4c67a628` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

Plays `covenant-cultist` and `covenant-cultist-2` in `into-the-catacombs`.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh covenant-cultist
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/covenant-cultist/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 114 of 3,616 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 11 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 6 over a limit: a 19.1° kink where Run repeats and the head goes 8.2 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1. mm from the front and 1.2 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored them beside `townswoman`, with names hidden and the order swapped. Both put `townswoman` first, 80% and 87% sure. The first gave 6, 6, 7, 5, 5 for face, body, clothes, hands and finish against 8, 7, 7, 6, 7. The second gave 6, 6, 6, 5, 5 against 8, 7, 7, 6, 7. Before that: 0 to 2 beside `townswoman`. What the judges named was mended after each. John has not yet looked at it.

Known faults:

- The two are the same figure.
- The candle snuffer on the card is left off.
- Beside the cheeks, the hood shows a hard edge and a dark gap close up.
- The satchel touches the arm.
- The face does not move in speech.
