# Covenant torchbearer

One of the two masked men of the Covenant in the skirmish Last Stand in the Forgotten Temple. A broad man of 1.88 m in a rigid dark wood mask and a close hood, with a plain blackened knife of 380 mm in the right hand and a burning torch of 560 mm in the left. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-26. They cost no money.

The front was painted from the chosen candidate, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 82,997 | 3.11 MB | 4096 | `2a335aa887fffaa3ba4f925b77ab322c181f156e4e625120c6099bf4d101e730` |
| `lod1.glb` | 44,399 | 1.59 MB | 2048 | `b0f5b80622744caefafb5853f147d90df105e82c7efe304389a6c98a922b3992` |
| `lod2.glb` | 8,390 | 0.61 MB | 512 | `e0a32283280d60a93ce45437c6f6b891da7e6638a9877815a21665af57dc2e3d` |

Clips: Idle, Walk, Talk, Run, Hit, Fall, Sword Idle, Swing, Block, Sidestep. Walks at 0.95 m/s and runs at 5.86.

Plays `covenant-cultist`.

The model has no flame. The game burns one at `motion.flame` in `figure.json`: 2 cm down in the cup, whose rim is at `[-0.065, -0.087, 0.393]` in the frame of `LeftHand`, in metres. The torch points `[-0.182, -0.042, 0.982]` there. A flame of 350 mm stays this far from the hood: Idle 461 mm, Walk 453, Talk 471, Hit 497, Sword Idle 369, Swing 394, Block 479. The cloak is farther. The torch tips 31° at most in Swing, 20° in Hit, 14° in Block and under 6° in the rest.

To build again:

```sh
PERSON_WORK=<folder> zsh asset-library/characters/covenant-torchbearer/build/make.sh covenant-torchbearer
```

The pair have a `make.sh` of their own, in the torchbearer's folder. The shared one hangs the fall down the middle, leaves the gloves as bare skin and cuts the mask's rim like a saw. The slopes must be read first: `make.sh covenant-torchbearer normals` in `pipeline/extras`, stopped once it says it reads the head. Each script there says what it does.

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/covenant-torchbearer/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 326 of 3,712 sampled faces folded. `covenant-assassin` has 222 of 3,740 |
| Weights | Passes |
| Clips | Passes, 10 clips |
| Weapons | Passes, Sword Idle, Swing, Block |
| Review | Passes, `--check-only` |
| Arms | 49 over a limit, most at the shoulders under the wrap. `covenant-assassin` has 45 |
| Legs | 8 over a limit: knees that fold in Walk, Run, Swing and Sidestep, a 19.1° kink where Run repeats, and the hips 40.6 cm below the ground in Fall |
| Outlines against the pictures, the worst twentieth | Over the limit from the left, 12.7 mm of 9, and for the head: front 6.5 of 6, left 33.6 of 6, back 15.6 of 9. The head is set back 31 mm behind the mask, so the side picture and the shape differ there. The face itself is fitted within 1.7 mm |

The middle level has 30,000 triangles in the person and 4,000 in the mask, since the game shows it close.

Known faults:

- A small dark slit in the middle of the cloak's back, where a painted fold lets the wrap show.
- The hood's edge has a few small nicks at the middle level.
- The cards are lighter than the figure, whose cloth was dyed darker for the game's light.
- The torch tips 55° in Sidestep, and goes through the hood in Fall.
