# Covenant assassin

The hooded assassin of the Covenant in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. They cost no money.

The front was painted from their own card, `public/stage/fixtures/welcome-to-kordavos/covenant-assassin-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 68,000 | 2.09 MB | 4096 | `074bf3a23c6c1e6e90de2dcc33d923fae0f7bfa6f8bd3e90f5b3dda7dbbdec25` |
| `lod1.glb` | 24,700 | 0.94 MB | 2048 | `2313b368ce915a82203487db7120e7c12bce28063ba0ca31cdeea85ced5302e2` |
| `lod2.glb` | 7,240 | 0.50 MB | 512 | `6caa57910c6eafc2c5211829de0219bfb1a2cdde891f8eafa49a49d4ab0d076b` |

Clips: Idle, Walk, Talk, Run, Hit, Fall, Sword Idle, Swing, Block, Sidestep.

Plays `covenant-assassin` in `death-to-the-murderer` and `the-chase`.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh covenant-assassin
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/covenant-assassin/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 222 of 3,740 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 10 clips |
| Weapons | Passes, Sword Idle, Swing, Block |
| Review | Passes |
| Arms | 39 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 3 over a limit: a 19.1° kink where Run repeats, and the hips go 49.8 cm below the ground in Fall and 2.6 cm in Block |
| Head against the pictures | The face is fitted within 1.3 mm from the front and 1. mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored them beside `patron-traveller`, with names hidden and the order swapped. One put them first, 60% sure and one called it a tie, 55% sure. The first gave 6, 7, 8, 6, 6 for face, body, clothes, hands and finish against 7, 7, 6, 5, 6. The second gave 5, 7, 8, 5, 6 against 7, 7, 6, 6, 6. Before that: 0 to 2 beside `patron-traveller`. What the judges named was mended after each. John has not yet looked at it.

Known faults:

- The edge of the hood is a little ragged close up.
- The knife sits loosely in the hand.
- The face does not move in speech.
