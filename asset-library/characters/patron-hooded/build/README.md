# Hooded Stranger

A hooded stranger at a corner table, in the Dragonbone Inn and the Silver Serpent Tavern in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. He cost no money.

The front was painted from his own card, `public/stage/fixtures/welcome-to-kordavos/patron-hooded-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 67,999 | 2.17 MB | 4096 | `e3f1409ce5566a60d351c67938e50517206d85926363a12efa5d2cfb22777264` |
| `lod1.glb` | 24,699 | 1.26 MB | 2048 | `db7e1ad624092a190bbbc4d573b7ae3761f54b0360b0390f4038d322e29fe67a` |
| `lod2.glb` | 7,239 | 0.58 MB | 512 | `1b70a67ee51ad3ff90572c4986081f07b80895f5f95ca8fb66b7c17c43b5f6ec` |

Clips: Idle, Walk, Talk, Run, Hit, Fall, Sword Idle, Swing, Block, Sidestep, Seated.

Plays `patron-hooded` in `an-unsolicited-opportunity` (sitting), `the-dragonbone-inn` (sitting) and `the-silver-serpent-tavern` (sitting).

## What he added to the method

- `head.hood`: the first real hood with this method. It is cloth with an inside, open in front, and his head stands in it.
- The inside of the hood is dark in every light, by an occlusion map.
- Skin that no picture shows, beside the hood’s edge, is filled smoothly from the skin around it.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh patron-hooded
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/patron-hooded/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 251 of 3,760 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 11 clips |
| Weapons | Passes, Sword Idle, Swing, Block |
| Review | Passes |
| Arms | 27 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 2 over a limit: a 19.1° kink where Run repeats and the hips goes 50.0 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 0.8 mm from the front and 0.8 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored him beside `townsman`, a figure from a paid model maker, with names hidden and the order swapped. Both put him first, 75% and 70% sure. The first gave 7, 7, 7, 6, 6 for face, body, clothes, hands and finish against 6, 7, 5, 5, 5. The second gave 7, 6, 7, 6, 7 against 6, 7, 6, 5, 5. Before that: 0 to 2 beside `silas`, then 0 to 2 beside `silas`, then 0 to 2 beside `silas`, then 0 to 2 beside `silas`, then 0 to 2 beside `teamster-tunic`, then 0 to 2 beside `lyra-scholar`, then 0 to 2 beside `lyra-scholar`. What the judges named was mended after each. The townsman has a tear in his own hem, which both judges named. John has not yet looked at it.

Known faults:

- No hair shows under the hood, so the face can look set into it.
- The cape is stiff and its paint is muddy from close by.
- When he falls, the cape goes 50 cm into the ground.
- The face does not move in speech.
