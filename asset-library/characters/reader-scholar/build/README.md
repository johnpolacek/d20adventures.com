# Old Scholar

The old scholar who reads in the Old Grand Library in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. They cost no money.

The front was painted from their own card, `public/stage/fixtures/welcome-to-kordavos/reader-scholar-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 64,999 | 2.24 MB | 4096 | `a3fbc104cbf496878d820201ec30222ec3b7b224db784bda58b3997cd6a2494c` |
| `lod1.glb` | 23,299 | 1.18 MB | 2048 | `929c90b0f97c5de8347c9849b9fb4bd03c6c192bb1d0ee94cabf439518e3b1ee` |
| `lod2.glb` | 6,836 | 0.48 MB | 512 | `7dcd5581f117e725ac89b495370f53a34dbb7e213370e0e8da4e14d9a45997ae` |

Clips: Idle, Walk, Talk, Run, Hit, Fall, Seated.

Plays `reader-scholar` in `the-old-grand-library` (sitting).

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh reader-scholar
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/reader-scholar/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 341 of 3,954 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 7 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 15 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 3 over a limit: a 27.5° kink where Run repeats and the hips goes 11.3 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1.1 mm from the front and 1.2 mm from the side |
| In play, `look=play` | In the Old Grand Library they sit at the long table and read, seen from both sides. |

Two blind judges scored them beside `silas`, a figure from a paid model maker, with names hidden and the order swapped. One put them first, 57% sure and one put `silas` first, 55% sure. The first gave 8, 7, 7, 6, 6 for face, body, clothes, hands and finish against 6, 7, 7, 5, 6. The second gave 8, 7, 6, 6, 6 against 6, 7, 7, 5, 6. Before that: 1 to 1 beside `silas`. What the judges named was mended after each. John has not yet looked at it.

Known faults:

- The book is four flat pieces, and it dips into the robe when they stand with an arm down. Seated, as in the library, it is clear of them.
- The top of the beard still shows as a faint edge on the cheek in some light.
- The face does not move in speech.
