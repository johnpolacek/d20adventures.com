# Thug with a moustache

One of Scarface Alaric’s hired blades, with a moustache, in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. They cost no money.

The front was painted from their own card, `public/stage/fixtures/welcome-to-kordavos/thug-b-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 59,000 | 2.32 MB | 4096 | `9166fcb779c54364c2c5554eab1cc54e95a74f181660ea081519d288735ddd1b` |
| `lod1.glb` | 21,499 | 1.02 MB | 2048 | `49b3734317f2f707d0ca5d025d6b5a57842771d34b1f9a442c349afc22fd61af` |
| `lod2.glb` | 6,339 | 0.52 MB | 512 | `62b1382f9ca04876beca672a8fff23af3273f19ca0c5e843d5d8cf14f9ac7407` |

Clips: Idle, Walk, Talk, Run, Hit, Fall, Sword Idle, Swing, Block, Sidestep.

Plays `thug-b` in `mystery-cargo`.

## What they added to the method

- `head.cover` along the hairline: long fair hair was pressed to the skull there and left a flat disc on the crown.
- `touch`: the tops of the shoulders were painted again from above.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh thug-b
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/thug-b/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 139 of 3,628 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 10 clips |
| Weapons | Passes, Sword Idle, Swing, Block |
| Review | Passes |
| Arms | 28 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 2 over a limit: a 19.1° kink where Run repeats and the foot goes 10.3 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1.1 mm from the front and 1.3 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored them beside `teamster-tunic`, a figure from a paid model maker, with names hidden and the order swapped. Both put them first, 65% and 60% sure. The first gave 7, 7, 8, 4, 6 for face, body, clothes, hands and finish against 6, 6, 7, 6, 6. The second gave 7, 6, 7, 3, 6 against 5, 7, 7, 6, 5. John has not yet looked at it.

Known faults:

- The hands are pale beside the face, and the fingers merge with the grips.
- A faint line shows where the neck goes into the collar.
- The hair has a small step beside each ear.
- The face does not move in speech.
