# Quiet urchin

A child of the lower districts in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. They cost no money.

The front was painted from their own card, `public/stage/fixtures/welcome-to-kordavos/urchin-b-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 55,999 | 1.87 MB | 4096 | `c78689838eb17422e728e1dd0e79fa33d1e1bdb0c5165b4430da0b937b30f356` |
| `lod1.glb` | 20,600 | 1.02 MB | 2048 | `50d0e0cc244a2a09827418484479c2b9a11cd0e8a7d2d6c63af891917ab00ccf` |
| `lod2.glb` | 6,090 | 0.38 MB | 512 | `a824326e411edb72de075bda0b34ae52baa6365fcf592f8331e48d72ed6adbd3` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

Plays `urchin-b` in `beset-by-street-urchins`.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh urchin-b
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/urchin-b/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 170 of 3,920 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 23 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 6 over a limit: a 29.7° kink where Run repeats and the hips goes 8.4 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1.3 mm from the front and 1.5 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored them beside `poppen`, with names hidden and the order swapped. Both put `poppen` first, 85% and 90% sure. The first gave 7, 6, 6, 3, 6 for face, body, clothes, hands and finish against 7, 7, 8, 6, 7. The second gave 6, 6, 6, 3, 5 against 7, 7, 8, 7, 7. Before that: 0 to 2 beside `poppen`. What the judges named was mended after each. John has not yet looked at it.

Known faults:

- The hands are small and lumpy, and mostly inside the cuffs.
- The satchel has no strap.
- Ragged edges show round the ears and the neck close up.
- The coat is buttoned up. On the card it hangs open over a pale shirt.
- The braids are wound round the head, not hanging loose as on the card.
- The face does not move in speech.
