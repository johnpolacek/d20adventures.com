# Bard

The bard of the Dragonbone Inn in Welcome to Kordavos. He plays his lute as he stands. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. He cost no money.

The front was painted from his own card, `public/stage/fixtures/welcome-to-kordavos/bard-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 70,999 | 2.66 MB | 4096 | `72af3705e6b076f4d2319c70615436790be6e15974f4bc0dba336b8831a3b171` |
| `lod1.glb` | 25,600 | 1.07 MB | 2048 | `a4ad6d1334b60b0df8217d7d2df0582f9d3005acc2db3a1cbf4ed3d5809480e7` |
| `lod2.glb` | 7,489 | 0.44 MB | 512 | `319c8297912c9f574fd0caa291f4aedbd92e31aedb1257a7af1a0abc1cfa03ee` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

Plays `bard` in `the-dragonbone-inn`.

## What he added to the method

- `gear[].half`: the lute is a round back laid on a flat board.
- `gear` with `hand`: the lute stays at his chest and both hands stay on it.
- `head.cover` with `head.most`: his cap stands out from his hair with a brim of its own.
- `hangs[].drape`: his cape falls in round, uneven folds.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh bard
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/bard/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 190 of 3,856 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 12 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 2 over a limit: a 19.4° kink where Run repeats and the hips goes 26.3 cm below the ground in Fall |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored him beside `lyra-scholar`, a figure from a paid model maker, with names hidden and the order swapped. One put him first, 55% sure and one put `lyra-scholar` first, 57% sure. The first gave 8, 7, 6, 6, 6 for face, body, clothes, hands and finish against 7, 7, 7, 4, 6. The second gave 7, 7, 6, 6, 6 against 6, 7, 8, 4, 7. Before that: 0 to 1 beside `reinhard-jerkin`, then 0 to 2 beside `reinhard-jerkin`. What the judges named was mended after each. John has not yet looked at it.

Known faults:

- His hose are the colour of skin, as on his card.
- The paint of the cape, sleeves and legs is soft from close by.
- He does not pluck the strings.
- The face does not move in speech.
