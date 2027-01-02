# Scarface Alaric

Scarface Alaric, who guards the crate in the warehouse in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. He cost no money.

The front was painted from his own card, `public/stage/fixtures/welcome-to-kordavos/scarface-alaric-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 59,000 | 2.49 MB | 4096 | `aa003e50f1a5b6a3ba1e407f6caa2414a98b16b54106ad34f6a996fb636abb57` |
| `lod1.glb` | 21,500 | 1.06 MB | 2048 | `96b1be6f2d5efa0cc79d75e7059be5d29d5f3c6b7cf1b02bda8e88f5b1d2a0bc` |
| `lod2.glb` | 6,340 | 0.50 MB | 512 | `274719ca964252990ed2c12d45768c29fd2d85ab18c42e96578ceedb7f9f7909` |

Clips: Idle, Walk, Talk, Run, Hit, Fall, Sword Idle, Swing, Block, Sidestep.

Plays `scarface-alaric` in `mystery-cargo`.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh scarface-alaric
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/scarface-alaric/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 108 of 3,602 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 10 clips |
| Weapons | Passes, Sword Idle, Swing, Block |
| Review | Passes |
| Arms | 24 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 2 over a limit: a 19.4° kink where Run repeats and the foot goes 9.5 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 0.8 mm from the front and 1.2 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored him beside `milos-hi3d`, a figure from a paid model maker, with names hidden and the order swapped. Both put him first, 75% and 80% sure. The first gave 8, 7, 7, 5, 7 for face, body, clothes, hands and finish against 6, 7, 7, 5, 6. The second gave 8, 7, 7, 6, 7 against 6, 7, 6, 5, 6. John has not yet looked at it.

Known faults:

- The small blades at his belt have no sheaths, as on his card.
- His scar shows on both cheeks. The card has it on one.
- His fingers are coarse from close by.
- The face does not move in speech.
