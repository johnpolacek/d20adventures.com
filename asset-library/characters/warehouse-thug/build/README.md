# Warehouse thug

One of Scarface Alaric’s hired blades in the warehouse in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. They cost no money.

The front was painted from their own card, `public/stage/fixtures/welcome-to-kordavos/warehouse-thug-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 55,999 | 2.42 MB | 4096 | `0ddb65bdcb416daf3b3369763822112ca0343849472b6273eb62dd8ca813e307` |
| `lod1.glb` | 20,600 | 1.27 MB | 2048 | `5f92139ad5d05d3fbcbcd74fb86b9849f6561198eb7201c9a1542c87baef37f7` |
| `lod2.glb` | 6,089 | 0.52 MB | 512 | `926b752ce3c9ae40aea693abff7aa111539c0d481e2bac2f10a1d8042ddc0ec6` |

Clips: Idle, Walk, Talk, Run, Hit, Fall, Sword Idle, Swing, Block, Sidestep.

Plays `warehouse-thug` in `mystery-cargo`.

## What they added to the method

- `arm.join`: the end of a bare forearm goes in under the skin of the hand and bends with it, and the hand takes the forearm’s colour. A rim showed round every bare wrist before.
- `pose.arms`: the sword is held clear of the hip with its point down. The fist was inside the thigh.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh warehouse-thug
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/warehouse-thug/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 89 of 3,833 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 10 clips |
| Weapons | Passes, Sword Idle, Swing, Block |
| Review | Passes |
| Arms | 31 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 2 over a limit: a 19.1° kink where Run repeats and the foot goes 10.6 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 0.9 mm from the front and 1.2 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored them beside `oskar`, a figure from a paid model maker, with names hidden and the order swapped. One put them first, 55% sure and one put `oskar` first, 55% sure. The first gave 8, 8, 5, 5, 6 for face, body, clothes, hands and finish against 6, 7, 8, 4, 6. The second gave 8, 7, 6, 5, 6 against 7, 7, 8, 5, 7. Before that: 0 to 2 beside `oskar`. What the judges named was mended after each. John has not yet looked at it.

Known faults:

- The stains and folds of the shirt and trousers are soft and blotchy from close by.
- The fingers do not close all the way round the sword.
- The face does not move in speech.
