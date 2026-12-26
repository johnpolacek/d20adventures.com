# Veiled lady

The veiled bidder at the black market auction in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. They cost no money.

The front was painted from their own card, `public/stage/fixtures/welcome-to-kordavos/bidder-veiled-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 56,000 | 1.91 MB | 4096 | `5c1a6fffeb8030f00fab5b6dfd230967ae1cd3059cbc2b00f571059cd2520d1e` |
| `lod1.glb` | 20,599 | 1.03 MB | 2048 | `f696125ff4625cc0b920f55516d5d94af9ab45c213445dafbf636ab758473d3b` |
| `lod2.glb` | 6,090 | 0.42 MB | 512 | `d54dd0ca83d4791de0da7f43487c88736ea00f40f5e9d37bda38d0335226c688` |

Clips: Idle, Walk, Talk, Run, Hit, Fall, Seated.

Plays `bidder-veiled` in `a-relic-of-old-valkara` (sitting), `the-auction-begins` (sitting) and `the-winning-bid` (sitting).

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh bidder-veiled
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/bidder-veiled/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 128 of 3,856 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 7 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 10 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 3 over a limit: a 19.3° kink where Run repeats and the foot goes 10.1 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1. mm from the front and 1.2 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored them beside `townswoman`, with names hidden and the order swapped. Both put `townswoman` first, 85% and 90% sure. The first gave 7, 7, 5, 3, 5 for face, body, clothes, hands and finish against 8, 7, 7, 6, 7. The second gave 7, 7, 4, 3, 4 against 8, 7, 8, 6, 7. John has not yet looked at it.

Known faults:

- The net veil is painted on the face, not made, and does not show from across the room.
- The hand and the purse run together when it hangs at the side.
- The beads and the lace are painted, not made.
- The face does not move in speech.
