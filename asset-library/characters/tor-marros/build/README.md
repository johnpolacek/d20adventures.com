# Tor Marros

Tor Marros, the tattooed dockworker who meets the company in Arrival at the Docks. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. He cost no money.

The front was painted from his own card, `public/stage/fixtures/welcome-to-kordavos/tor-marros-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 59,156 | 2.58 MB | 4096 | `a3d269ed724e6254df05268394709c1ea5d092ab35fa1c71cb07af2bd6dec203` |
| `lod1.glb` | 22,768 | 1.02 MB | 2048 | `70d748dd70dbe36c9556257dea650503f762e530a1fa55f7767e46d1abd65a58` |
| `lod2.glb` | 7,089 | 0.42 MB | 512 | `b624631d62bf71340f769ca35c17750819cf57f0e3556a2143eafd818eff18cd` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

Plays `tor-marros` in `arrival-at-the-docks`.

## What he added to the method

- `gear[].coil`: his rope is a real coil, wound in seven loops from one painted strand.
- `head.most` 2: stubble on a shaved head lies close, with no ledge above the ears.
- `arm.over` and `arm.hidden`: a bare arm runs up under the edge of a sleeveless shirt.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh tor-marros
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/tor-marros/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 290 of 3,661 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 12 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 2 over a limit: a 19.1° kink where Run repeats and the foot goes 11.7 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 0.9 mm from the front and 1.1 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored him beside `merchant`, a figure from a paid model maker, with names hidden and the order swapped. One put him first, 60% sure and one put `merchant` first, 55% sure. The first gave 8, 7, 7, 6, 6 for face, body, clothes, hands and finish against 6, 6, 8, 5, 7. The second gave 7, 6, 6, 5, 5 against 6, 7, 7, 4, 6. Before that: 0 to 2 beside `merchant`, then 0 to 2 beside `merchant`, then 0 to 2 beside `merchant`, then 1 to 1 beside `merchant`. What the judges named was mended after each. An earlier second judging is not counted, because its pictures were of the build before. John has not yet looked at it.

Known faults:

- The shirt stands off his shoulders with a hard edge, so his arms look set in.
- The paint of his shirt and breeches is soft and blotchy from close by.
- There is a small dark mark at each temple.
- The face does not move in speech.
