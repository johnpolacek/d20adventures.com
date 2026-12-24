# Road-Worn Traveller

A tired traveller in the Dragonbone Inn in Welcome to Kordavos. She sits with a bowl and a spoon. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. She cost no money.

The front was painted from her own card, `public/stage/fixtures/welcome-to-kordavos/patron-traveller-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 65,000 | 2.46 MB | 4096 | `22e6a8d6804c2c983f863e2329dbd94e51dc6b231b1190800817cc864aaebe57` |
| `lod1.glb` | 23,299 | 1.08 MB | 2048 | `1fe9e7e8593c4db9b23d95152609b9db8ba953803f5223a5b3eb8d39df435655` |
| `lod2.glb` | 6,837 | 0.46 MB | 512 | `2245c8b98d739ae817dd19a64bb1092d416742fcc9077982886932290ea3bfd4` |

Clips: Idle, Walk, Talk, Run, Hit, Fall, Seated.

Plays `patron-traveller` in `the-dragonbone-inn` (sitting).

## What she added to the method

- `pose.seat` with a gown: the skirt lies over her lap and hangs from her knees.
- `gear` with `hand`: the bowl is in her left hand and the spoon in her right.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh patron-traveller
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/patron-traveller/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 252 of 3,931 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 7 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 10 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 2 over a limit: a 19.1° kink where Run repeats and the head goes 13.2 cm below the ground in Fall |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored her beside `merchant`, a figure from a paid model maker, with names hidden and the order swapped. Both called it a tie, 55% and 55% sure. The first gave 8, 7, 6, 6, 6 for face, body, clothes, hands and finish against 6, 7, 8, 5, 6. The second gave 7, 7, 6, 5, 6 against 6, 7, 8, 4, 6. Before that: 0 to 2 beside `merchant`, then 0 to 2 beside `merchant`. What the judges named was mended after each. John has not yet looked at it.

Known faults:

- Her hair looks painted, and the bun is a ball.
- The skirt’s stripes stand in for folds.
- The capelet has dark blotches.
- What is in the bowl is a flat disc.
- The face does not move in speech.
