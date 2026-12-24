# Thug with red hair

One of Scarface Alaric’s hired blades, with red hair, in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. They cost no money.

The front was painted from their own card, `public/stage/fixtures/welcome-to-kordavos/thug-c-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 56,000 | 2.38 MB | 4096 | `12c974e56f81b0e42ee6089ab82f5a0146772b7d67b5f1ea6c6bd31c7ca31320` |
| `lod1.glb` | 20,600 | 1.01 MB | 2048 | `e04dfbfdd75d479c3b2476f742cd37a26a79193db2514da6beba81ab7ebea54d` |
| `lod2.glb` | 6,089 | 0.48 MB | 512 | `9dbdbd369187d2050223c4930c7a80d09de0527577f01523add07ea3790b2334` |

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
| Arms | 23 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 2 over a limit: a 19.1° kink where Run repeats and the foot goes 9.5 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 0.9 mm from the front and 1.2 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored them beside `larya-kinswoman`, with names hidden and the order swapped. Both put them first, 65% and 70% sure. The first gave 7, 6, 7, 5, 7 for face, body, clothes, hands and finish against 6, 7, 7, 5, 5. The second gave 8, 6, 7, 6, 7 against 6, 6, 7, 5, 5. John has not yet looked at it.

Known faults:

- The sleeves stand a little proud of the coat at the shoulders.
- The sword sits in the hand more than it is gripped.
- Fingers are rough from close by.
- The face does not move in speech.
