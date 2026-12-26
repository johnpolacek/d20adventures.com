# Guest in an oak leaf mask

A guest behind a mask of oak leaves, for the ball and the auction in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-25. They cost no money.

John picked the design from painted candidates. The front was painted from the words in `prompts/front.txt`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 53,000 | 2.45 MB | 4096 | `ac01bb7d87d70f5f42bd602e59621ef3f61c8aa51ee10551d3a421b97515b0ff` |
| `lod1.glb` | 19,700 | 1.15 MB | 2048 | `bf0e2a0c00b21cab268c9e1cb20814aa29f09568addcfcaf47817b7c6629d37d` |
| `lod2.glb` | 5,840 | 0.38 MB | 512 | `b53cba2c5a34c8a364de7b4e1d2f8de25e2f294ca98384f9f9232bf8d98a6f5e` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

## What they added to the method

- Nothing. The `chin` touch reached round the neck and laid specks and a change of tone there. `"r": [30, 48]` keeps it under the chin.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh guest-oak
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/guest-oak/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 90 of 3,694 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 11 over a limit, at the shoulders in most clips |
| Legs | 2 over a limit. The head goes 9.5 cm below the ground in Fall |
| In play | Seen in Inside the Ball and A Distraction, on the cast and in the crowd |

Two blind judges scored them beside `bidder-young-noble`, a figure we had, with names hidden and the order swapped. Both put the new guest ahead, 56% and 57% sure, each with 8, 7, 7, 6, 7 for face, body, clothes, hands and finish. John has not yet looked at the finished figure.

Known faults:

- The hair is a close cap with painted curls.
- There is a grey smear on the left shoulder.
- The face does not move in speech.
