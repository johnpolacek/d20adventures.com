# Old fisherman

An old fisherman for the town and river crowds of Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-25. They cost no money.

John picked the design from painted candidates. The front was painted from the words in `prompts/front.txt`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 53,000 | 2.77 MB | 4096 | `00070af5f0d1352232e11e80d86796aa74ec4ba1663295d2327a34357bc716f7` |
| `lod1.glb` | 19,700 | 1.30 MB | 2048 | `9aad0873f3189f256018bd0623efe1e08da1ecd404c02db7eb5e12723f9d82e1` |
| `lod2.glb` | 5,840 | 0.39 MB | 512 | `8e4cd6aadb810bcd39b71458b982d7c63fd4e5369281f45361f1158d225f4cd5` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

## What they added to the method

- Nothing new.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh old-fisherman
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/old-fisherman/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 120 of 3,687 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 19 over a limit, at the shoulders in most clips |
| Legs | 2 over a limit. The head goes 9.0 cm below the ground in Fall |
| In play | Seen in the crowds of Welcome to the Lower Districts and The Entrance to the Black Market |

Two blind judges scored them beside `reader-scholar`, a figure we had, with names hidden and the order swapped. Both put the fisherman ahead, 76% and 72% sure, with 8, 8, 8, 7, 8 and 8, 7, 8, 7, 7 for face, body, clothes, hands and finish. John has not yet looked at the finished figure.

Known faults:

- There is a dark gap under the cap, above the ear.
- The hair at the nape is jagged.
- The shoes are bulky.
- The face does not move in speech.
