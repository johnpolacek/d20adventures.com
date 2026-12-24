# Hooded Companion

A hooded woman in green plaid who watches the room, in the Dragonbone Inn and the Silver Serpent Tavern in Welcome to Kordavos. The red line on her chin is a scar. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. She cost no money.

The front was painted from her own card, `public/stage/fixtures/welcome-to-kordavos/patron-hooded-b-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 61,999 | 2.08 MB | 4096 | `1ee1ea7adfeda7addc9a438ca163325424c7daf8648ffad36107b47c1e7a9507` |
| `lod1.glb` | 22,900 | 0.84 MB | 2048 | `ca17dff17f025739915fa8600654b6470e400f8a873ed0b38d5dc0e0c37c2e17` |
| `lod2.glb` | 6,739 | 0.38 MB | 512 | `d51b4169b8b19c9b93edf0f8c1a0edcc2e3c54b21123671937bdd5788b99b134` |

Clips: Idle, Walk, Talk, Run, Hit, Fall, Seated.

Plays `patron-hooded-b` in `an-unsolicited-opportunity` (sitting), `the-dragonbone-inn` (sitting) and `the-silver-serpent-tavern` (sitting).

## What she added to the method

- `head.hood.lined`: the inside of a hood is painted from the front close-up, with the face and the hem left out, so a green lining is green.
- The strip of face beside the hood’s edge lies in its shade.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh patron-hooded-b
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/patron-hooded-b/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 133 of 3,834 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 7 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 13 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 2 over a limit: a 19.1° kink where Run repeats and the hips goes 45.9 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1. mm from the front and 1.1 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored her beside `townsman`, a figure from a paid model maker, with names hidden and the order swapped. Both put her first, 65% and 55% sure. The first gave 7, 7, 7, 6, 5 for face, body, clothes, hands and finish against 7, 7, 6, 5, 5. The second gave 7, 7, 7, 6, 5 against 7, 7, 6, 6, 5. Before that: 0 to 2 beside `silas`, then 0 to 2 beside `lyra-scholar`, then 0 to 2 beside `silas`, then 0 to 2 beside `lyra-scholar`, then 0 to 2 beside `lyra-scholar`, then 0 to 2 beside `lyra-scholar`, then 0 to 2 beside `townsman`. What the judges named was mended after each. Both named a tear in the hem of `townsman` among its worst faults. John has not yet looked at it.

Known faults:

- A pale band shows across the inside of the hood, just over the collar.
- The hood’s edge is a little ragged beside her forehead.
- Little hair shows beside her face, less than on her card.
- The cloak hangs a little stiffly.
- When she falls, the cloak goes into the ground.
- The face does not move in speech.
