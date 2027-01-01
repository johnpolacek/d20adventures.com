# Covenant swordsman

The second of the two masked men of the Covenant in the skirmish Last Stand in the Forgotten Temple. 1.86 m tall, with a mended split under the left eye of the mask, a sash of dried-blood red, a short blackened sword of 720 mm in the right hand and nothing in the left. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-26. They cost no money.

Made from `covenant-torchbearer`: the same pictures and measures. `build/sash.py` dyes the sash on them, and `build/split.py` draws the split and its three iron staples wide enough to see across a room. The mask with the split and the sword were painted for him.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 79,999 | 3.05 MB | 4096 | `f6cbf74087e5d5082bbc1eacae67ce14947d5c4f79eb4179573b72ce1df9afe3` |
| `lod1.glb` | 43,497 | 1.51 MB | 2048 | `faad35867ad307d87def73501e2305c49c07505b3468e347b9271958f6cd52f3` |
| `lod2.glb` | 8,139 | 0.57 MB | 512 | `e64bad3471d752ca81c65effcb0e8c1e1dd057b916ddb092cda94f1c04254a87` |

Clips: Idle, Walk, Talk, Run, Hit, Fall, Sword Idle, Swing, Block, Sidestep. Walks at 0.94 m/s and runs at 5.76.

Plays `covenant-cultist-2`.

To build again:

```sh
PERSON_WORK=<folder> zsh asset-library/characters/covenant-torchbearer/build/make.sh covenant-swordsman
```

The pair have a `make.sh` of their own, in the torchbearer's folder. The shared one hangs the fall down the middle, leaves the gloves as bare skin and cuts the mask's rim like a saw. The slopes must be read first: `make.sh covenant-swordsman normals` in `pipeline/extras`, stopped once it says it reads the head. Each script there says what it does.

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/covenant-swordsman/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 365 of 3,910 sampled faces folded. `covenant-assassin` has 222 of 3,740 |
| Weights | Passes |
| Clips | Passes, 10 clips |
| Weapons | Passes, Sword Idle, Swing, Block |
| Review | Passes, `--check-only` |
| Arms | 41 over a limit, most at the shoulders under the wrap. `covenant-assassin` has 45 |
| Legs | 7 over a limit: knees that fold in Walk, Run and Swing, a 19.1° kink where Run repeats, and the hips 40.2 cm below the ground in Fall |
| Outlines against the pictures, the worst twentieth | Over the limit from the left, 12.4 mm of 9, and for the head: front 6.5 of 6, left 33.2 of 6, back 15.1 of 9. The head is set back 31 mm behind the mask, so the side picture and the shape differ there. The face itself is fitted within 1.7 mm |

The middle level has 30,000 triangles in the person and 4,000 in the mask, since the game shows it close.

Known faults:

- A small dark slit in the middle of the cloak's back, where a painted fold lets the wrap show.
- The hood's edge has a few small nicks at the middle level.
- The cards are lighter than the figure, whose cloth was dyed darker for the game's light.
- In the same clothes as the torchbearer, he is told from him by the split, the sash and what he holds.
