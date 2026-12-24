# Door guard

The guard at the door of the masquerade in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. They cost no money.

The front was painted from their own card, `public/stage/fixtures/welcome-to-kordavos/door-guard-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 64,999 | 2.31 MB | 4096 | `0eaa5ed21719b4c2924e0d58d42d4688ca70e9d51428aec94a6062e5157d70a7` |
| `lod1.glb` | 23,799 | 0.91 MB | 2048 | `84caa750fdaafcc68e40bf35d082bac3b19e8be6e54e5537ada231b75fa7d7fd` |
| `lod2.glb` | 6,989 | 0.36 MB | 512 | `355bdd3710fcb1596f259e4128727a14e85d5a7bdc0d773cb8aa93c9901b8273` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

Plays `door-guard` in `entry-to-the-ball`.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh door-guard
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/door-guard/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 76 of 3,943 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 11 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 2 over a limit: a 27.4° kink where Run repeats and the hips goes 44.4 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1. mm from the front and 1.2 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored them beside `guard`, with names hidden and the order swapped. Both put `guard` first, 55% and 70% sure. The first gave 8, 6, 6, 4, 6 for face, body, clothes, hands and finish against 5, 7, 8, 7, 6. The second gave 8, 6, 6, 3, 5 against 6, 8, 8, 7, 7. Before that: 0 to 2 beside `garlan`. What the judges named was mended after each. John has not yet looked at it.

Known faults:

- The hands are in dark leather gloves, not the steel gauntlets of the card, and look gnarled close up.
- The front of the surcoat hangs as one flat sheet below the hem.
- The sword has no strap to the belt.
- The face does not move in speech.
