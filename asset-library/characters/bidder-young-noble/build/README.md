# Young nobleman

The young noble who bids at the black market auction in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. They cost no money.

The front was painted from their own card, `public/stage/fixtures/welcome-to-kordavos/bidder-young-noble-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 64,999 | 2.56 MB | 4096 | `a55ce15860c264e29b8e393a01e5f668a1d9d846d9d450f93c18b50e6a34e598` |
| `lod1.glb` | 23,799 | 1.03 MB | 2048 | `26e6ee78548e92ddb46d29f917bca92963d8841b3463d39da8b97521af7adb3e` |
| `lod2.glb` | 6,989 | 0.41 MB | 512 | `754654eaf0e092070c58f19bc15e81ecd56f28b634e2f0918a00c11dd72710bb` |

Clips: Idle, Walk, Talk, Run, Hit, Fall, Seated.

Plays `bidder-young-noble` in `a-relic-of-old-valkara` (sitting), `the-auction-begins` (sitting) and `the-winning-bid` (sitting).

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh bidder-young-noble
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/bidder-young-noble/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 187 of 3,941 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 7 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 12 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 2 over a limit: a 19.1° kink where Run repeats and the hips goes 50.0 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1. mm from the front and 1.2 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored them beside `townsman`, a figure from a paid model maker, with names hidden and the order swapped. Both put them first, 65% and 80% sure. The first gave 7, 6, 7, 4, 6 for face, body, clothes, hands and finish against 6, 7, 6, 5, 5. The second gave 8, 7, 7, 6, 6 against 6, 7, 5, 6, 5. John has not yet looked at it.

Known faults:

- The feather on the mask is left off. The strap across the chest is too.
- The mask is painted on the face, not a piece of its own.
- The sword is long and stands out behind, away from the hip.
- The face does not move in speech.
