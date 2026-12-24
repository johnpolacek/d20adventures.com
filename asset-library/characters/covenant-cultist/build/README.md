# Covenant cultist

The cultists of the Covenant in the catacombs in Welcome to Kordavos, one figure for both. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. They cost no money.

The front was painted from their own card, `public/stage/fixtures/welcome-to-kordavos/covenant-cultist-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 59,000 | 2.28 MB | 4096 | `1285ca1e079b57c71234fe08bbfcfb4da1f27ddcf7219c4fa99a69a72119c8ca` |
| `lod1.glb` | 21,499 | 0.94 MB | 2048 | `0ba5e7751360d674c1394e76aede6451eecde6c4de0f43a50c3b095f0efad432` |
| `lod2.glb` | 6,340 | 0.39 MB | 512 | `08c1ca7ce2e3117b207d689682d726f8ec47a18964a70f369d9fe2780f895969` |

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
| Mesh | Fails, 127 of 3,617 sampled faces folded. `townsman` has 142 of 3,930 |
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
