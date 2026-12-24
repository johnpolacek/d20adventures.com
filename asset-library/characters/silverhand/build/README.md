# Silverhand

Silverhand in Welcome to Kordavos, sitting and standing. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. They cost no money.

The front was painted from their own card, `public/stage/fixtures/welcome-to-kordavos/silverhand-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 64,999 | 2.48 MB | 4096 | `4429b7f8cf84263d5b6ecf3c7385e75d99edabcc9345f78ed753d6d0a9fcbd62` |
| `lod1.glb` | 23,800 | 0.94 MB | 2048 | `354a73140b4f76a1b8aadc7caf131cd11e66cb412fe88733ebf30eee16e493e9` |
| `lod2.glb` | 6,988 | 0.41 MB | 512 | `0fed437b867c819dec94e71f5d952654b8641b9e8aaa882ec5a3eea85f380bf1` |

Clips: Idle, Walk, Talk, Run, Hit, Fall, Seated.

Plays `silverhand` in `a-relic-of-old-valkara` (sitting), `face-to-face-with-silverhand` (sitting), `shadowing-silverhand`, `the-auction-begins` (sitting), `the-hideout` and `the-winning-bid`.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh silverhand
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/silverhand/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 160 of 3,980 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 7 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 11 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 3 over a limit: a 19.1° kink where Run repeats and the hips goes 51.4 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1. mm from the front and 1. mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored them beside `dmitri-kaftan`, a figure from a paid model maker, with names hidden and the order swapped. Both put `dmitri-kaftan` first, 85% and 88% sure. The first gave 7, 6, 6, 3, 4 for face, body, clothes, hands and finish against 6, 7, 8, 7, 8. The second gave 6, 6, 6, 3, 5 against 7, 8, 8, 7, 8. Before that: 0 to 2 beside `dmitri-kaftan`. The steel hand looked like grey stone, then like chalk. It is drawn in dark plates now, after the last judges saw it.,The neck of the shirt showed through the inside of the hood. The pictures that drew it there are gone. John has not yet looked at it.

Known faults:

- The belt that crosses the coat on the card is left off.
- The steel hand has the shape of the shared bare hand, with its plates drawn on.
- The inside of the hood below the chin is roughly painted.
- The face does not move in speech.
