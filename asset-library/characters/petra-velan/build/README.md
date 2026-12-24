# Petra Velan

Petra Velan, a shipwright in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. She cost no money.

The front was painted from her own card, `public/stage/fixtures/welcome-to-kordavos/petra-velan-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 64,999 | 2.55 MB | 4096 | `59d2b092ed88a62594072675bd6bab29bc424bd863e2ed42e28869b17f55f87b` |
| `lod1.glb` | 23,800 | 0.95 MB | 2048 | `c6d7b24501b876cbb177a12057692ddc690ee5dafb9e79240b2cec799c1d29c6` |
| `lod2.glb` | 6,989 | 0.37 MB | 512 | `51b5f6a00ba77b4b26dbdb79c5de4f9628fee907e0173bb23b4f05ebcb9472b6` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

Plays `petra-velan` in `arrival-at-the-docks` and `the-aftermath`.

## What she added to the method

- `calm` 0.5: the painted folds are read half as deep, so the apron lies flat.
- The pipe hangs at the belt and not in the hand, where it looked like a stick.
- The apron starts just under the belt, so its top edge does not show.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh petra-velan
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/petra-velan/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 113 of 3,932 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 9 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 2 over a limit: a 19.1° kink where Run repeats and the foot goes 9.2 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1.1 mm from the front and 1.2 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored her beside `townswoman`, with names hidden and the order swapped. Both put `townswoman` first, 75% and 80% sure. The first gave 7, 7, 6, 6, 5 for face, body, clothes, hands and finish against 8, 7, 7, 6, 7. The second gave 7, 6, 5, 5, 5 against 8, 7, 7, 5, 7. Before that: 0 to 2 beside `townswoman`, then 0 to 2 beside `townswoman`. What the judges named was mended after each. John has not yet looked at it.

Known faults:

- The leather apron is stiff and lies like a board.
- The trousers and the straps are painted in muddy tones.
- The plate on her shin is made at the front and back only.
- The face does not move in speech.
