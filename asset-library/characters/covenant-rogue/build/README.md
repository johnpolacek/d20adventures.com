# Covenant rogue

The Covenant’s rogues in Welcome to Kordavos, one figure for both. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. They cost no money.

The front was painted from their own card, `public/stage/fixtures/welcome-to-kordavos/covenant-rogue-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 67,999 | 2.23 MB | 4096 | `d10f45cc90dc5e096dbcdb5fc1b65e2b2ed98daa0258932a69130f445443f6ae` |
| `lod1.glb` | 24,700 | 1.00 MB | 2048 | `d3db77fabbdf2a95c1d743a458c78fe101f8922592b354c7d9cab81f819e9bbe` |
| `lod2.glb` | 7,238 | 0.51 MB | 512 | `b95a5e36a9cf6ab5fffc5839b7087a36ac3bbbf5e0ab5ba3f1f510340a870bc2` |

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
| Arms | 23 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 2 over a limit: a 19.1° kink where Run repeats and the hips goes 38.1 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1. mm from the front and 1.1 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored them beside `reinhard-jerkin`, a figure from a paid model maker, with names hidden and the order swapped. Both put `reinhard-jerkin` first, 80% and 80% sure. The first gave 7, 7, 6, 3, 5 for face, body, clothes, hands and finish against 7, 7, 8, 5, 7. The second gave 7, 7, 5, 4, 5 against 7, 7, 8, 5, 7. John has not yet looked at it.

Known faults:

- The two are the same figure.
- The gloves are lumpy, with the fingers run together.
- The clothes are nearly all one grey, and leather, cloth and metal are hard to tell apart.
- The face does not move in speech.
