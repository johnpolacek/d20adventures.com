# Lady in a crimson cloak

The guest in crimson at the masquerade in Welcome to Kordavos, one figure for two people. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. They cost no money.

The front was painted from their own card, `public/stage/fixtures/welcome-to-kordavos/guest-crimson-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 65,000 | 2.49 MB | 4096 | `b79f7a16177ad1d4be7e8711364c262753fd272ebd2de8b205bb831161b7702a` |
| `lod1.glb` | 23,800 | 1.03 MB | 2048 | `0f5a2f01bd3ac50e7249940027c9ab2bdd992ff8b588e85ce7a251edb7cb25ad` |
| `lod2.glb` | 6,989 | 0.42 MB | 512 | `7225a1a112734e0ae08f89bf7176f24ffd33a42d06582f15de5c5d869fcb042e` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

Plays `guest-crimson` and `guest-crimson-5` in `a-distraction`, `entry-to-the-ball`, `inside-the-ball` and `the-lady-and-the-bishop`.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh guest-crimson
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/guest-crimson/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 187 of 3,982 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 13 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 7 over a limit: a 19.1° kink where Run repeats and the hips goes 47.4 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1.2 mm from the front and 1.2 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored them beside `townswoman`, with names hidden and the order swapped. Both put `townswoman` first, 65% and 75% sure. The first gave 6, 7, 7, 4, 6 for face, body, clothes, hands and finish against 8, 7, 7, 6, 7. The second gave 7, 6, 7, 4, 5 against 8, 7, 8, 6, 7. Before that: 0 to 2 beside `townswoman`. Her skirt came through the back of the cloak when she walked. The cloak hangs further out and goes with her legs more. John has not yet looked at it.

Known faults:

- The two are the same figure.
- Her gloves are smooth clay close up, with no seams.
- The closed fan is a plain flat piece in a loose grip.
- A pale edge of skin shows on top of the cape beside her neck.
- The hood that stands up round her neck on the card lies flat.
- The face does not move in speech.
