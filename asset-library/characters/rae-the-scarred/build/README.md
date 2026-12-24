# Rae the Scarred

Rae the Scarred, the young thief with the scarred chin in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. She cost no money.

The front was painted from her own card, `public/stage/fixtures/welcome-to-kordavos/rae-the-scarred-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 58,999 | 1.73 MB | 4096 | `79c02fafe1310e360f4dd8a10a8b77019332abb4c9ad59378312a3fd5590e69b` |
| `lod1.glb` | 21,499 | 0.76 MB | 2048 | `20ebde70004ea5dd2d6c611956f19362f6c7d5749c6675346438966b354b4802` |
| `lod2.glb` | 6,338 | 0.34 MB | 512 | `52f8653f5ba3c48c9d0b6e1eff21c36438b8881c61cd5e8bc04fbd60c386abeb` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

Plays `rae-the-scarred` in `labyrinthine-stalls`.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh rae-the-scarred
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/rae-the-scarred/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 111 of 3,605 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 22 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 2 over a limit: a 19.1° kink where Run repeats and the foot goes 9.1 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1.2 mm from the front and 1.3 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored her beside `townswoman`, with names hidden and the order swapped. Both put `townswoman` first, 88% and 88% sure. The first gave 6, 7, 6, 5, 5 for face, body, clothes, hands and finish against 8, 7, 8, 6, 7. The second gave 5, 6, 6, 4, 5 against 8, 7, 7, 5, 7. Before that: 0 to 2 beside `elaraen`. What the judges named was mended after each. John has not yet looked at it.

Known faults:

- Her hair is one smooth shape, and its fringe ends on a hard line over the brow. Judges call it a helmet.
- The two cords round her neck are painted on the skin and stop at the edge of the cape.
- The face does not move in speech.
