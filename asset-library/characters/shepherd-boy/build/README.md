# Shepherd’s youngest

A boy of six in Kordavos, in a sheepskin waistcoat over an orange homespun shirt, with a bowl of flaxen hair shaved below. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-25. No money was spent.

John chose the design from pictures. There was no card before, so the front was painted new and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 53,000 | 2.51 MB | 4096 | `c4fde429dbe7dba31c0d575e66f470f3c56778cf572e4b9d931fa427873a2a7c` |
| `lod1.glb` | 19,700 | 1.23 MB | 2048 | `fbbaad35df0fd236bffbabb6dea1fef218836693d63084e65b6b113954c11c9b` |
| `lod2.glb` | 5,840 | 0.38 MB | 512 | `ec5b2269a3a05088a09d8a0ff93e367ea52432cfdde70b4539219791c9c512b5` |

Clips: Idle, Walk, Talk, Run, Hit, Fall. The feet keep pace at 0.48 m/s in Walk.

## What this one added to the method

- Grey flecks stood on both shoulders. A lower `arm.shoulder` mended them.
- The outside of his sleeves was a smooth smear from the shoulder to the cuff. Touches named `sleeve-left` and `sleeve-right`, seen from straight beside him, gave them their weave.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh shepherd-boy
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/shepherd-boy/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | 111 of 3,703 sampled faces folded. `festival-girl` has 108 of 3,717 |
| Weights, clips, weapons, review | Pass, with no weapon clips to check |
| Arms | 14 over a limit, most of them at the shoulders. `festival-girl` has 13 |
| Legs | 2 over a limit: a 25.4° kink where Run repeats, and Fall 6.0 cm under the ground |
| Head against the pictures | Within 0.3 mm from the front and 0.4 mm from the side, at the middle of all places measured |
| Under the game's light | Seen near, far and moving on the asset page, and in the crowds of The Harvest Festival and Clan Conflict |

One blind judge scored the three children of Kordavos beside `festival-girl`, with names hidden and the order drawn by lot. This one came fourth of four, 55% sure, close behind the third: 8, 6, 7, 5, 6 for face, body, clothes, hands and finish. `festival-girl` came third with 7, 7, 8, 5, 6. The judge said all four pass in a crowd.

Known faults:

- His hair is one solid bowl with a hard rim. The painting has it so.
- His shoulders are pointed.
- Pale smears show on the shoulder of the waistcoat, and the patches on the shirt are blurred.
- The fingers are soft and partly fused up close.
- The face does not move in speech.
