# Grey archer

The cowled archer on the roof in The Ambush in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. They cost no money.

The front was painted from their own card, `public/stage/fixtures/welcome-to-kordavos/silas-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 59,000 | 2.50 MB | 4096 | `28876ef0f5f091f2f78d99fb2f473359cfcede90e188bb5418aaab7f1e7a3dc0` |
| `lod1.glb` | 21,500 | 0.98 MB | 2048 | `e9eca22f60b4e8acd753533c9bfbe5cca869a32066175a6ced4878dac87ff7c4` |
| `lod2.glb` | 6,340 | 0.39 MB | 512 | `341186c72b8f8d120f6b8ea85c2ea4139f52101df040b1aae6eb4847c726ff69` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

Plays `cowl-archer` in `the-ambush`.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh cowl-archer
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/cowl-archer/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 118 of 3,607 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 16 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 2 over a limit: a 19.1° kink where Run repeats and the back goes 22.1 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 0.9 mm from the front and 1.2 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored them beside `townsman`, a figure from a paid model maker, with names hidden and the order swapped. Both put them first, 90% and 92% sure. The first gave 8, 7, 8, 5, 7 for face, body, clothes, hands and finish against 6, 7, 5, 5, 5. The second gave 8, 7, 8, 6, 7 against 6, 7, 5, 5, 4. John has not yet looked at it.

Known faults:

- The quiver has no strap.
- The bow sits loosely in the fist, and the fingers run together.
- The scene’s card for this archer is Silas’s picture, so the two look alike. The hood is down, though the scene calls them a hooded archer.
- The face does not move in speech.
