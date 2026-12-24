# Barok Redbeard

Leader of the Redbeards in the Clan Conflict of Welcome to Kordavos, and the guard at the door in Entry to the Ball. He is framed close and he talks. The second named character made by [the guide for extras](../../../pipeline/extras/README.md), after Larya Halloway, and the first in plate. Claude Opus 5.6 wrote every step, 2026-12-23. He cost no money.

His front was painted from his own card, `public/stage/fixtures/welcome-to-kordavos/photoreal/barok-front.webp`, so no candidates were painted. John approved him on 2026-12-23. The card has a sheathed sword at his belt. He has a mace there instead, since the scene has his hand go to one.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 62,000 | 2.81 MB | 4096 | `31ae531a0ba4e5042b6de1b1b61f0ae91aeb281746b149c723d780122ef60bb5` |
| `lod1.glb` | 22,399 | 1.17 MB | 2048 | `85fc684db461634f2183a376b596f9d714493eb234c78c9a9c859e877b591036` |
| `lod2.glb` | 6,590 | 0.49 MB | 512 | `4fc11c8ac25688a783a49c2d70b54a75436dcd39c723755e7e766efdcd4c013d` |

Clips: Idle, Walk, Talk, Run, Hit, Fall, Sword Idle, Swing, Block, Sidestep.

## What he added to the method

- `steel`: bare and painted plate shines, and the cloth beside it does not.
- `arm.root`, `arm.square` and `arm.melt`: a shoulder plate that covers the chest instead of a round arm with a rim painted beside it.
- `arm.fold` and `body.ridge.arms`: the top of that plate, which no picture sees, without a second scar or a broken rim.
- `head.beard`, `head.beside` and `head.tone`: a beard to the chest, painted from the close-ups.
- `head.short` and `head.whorl`: short curls with an ear in front of them, and a crown that holds up from above.
- `views.*.fill`, `views.*.patch` and `views.*.near`: grey steel on a grey ground.
- `views.*.slant`: the ridge of a breastplate, which the side pictures drew at another height.
- `leg.inside`: knee and shin plates that are not painted twice on the inside of the leg.
- `gear`: a mace turned on a lathe, a pouch, and a star on each shoulder that moves with the plate.

To build him again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh barok-redbeard
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/barok-redbeard/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 100 of 3,778 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes |
| Weapons | Swing and Sword Idle pass. In one frame of Block the blade goes 31 mm into his head |
| Arms | 29 over a limit. `merchant` has 15 and Larya 19 |
| Legs | 2 over a limit: a 26° kink where Run repeats, and his neck 16 cm below the ground in Fall. He slides 2 to 3 cm a step |
| Outlines against the pictures | Both backs are within the limit. The front and left are 1 mm over it at a shoulder plate, and the front and left of the head are about 7 mm over it at loose curls and the beard |
| `stage-verify`, his shot and the standoff | Passes, and so does Entry to the Ball |

No blind judges have scored him.

Known faults:

- His face does not move when he talks.
- His mace stays at his belt, even in a blow.
- The top of each shoulder plate is smoother than its front, since nothing was painted there.
- His skirt is closed underneath and has no cloth of its own.
- At the ball the story has his beard trimmed and his hand gloved. He looks there as he does in the square, as his card did.
