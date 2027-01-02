# Captain Toma Kral

Captain of the Kordavos City Watch in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2027-01-01. He cost no money. Until then he stood in Garlan's figure.

John picked his look from three: bald, a big drooping grey moustache and a sheepskin collar. The front was painted from that, and the other views from the front.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 71,000 | 3.39 MB | 4096 | `5ecd2b66c2065a56ea4e0b21f9d235f74f49c176c236ae03202997392ca0a24f` |
| `lod1.glb` | 25,600 | 1.73 MB | 2048 | `5b7b49b90f251b6e7fc3f425cb74ee6e205a6483178f7480931e064ad50816c7` |
| `lod2.glb` | 7,490 | 0.61 MB | 512 | `e2b4bc3e8c114eb00f3931eb935b3fdd71e81c1bcd5a5f5bcc38f7a463f24ba5` |

Clips: Idle, Walk, Talk, Run, Hit, Fall, Sword Idle, Swing, Block, Sidestep, Seated.

Plays `captain-toma-kral` in `kordavos-watchhouse-cell`, seated, 1.44 m tall on his stool.

His longsword, cudgel and keys are pieces of their own at the belt. The sword and the cudgel leave it when he draws them (`packages/stage/src/figures/kits.ts`).

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh captain-toma-kral
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/captain-toma-kral/refs`. Two are not used by the build: `gear-card-front.png` and `gear-card-back.png`, painted for his cards, here and in `public/stage/fixtures/welcome-to-kordavos/kral-*`. `left-plate.py` drew the belly plate of the side picture in to meet the front one.

## What was new

- The fleece is a short cape (`cape` in the draft), not fur lumps. The side picture is painted with no arm, so it hangs closed.
- `head.tones` tells skin from hair, for a bald crown over grey sides.
- `views.front.ease` makes the dent in the breastplate shallower than it was read.
- A `touch` named `pate` paints the bald crown from above.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 108 of 3,846 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 11 clips |
| Weapons | Passes, 3 weapon clips |
| Review | Passes |
| Arms | 25 over a limit, at the shoulders in most clips, as Barok's 26 are |
| Legs | 2 over a limit: a 25.6° kink where Run repeats, and his cloak goes 51.7 cm below the ground in Fall, as other cloaks do |
| Outlines | Body within limits. The head is 6.5 mm off from the front and 11.1 mm from the side at the worst twentieth, over a limit of 6, where his hair stands out |
| In play, `look=play` | Seen right seated. Seen on his feet drawing, striking with and putting away both weapons |

Two blind judges scored him beside `bram`, with names hidden and the order swapped. One put each first, 55% and 60% sure. The first gave 8, 7, 7, 5, 6 for face, body, clothes, hands and finish against 7, 7, 7, 6, 6. The second gave 8, 7, 7, 5, 6 against 8, 7, 7, 6, 7. Both took the dent for a broken mesh, and it was made shallower after. John has not yet looked at it.

Known faults:

- The cudgel in his hand is the shared plain one, not the braided one at his belt.
- The sword has no strap to the belt, and his left arm crosses it in Idle.
- The ends of the moustache lie flat on the cheek from the side.
- The cloak is stiff.
- The face does not move in speech.
