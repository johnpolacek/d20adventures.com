# Vera Azimov

Vera Azimov, the dwarf who sells blades in the hidden market in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. They cost no money.

The front was painted from their own card, `public/stage/fixtures/welcome-to-kordavos/vera-azimov-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 64,997 | 2.16 MB | 4096 | `3a8d191f59522faf27da9a048b76b5c88653177163dafce28c2938ff94f04fc4` |
| `lod1.glb` | 23,799 | 1.08 MB | 2048 | `ae1a6afa36836a4ad0119228356eb74cc426949896ee9f0d906132726873097a` |
| `lod2.glb` | 6,990 | 0.50 MB | 512 | `d5902dab0013696984b38ba4f0d1dadb3cb9d56f8d47115326fb09aa13b5ac6d` |

Clips: Idle, Walk, Talk, Run, Hit, Fall, Sword Idle, Swing, Block, Sidestep.

Plays `vera-azimov` in `labyrinthine-stalls`.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh vera-azimov
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/vera-azimov/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 173 of 3,955 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 10 clips |
| Weapons | Passes, Sword Idle, Swing, Block |
| Review | Passes |
| Arms | 56 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 4 over a limit: a 25.5° kink where Run repeats and the hips goes 33.5 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1.1 mm from the front and 1.2 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored them beside `branka`, with names hidden and the order swapped. Both put `branka` first, 85% and 75% sure. The first gave 6, 6, 6, 4, 5 for face, body, clothes, hands and finish against 7, 7, 8, 6, 5. The second gave 6, 7, 6, 4, 5 against 7, 6, 8, 6, 6. John has not yet looked at it.

Known faults:

- The hands are soft, and the dagger sits loosely in the fist.
- Close up, thin seams show round the neck and the collar of the cape.
- The long back of the cape is one plain sheet.
- The story calls Vera a dwarf. The card gives pointed ears, and those are kept.
- The face does not move in speech.
