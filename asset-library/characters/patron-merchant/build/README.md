# Fur Merchant

A fur trader in the Dragonbone Inn and the Silver Serpent Tavern in Welcome to Kordavos. He sits with a tankard. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-23. He cost no money.

The front was painted from his own card, `public/stage/fixtures/welcome-to-kordavos/patron-merchant-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 74,000 | 2.77 MB | 4096 | `aef61415e21bc8aab786a6a2182ed48cb9f65b2ffd1fa3b6fc6d2f8d0add544b` |
| `lod1.glb` | 26,499 | 1.11 MB | 2048 | `a25e7d5040e25007af57db83d1418ad0bc56a8ac95400d7f4130ddc0122e8e55` |
| `lod2.glb` | 7,739 | 0.46 MB | 512 | `7d0d5efb3b5f8cbe422f899df215c46a93e0664a1c1b954ff1fd3b6b786c9a0b` |

Clips: Idle, Walk, Talk, Run, Hit, Fall, Seated.

Plays `patron-merchant` in `an-unsolicited-opportunity` (sitting), `the-dragonbone-inn` (sitting) and `the-silver-serpent-tavern` (sitting).

## What he added to the method

- `pose.seat`: he sits 1.386 m tall, and the coat lies over his lap.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh patron-merchant
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/patron-merchant/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 142 of 3,663 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 7 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 17 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 4 over a limit: a 29.3° kink where Run repeats and the foot goes 23.6 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1.3 mm from the front and 1.6 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored him beside `merchant`, a figure from a paid model maker, with names hidden and the order swapped. Both put him first, 55% and 65% sure. The first gave 8, 7, 6, 4, 5 for face, body, clothes, hands and finish against 6, 6, 7, 5, 7. The second gave 8, 7, 6, 5, 6 against 6, 6, 7, 4, 6. John has not yet looked at it.

Known faults:

- His foot slides 2.7 cm in Hit.
- The tail of his coat goes 23.6 cm below the ground in Fall.
- The face does not move in speech.
