# Covenant rogue

The Covenant’s rogues in Welcome to Kordavos, one figure for both. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. They cost no money.

The front was painted from their own card, `public/stage/fixtures/welcome-to-kordavos/covenant-rogue-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 67,999 | 2.22 MB | 4096 | `ae1d135ba2a7724cb4132b0964f832a2143a0474c22e2baa3344408c15725614` |
| `lod1.glb` | 24,700 | 0.99 MB | 2048 | `b713fb4c34c6c88ca97717bc01cd6f5541823b216624256b8d400f1c95ff1d3c` |
| `lod2.glb` | 7,238 | 0.50 MB | 512 | `e8aa035812cbbd6211a1bc7515a3d2a4dd8138a8e00a117a31c00d1b2132ae12` |

Clips: Idle, Walk, Talk, Run, Hit, Fall, Sword Idle, Swing, Block, Sidestep.

Plays `covenant-rogue` and `covenant-rogue-2` in `into-the-catacombs`.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh covenant-rogue
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/covenant-rogue/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 190 of 3,691 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 10 clips |
| Weapons | Passes, Sword Idle, Swing, Block |
| Review | Passes |
| Arms | 27 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 2 over a limit: a 19.1° kink where Run repeats and the hips goes 38.1 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1. mm from the front and 1.1 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored them beside `reinhard-jerkin`, a figure from a paid model maker, with names hidden and the order swapped. Both put `reinhard-jerkin` first, 80% and 80% sure. The first gave 7, 7, 6, 3, 5 for face, body, clothes, hands and finish against 7, 7, 8, 5, 7. The second gave 7, 7, 5, 4, 5 against 7, 7, 8, 5, 7. John has not yet looked at it.

Known faults:

- The two are the same figure.
- The gloves are lumpy, with the fingers run together.
- The clothes are nearly all one grey, and leather, cloth and metal are hard to tell apart.
- The face does not move in speech.
