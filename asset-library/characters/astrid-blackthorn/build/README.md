# Lady Astrid Blackthorn

Lady Astrid Blackthorn in her armour, in every scene of Welcome to Kordavos but her own ball, where [astrid-ball](../../astrid-ball/build/README.md) stands in for her. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. She cost no money.

The front was painted from her own card, `public/stage/fixtures/welcome-to-kordavos/astrid-blackthorn-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 61,998 | 2.18 MB | 4096 | `6265fe5c1802ae2676caf83aedfd1935eac4cda0f8fdef470c9d5c5ffefeea10` |
| `lod1.glb` | 22,399 | 1.18 MB | 2048 | `13fc63ae5e58cea827d500c95ea1d4c5714c76a690c9a60275720d7c5daf7231` |
| `lod2.glb` | 6,585 | 0.45 MB | 512 | `1c66e9ea71585bccc07ba92c8ac2dc4391dcb719b056b3efdf56088a363856b8` |

Clips: Idle, Walk, Talk, Run, Hit, Fall, Combat Idle. Built again 2026-12-26 for Combat Idle, which also made `lod1` and `lod2` one draw each.

Built again 2026-12-31, after John saw a gap between her shoulders and her arms. Each shoulder plate had been half chest and half arm, so it had a notch even at rest. Now the whole plate is part of the arm, one dome from the neckline down. The tops, the outsides and the backs of the shoulders and both sides of the neck were painted again to fit, for nothing. That also straightened the zigzags in the gold bands and took away the dark marks on the neck.

Plays `astrid-blackthorn` in `a-distraction`, `an-invitation`, `big-empty`, `final-confrontation`, `forgotten-temple`, `into-the-catacombs`, `the-aftermath`, `the-beast-escapes`, `the-blackthorns`, `the-dust-settles`, `the-hunt-for-the-assassin`, `the-sealed-door`, `through-the-labyrinth` and `vengeance-of-the-blackthorn`.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh astrid-blackthorn
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/astrid-blackthorn/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 211 of 3,811 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 7 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 10 over a limit, nearly all at the shoulders. In Idle, Walk, Talk and Hit it is about one edge in 110, 3 to 5 mm long, squeezed under the plate |
| Legs | 2 over a limit: a 19.1° kink where Run repeats and the back goes 35.5 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 0.9 mm from the front and 1.3 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored her beside `larya-kinswoman`, with names hidden and the order swapped. Both put her first, 80% and 80% sure. The first gave 8, 7, 7, 5, 6 for face, body, clothes, hands and finish against 6, 6, 5, 5, 5. The second gave 8, 7, 8, 6, 6 against 7, 7, 6, 5, 6. John has not yet looked at it. The quiver and the bow were moved in against the back after the judges had seen the figure, and the shoulders were built again after that.

Known faults:

- Very close up, a faint row of small teeth shows on each side of the neck, where two paintings meet.
- The gold lines on the back of the neckline break off under the hair.
- In An Invitation the card shows a letter in the hand. The figure holds the sword there.
- The quiver has no strap.
- The long hair is one smooth slab from behind.
- The face does not move in speech.
