# Old widow

An old widow in a wimple, for the town and river crowds of Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-25. They cost no money.

John picked the design from painted candidates. The front was painted from the words in `prompts/front.txt`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 55,999 | 2.45 MB | 4096 | `503eae9d803b557870e25796dd225dd9a80ad069207592c9a3d9d10bba874718` |
| `lod1.glb` | 20,599 | 1.29 MB | 2048 | `ffad54fc8bb01ec81283eb3ff94bac71e2c9d0ce9d7480d7cd1cede8b376b647` |
| `lod2.glb` | 6,090 | 0.39 MB | 512 | `47434eb2de924710d0c0cc7f9b73e1cff85b89011ab49806b0201576afb7ea9c` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

## What they added to the method

- Nothing new.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh old-widow
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/old-widow/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 161 of 3,848 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 13 over a limit, at the shoulders in most clips |
| Legs | 6 over a limit. The head goes 9.0 cm below the ground in Fall |
| In play | Seen in the crowds of Welcome to the Lower Districts and The Entrance to the Black Market |

Two blind judges scored them beside `festival-grandmother`, a figure we had, with names hidden and the order swapped. The first put the widow ahead, 57% sure, with 8, 6, 7, 7, 7 for face, body, clothes, hands and finish. The second put the widow behind, 62% sure, with 7, 6, 6, 6, 6. John has not yet looked at the finished figure.

Known faults:

- The roll of the wimple at the neck is stiff.
- The hands are pale.
- The pouch is flat.
- The face does not move in speech.
