# Street urchin

A child of the lower districts in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. They cost no money.

The front was painted from their own card, `public/stage/fixtures/welcome-to-kordavos/urchin-a-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 56,000 | 2.45 MB | 4096 | `47cdbb37cb071930be7209ef19289d22f5c28b4232a1293b65d1bf9574c9637d` |
| `lod1.glb` | 20,599 | 1.23 MB | 2048 | `32bc10109767dcb6f7ffa3f9f9ca2fd6d21ff137fd601438faf24fb89b4e1758` |
| `lod2.glb` | 6,088 | 0.41 MB | 512 | `7963eb164d39f401daaa694523736f6e32d88ea444ee2671621893509b2e8d50` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

Plays `urchin-a` in `beset-by-street-urchins`.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh urchin-a
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/urchin-a/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 218 of 3,899 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 19 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 2 over a limit: a 26.0° kink where Run repeats and the foot goes 5.3 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1.2 mm from the front and 1.2 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored them beside `poppen`, with names hidden and the order swapped. Both put `poppen` first, 65% and 80% sure. The first gave 7, 7, 6, 4, 5 for face, body, clothes, hands and finish against 7, 6, 8, 6, 6. The second gave 7, 6, 7, 4, 6 against 7, 7, 8, 6, 7. John has not yet looked at it.

Known faults:

- The hand on the apple is a soft lump, and the apple sits against the palm, not in the fingers.
- The free hand is a little large.
- Dark scraps show where the cap, the hair and the ear meet, and a small brown patch behind each shoulder.
- The face does not move in speech.
