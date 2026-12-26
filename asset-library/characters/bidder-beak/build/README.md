# Bidder in a beaked mask

The bidder in the beaked mask at the black market auction in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. They cost no money.

The front was painted from their own card, `public/stage/fixtures/welcome-to-kordavos/bidder-beak-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 59,000 | 2.14 MB | 4096 | `6c8143bb7a13360d6594d4468bd8f89b7b051f9208fd5dc0e94e9525c1dea1e1` |
| `lod1.glb` | 21,499 | 1.11 MB | 2048 | `208978d2b38430af39ab05c6dad3812a5d53bf4b1e41117d213bb08a413db7fd` |
| `lod2.glb` | 6,340 | 0.41 MB | 512 | `150a23bc78f7e7664a926422e7beb550e2d441a14d410c5c5d3e53dc1e46ca4b` |

Clips: Idle, Walk, Talk, Run, Hit, Fall, Seated.

Plays `bidder-beak` in `a-relic-of-old-valkara` (sitting), `the-auction-begins` (sitting) and `the-winning-bid` (sitting).

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh bidder-beak
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/bidder-beak/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 107 of 3,622 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 7 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 17 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 2 over a limit: a 19.1° kink where Run repeats and the head goes 11.5 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1.3 mm from the front and 1.2 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored them beside `townsman`, a figure from a paid model maker, with names hidden and the order swapped. Both put them first, 70% and 75% sure. The first gave 7, 7, 7, 5, 7 for face, body, clothes, hands and finish against 7, 7, 5, 6, 5. The second gave 7, 7, 7, 5, 7 against 6, 7, 6, 6, 5. John has not yet looked at it.

Known faults:

- The case hangs on the front of the coat with no strap to be seen.
- The hat’s crown is faceted, with streaky paint on the brim.
- The mask is painted on the face. Only its beak is made.
- The face does not move in speech.
