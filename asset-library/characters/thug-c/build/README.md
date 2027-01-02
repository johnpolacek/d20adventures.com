# Thug with red hair

One of Scarface Alaric’s hired blades, with red hair, in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. They cost no money.

The front was painted from their own card, `public/stage/fixtures/welcome-to-kordavos/thug-c-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 56,000 | 2.39 MB | 4096 | `419d2b74cdcc5be3768e97d9d8289baecf71a5bc9266b9bf65d061d68d951678` |
| `lod1.glb` | 20,600 | 1.02 MB | 2048 | `30267b0b8dcd720d3437e043ce409f9192915a266d846cffbcfbed571ea8d033` |
| `lod2.glb` | 6,089 | 0.49 MB | 512 | `a733a16b939b92ff82e6558c19a5baeebac816ba5da30fc37a9c9bb5cfb3368b` |

Clips: Idle, Walk, Talk, Run, Hit, Fall, Sword Idle, Swing, Block, Sidestep.

Plays `thug-c` in `mystery-cargo`.

## What they added to the method

- The shared hand keeps its own colour when what lies beside it is a bracer and not skin.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh thug-c
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/thug-c/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 95 of 3,829 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 10 clips |
| Weapons | Passes, Sword Idle, Swing, Block |
| Review | Passes |
| Arms | 20 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 2 over a limit: a 19.1° kink where Run repeats and the foot goes 9.5 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 0.9 mm from the front and 1.2 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored them beside `larya-kinswoman`, with names hidden and the order swapped. Both put them first, 65% and 70% sure. The first gave 7, 6, 7, 5, 7 for face, body, clothes, hands and finish against 6, 7, 7, 5, 5. The second gave 8, 6, 7, 6, 7 against 6, 6, 7, 5, 5. John has not yet looked at it.

Known faults:

- The sleeves stand a little proud of the coat at the shoulders.
- The sword sits in the hand more than it is gripped.
- Fingers are rough from close by.
- The face does not move in speech.
