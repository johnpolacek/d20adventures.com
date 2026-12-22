# Oak-Warden

An old Valkaran who tends the city's sacred oaks and comes to the Harvest Festival to bless the sheaves. A background figure, and the second made by [the guide for extras](../../../pipeline/extras/README.md), which was written while he was built. Claude Opus 5.6 wrote every step, 2026-12-22. He cost no money.

John picked him from three painted candidates. The brief was art in the style of fifth edition Dungeons & Dragons that suits our setting, so his front picture was painted beside five of our own character cards.

He stands in the crowd at Harvest Square, in Welcome to Kordavos (`crowdFigures` in `asset-library/looks.ts`). He is on no adventure's cast.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 53,000 | 3.05 MB | 4096 | `23bfe8e6da095356b0c68278206af998745b5904be79a2071d123d9b665c6577` |
| `lod1.glb` | 19,699 | 1.15 MB | 2048 | `2dca94385c14551cfa6dbeb34cbdd51de2c87f7067c82ee9c07077599ab0f2a5` |
| `lod2.glb` | 5,840 | 0.36 MB | 512 | `7543ab8908fe681c2e838b58d39d379fd7981b018a9962caba21492f9da25e9a` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

## What he added to the method

- A separate picture of his right side, because the pouch hangs on one side and the sickle on the other.
- `lumps` for the beard and braid, the clasp and the barley, which stand off the body.
- A mantle that lies over the arms and goes with them, with fleece carried round where no picture saw it.
- Hollow cuffs, and the oak leaves tattooed on the backs of his hands.
- `sag`, since his hem was painted as a curve, and `check.py`, which holds the shape against the paintings.

To build him again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh oak-warden
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/oak-warden/refs`.

## How he compares

Three blind judges scored him beside two paid figures from the same crowd, `merchant` and `townsman`: same camera, light and moment, names hidden and order shuffled, at the middle level. The judges were Claude Opus 5.6 too. 5 is acceptable in a shipped game, 8 is excellent for a background figure.

| Subject | Oak-Warden | `merchant` | `townsman` |
| --- | --- | --- | --- |
| Standing | 7.0 | 6.0 | 4.0 |
| Moving | 6.0 | 5.7 | 3.0 |
| Face, close | 7.0 | 3.0 | 5.0 |
| Suits the setting | 8.8 | 5.6 | 6.7 |

They would accept him as he is in 9 of 9 votes, `merchant` in 6 of 9 and `townsman` in 3 of 9.

After the judging, his beard and neck were painted again to take out a dark nick that one of them had seen. Nothing else changed, and he was not judged again.


| Check | Result |
| --- | --- |
| Mesh | Fails, 75 of 3,674 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes |
| Arms | 17 over a limit, most in Fall, Run and Talk. `merchant` has 15 |
| Legs | 2 over a limit: a 27° kink where Run repeats, and 9.5 cm below the ground in Fall |
| Weapons | None carried |
| Outlines against the pictures | Front, side of the head and back of the head within the limit. The others are over it at the wheat, the pouch, loose hair, and where the back painting stands a little differently |

Known faults:

- Skin, collar and fleece meet in ragged patches on both sides of the braid.
- The mantle is one solid shell with painted fleece. It goes with the arms and does not fold.
- The skirt is closed underneath and stiff. It kicks out like a bell in a stride.
- The wheat, pouch and sickle lie close to the cloth and bend with it.
- A faint line crosses the beard where the chin meets the braid.
- His face does not move.
