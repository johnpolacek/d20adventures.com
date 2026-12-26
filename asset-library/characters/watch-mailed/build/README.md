# Guard in a mail hood

A big guard of the City Watch in a mail hood and a pointed helmet, for the crowds of Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-25. He cost no money.

John picked the design. The front was painted from the words in `prompts/front.txt`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 52,999 | 2.63 MB | 4096 | `4d63cbeeb363cb21409e9cf7e6e2c16f554f7f67206a46896448c359ed1426bd` |
| `lod1.glb` | 19,699 | 1.26 MB | 2048 | `123ab48fcc9cd50528f6b879db2e89edfe366193076bc05221688a2b8c82b7e4` |
| `lod2.glb` | 5,840 | 0.39 MB | 512 | `33ede5b1a591494d34576b7d3861e81693e9933f6a597df0f61c7513e055f7b5` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

## What he added to the method

- `head.cover` hangs the mail round the face as a curtain, and `head.rim` sets the helmet’s band over it.
- `arm.own` and `arm.even` were made for his hands. The script took the dark mail for a bare forearm and greyed the hands to match it.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh watch-mailed
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/watch-mailed/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 140 of 3,679 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 17 over a limit, at the shoulders in most clips |
| Legs | 2 over a limit: a 19.1° kink where Run repeats and the left foot goes 10.7 cm below the ground in Fall |
| In the game light | Looked at near and far, from four sides, in Idle, Walk, Run, Hit and Talk |
| In play | Seen in the crowds of The Gates of Kordavos and Vengeance of the Blackthorn |

Two blind judges scored him beside `townsman`, a figure from a paid model maker, with names hidden and the order swapped. Both put him first of the three guards. The first put him ahead of `townsman`, 85% sure, with 8.5, 7.5, 7.5, 6, 8 for face, body, clothes, hands and finish against 6.5, 7.5, 6.5, 6.5, 6.5. The second, also 85% sure, gave 8.5, 7.5, 7, 6.5, 7.5 against 6, 7, 6.5, 6, 6.

Known faults:

- Up close the links on the collar and shoulders run into squiggles.
- The helmet’s lower edge wavers, and there is a dark patch where mail, helmet and temple meet.
- In Fall the right shoulder stretches 18 times at the last moment.
- The face does not move in speech.
