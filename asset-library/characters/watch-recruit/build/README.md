# Watch recruit

A new recruit of the City Watch, nineteen, in a kettle helmet a size too big, for the crowds of Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-25. He cost no money.

John picked the design. The front was painted from the words in `prompts/front.txt`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 53,000 | 2.45 MB | 4096 | `b12e60973f17e384dfb07dcd14262dcb90238bc5bf3cbb69e26bed0d99f5fcad` |
| `lod1.glb` | 19,700 | 1.19 MB | 2048 | `6c6ef8b125b3da8672b0f16a67b8fe485369c8be29bbe36619f15d60d444f9e8` |
| `lod2.glb` | 5,839 | 0.38 MB | 512 | `db466520af7e30294123429232e7e6e2f24c0712d826b9e560401aa000575239` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

## What he added to the method

- `head.rim` was made for the brim. It moves the painted edges of the helmet onto the real ones, so the brim no longer cuts across an eye and its band runs unbroken round the head.
- `head.rim.under` gives the underside of the brim a dark tone.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh watch-recruit
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/watch-recruit/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 115 of 3,699 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 15 over a limit, at the shoulders in most clips |
| Legs | 2 over a limit: a 19.1° kink where Run repeats and the head goes 10.7 cm below the ground in Fall |
| In the game light | Looked at near and far, from four sides, in Idle, Walk, Run, Hit and Talk |
| In play | Seen in the crowds of The Gates of Kordavos and Vengeance of the Blackthorn |

Two blind judges scored him beside `townsman`, a figure from a paid model maker, with names hidden and the order swapped. The first put him ahead, 72% sure, with 8, 6, 7.5, 6, 7.5 for face, body, clothes, hands and finish against 6.5, 7.5, 6.5, 6.5, 6.5. The second put him ahead, 78% sure, with 8, 6.5, 7, 6, 7.5 against 6, 7, 6.5, 6, 6.

Known faults:

- The quilting is mostly painted, and the sleeves puff out at the shoulder.
- Little hair shows under the helmet.
- The brim’s edge is thick and a little uneven.
- The face does not move in speech.
