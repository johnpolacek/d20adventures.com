# Blackthorn guard

The guards of the Blackthorn house in Welcome to Kordavos, one figure for both. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. They cost no money.

The front was painted from their own card, `public/stage/fixtures/welcome-to-kordavos/blackthorn-guard-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 58,999 | 2.59 MB | 4096 | `c8b3db864766bae507a621cbadad2e57dd129e6baf2a262f51906f5944d57c91` |
| `lod1.glb` | 21,499 | 1.04 MB | 2048 | `6bed09edf7931f2d9ebdd7c86b146a954e09cd6d85c2c542a01901c78a493ddc` |
| `lod2.glb` | 6,339 | 0.39 MB | 512 | `e101a1c0652c0f37d9e276fd1fbd1a0efac6a67df80dc08be8c1f9d4f8597eca` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

Plays `blackthorn-guard` and `blackthorn-guard-2` in `the-hunt-for-the-assassin` and `the-lavish-corridor`.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh blackthorn-guard
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/blackthorn-guard/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 99 of 3,590 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 12 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 7 over a limit: a 26.0° kink where Run repeats and the foot goes 58.7 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 0.8 mm from the front and 1. mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored them beside `caravan-guard-b`, with names hidden and the order swapped. Both put them first, 60% and 58% sure. The first gave 7, 7, 8, 5, 6 for face, body, clothes, hands and finish against 7, 7, 6, 6, 6. The second gave 7, 7, 8, 5, 5 against 7, 7, 6, 5, 5. John has not yet looked at it.

Known faults:

- The two are the same figure.
- The halberd’s head is pale and soft close up, and its blade hides the face from one side.
- The hands are bare, though the card shows steel gloves.
- The face does not move in speech.
