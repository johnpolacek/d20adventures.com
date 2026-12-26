# Old weaver

An old weaver for the town and river crowds of Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-25. They cost no money.

John picked the design from painted candidates. The front was painted from the words in `prompts/front.txt`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 52,999 | 2.52 MB | 4096 | `dbcf128c5419177aa90f7709cf7429f98d2f559f4d09b89bb45071429d13acb8` |
| `lod1.glb` | 19,700 | 1.14 MB | 2048 | `4740fc10ab9fcbe00c548bf18c324a94dcf5919e5d2015d0835ea6f36fa7b18c` |
| `lod2.glb` | 5,839 | 0.39 MB | 512 | `f3eda152ff45a2f6e7848e1f12cd455f778a375ee377a8f5c51b6cb3580c51b2` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

## What they added to the method

- Nothing new.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh old-weaver
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/old-weaver/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 95 of 3,677 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 16 over a limit, at the shoulders in most clips |
| Legs | 6 over a limit. The head goes 8.3 cm below the ground in Fall |
| In play | Seen in the crowds of Welcome to the Lower Districts and The Entrance to the Black Market |

Two blind judges scored them beside `festival-grandmother`, a figure we had, with names hidden and the order swapped. Both put the weaver ahead, 66% and 54% sure, with 8, 6, 7, 7, 7 and 8, 6, 7, 7, 7 for face, body, clothes, hands and finish. John has not yet looked at the finished figure.

Known faults:

- A boot pokes through the back of the hem, with a pale scrap beside it.
- The braid is lumpy.
- The face does not move in speech.
