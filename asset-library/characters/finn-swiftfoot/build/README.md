# Finn Swiftfoot

Finn Swiftfoot, the tumbler who draws eyes while Mara steals, in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. They cost no money.

The front was painted from their own card, `public/stage/fixtures/welcome-to-kordavos/finn-swiftfoot-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 56,000 | 1.82 MB | 4096 | `5f9e0a1d70cc29e1d5106ec5cc98447d490394e5faf7faa3724ed629b126db04` |
| `lod1.glb` | 20,599 | 0.86 MB | 2048 | `1427f574ca8387db5be9be7f18c3401ccd0182a9e1f32be0ab575bc19dd31a18` |
| `lod2.glb` | 6,090 | 0.35 MB | 512 | `f926433c57d513751567e0c397bac52ae8e7084617efc8433cc875c505453686` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

Plays `finn-swiftfoot` in `beset-by-street-urchins`.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh finn-swiftfoot
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/finn-swiftfoot/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 81 of 3,889 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 24 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 2 over a limit: a 27.1° kink where Run repeats and the head goes 5.5 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1.2 mm from the front and 1.4 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored them beside `poppen`, with names hidden and the order swapped. Both put `poppen` first, 90% and 92% sure. The first gave 6, 5, 6, 4, 4 for face, body, clothes, hands and finish against 7, 7, 8, 6, 7. The second gave 6, 5, 6, 4, 4 against 8, 7, 8, 7, 7. Before that: 0 to 2 beside `poppen`, then 0 to 2 beside `poppen`. What the judges named was mended after each. John has not yet looked at it.

Known faults:

- The sleeves are blurred where the arm bends, with a pale patch and a hard edge at the wrist.
- The hands are soft and thick, like mitts.
- A thin dark line runs from the ear into the hair from the side.
- The neck is thick and the shoulders slope.
- The face does not move in speech.
