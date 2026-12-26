# Old collector

The collector who bids at the black market auction in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. They cost no money.

The front was painted from their own card, `public/stage/fixtures/welcome-to-kordavos/bidder-collector-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 59,000 | 2.06 MB | 4096 | `79675d633f37ffc5b73657ede2f45f250118b5dd136251b20c30bda22219caca` |
| `lod1.glb` | 21,498 | 1.09 MB | 2048 | `15271acc7c6c9d1f93573c231ac65f8ea053bc9b5d9e7b284907b72cebfd142b` |
| `lod2.glb` | 6,337 | 0.45 MB | 512 | `6f5f557239d314846922e3fb22099411c331443e82920c26e2f49e23b58e4848` |

Clips: Idle, Walk, Talk, Run, Hit, Fall, Seated.

Plays `bidder-collector` in `a-relic-of-old-valkara` (sitting), `the-auction-begins` (sitting) and `the-winning-bid` (sitting).

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh bidder-collector
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/bidder-collector/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 244 of 3,642 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 7 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 22 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 2 over a limit: a 19.1° kink where Run repeats and the head goes 11.6 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1.3 mm from the front and 1.4 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored them beside `merchant`, a figure from a paid model maker, with names hidden and the order swapped. Both put `merchant` first, 85% and 80% sure. The first gave 6, 6, 6, 6, 5 for face, body, clothes, hands and finish against 8, 7, 8, 5, 7. The second gave 6, 6, 6, 6, 5 against 7, 7, 8, 5, 7. John has not yet looked at it.

Known faults:

- The rings on the card are left off.
- The mask is painted on the face, not a piece of its own.
- The fur is painted, and its edge over the sleeve is ragged from the side.
- The hat’s crown is faceted, with streaky paint.
- The face does not move in speech.
