# Grandmother in a shawl

An old woman at the Harvest Festival, in a big knitted shawl of orange wool. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. She cost no money.

John chose her from a written idea. She has no card, so the front was painted from a new drawing, `refs/candidate.png`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 56,000 | 2.77 MB | 4096 | `2100bbb11e3f77557205afe116ee059526cd1c0edff9d479a4552f55e351cb85` |
| `lod1.glb` | 20,599 | 1.21 MB | 2048 | `ee4b42d24737251915f259a94e167c558772d236c2155faade4f6cb06d1fc2e4` |
| `lod2.glb` | 6,090 | 0.40 MB | 512 | `24a82b9d3a003348407eea4bd73dccda8388bd923da0bf5a0090ae049d3d197d` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

She stands and walks in the crowd of `the-harvest-festival` and `clan-conflict`, near by as this figure and far off as a flat picture of it (`pipeline/crowd-cards.mjs`).

## What she added to the method

- Her shawl covers the whole shoulder, so `left` and `right` reach `[235, 290]`, as a cape's do.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh festival-grandmother
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/festival-grandmother/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | 128 of 3,873 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights, clips, weapons, review | Pass, with no weapon clips to check |
| Arms | 22 over a limit, at the shoulders in most clips, as `merchant` is |
| Legs | 7 over a limit, a 27.6° kink where Run repeats among them |
| Head against the pictures | Within 0.9 mm from the front and 1 mm from the side |
| In the festival | Seen near and far in both scenes |

One blind judge scored her beside `townswoman`, with names hidden and the order drawn by lot. The judge put `townswoman` first, 78% sure: 8, 7, 6, 4, 5 for face, body, clothes, hands and finish against 8, 8, 8, 7, 8. She stays, since the camera meets her in a crowd. John has not yet looked at her.

Known faults:

- A dark smudge is left low on the shawl, over each upper arm.
- The hands are smeared up close.
- The pouch hangs from a stub of a loop.
- The face does not move in speech.
