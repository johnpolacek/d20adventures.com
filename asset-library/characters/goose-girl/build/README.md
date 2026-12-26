# Goose girl

A girl of eleven in Kordavos who minds geese, in a green homespun dress with an oatmeal shawl crossed and knotted behind, and one black plait. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-25. No money was spent.

John chose the design from pictures. There was no card before, so the front was painted new and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 53,000 | 2.44 MB | 4096 | `d4d7f61927894bba672f34f22e184cee9d3549805c28539a28d492e288d8544d` |
| `lod1.glb` | 19,699 | 1.20 MB | 2048 | `da489cc41e16acd0b0c39cbbba3d0a33f89f5767b85cb7fea988bc20eb0da41f` |
| `lod2.glb` | 5,839 | 0.38 MB | 512 | `7f2a70dcadcf4f6ed8089e441459701ea2b2124dc52dc617342c60a22a2c0bd0` |

Clips: Idle, Walk, Talk, Run, Hit, Fall. The feet keep pace at 0.63 m/s in Walk.

## What this one added to the method

- She had a second chin. The close-up of her face lay at the least size `head.scale` allows, 0.27, and was still too large. `[0.21, 0.39]` let it settle.
- A second plait was painted on the shawl beside the real one. Touches named `back-left` and `back-right`, seen from behind each shoulder, took it off.
- The hem of the shawl was torn over the sleeves. `hem-left` and `hem-right` painted it from the side, and `ledge-left` and `ledge-right` from below, where the shape ends in a ledge.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh goose-girl
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/goose-girl/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | 115 of 3,712 sampled faces folded. `festival-girl` has 108 of 3,717 |
| Weights, clips, weapons, review | Pass, with no weapon clips to check |
| Arms | 14 over a limit, most of them at the shoulders. `festival-girl` has 13 |
| Legs | 6 over a limit, a 19.1° kink where Run repeats and Fall 7.6 cm under the ground among them |
| Head against the pictures | Within 0.2 mm from the front and 0.3 mm from the side, at the middle of all places measured |
| Under the game's light | Seen near, far and moving on the asset page, and in the crowds of The Harvest Festival and Clan Conflict |

One blind judge scored the three children of Kordavos beside `festival-girl`, with names hidden and the order drawn by lot. This one came first of four, 80% sure: 9, 8, 8, 6, 8 for face, body, clothes, hands and finish. `festival-girl` came third with 7, 7, 8, 5, 6. The judge said all four pass in a crowd.

Known faults:

- The corners of the shawl stand out stiffly over the arms.
- Her hair looks grey at the crown under a strong light.
- Her face reads a little old for her size.
- The fingers are soft and partly fused up close.
- The face does not move in speech.
