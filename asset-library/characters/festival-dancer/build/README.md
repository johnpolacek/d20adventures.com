# Festival dancer

A dancer at the Harvest Festival, in orange wool with a wreath of plaited wheat. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. She cost no money.

John chose her from a written idea. She has no card, so the front was painted from a new drawing, `refs/candidate.png`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 56,000 | 2.41 MB | 4096 | `77265f082a03933bb8a3f18ada2ca70bdcda13e2379da764306c7b33db8fadc4` |
| `lod1.glb` | 20,599 | 0.99 MB | 2048 | `96f139a7c71c588c65e99437d46ffc87e54e279cd727b27d9fef65ffe0c39866` |
| `lod2.glb` | 6,090 | 0.37 MB | 512 | `d187726496814efd7682573253f4008ab62fffa301e04abc84df733a15b54edf` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

She stands and walks in the crowd of `the-harvest-festival` and `clan-conflict`, near by as this figure and far off as a flat picture of it (`pipeline/crowd-cards.mjs`).

## What she added to the method

- The knot at her nape is mended by the `nape` touch, which is meant for hair behind the neck.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh festival-dancer
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/festival-dancer/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | 128 of 3,847 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights, clips, weapons, review | Pass, with no weapon clips to check |
| Arms | 9 over a limit, at the shoulders in most clips, as `merchant` is |
| Legs | 5 over a limit |
| Head against the pictures | Within 0.8 mm from the front and 1 mm from the side |
| In the festival | Seen near and far in both scenes |

One blind judge scored her beside `townswoman`, with names hidden and the order drawn by lot. The judge put `townswoman` first, 58% sure: 8, 7, 8, 6, 7 for face, body, clothes, hands and finish against 8, 8, 8, 7, 8. She stays, since the camera meets her in a crowd. John has not yet looked at her.

Known faults:

- The oak leaves are flat paint on the hair, and the plaited wheat has little relief.
- The pouch hangs from a stub of a loop.
- A small dark sliver of the hem stands out behind.
- The face does not move in speech.
