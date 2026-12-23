# Larya Halloway

Speaker for the Halloways in the Clan Conflict of Welcome to Kordavos. She is framed close and she talks. The first named character made by [the guide for extras](../../../pipeline/extras/README.md), so that John could try it before paying for a model. Claude Opus 5.6 wrote every step, 2026-12-23. She cost no money.

Her front was painted from her own card, `public/stage/fixtures/welcome-to-kordavos/photoreal/larya-front.webp`, so no candidates were painted. **John has not approved her yet.**

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 57,288 | 2.25 MB | 4096 | `b707fefb376cdcb34a050dc56a19e9e3b790f0658f28a8bee5e3324a35df62cb` |
| `lod1.glb` | 21,500 | 0.98 MB | 2048 | `12f5cc9321f2e700474b8a6702e47e4a8408894c477b0281b4d839e8125be04e` |
| `lod2.glb` | 6,339 | 0.46 MB | 512 | `b9179fcad23f42d3a32e1c01a3b3736502ec9c1fad93abe5365b1851699a0075` |

Clips: Idle, Walk, Talk, Run, Hit, Fall, Sword Idle, Swing, Block, Sidestep.

## What she added to the method

John sent back her legs, then her face and her strap. Each became a step or a field for whoever comes next.

- `head.real` and `skull.py`: a real head under the paint. A tube with slopes pressed into it was right from the front and wrong at three quarters.
- `leg.bend` and `skirt.hip`: her thighs show, and all of the leg had gone with the shin.
- `body.strap`: her strap was painted level from the side and slanted in front and behind, so the pieces did not meet.
- `views.*.plain` and `body.ridge`: cloth under the arms and over the shoulders, which no picture sees.
- `gear`: her sheathed sword and her earrings, each painted alone and fixed to one bone.

To build her again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh larya-halloway
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/larya-halloway/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 152 of 3,970 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes |
| Weapons | Swing and Sword Idle pass. In one frame of Block the blade goes 12.5 mm into her head |
| Arms | 19 over a limit. `merchant` has 15 |
| Legs | 2 over a limit: a 19° kink where Run repeats, and the tip of her scabbard 26 cm below the ground in Fall |
| Outlines against the pictures | All within the limit but the front of the head, which is over it at loose hair |
| `stage-verify`, her shot and the standoff | Passes |

No blind judges have scored her.

Known faults:

- Her face does not move when she talks.
- The lower edge of her short sleeves is ragged on top of the arm.
- The pattern on her collar and her strap turns to plain streaks for a few centimetres over the top of the shoulder.
- Her tunic is closed underneath and has no cloth of its own.
