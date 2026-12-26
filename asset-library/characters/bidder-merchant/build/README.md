# Masked merchant

The merchant who bids at the black market auction in Welcome to Kordavos, one figure for two people. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. They cost no money.

The front was painted from their own card, `public/stage/fixtures/welcome-to-kordavos/bidder-merchant-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 56,000 | 2.31 MB | 4096 | `f92348e9428211ad4a612a03e65f1491eb79286202b9e3cbca193d1af1ba8ddc` |
| `lod1.glb` | 20,600 | 1.18 MB | 2048 | `bfe954cdac870f33bf47617bfb6c1a0c5d8b37270df7dc9ec36d250427d5f5da` |
| `lod2.glb` | 6,090 | 0.44 MB | 512 | `8713dab6394ec2a4944b1c95df85daa5f06ffe46b3cc2cdd58083a7132e6a83d` |

Clips: Idle, Walk, Talk, Run, Hit, Fall, Seated.

Plays `bidder-merchant` and `bidder-merchant-b` in `a-relic-of-old-valkara` (sitting), `the-auction-begins` (sitting) and `the-winning-bid` (sitting).

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh bidder-merchant
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/bidder-merchant/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 134 of 3,871 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 7 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 19 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 4 over a limit: a 25.9° kink where Run repeats and the foot goes 18.0 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1.1 mm from the front and 1.4 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored them beside `merchant`, a figure from a paid model maker, with names hidden and the order swapped. Both put `merchant` first, 62% and 55% sure. The first gave 7, 6, 5, 6, 6 for face, body, clothes, hands and finish against 6, 6, 8, 5, 7. The second gave 7, 7, 6, 6, 6 against 6, 7, 8, 5, 7. John has not yet looked at it.

Known faults:

- The two are the same figure.
- The mask is painted on the face, not a piece of its own.
- The chains are painted, not made.
- The folds of the coat and trousers are painted and read as streaks up close.
- Small breaks show where the hair meets the neck and ears.
- The face does not move in speech.
