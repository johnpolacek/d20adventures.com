# Old lady in a swan mask

An old lady behind a white swan mask, in an ermine cape, for the ball and the auction in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-25. They cost no money.

John picked the design from painted candidates. The front was painted from the words in `prompts/front.txt`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 52,999 | 2.61 MB | 4096 | `8a1c42a331e645905d2c146ce639a0caed5bbcdb1ac9f49ac994f47ab5e7e408` |
| `lod1.glb` | 19,700 | 1.25 MB | 2048 | `eb94ee9b5bf6f60ff158934b0fc2f9441d3c88872a187c62603a7faf091c0da9` |
| `lod2.glb` | 5,839 | 0.41 MB | 512 | `844d6beceff04a0513409764a949115c0ae69f80b257c01c4da5be045ea91883` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

## What they added to the method

- Nothing new.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh guest-swan
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/guest-swan/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 89 of 3,643 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 9 over a limit, at the shoulders in most clips |
| Legs | 6 over a limit. The head goes 9.1 cm below the ground in Fall |
| In play | Seen in Inside the Ball and A Distraction, on the cast and in the crowd |

Two blind judges scored them beside `guest-ivory`, a figure we had, with names hidden and the order swapped. The first two put the new guest behind, 66% and 70% sure, over hands too large for the arms. The hands were made smaller, from 0.99 to 0.84, and two new judges looked. Both still put the new guest behind, 54% and 66% sure. The first gave 8, 6, 7, 6, 7 for face, body, clothes, hands and finish against 8, 7, 7, 6, 6. The second gave 8, 5, 6, 6, 7 against 8, 7, 7, 6, 7. John has not yet looked at the finished figure.

Known faults:

- The gown is a narrow tube that clings to the legs behind, and the stags bend there.
- A small flap stands out at the back of the hem.
- The mask runs into the cap at the temples.
- The black tips of the ermine smear by the collar.
- The head looks a little large on the thin body.
- The face does not move in speech.
