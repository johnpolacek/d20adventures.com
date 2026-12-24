# Clive Stonebrook

Clive Stonebrook, sommelier of the Blackthorn house in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. He cost no money.

The front was painted from his own card, `public/stage/fixtures/welcome-to-kordavos/clive-stonebrook-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 56,000 | 2.03 MB | 4096 | `0c6469eea14f78cbbb4c7d100769c928dea68dfd15f3bd13d7c53fb106a2599b` |
| `lod1.glb` | 20,599 | 0.83 MB | 2048 | `1d59213d55baaf90daaf963bca4c269965e9d8efa9d3dc7ff7299bdd5fe6a80e` |
| `lod2.glb` | 6,090 | 0.36 MB | 512 | `a7fe9fbcf5d04667b3f926dc15f7a2751684d00e1383decd70c48a123cae1f4f` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

Plays `clive-stonebrook` in `the-wine-cellar`.

## What he added to the method

- The grey hair beside his brow was painted darker in the front close-up than from the side. It was made lighter there, by hand.
- The bottle is in his left hand.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh clive-stonebrook
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/clive-stonebrook/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 170 of 3,857 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 9 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 2 over a limit: a 19.1° kink where Run repeats and the head goes 9.6 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1. mm from the front and 1.1 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored him beside `dmitri-kaftan`, a figure from a paid model maker, with names hidden and the order swapped. One put him first, 55% sure and one put `dmitri-kaftan` first, 60% sure. The first gave 8, 7, 6, 4, 7 for face, body, clothes, hands and finish against 7, 7, 7, 6, 7. The second gave 8, 7, 6, 4, 6 against 6, 7, 8, 7, 7. John has not yet looked at it.

Known faults:

- The fingers round the bottle run together close up.
- The coat, stockings and shoes are one dull brown, so they are hard to tell apart from a distance.
- The face does not move in speech.
