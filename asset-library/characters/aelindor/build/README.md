# Aelindor

Aelindor, the elf who plays the harp at the masquerade in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. He cost no money.

The front was painted from his own card, `public/stage/fixtures/welcome-to-kordavos/aelindor-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 55,999 | 2.42 MB | 4096 | `0a4c7ded8f1097c765dd03f9dc1a243bc766a0d96456f6e9e406f022b3d1f86e` |
| `lod1.glb` | 20,600 | 0.98 MB | 2048 | `ccea8f751aa05e97f0cb77a00161fc3c55a876acb503d3d193a9b524c9429e99` |
| `lod2.glb` | 6,090 | 0.42 MB | 512 | `0b6adfb58efee03cccb2054e67543b111d62df8d77a4ec1685532009b481f43a` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

Plays `aelindor` in `a-distraction`.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh aelindor
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/aelindor/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 127 of 3,899 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 8 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 5 over a limit: a 19.1° kink where Run repeats and the head goes 9.4 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1.1 mm from the front and 1.1 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored him beside `oskar`, a figure from a paid model maker, with names hidden and the order swapped. Both put `oskar` first, 70% and 55% sure. The first gave 7, 6, 7, 4, 5 for face, body, clothes, hands and finish against 7, 8, 8, 5, 7. The second gave 8, 7, 7, 5, 5 against 7, 7, 8, 5, 7. Before that: 0 to 2 beside `elaraen`. What the judges named was mended after each. John has not yet looked at it.

Known faults:

- The back of the collar takes the white of the hair that hangs over it.
- The hand on the harp grips it loosely.
- Where the long hair meets the ear, the neck and the collar, the paint looks cloudy.
- The face does not move in speech.
