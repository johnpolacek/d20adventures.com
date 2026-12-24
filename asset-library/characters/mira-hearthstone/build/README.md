# Mira Hearthstone

Mira Hearthstone, the young servant who follows Clive in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. She cost no money.

The front was painted from her own card, `public/stage/fixtures/welcome-to-kordavos/mira-hearthstone-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 56,000 | 2.15 MB | 4096 | `8849aa99197fa8b6b6ef2423ef9655901ec71f979f590b3888d2e792fe27abd7` |
| `lod1.glb` | 20,600 | 0.87 MB | 2048 | `506f5ca42a6c7db84d32c9d8f657b888956942c76f7c2090d90006b8dde90479` |
| `lod2.glb` | 6,090 | 0.37 MB | 512 | `dcd8b5a7472d589f5af23ff9020c8297fe11cace3093c20402677fb602ef36c5` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

Plays `mira-hearthstone` in `the-wine-cellar`.

## What she added to the method

- `body.unfold`, new for her: a triangle of her apron was doubled over in the second level and showed as a dark speck. It is laid flat.
- The drop of sweat on her brow was painted out of the front close-up. In the game it read as a fault.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh mira-hearthstone
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/mira-hearthstone/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 156 of 3,882 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 11 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 4 over a limit: a 19.1° kink where Run repeats and the foot goes 10.2 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1.1 mm from the front and 1.2 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored her beside `sister-mira`, a figure from a paid model maker, with names hidden and the order swapped. Both put `sister-mira` first, 60% and 60% sure. The first gave 8, 7, 6, 3, 6 for face, body, clothes, hands and finish against 7, 7, 8, 5, 6. The second gave 8, 7, 6, 4, 6 against 6, 7, 8, 6, 6. Before that: 0 to 2 beside `lyra-scholar`, then 0 to 2 beside `townswoman`. What the judges named was mended after each. John has not yet looked at it.

Known faults:

- The pencil in her right hand was not made.
- The edge where the cap meets the hair is soft close up.
- The face does not move in speech.
