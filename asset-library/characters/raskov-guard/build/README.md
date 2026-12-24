# Raskov guard

Raskov’s two silent guards in Welcome to Kordavos, one figure for both. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. They cost no money.

The front was painted from their own card, `public/stage/fixtures/welcome-to-kordavos/raskov-guard-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 59,000 | 2.40 MB | 4096 | `3543c5e2504c05a7ac2c48613ffe2853acb8f3dd1c3c8927c235affb4fad18f7` |
| `lod1.glb` | 21,497 | 0.93 MB | 2048 | `944dad139d10035c5de51be3e1771a6e14dfb1870744ad66579b0c3818667962` |
| `lod2.glb` | 6,340 | 0.36 MB | 512 | `256a43a29b249a286cd61d78802e50aa6d48d9414e210118e80c55ff9b585e7b` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

Plays `raskov-guard-a` and `raskov-guard-b` in `a-relic-of-old-valkara`, `the-auction-begins` and `the-winning-bid`.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh raskov-guard
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/raskov-guard/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 73 of 3,593 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 15 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 2 over a limit: a 19.1° kink where Run repeats and the hips goes 35.9 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 0.9 mm from the front and 1.2 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored them beside `caravan-guard-a`, with names hidden and the order swapped. Both put `caravan-guard-a` first, 65% and 75% sure. The first gave 8, 7, 5, 4, 6 for face, body, clothes, hands and finish against 6, 7, 8, 5, 6. The second gave 8, 7, 5, 5, 6 against 7, 7, 8, 5, 7. John has not yet looked at it.

Known faults:

- The arms hang. On the card they are crossed.
- The painted folds of the sleeves read as a zigzag pattern from a distance.
- The two are the same figure.
- The face does not move in speech.
