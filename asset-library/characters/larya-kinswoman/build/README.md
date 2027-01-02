# Larya’s Kinswoman

The woman with the braided crown beside Larya Halloway in the Clan Conflict of Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-23. She cost no money.

Her front was painted from her own card, `public/stage/fixtures/welcome-to-kordavos/photoreal/larya-kinswoman-front.webp`, so no candidates were painted. Her arms were unfolded, and her earrings and the harness on her back were left off.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 55,999 | 2.34 MB | 4096 | `9db690b31fb1799d8f04c879c4d2b53fe5ba20b71a2b95513f4f16326bff3904` |
| `lod1.glb` | 20,599 | 0.99 MB | 2048 | `1a11ddd11ba30fdc7812b7fba453a172a3340a58cb5be68f58f81e3b7ab870c2` |
| `lod2.glb` | 6,090 | 0.48 MB | 512 | `6626e5528d164b24f4ff8dbae31b1b69b7e867f0d78a37af20589894abd914b7` |

Clips: Idle, Walk, Talk, Run, Hit, Fall, Sword Idle, Swing, Block, Sidestep.

## What she used of the method

- `head.long` and `head.whorl` for a braid worn as a crown.
- `body.ridge.arms`, `body.ridge.soft` and `arm.fold` for the gold bands at her shoulders.
- `views.*.sag` for two hems painted as curves.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh larya-kinswoman
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/larya-kinswoman/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 155 of 3,856 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes |
| Weapons | Swing, Block and Sword Idle pass |
| Arms | 14 over a limit. `merchant` has 15, Larya 19 and Barok 29 |
| Legs | A 19.3° kink where Run repeats, and she goes 10.1 cm below the ground in Fall. Her ankles and knees read as too wide, because the hem of the skirt is counted with them, and her knees narrow under it in Walk, Run and Swing. She slides 2 to 5 cm a step |
| Outlines against the pictures | The body is within the limit on every side. The head is 1 to 4 mm over it at the braids |
| `stage-verify`, all the shots of the scene | Passes, the standoff and both side shots |

No blind judges have scored this figure, and John has not yet looked at it.

Known faults:

- Her face does not move when she talks.
- Her sword stays in its scabbard, even in a blow.
- Collar and throat are one shape, so the collar does not stand free of her neck.
- Her skirt is closed underneath and has no cloth of its own.
