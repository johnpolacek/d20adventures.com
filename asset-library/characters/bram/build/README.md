# Bram

The innkeeper of the Dragonbone Inn in Welcome to Kordavos. He stands in the Dragonbone Inn, An Unsolicited Opportunity and Morning at the Dragonbone. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-23. He cost no money.

His front was painted from his own card, `public/stage/fixtures/welcome-to-kordavos/photoreal/bram-front.webp`, so no candidates were painted. John asked for the clothes on the card, so his waistcoat keeps its lapels and pockets.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 53,000 | 2.61 MB | 4096 | `aa8fb049def0999a224e2036a97ac79fea49019cdf52b7f1f9517f44a0bd1d47` |
| `lod1.glb` | 19,699 | 1.10 MB | 2048 | `226cc40a218d8204276b98a5d285545e18cfafc242891946ed11060959810949` |
| `lod2.glb` | 5,840 | 0.46 MB | 512 | `04549d00e46285d4daabfaa974e88a5ac2caef773122f59b567bf2d2ed8ec128` |

Clips: Idle, Walk, Talk, Run, Hit, Fall, Sword Idle, Swing, Block, Sidestep.

## What he added to the method

- `clothes`: `"card"` in `person.json` lets the painter keep modern tailoring that is on the card.
- `arm.meet`: a bare forearm narrows to the shared hand’s own wrist, so rolled sleeves show no step there.
- `arm.fold` on a shirt sleeve under a waistcoat: the top of the sleeve is painted from further down it, so no leather shows on it.
- `body.shoulder` above a collar: leather is not carried up beside the neck.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh bram
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/bram/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 71 of 3,642 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes |
| Weapons | Swing, Block and Sword Idle pass. Block starts 0.14 s in, since its first moment put the blade through his head |
| Arms | Over the limits at both shoulders in most clips, as `merchant` and Barok are. His right arm goes to 115° in Swing |
| Legs | 8 over a limit: the knees narrow under the apron in Walk, Run and Sidestep, Run has a 27.3° kink where it repeats, and his head goes 10.8 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1.2 mm from the front and 1.3 mm from the side |
| In play, `look=play` | Stands right in all three of his encounters |

Two blind judges scored him beside `dmitri-kaftan`, which cost $2.30, with names hidden and the order swapped. Both put him first. The first gave 8, 7, 7, 6, 7 for face, body, clothes, hands and finish against 6, 7, 6, 6, 6. The second gave 8, 7, 6, 5, 7 against 7, 7, 7, 6, 7 and called it narrow. John has not yet looked at it.

Known faults:

- His face does not move when he talks.
- A dark strip runs down each side of the apron, where it is open over his trousers. Both judges took it for a mistake.
- The stripes of the towel smear on top of his shoulder when seen from close above.
- His waistcoat stands a little boxy over the sleeve at the shoulder.
