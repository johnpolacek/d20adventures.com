# Dockworker in a Scarf

A dockworker in a knitted scarf at a table of the Silver Serpent Tavern in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. He cost no money.

The front was painted from his own card, `public/stage/fixtures/welcome-to-kordavos/dockworker-a-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 56,000 | 2.41 MB | 4096 | `c8fbb06765ebeeea2e29bafa491f35b06ec3f5477041193593c07ff8ec186116` |
| `lod1.glb` | 20,600 | 1.24 MB | 2048 | `30dd24e73917913b7899c000c3e6f08aba90b6e82700462e66059ccad20d6bb0` |
| `lod2.glb` | 6,089 | 0.44 MB | 512 | `0311da7fda4f9a1bda4db8f2ffdba127178fc1f6a7d0ceace4e93c01c4470671` |

Clips: Idle, Walk, Talk, Run, Hit, Fall, Seated.

Plays `dockworker-a` in `the-silver-serpent-tavern` (sitting).

## What he added to the method

- The crown of a shaved head is the skin’s own. It is no longer lifted and squeezed with the hair, which left a raised tab on top.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh dockworker-a
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/dockworker-a/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 157 of 3,857 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 7 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 9 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 2 over a limit: a 19.4° kink where Run repeats and the foot goes 10.2 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1.1 mm from the front and 1.2 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored him beside `oskar`, a figure from a paid model maker, with names hidden and the order swapped. One put him first, 62% sure and one called it a tie, 55% sure. The first gave 8, 7, 7, 6, 7 for face, body, clothes, hands and finish against 7, 7, 8, 4, 7. The second gave 7, 7, 7, 5, 6 against 6, 7, 7, 4, 6. Before that: 0 to 1 beside `oskar` with one tied, then 1 to 0 beside `oskar` with one tied. What the judges named was mended after each. John has not yet looked at it.

Known faults:

- The mug is a plain round shape, and he grips it stiffly.
- The scarf and the collar melt into each other from close by.
- The scarf is part of the body and does not move.
- The face does not move in speech.
