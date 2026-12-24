# Larya’s Retainer

The swordsman beside Larya Halloway in the Clan Conflict of Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-23. He cost no money.

His front was painted from his own card, `public/stage/fixtures/welcome-to-kordavos/photoreal/larya-retainer-front.webp`, so no candidates were painted. His coat was painted as a belted festival robe that closes below the belt, and his sword is in its scabbard.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 55,999 | 1.98 MB | 4096 | `49748cf00682ee0c81d9be022f58d7a90dca4360d506c6b84a01d146fa19e725` |
| `lod1.glb` | 20,600 | 0.87 MB | 2048 | `5b178672328087c42a32f012362703a1840bdb8a8f79c146cec0569ff2c43d78` |
| `lod2.glb` | 6,090 | 0.44 MB | 512 | `c73fe76da2b892586364d3260a3ec8c6b49e5d51dfa100f828edc6da197bfe1a` |

Clips: Idle, Walk, Talk, Run, Hit, Fall, Sword Idle, Swing, Block, Sidestep.

## What he added to the method

- `body.ridge.soft`: a sewn-on sleeve makes a crease on the shoulder, and the paint no longer changes there along a ragged line.
- `arm.fold` on plain cloth: the pale edge of a sleeve is not repeated as an arch on its outside.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh larya-retainer
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/larya-retainer/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 79 of 3,875 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes |
| Weapons | Swing, Block and Sword Idle pass |
| Arms | 27 over a limit. `merchant` has 15, Larya 19 and Barok 29 |
| Legs | A 19.1° kink where Run repeats, one knee over its width, and the tip of his scabbard 40.6 cm below the ground in Fall. He slides 2 to 5 cm a step |
| Outlines against the pictures | The body is within the limit on every side, and so is the back of the head. The front of the head is 2 mm over it and the left 5 mm, at the collar |
| `stage-verify`, all the shots of the scene | Passes, the standoff and both side shots |

No blind judges have scored this figure, and John has not yet looked at it.

Known faults:

- His face does not move when he talks.
- His sword stays in its scabbard, even in a blow.
- His collar stands 8 to 11 mm less far forward than it was painted, since collar and throat are one shape.
