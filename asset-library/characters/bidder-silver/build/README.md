# Elf in silver

The bidder in the silver mask at the black market auction in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. They cost no money.

The front was painted from their own card, `public/stage/fixtures/welcome-to-kordavos/bidder-silver-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 53,000 | 1.89 MB | 4096 | `adf086ca997cf017b18fd50e3b41d5d5d14af665ee536c1e46ca3b39e0e22646` |
| `lod1.glb` | 19,699 | 1.00 MB | 2048 | `b63f373df3d03827aaad0bc38d403f6b9bb73bfd8a8d82ba40eb9922a779e82c` |
| `lod2.glb` | 5,840 | 0.42 MB | 512 | `5c19c26d860620fcadd978cecc9296993730b2a7b322881c08850b2d759bdb69` |

Clips: Idle, Walk, Talk, Run, Hit, Fall, Seated.

Plays `bidder-silver` in `a-relic-of-old-valkara` (sitting), `the-auction-begins` (sitting), `the-winning-bid` (sitting), `inside-the-ball` and `a-distraction`.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh bidder-silver
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/bidder-silver/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 94 of 3,768 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 7 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 16 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 2 over a limit: a 19.3° kink where Run repeats and the head goes 8.5 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1.1 mm from the front and 1.3 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored them beside `elaraen`, a figure from a paid model maker, with names hidden and the order swapped. Both put `elaraen` first, 90% and 85% sure. The first gave 7, 6, 5, 4, 5 for face, body, clothes, hands and finish against 8, 7, 8, 6, 7. The second gave 7, 6, 6, 4, 5 against 8, 8, 8, 6, 7. John has not yet looked at it.

Known faults:

- Faint double lines show where the hair passes the tips of the ears.
- The hands are large and roughly painted beside the slim arms.
- The mask is painted on the face, not a piece of its own.
- A little of the cape is unpainted under the hair at the back.
- The face does not move in speech.
