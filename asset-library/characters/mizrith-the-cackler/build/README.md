# Mizrith the Cackler

Mizrith the Cackler, who sells curios in the hidden market in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. They cost no money.

The front was painted from their own card, `public/stage/fixtures/welcome-to-kordavos/mizrith-the-cackler-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 53,000 | 2.97 MB | 4096 | `38ded746bf02284b109ef89fd6bbd5842c48e17e78f3276782e37c4438cd8bf6` |
| `lod1.glb` | 19,700 | 1.09 MB | 2048 | `8326f7c91b036a25408c5852c3362d9d442433fa34fac409a51903a723d6ea72` |
| `lod2.glb` | 5,839 | 0.36 MB | 512 | `9948250eb5837bdec72ac57941cf99e0e9db322434235d4e6d9cbe3d9fa71adc` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

Plays `mizrith-the-cackler` in `labyrinthine-stalls`.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh mizrith-the-cackler
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/mizrith-the-cackler/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 87 of 3,821 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 17 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 7 over a limit: a 27.6° kink where Run repeats and the foot goes 7.9 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 2. mm from the front and 2. mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored them beside `branka`, with names hidden and the order swapped. Both put `branka` first, 90% and 90% sure. The first gave 7, 6, 7, 4, 4 for face, body, clothes, hands and finish against 8, 7, 8, 6, 6. The second gave 5, 6, 6, 4, 4 against 7, 8, 8, 7, 6. Before that: 0 to 2 beside `branka`. What the judges named was mended after each. John has not yet looked at it.

Known faults:

- The tips of the long ears are ragged close up, and their backs are blotched.
- The rings on the fingers and the small wares on the card are left off.
- The coat is closed and the end of the scarf hangs behind. On the card the coat is open and the scarf hangs in front.
- The wild hair of the card is combed back.
- The mouth is closed, not grinning with teeth as on the card.
- The hands are pale and soft, with fingers that run together.
- The scarf and the beard overlap in ragged slivers from the side.
- The face does not move in speech.
