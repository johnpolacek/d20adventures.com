# Red-bearded guard

A broad guard of the City Watch with a great red beard and a sheepskin collar, for the crowds of Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-25. He cost no money.

John picked the design. The front was painted from the words in `prompts/front.txt`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 53,000 | 2.64 MB | 4096 | `4238496369bdb47172a8d616bed53d5248a3a109ef2c5496eaf1413041eced62` |
| `lod1.glb` | 19,700 | 0.99 MB | 2048 | `2af1ea314b61314e9de5569478ff82aef4e8c74bc7fed43aef85c7ba43000655` |
| `lod2.glb` | 5,839 | 0.35 MB | 512 | `2c4c63d25ac2854ed6dbc455e55906a75c6990cddf9bb63a37227200205d0290` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

## What he added to the method

- The beard is a lump of its own, with its back edge pushed into the collar so no gap shows.
- `head.rim` sets the helmet’s painted band on the real edge.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh watch-redbeard
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/watch-redbeard/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 122 of 3,679 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 17 over a limit, at the shoulders in most clips |
| Legs | 2 over a limit: a 27.4° kink where Run repeats and the hips go 12.1 cm below the ground in Fall |
| In the game light | Looked at near and far, from four sides, in Idle, Walk, Run, Hit and Talk |
| In play | Not yet seen in a crowd |

Two blind judges scored him beside `townsman`, a figure from a paid model maker, with names hidden and the order swapped. The first put him ahead, 68% sure, with 7.5, 6.5, 7, 6, 7 for face, body, clothes, hands and finish against 6.5, 7.5, 6.5, 6.5, 6.5. The second put him ahead, 75% sure, with 8, 6.5, 7, 6, 7 against 6, 7, 6.5, 6, 6.

Known faults:

- The beard is one solid shape with painted strands. Its top edge is soft where it meets the cheek and its lower edge is blunt.
- The helmet’s band blurs above the ear, where two pictures meet.
- The sheepskin is painted curls on a smooth shape.
- The face does not move in speech.
