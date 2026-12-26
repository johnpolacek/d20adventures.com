# Hooded local

A hooded woman of the poor quarter in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. She cost no money.

The front was painted from her own card, `public/stage/fixtures/welcome-to-kordavos/hooded-local-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 58,999 | 2.10 MB | 4096 | `e7edde3fd8a0ad6176d0856535ad7dacb122e1d7f3341766e797b285224de41a` |
| `lod1.glb` | 21,500 | 1.09 MB | 2048 | `a537db8989ac036d73573eeece178fdc93c1a07d2d11c67e312f2e2eb968bbe5` |
| `lod2.glb` | 6,339 | 0.42 MB | 512 | `a16ec7606dcd3edf2187e6af831b043a2da747d9eac7265830f91718230a9abe` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

Plays `hooded-local` in `finding-the-black-market` and `welcome-to-the-lower-districts`.

## What she added to the method

- The basket hangs from her raised left forearm, held level.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh hooded-local
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/hooded-local/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 158 of 3,621 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 13 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 4 over a limit: a 19.3° kink where Run repeats and the hips goes 8.8 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 0.9 mm from the front and 1. mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored her beside `townswoman`, with names hidden and the order swapped. Both put `townswoman` first, 80% and 85% sure. The first gave 6, 6, 7, 5, 5 for face, body, clothes, hands and finish against 8, 7, 7, 6, 7. The second gave 6, 6, 6, 5, 5 against 8, 7, 7, 6, 7. Before that: 0 to 2 beside `townswoman`. What the judges named was mended after each. John has not yet looked at it.

Known faults:

- There are dark gaps between the face and the hood, where the hair ends.
- The handle of the basket lies on the sleeve and does not press into it.
- The hand over the basket holds nothing.
- The face does not move in speech.
