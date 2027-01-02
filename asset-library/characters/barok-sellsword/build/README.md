# Barok’s Woman

A sellsword in patched leather behind Barok Redbeard in the Clan Conflict of Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-23. She cost no money.

Her front was painted from her own card, `public/stage/fixtures/welcome-to-kordavos/photoreal/barok-sellsword-front.webp`, so no candidates were painted. The upright collar on her steel shoulder was left off, because it hid her jaw from the side.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 55,999 | 2.37 MB | 4096 | `8b1e8020a7e8b21b822db78009b433d304478899b4ca83c646acdd5410a8cdc7` |
| `lod1.glb` | 20,600 | 1.04 MB | 2048 | `ea10357526de24a37edda8e9b67c382a786e2b5c99648b5db4697f5fe411b17d` |
| `lod2.glb` | 6,090 | 0.49 MB | 512 | `9a34c0693e8635fd835f8654e82483e4e21b6d9f81c3cc70ab148ad1399a419b` |

Clips: Idle, Walk, Talk, Run, Hit, Fall, Sword Idle, Swing, Block, Sidestep.

## What she added to the method

- `right`: a painting of her other side, since one shoulder is steel and one is leather.
- `steel.light`: grey wool and mail are the colour of steel, and stay dull beside it.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh barok-sellsword
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/barok-sellsword/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 115 of 3,858 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes |
| Weapons | Swing and Sword Idle pass. In one frame of Block the blade goes 16 mm into her head |
| Arms | 11 over a limit. `merchant` has 15, Larya 19 and Barok 29 |
| Legs | A 19.1° kink where Run repeats, and she goes 9.5 cm below the ground in Fall. She slides 2 to 5 cm a step |
| Outlines against the pictures | The front, the back and the back of the head are within the limit. The left is 1 mm over it, the front of the head 1 mm and the left of the head 4 mm |
| `stage-verify`, all the shots of the scene | Passes, the standoff and both side shots |

No blind judges have scored this figure, and John has not yet looked at it.

Known faults:

- Her face does not move when she talks.
- Her club stays at her belt, even in a blow.
- The purple patch on her leather shoulder shows twice from the side, once from each picture.
- The scene text gives Barok’s people Blackthorn ribbons on their sleeves. Her card has none, so she has none.
