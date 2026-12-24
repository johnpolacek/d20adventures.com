# Young Acolyte

The young acolyte who reads in the Old Grand Library in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. They cost no money.

The front was painted from their own card, `public/stage/fixtures/welcome-to-kordavos/reader-acolyte-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 62,000 | 2.60 MB | 4096 | `668a2da7687655cb2ed6703558bcdf4e3b2501196e871f90aa9f0b82c8d01c9d` |
| `lod1.glb` | 22,400 | 1.05 MB | 2048 | `12f739c5b6b7921882d1c1c1a1c96754e556121748e04f7362bec575a8cda0f4` |
| `lod2.glb` | 6,590 | 0.46 MB | 512 | `636d9bd6a810fb94bf128640f2ae8d1dd9d10b418ef176808846d1f4c208aa73` |

Clips: Idle, Walk, Talk, Run, Hit, Fall, Seated.

Plays `reader-acolyte` in `the-old-grand-library` (sitting).

## What they added to the method

- `touch` with `neck-left` and `neck-right`: the jaw, the neck and the collar were painted again from beside them.
- The board and the quill are held at the `Seated` pose, since that is how they are met.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh reader-acolyte
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/reader-acolyte/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 106 of 3,759 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 7 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 17 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 2 over a limit: a 19.3° kink where Run repeats and the foot goes 11.3 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1.1 mm from the front and 1.4 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored them beside `sister-mira`, a figure from a paid model maker, with names hidden and the order swapped. Both put `sister-mira` first, 80% and 90% sure. The first gave 7, 6, 5, 4, 5 for face, body, clothes, hands and finish against 7, 7, 8, 5, 6. The second gave 7, 6, 5, 3, 4 against 7, 7, 8, 5, 6. Before that: 0 to 2 beside `sister-mira`. What the judges named was mended after each. John has not yet looked at it.

Known faults:

- The plain robe is flat, with little to tell the cloth by.
- The edges of the hood by the ears are rough up close.
- The quill and the writing board are thin.
- The face does not move in speech.
