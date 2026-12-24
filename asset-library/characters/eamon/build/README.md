# Eamon

The old storyteller Eamon, in ten encounters of Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-23. He cost no money.

The front was painted from his own card, `public/stage/fixtures/welcome-to-kordavos/eamon-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 70,999 | 2.84 MB | 4096 | `28f6ea32b210f61a2ac3be25a113a13b7bdb07542e8282d14dcc5d76222cd6db` |
| `lod1.glb` | 25,098 | 1.11 MB | 2048 | `54c57e3cf733118293a6ef720e34c33a29e92f300b588daa26d634f612a209f4` |
| `lod2.glb` | 7,339 | 0.42 MB | 512 | `fd2c914d3b173eddde0da4622c8e572bc55b4240dcdad6cb20c71e3d75486214` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

Plays `eamon` in `an-unsolicited-opportunity`, `big-empty`, `final-confrontation`, `forgotten-temple`, `into-the-catacombs`, `the-dragonbone-inn`, `the-hunt-for-the-assassin`, `the-sealed-door`, `the-speech` and `through-the-labyrinth`.

## What he added to the method

- `gear` fixed to the head: the rims and temples of his spectacles.
- His book is `gear` in three parts, held closed in one hand.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh eamon
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/eamon/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 355 of 3,855 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 12 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 5 over a limit: a 19.4° kink where Run repeats and the hips goes 18.1 cm below the ground in Fall |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored him beside `oskar`, a figure from a paid model maker, with names hidden and the order swapped. Both put him first, 68% and 75% sure. The first gave 8, 6, 7, 5, 6 for face, body, clothes, hands and finish against 6, 7, 7, 4, 6. The second gave 8, 7, 8, 5, 6 against 6, 6, 7, 5, 7. Before that: 0 to 1 beside `oskar`, then 0 to 2 beside `oskar`. What the judges named was mended after each. John has not yet looked at it.

Known faults:

- About 2.6% of the cloth at his shoulders has little of the texture and is soft from close by.
- The face does not move in speech.
