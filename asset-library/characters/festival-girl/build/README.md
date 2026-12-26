# Girl with looped plaits

A girl of nine at the Harvest Festival, her plaits looped up behind the ears. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. She cost no money.

John chose her from a written idea. She has no card, so the front was painted from a new drawing, `refs/candidate.png`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 52,999 | 2.54 MB | 4096 | `c7eace57dbbbfde5c2af28f18d9b76bd58db57422ae99f9e6fb16c06b50dbb1a` |
| `lod1.glb` | 19,700 | 1.24 MB | 2048 | `acb18524c3a00cb4e1183d89bcf882ce19c0f056540dddffb09864ed153aff11` |
| `lod2.glb` | 5,840 | 0.40 MB | 512 | `ce017c98c1897b3c956f084674309e7b8f4e96b6a49659ddc706491e58f315dc` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

She stands and walks in the crowd of `the-harvest-festival` and `clan-conflict`, near by as this figure and far off as a flat picture of it (`pipeline/crowd-cards.mjs`).

## What she added to the method

- Her arm started too high, and its round top stood over the painted shoulder as a flat grey pad. A lower `arm.shoulder` and a smaller `arm.dome` mended it, on the dyer and the dancer too.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh festival-girl
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/festival-girl/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | 108 of 3,717 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights, clips, weapons, review | Pass, with no weapon clips to check |
| Arms | 13 over a limit, at the shoulders in most clips, as `merchant` is |
| Legs | 7 over a limit, a 28.1° kink where Run repeats among them |
| Head against the pictures | Within 0.9 mm from the front and 1.2 mm from the side |
| In the festival | Seen near and far in both scenes |

One blind judge scored her beside `townswoman`, with names hidden and the order drawn by lot. The judge put `townswoman` first, 72% sure: 8, 7, 7, 4, 6 for face, body, clothes, hands and finish against 8, 8, 8, 7, 8. She stays, since the camera meets her in a crowd. John has not yet looked at her.

Known faults:

- The hands are stubby and smeared up close.
- A dark notch shows in the hair over the ear, and a faint ridge on the neck.
- She is the only child in the festival crowd, so two of her can stand near each other.
- The face does not move in speech.
