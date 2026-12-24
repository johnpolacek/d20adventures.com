# Kaelen

Kaelen, a spy in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. They cost no money.

The front was painted from their own card, `public/stage/fixtures/welcome-to-kordavos/kaelen-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 65,000 | 1.77 MB | 4096 | `2056745e7631d1a3f12e0632c1b648cabed8adb047b36aa05ac5a9a53a73218f` |
| `lod1.glb` | 23,800 | 0.76 MB | 2048 | `1203f25e18c9e3c43f25a7f01286b9137653baee18b13be43775dc243e9a1dfe` |
| `lod2.glb` | 6,989 | 0.35 MB | 512 | `b5cf10439e9f905df98daae0d853cc1f22350e7d17f3bd5379ce09697655f8ad` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

Plays `kaelen` in `shadowing-silverhand` and `the-hideout`.

## What they added to the method

- `head.hood.hair` 24, new for them: the long hair inside the hood is painted over the bare neck and the ear behind it.
- The long cloak starts well up inside the short cape.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh kaelen
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/kaelen/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 220 of 3,983 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 13 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 2 over a limit: a 19.4° kink where Run repeats and the hips goes 42.3 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1. mm from the front and 1.1 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored them beside `silas`, a figure from a paid model maker, with names hidden and the order swapped. Both put `silas` first, 75% and 82% sure. The first gave 7, 7, 5, 5, 4 for face, body, clothes, hands and finish against 6, 7, 8, 4, 6. The second gave 7, 7, 5, 4, 4 against 6, 7, 8, 5, 7. Before that: 0 to 2 beside `elaraen`, then 0 to 2 beside `elaraen`, then 0 to 2 beside `silas`, then 0 to 2 beside `silas`, then 0 to 2 beside `silas`. What the judges named was mended after each. John has not yet looked at it.

Known faults:

- Judges read the hollow of the hood as gaps and hard edges round the face.
- Cloak, trousers and boots are painted in dull streaks, and are hard to tell apart.
- Gloved hands are plain.
- The face does not move in speech.
