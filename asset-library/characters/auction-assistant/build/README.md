# The assistant

The auctioneer’s assistant in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. They cost no money.

The front was painted from their own card, `public/stage/fixtures/welcome-to-kordavos/auction-assistant-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 55,999 | 1.54 MB | 4096 | `02433dc1848991f15b796c96dfa53d32a32be6b34fcad2cd8801a7a14bfcecd5` |
| `lod1.glb` | 20,599 | 0.69 MB | 2048 | `af00b09d747c34c41de2c3dddc238bf5cb1151b71655fa28600bd25e0c375efb` |
| `lod2.glb` | 6,088 | 0.36 MB | 512 | `7afed811cc9f6f95c6cbe399b93f03a329ec27e1be3297d4c8d090ffc96b5505` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

Plays `auction-assistant` in `a-relic-of-old-valkara`, `the-auction-begins` and `the-winning-bid`.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh auction-assistant
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/auction-assistant/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 151 of 3,859 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 10 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 6 over a limit: a 19.3° kink where Run repeats and the head goes 11.4 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1. mm from the front and 1.4 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored them beside `dmitri-kaftan`, a figure from a paid model maker, with names hidden and the order swapped. Both put `dmitri-kaftan` first, 80% and 85% sure. The first gave 8, 7, 5, 4, 5 for face, body, clothes, hands and finish against 7, 7, 8, 7, 7. The second gave 7, 6, 5, 4, 5 against 7, 7, 8, 6, 7. Before that: 0 to 2 beside `dmitri-kaftan`. What the judges named was mended after each. John has not yet looked at it.

Known faults:

- The red cloth over the arm is stiff, and does not drape.
- The white gloves are plain close up.
- The face does not move in speech.
