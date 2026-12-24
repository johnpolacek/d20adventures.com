# Varchk

Aldith Varchk, who stands behind Silverhand in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. He cost no money.

The front was painted from his own card, `public/stage/fixtures/welcome-to-kordavos/aldith-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 64,999 | 2.22 MB | 4096 | `81f4fb12fb1994103480cbda9e0c9f9010e3384cfecd8c5844a1d50bc8f630cd` |
| `lod1.glb` | 23,800 | 0.89 MB | 2048 | `48a85f4105a6cf19737116329e20950cc4684049a7772b4bc0fd712bbc92c320` |
| `lod2.glb` | 6,990 | 0.36 MB | 512 | `e41a149e1536726b84a39b59f2b2f111b7f1e095d72ab92b655eb7e6fa44fc7d` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

Plays `aldith` in `face-to-face-with-silverhand`, `shadowing-silverhand` and `the-hideout`.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh aldith
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/aldith/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 171 of 3,975 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 14 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 2 over a limit: a 25.4° kink where Run repeats and the hips goes 52.0 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1.3 mm from the front and 1.6 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored him beside `half-orc-brawler`, with names hidden and the order swapped. Both put `half-orc-brawler` first, 62% and 72% sure. The first gave 7, 7, 6, 6, 5 for face, body, clothes, hands and finish against 6, 8, 7, 7, 8. The second gave 7, 6, 6, 5, 5 against 6, 7, 8, 7, 7. Before that: 0 to 2 beside `half-orc-brawler`. What the judges named was mended after each. John has not yet looked at it.

Known faults:

- The hem of the cloak curls a little at its front corners.
- The cloak is stiff, and a boot comes through its hem at the back when he stands.
- A faint seam shows on the side of the neck.
- The face does not move in speech.
