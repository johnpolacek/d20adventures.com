# Vera Azimov

Vera Azimov, the dwarf who sells blades in the hidden market in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. They cost no money.

The front was painted from their own card, `public/stage/fixtures/welcome-to-kordavos/vera-azimov-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 64,997 | 2.18 MB | 4096 | `4004550551281ba3dcc9ed2096d2ae08295dfd2dd2ba55758427a11b96ba3842` |
| `lod1.glb` | 23,799 | 1.09 MB | 2048 | `d705421306d112b2fd9b35167ebb0269e38eebc40e1469554c9d40ae60426969` |
| `lod2.glb` | 6,990 | 0.50 MB | 512 | `edc8966aece4f3d7b570d8c241edaf5edd1c998e4b9a1b4676504f896db36f99` |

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
