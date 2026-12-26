# Old Farmer

A patron of the Dragonbone Inn in Welcome to Kordavos. He sits in the Dragonbone Inn, An Unsolicited Opportunity and Morning at the Dragonbone. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-23. He cost no money.

His front was painted from his own card, `public/stage/fixtures/welcome-to-kordavos/photoreal/patron-farmer-front.webp`, which shows him on a stool. He was painted standing, at 1.76 m, and is seated again by a clip. He is the first person made this way who sits.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 55,999 | 2.30 MB | 4096 | `e90978c2d7bf49029143a4d9b824de083c4fbf1cfd71d8755cd626f014ac55d8` |
| `lod1.glb` | 20,600 | 1.20 MB | 2048 | `504bc102e8d5a3c75cd941a2ad367392bf5be80cec9700d882ec5b5a8d8d3f1b` |
| `lod2.glb` | 6,090 | 0.44 MB | 512 | `f7d3dec5dd158df68753eddfdfa693ea3ecde310edd2c0c1e9f292236e73e1f4` |

Clips: Idle, Walk, Talk, Run, Hit, Fall, Seated.

## What he added to the method

- `pose.seat`: a clip called `Seated`, which the stage plays for a cast member with `seated`. The build prints the height to give him there, 1.363 m.
- `pose.arms` and `pose.grip`: his left hand rests on his thigh and his right holds his pipe.
- `skirt.lap`: two more bones slide the front of his tunic out over his thighs when he sits. Without them it sank into his lap and left a hole.
- `gear` with `hand`: his pipe is fixed in his right hand.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh patron-farmer
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/patron-farmer/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 83 of 3,863 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 7 clips |
| Weapons | None. He has a pipe in his right hand, so he brings no sword moves |
| Arms | 17 over a limit, at both shoulders in most clips, as `merchant` and Barok are. His right arm goes to 131° in Fall |
| Legs | 2 over a limit: Run has a 29.7° kink where it repeats, and his head goes 10.3 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1.9 mm from the front and 1.6 mm from the side |
| In play, `look=play` | Sits right on his own stool in all three of his encounters |

Two blind judges scored him beside `teamster-tunic`, a figure from a paid model maker, with names hidden and the order swapped. Both put him first. The first gave 8, 7, 6, 6, 7 for face, body, clothes, hands and finish against 5, 6, 7, 6, 5. The second gave 8, 7, 7, 6, 7 against 6, 7, 7, 6, 6. John has not yet looked at it.

Known faults:

- His face does not move when he talks.
- The stains on his tunic and trousers look painted on close up. Both judges said so.
- From straight ahead, the inside of his tunic shows dark between his thighs when he sits.
- His pipe shows only its stem above his fist.
