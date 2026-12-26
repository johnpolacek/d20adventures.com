# Guest in a sun mask

A tall guest behind a gilded sun mask, for the ball and the auction in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-25. They cost no money.

John picked the design from painted candidates. The front was painted from the words in `prompts/front.txt`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 55,999 | 2.42 MB | 4096 | `6092955da3c22a19c18554738499d2b290dc7ed5055f0e5b29a21a12d3a6833c` |
| `lod1.glb` | 20,600 | 1.15 MB | 2048 | `941219b60a407d375b1af484c393b9d5f7ba44485097d309b51f252985380b2a` |
| `lod2.glb` | 6,090 | 0.40 MB | 512 | `114accef487fed05589af692102f4d2902bf197ae8a33a7635c33b18fc9a47c5` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

## What they added to the method

- Nothing new.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh guest-sun
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/guest-sun/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 172 of 3,853 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 8 over a limit, at the shoulders in most clips |
| Legs | 6 over a limit. The head goes 9.5 cm below the ground in Fall |
| In play | Seen in Inside the Ball and A Distraction, on the cast and in the crowd |

Two blind judges scored them beside `guest-raven`, a figure we had, with names hidden and the order swapped. The first put the new guest behind, 62% sure, with 7, 6, 6, 6, 5 for face, body, clothes, hands and finish. The second put the new guest ahead, 62% sure, with 7, 6, 7, 6, 6. John has not yet looked at the finished figure.

Known faults:

- The top rays of the mask float in the hair, and the rays are flat from the side.
- The chain is smeared over the shoulders.
- The face does not move in speech.
