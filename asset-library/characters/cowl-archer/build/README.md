# Grey archer

The cowled archer on the roof in The Ambush in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. They cost no money.

The front was painted from their own card, `public/stage/fixtures/welcome-to-kordavos/silas-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 59,000 | 2.46 MB | 4096 | `4f64efc5ef16b502854c996440875a430f9e23bfc4c622322c16a2c64032520a` |
| `lod1.glb` | 21,500 | 0.97 MB | 2048 | `e75c74fb4df877b7091057813ef4c553b9492bdc0c7cf64ef3c2559e5b7882ca` |
| `lod2.glb` | 6,340 | 0.39 MB | 512 | `e76262c72f57ef11ed0f48c9c579e1563b132b6870e01c7f37510f6b3c9ab959` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

Plays `cowl-archer` in `the-ambush`.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh cowl-archer
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/cowl-archer/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 160 of 3,605 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 10 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 2 over a limit: a 19.1° kink where Run repeats and the back goes 17.7 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 0.9 mm from the front and 1.2 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored them beside `townsman`, a figure from a paid model maker, with names hidden and the order swapped. Both put them first, 90% and 92% sure. The first gave 8, 7, 8, 5, 7 for face, body, clothes, hands and finish against 6, 7, 5, 5, 5. The second gave 8, 7, 8, 6, 7 against 6, 7, 5, 5, 4. John has not yet looked at it. The quiver was moved in against the back after the judges had seen the figure.

Known faults:

- The quiver has no strap.
- The bow sits loosely in the fist, and the fingers run together.
- The scene’s card for this archer is Silas’s picture, so the two look alike. The hood is down, though the scene calls them a hooded archer.
- The face does not move in speech.
