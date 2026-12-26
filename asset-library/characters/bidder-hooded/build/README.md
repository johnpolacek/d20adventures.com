# Hooded bidder

The hooded bidder at the black market auction in Welcome to Kordavos, one figure for two people. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. They cost no money.

The front was painted from their own card, `public/stage/fixtures/welcome-to-kordavos/bidder-hooded-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 52,998 | 1.92 MB | 4096 | `8afe16650fdf31c41e7e6d65d999bf08c8518a14046cc8fb6de4d0e24c62584b` |
| `lod1.glb` | 19,699 | 0.95 MB | 2048 | `f90a413c98fa77b06be1870092c8508ecf7472212791b21fe01c3400ee209d69` |
| `lod2.glb` | 5,838 | 0.40 MB | 512 | `0df8e38d9a0dbd0f6afd1d7f32e1f38d4be7c15916bfc08ac58c7bc2d3d7691c` |

Clips: Idle, Walk, Talk, Run, Hit, Fall, Seated.

Plays `bidder-hooded` and `bidder-hooded-b` in `a-relic-of-old-valkara` (sitting), `the-auction-begins` (sitting) and `the-winning-bid` (sitting).

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh bidder-hooded
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/bidder-hooded/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 109 of 3,718 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 7 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 16 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 2 over a limit: a 19.3° kink where Run repeats and the head goes 10.1 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1.6 mm from the front and 1.5 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored them beside `townsman`, a figure from a paid model maker, with names hidden and the order swapped. Both put `townsman` first, 80% and 65% sure. The first gave 4, 6, 6, 4, 5 for face, body, clothes, hands and finish against 7, 7, 6, 6, 6. The second gave 4, 6, 7, 6, 6 against 7, 7, 6, 6, 5. John has not yet looked at it.

Known faults:

- The two are the same figure.
- The dark mask is painted on the face, and can read as grey skin.
- The gloves are large and roughly painted.
- The face does not move in speech.
