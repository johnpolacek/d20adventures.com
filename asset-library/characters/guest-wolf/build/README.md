# Guest in a wolf mask

A guest behind a wolf mask, for the ball and the auction in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-25. They cost no money.

John picked the design from painted candidates. The front was painted from the words in `prompts/front.txt`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 58,999 | 2.12 MB | 4096 | `4a7ebd3a451ca8723a5b52662583b2123dd6c8508a441d98f0b2fed3f47dcc9c` |
| `lod1.glb` | 21,500 | 1.11 MB | 2048 | `2671ff1c00d1c6942f8a5fb481b39d4854e37cbe6d6c8b9d21d2b25b2044091c` |
| `lod2.glb` | 6,340 | 0.39 MB | 512 | `3e49b381bb46ff4dc9d471516495958948d4d04ac2a027a6e57e1cb6dac6d8ca` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

## What they added to the method

- Nothing. The `chin` touch reached round the neck and laid specks and a change of tone there. `"r": [30, 48]` keeps it under the chin.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh guest-wolf
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/guest-wolf/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 159 of 3,602 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 8 over a limit, at the shoulders in most clips |
| Legs | 6 over a limit. The head goes 9.0 cm below the ground in Fall |
| In play | Seen in Inside the Ball and A Distraction, on the cast and in the crowd |

Two blind judges scored them beside `guest-crimson`, a figure we had, with names hidden and the order swapped. The first put the new guest ahead, 54% sure, with 8, 6, 7, 6, 7 for face, body, clothes, hands and finish. The second put the new guest behind, 58% sure, with 8, 6, 7, 5, 7. John has not yet looked at the finished figure.

Known faults:

- The ears of the mask are thin plates.
- The hands are large, with a seam at the wrist.
- The belt breaks at the back.
- A faint line runs under the chin.
- The face does not move in speech.
