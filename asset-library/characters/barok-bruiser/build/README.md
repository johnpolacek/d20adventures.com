# Barok’s Man

The big man at Barok Redbeard’s side in the Clan Conflict of Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-23. He cost no money.

His front was painted from his own card, `public/stage/fixtures/welcome-to-kordavos/photoreal/barok-bruiser-front.webp`, so no candidates were painted.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 58,999 | 2.56 MB | 4096 | `d1228337ad866e0ff104c33faa72d08456b815e2253998f9f0b34ac99bc0e50d` |
| `lod1.glb` | 21,500 | 1.09 MB | 2048 | `b1b4a853bed74a97deb59211f8ef7000d288c6db40c8b5cefeb031f0aac6f9ad` |
| `lod2.glb` | 6,340 | 0.50 MB | 512 | `20fa6b8e7f7708adf830f8b9c3084ba04d256db562464c4801534b8b884071ce` |

Clips: Idle, Walk, Talk, Run, Hit, Fall, Sword Idle, Swing, Block, Sidestep.

## What he added to the method

- `recipe` 4: fur on the body is no longer taken for a beard, and the chest is still painted behind it.
- `lumps[].behind`: hair down the back and the back of a mantle are shaped from the back picture alone.
- `body.lid.tall`, `in` and `arms`: the top of a fur mantle, which no picture sees, laid from the back picture and brought down over the shoulders.
- `head.long`: loose hair to the shoulders, with no pits where a pale lock looked like skin.
- `head.flat`: hair swept over the ears.
- `gear` `across`: an axe whose blade is thin and whose eye is thick.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh barok-bruiser
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/barok-bruiser/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 101 of 3,632 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes |
| Weapons | Swing and Sword Idle pass. In one frame of Block the blade goes 33 mm into his head |
| Arms | 30 over a limit. `merchant` has 15, Larya 19 and Barok 29 |
| Legs | A 26.8° kink where Run repeats, and he goes 13.7 cm below the ground in Fall. He slides 2 to 3 cm a step |
| Outlines against the pictures | The front and back are within the limit. The left is 2 mm over it, and the head is 3 to 18 mm over it at loose strands |
| `stage-verify`, all the shots of the scene | Passes, the standoff and both side shots |

No blind judges have scored this figure, and John has not yet looked at it.

Known faults:

- His face does not move when he talks.
- His axe stays at his belt, even in a blow.
- The top of the mantle is softer than its front, since nothing was painted there.
- Loose strands stand 9 to 24 mm off the painted outline of his hair.
- His skirt is closed underneath and has no cloth of its own.
