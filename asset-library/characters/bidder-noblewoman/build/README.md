# Masked noblewoman

The noblewoman who bids at the black market auction in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. She cost no money.

The front was painted from her own card, `public/stage/fixtures/welcome-to-kordavos/bidder-noblewoman-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 55,999 | 2.47 MB | 4096 | `0c918e8c6db583da550248198c370bd9ebcfac4be5f9f14ff5e4eba1338a4417` |
| `lod1.glb` | 20,600 | 1.06 MB | 2048 | `ae0fe0e2872001a38acfde7a485b16c0e8801e40c374cb0a6ce9f4671b4e084f` |
| `lod2.glb` | 6,089 | 0.43 MB | 512 | `a339041857f549999a69f2255a250646f5f9dcac22b8392a2a6ab359aa2fcf43` |

Clips: Idle, Walk, Talk, Run, Hit, Fall, Seated.

Plays `bidder-noblewoman` in `a-relic-of-old-valkara` (sitting), `the-auction-begins` (sitting) and `the-winning-bid` (sitting).

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh bidder-noblewoman
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/bidder-noblewoman/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 95 of 3,922 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 7 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 21 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 3 over a limit: a 19.1° kink where Run repeats and the foot goes 12.7 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 0.8 mm from the front and 0.9 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored her beside `townswoman`, with names hidden and the order swapped. Both put `townswoman` first, 65% and 75% sure. The first gave 7, 6, 7, 4, 6 for face, body, clothes, hands and finish against 8, 7, 7, 6, 7. The second gave 6, 6, 7, 4, 6 against 8, 7, 7, 6, 7. John has not yet looked at it.

Known faults:

- The mask is painted on the face, not a piece of its own.
- The pearls in the hair are painted, not made.
- The closed fan sits in the hand like a flat plank.
- The skirt catches the light in stripes when they sit.
- The face does not move in speech.
