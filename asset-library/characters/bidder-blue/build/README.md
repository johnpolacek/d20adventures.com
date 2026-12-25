# Lady in blue

The bidder in blue at the black market auction in Welcome to Kordavos, one figure for two people. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. They cost no money.

The front was painted from their own card, `public/stage/fixtures/welcome-to-kordavos/bidder-blue-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 56,000 | 2.14 MB | 4096 | `c99113becab39931fb394e92d0ec10b218782e2d0e90dea83c041dba80a8fe61` |
| `lod1.glb` | 20,600 | 0.97 MB | 2048 | `4673ec8e322555d9c2e2b209eb0447f8305b24bd9bbbe15b0bdf7b607d7068dc` |
| `lod2.glb` | 6,090 | 0.42 MB | 512 | `eb3450a6155102b3876a8a94508f876bbeee377e5f1313d3c2bc696f6028f976` |

Clips: Idle, Walk, Talk, Run, Hit, Fall, Seated.

Plays `bidder-blue` and `bidder-blue-b` in `a-relic-of-old-valkara` (sitting), `the-auction-begins` (sitting) and `the-winning-bid` (sitting).

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh bidder-blue
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/bidder-blue/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 130 of 3,940 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 7 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 14 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 2 over a limit: a 30.0° kink where Run repeats and the foot goes 11.5 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1.1 mm from the front and 1.4 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored them beside `townswoman`, with names hidden and the order swapped. Both put `townswoman` first, 80% and 70% sure. The first gave 6, 6, 7, 3, 5 for face, body, clothes, hands and finish against 8, 7, 7, 5, 7. The second gave 7, 7, 7, 4, 6 against 8, 7, 7, 6, 7. John has not yet looked at it.

Known faults:

- The two are the same figure.
- The 42 on the paddle reads backwards on its other side.
- The gloves are lumpy, with soft fingers.
- A seam shows across the front of the neck.
- The mask is painted on the face, not a piece of its own.
- The face does not move in speech.
