# Ancient dead warrior

The ancient dead warriors of Big Empty in Welcome to Kordavos, one figure for all three. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. They cost no money.

The front was painted from their own card, `public/stage/fixtures/welcome-to-kordavos/ancient-undead-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 59,000 | 2.81 MB | 4096 | `0461aab308dea06a9e77765ea6246594fcea1495c833b686315ec31494941467` |
| `lod1.glb` | 21,499 | 1.14 MB | 2048 | `8f6a15f54c114bdad503a7948a4d5c59d0c12d71bf13d8df35d68bb771add6af` |
| `lod2.glb` | 6,340 | 0.53 MB | 512 | `94487c1b9ce3ba2decd1389fd55f1681e4206f66689b27f8374e4906c9539183` |

Clips: Idle, Walk, Talk, Run, Hit, Fall, Sword Idle, Swing, Block, Sidestep.

Plays `ancient-undead`, `ancient-undead-2` and `ancient-undead-3` in `big-empty`.

## What they added to the method

- `head.seen` marks the places on a skull that no face finder knows, so its side picture lines up with its front.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh ancient-undead
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/ancient-undead/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 89 of 3,603 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 10 clips |
| Weapons | Passes, Sword Idle, Swing, Block |
| Review | Passes |
| Arms | 33 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 2 over a limit: a 19.4° kink where Run repeats and the foot goes 16.2 cm below the ground in Fall |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored them beside `guard`, with names hidden and the order swapped. One put them first, 60% sure and one put `guard` first, 60% sure. The first gave 8, 6, 8, 5, 6 for face, body, clothes, hands and finish against 6, 7, 8, 6, 6. The second gave 8, 7, 7, 4, 6 against 6, 8, 8, 7, 7. John has not yet looked at it.

Known faults:

- The fur is smeared on top of each shoulder, where no picture looks straight down.
- The bones of the arms and legs are closed shapes. The gaps between them are painted.
- The three are the same figure.
- The face does not move in speech.
