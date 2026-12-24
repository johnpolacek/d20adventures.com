# Street fiddler

The street fiddler in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. They cost no money.

The front was painted from their own card, `public/stage/fixtures/welcome-to-kordavos/fiddler-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 68,000 | 2.47 MB | 4096 | `7ab1e746ecf5422caa0412f8d085fb52020813d7b4a2bc1bb9f31d3d083ac14c` |
| `lod1.glb` | 24,699 | 1.02 MB | 2048 | `e89dea6f19136c0fec3884d15c61bfdbbecb4ce74314c4323e1aaf26389d3619` |
| `lod2.glb` | 7,239 | 0.43 MB | 512 | `097267062bccffb0ea8e239be7c8103c42973efabc465881fdc02006d7e40531` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

Plays `fiddler` in `beset-by-street-urchins` and `welcome-to-the-lower-districts`.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh fiddler
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/fiddler/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 178 of 3,716 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 26 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 2 over a limit: a 19.1° kink where Run repeats and the head goes 9.7 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1. mm from the front and 1.1 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored them beside `patron-traveller`, with names hidden and the order swapped. Both put them first, 75% and 80% sure. The first gave 8, 7, 7, 5, 6 for face, body, clothes, hands and finish against 6, 7, 6, 5, 6. The second gave 8, 7, 8, 5, 7 against 7, 7, 6, 5, 6. Before that: 0 to 2 beside `patron-traveller`. What the judges named was mended after each. John has not yet looked at it.

Known faults:

- The bow does not move across the strings, and the violin sits a little off the chin.
- The fingers do not close well round the neck of the violin.
- The eyes are closed, as on the card.
- The face does not move in speech.
