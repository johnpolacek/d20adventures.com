# The Auctioneer

The auctioneer of the black market in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. He cost no money.

The front was painted from his own card, `public/stage/fixtures/welcome-to-kordavos/auctioneer-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 64,999 | 2.11 MB | 4096 | `3fc3fc0a877e30fa3b26c12a6f06e9f943d0f18d6cb3eba1e067f53e35ba5c1c` |
| `lod1.glb` | 23,800 | 0.86 MB | 2048 | `41889343ac2dbf153282469ab835eda20f58c5368438660b9c02f4520abdbe4d` |
| `lod2.glb` | 6,988 | 0.39 MB | 512 | `04887f2e6958f6288058d44ed5411096e11ec493407608edafa782a86be07997` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

Plays `auctioneer` in `a-relic-of-old-valkara`, `the-auction-begins` and `the-winning-bid`.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh auctioneer
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/auctioneer/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 145 of 3,927 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 8 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 5 over a limit: a 19.3° kink where Run repeats and the hips goes 37.1 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1.1 mm from the front and 1.2 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored him beside `merchant`, a figure from a paid model maker, with names hidden and the order swapped. Both put `merchant` first, 55% and 60% sure. The first gave 8, 7, 5, 5, 6 for face, body, clothes, hands and finish against 6, 7, 8, 5, 6. The second gave 8, 6, 5, 6, 6 against 6, 7, 8, 5, 6. Before that: 0 to 2 beside `merchant`. What the judges named was mended after each. John has not yet looked at it.

Known faults:

- The grey of the robe and the cloak reads flat, and the folds are painted.
- The gavel sits loosely in the glove.
- The face does not move in speech.
