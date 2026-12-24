# Covenant assassin

The hooded assassin of the Covenant in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. They cost no money.

The front was painted from their own card, `public/stage/fixtures/welcome-to-kordavos/covenant-assassin-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 68,000 | 2.08 MB | 4096 | `05038240ad1e497cd43c06bb12d6e2a40a5899b683160fea6778b6a0e6aec8c8` |
| `lod1.glb` | 24,700 | 0.93 MB | 2048 | `96ddd5afbe698bbe8fce8992821ac1b3823399bca2a3cb171a1b7bfbf44f8a44` |
| `lod2.glb` | 7,240 | 0.49 MB | 512 | `443a483bc744283c6111a3f82c81c0adf2944a26dbbf46e50f84b3c407b95877` |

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
| Arms | 45 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 5 over a limit: a 19.1° kink where Run repeats and the hips goes 49.8 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1.3 mm from the front and 1. mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored them beside `patron-traveller`, with names hidden and the order swapped. One put them first, 60% sure and one put `patron-traveller` first, undefined% sure. The first gave 6, 7, 8, 6, 6 for face, body, clothes, hands and finish against 7, 7, 6, 5, 6. The second gave 5, 7, 8, 5, 6 against 7, 7, 6, 6, 6. Before that: 0 to 2 beside `patron-traveller`. What the judges named was mended after each. John has not yet looked at it.

Known faults:

- The edge of the hood is a little ragged close up.
- The knife sits loosely in the hand.
- The face does not move in speech.
