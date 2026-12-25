# Wool dyer

A wool dyer at the Harvest Festival, her sleeves blue to the forearm and her own handprints on her apron. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. She cost no money.

John chose her from a written idea. She has no card, so the front was painted from a new drawing, `refs/candidate.png`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 55,999 | 2.61 MB | 4096 | `0ee0ae336eaa450b51b75dbe5516d71d9952c0c176f25b22ca84aa7df7608fbd` |
| `lod1.glb` | 20,600 | 0.94 MB | 2048 | `63c80581f6d735c022bd5f0b1357f8a2b94118e584357068e1076d4498c95c50` |
| `lod2.glb` | 6,089 | 0.37 MB | 512 | `c48344d59a91a553469f8e057ba5bd56a121287eef3d89c36d3c45f83175b8a0` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

She stands and walks in the crowd of `the-harvest-festival` and `clan-conflict`, near by as this figure and far off as a flat picture of it (`pipeline/crowd-cards.mjs`).

## What she added to the method

- Her hem hangs to her shoes, and the hem was taken for the top of the shoe. `foot.under` came from her.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh festival-dyer
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/festival-dyer/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | 127 of 3,854 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights, clips, weapons, review | Pass, with no weapon clips to check |
| Arms | 10 over a limit, at the shoulders in most clips, as `merchant` is |
| Legs | 7 over a limit |
| Head against the pictures | Within 0.8 mm from the front and 0.9 mm from the side |
| In the festival | Seen near and far in both scenes |

One blind judge scored her beside `townswoman`, with names hidden and the order drawn by lot. The judge put `townswoman` first, 80% sure: 8, 6, 6, 7, 6 for face, body, clothes, hands and finish against 8, 8, 8, 7, 8. She stays, since the camera meets her in a crowd. John has not yet looked at her.

Known faults:

- Her skirt is narrow for the wide stance she stands in, and her feet show at the sides.
- The pouch hangs from a stub of a loop and stands off the hip from the side.
- The change from russet to blue on the sleeve is blotchy up close.
- The face does not move in speech.
