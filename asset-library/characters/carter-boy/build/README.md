# Carter’s boy

A carter’s son of eight in Kordavos, with chestnut curls, an ochre tunic and a green patch on one elbow. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-25. No money was spent.

John chose the design from pictures. There was no card before, so the front was painted new and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 53,000 | 2.49 MB | 4096 | `39bb234746cd38f7457814dbb44212436a7eedda1109fa492e6d5e24d7fc6605` |
| `lod1.glb` | 19,699 | 1.23 MB | 2048 | `831b59946c5a0b0ad860c1d3c57a31fe63eac27d54b14d91c4d2014d43b4648c` |
| `lod2.glb` | 5,840 | 0.38 MB | 512 | `d86b001828b5bf164df856eaa6db648f712f2ca166bd6ed814e28c9f13a28d4c` |

Clips: Idle, Walk, Talk, Run, Hit, Fall. The feet keep pace at 0.55 m/s in Walk.

## What this one added to the method

- His green elbow patch came out four ways: square on the outside of the sleeve, twice from behind, again inside the arm and mirrored on the other sleeve. `views.right.hide` took off the mirrored one. Touches named `sleeve-left`, `elbow` and `inner` mended the rest.
- His hands turned the ochre of the cuff, since the skin was sampled in the shade of the thumb. `arm.skin` says where to sample it.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh carter-boy
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/carter-boy/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | 120 of 3,707 sampled faces folded. `festival-girl` has 108 of 3,717 |
| Weights, clips, weapons, review | Pass, with no weapon clips to check |
| Arms | 16 over a limit, most of them at the shoulders. `festival-girl` has 13 |
| Legs | 2 over a limit: a 25.1° kink where Run repeats, and Fall 6.6 cm under the ground |
| Head against the pictures | Within 0.3 mm from the front and 0.4 mm from the side, at the middle of all places measured |
| Under the game's light | Seen near, far and moving on the asset page, and in the crowds of The Harvest Festival and Clan Conflict |

One blind judge scored the three children of Kordavos beside `festival-girl`, with names hidden and the order drawn by lot. This one came second of four: 8, 7, 7, 5, 6 for face, body, clothes, hands and finish. `festival-girl` came third with 7, 7, 8, 5, 6. The judge found the patch twice from behind. That was mended after the scores. The judge said all four pass in a crowd.

Known faults:

- His curls are painted on a smooth shell, a little faceted in outline.
- The hem of the tunic is a hard, ragged cut with a dark underside.
- A pale smear shows in the hair behind the ear.
- The fingers are soft and partly fused up close.
- The face does not move in speech.
