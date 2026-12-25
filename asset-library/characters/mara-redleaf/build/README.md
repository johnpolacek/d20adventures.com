# Mara Redleaf

Mara Redleaf, the halfling pickpocket in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. She cost no money.

The front was painted from her own card, `public/stage/fixtures/welcome-to-kordavos/mara-redleaf-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 55,999 | 2.55 MB | 4096 | `910ea5562b959dcca9a51acdabff1455218b59d1f9d60dfb7cb37f630d80b5d0` |
| `lod1.glb` | 20,600 | 1.02 MB | 2048 | `ecf629ac22d3068b0d21313e1f761053abc8045de8625e43353058a23dd80ccf` |
| `lod2.glb` | 6,090 | 0.40 MB | 512 | `2d50f70ff8e499fd26193c5f82a7537bc0148808509c42930232e63816469424` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

Plays `mara-redleaf` in `beset-by-street-urchins`.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh mara-redleaf
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/mara-redleaf/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 117 of 3,937 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 22 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 6 over a limit: a 25.0° kink where Run repeats and the foot goes 8.0 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1.1 mm from the front and 1.1 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored her beside `branka`, with names hidden and the order swapped. Both put `branka` first, 85% and 85% sure. The first gave 7, 6, 6, 4, 5 for face, body, clothes, hands and finish against 5, 7, 9, 7, 7. The second gave 6, 6, 6, 3, 5 against 7, 7, 9, 7, 7. Before that: 0 to 2 beside `branka`. What the judges named was mended after each. John has not yet looked at it.

Known faults:

- The long cloak on the card is left off.
- A lump of bare skin and a ragged join show beside the neck, over the collar of the cape.
- The hand on the flute is soft, and the flute touches the skirt.
- The hands are thick.
- The face does not move in speech.
