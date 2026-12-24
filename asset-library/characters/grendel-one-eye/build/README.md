# Grendel One-Eye

Grendel One-Eye, a fence at the hidden market in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. They cost no money.

The front was painted from their own card, `public/stage/fixtures/welcome-to-kordavos/grendel-one-eye-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 73,999 | 3.23 MB | 4096 | `950ec6683ae07b17d4a79c7fe65ed904abdc603853276797cf83cc3b60f1d53c` |
| `lod1.glb` | 27,000 | 1.20 MB | 2048 | `51b8dee693a8abe6689dc265cc849f79ecb46529c1dd63e2464071c5947040e3` |
| `lod2.glb` | 7,889 | 0.43 MB | 512 | `213ce84fe6e145551ea7d1ad1b0a98618639fc69702affce45de7b68772d1b2c` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

Plays `grendel-one-eye` in `labyrinthine-stalls`.

## What they added to the method

- `touch`: the red mantle was painted again from above each shoulder, where grey patches showed.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh grendel-one-eye
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/grendel-one-eye/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 90 of 3,657 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 16 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 2 over a limit: a 19.1° kink where Run repeats and the foot goes 12.2 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1.7 mm from the front and 1.7 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored them beside `merchant`, a figure from a paid model maker, with names hidden and the order swapped. One put them first, 70% sure and one called it a tie, 55% sure. The first gave 8, 6, 6, 5, 6 for face, body, clothes, hands and finish against 6, 7, 8, 4, 7. The second gave 8, 7, 7, 5, 6 against 5, 7, 7, 5, 6. John has not yet looked at it.

Known faults:

- The coat tails and the red panel are flat, smooth sheets with hard edges, seen best from behind.
- A small pale smear is left at each side of the collar.
- The raised hand has nothing in it.
- The face does not move in speech.
