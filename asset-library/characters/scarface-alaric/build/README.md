# Scarface Alaric

Scarface Alaric, who guards the crate in the warehouse in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. He cost no money.

The front was painted from his own card, `public/stage/fixtures/welcome-to-kordavos/scarface-alaric-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 59,000 | 2.48 MB | 4096 | `3e7c3f1d70af1045a954946b48c1874479f58a3dd4913a8a15a2d3174aa4b23e` |
| `lod1.glb` | 21,500 | 1.05 MB | 2048 | `66540d7fd9b0fb5b17a82c15431b931cdce28d69a1b92eb01ec4277369aeb80c` |
| `lod2.glb` | 6,340 | 0.49 MB | 512 | `098395338bf7dee88bf218c7c74006c63270a191a337bff88c7e760bbe8979d9` |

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
| Arms | 26 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 2 over a limit: a 19.4° kink where Run repeats and the foot goes 9.5 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 0.8 mm from the front and 1.2 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored him beside `milos-hi3d`, a figure from a paid model maker, with names hidden and the order swapped. Both put him first, 75% and 80% sure. The first gave 8, 7, 7, 5, 7 for face, body, clothes, hands and finish against 6, 7, 7, 5, 6. The second gave 8, 7, 7, 6, 7 against 6, 7, 6, 5, 6. John has not yet looked at it.

Known faults:

- The small blades at his belt have no sheaths, as on his card.
- His scar shows on both cheeks. The card has it on one.
- His fingers are coarse from close by.
- The face does not move in speech.
