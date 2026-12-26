# Old joiner

An old joiner in a work apron, for the town and river crowds of Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-25. They cost no money.

John picked the design from painted candidates. The front was painted from the words in `prompts/front.txt`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 52,999 | 2.69 MB | 4096 | `b5ee9965c57a54faf36d1f24c5e429751e9988cc9331fefb083c9b3050dd0f1d` |
| `lod1.glb` | 19,700 | 1.28 MB | 2048 | `ea8673bf6ed4630d094e6bb680cff9e9955c0f1ab87dbc6429e4a6c4710a573a` |
| `lod2.glb` | 5,839 | 0.38 MB | 512 | `0eaf2fc18cdd20d47348fbf1f9bc4ba41b7e17445aeadb28ae343fc39c231b61` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

## What they added to the method

- Nothing new.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh old-joiner
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/old-joiner/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 128 of 3,669 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 21 over a limit, at the shoulders in most clips |
| Legs | 5 over a limit. The head goes 9.4 cm below the ground in Fall |
| In play | Seen in the crowds of Welcome to the Lower Districts and The Entrance to the Black Market |

Two blind judges scored them beside `patron-farmer`, a figure we had, with names hidden and the order swapped. Both put the joiner ahead, 68% and 77% sure, with 8, 8, 8, 7, 8 and 8, 7, 8, 7, 8 for face, body, clothes, hands and finish. John has not yet looked at the finished figure.

Known faults:

- The hands are paler than the face.
- The edge of the apron is doubled at the side.
- The face does not move in speech.
