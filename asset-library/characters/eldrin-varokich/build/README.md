# Eldrin Varokich

The Archivist of the Old Grand Library in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. They cost no money.

The front was painted from their own card, `public/stage/fixtures/welcome-to-kordavos/eldrin-varokich-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 56,000 | 2.05 MB | 4096 | `acb9d6b7ded673e8541f8d30995f3407cc10bb4b553e427cd87a34e6e0f53e2b` |
| `lod1.glb` | 20,595 | 0.83 MB | 2048 | `66cb79d0292ec4ee45859022ae895fa1613a8c8d271edec4af572538d1714e49` |
| `lod2.glb` | 6,090 | 0.34 MB | 512 | `fdb727ac98dc0607fa9485b3193371bd0cf0a08e9db15efe1afe7778562d3a41` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

Plays `eldrin-varokich` in `the-old-grand-library`.

## What they added to the method

- `head.dome`: a bald crown keeps its skin up to the very top.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh eldrin-varokich
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/eldrin-varokich/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 77 of 3,879 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 15 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 4 over a limit: a 19.1° kink where Run repeats and the head goes 8.4 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1.2 mm from the front and 1.1 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored them beside `oskar`, a figure from a paid model maker, with names hidden and the order swapped. One put them first, 70% sure and one put `oskar` first, 60% sure. The first gave 8, 7, 6, 6, 6 for face, body, clothes, hands and finish against 6, 6, 7, 4, 6. The second gave 8, 6, 6, 5, 6 against 6, 7, 8, 4, 6. Before that: 0 to 2 beside `oskar`. What the judges named was mended after each. John has not yet looked at it.

Known faults:

- The neck and collar are blotchy from close by.
- The ends of the stole look see-through where they meet the skirt.
- The robe is flat, with few folds.
- The face does not move in speech.
