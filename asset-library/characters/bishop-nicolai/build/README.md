# Bishop Nicolai

Bishop Nicolai in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. He cost no money.

The front was painted from his own card, `public/stage/fixtures/welcome-to-kordavos/bishop-nicolai-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 56,000 | 2.07 MB | 4096 | `2d220ee3e7a151517552aafd6d6e483bd63b68bc1bb24cef96283bd21379f4bb` |
| `lod1.glb` | 20,600 | 0.84 MB | 2048 | `c7f38fd1a4429af7ef3da77faa246d3edd82e93c834ae6418e38adfc1f20914c` |
| `lod2.glb` | 6,090 | 0.37 MB | 512 | `2c68c258d439d2761604deead706be51bd22923ca105de2ca7274bfce96eacde` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

Plays `bishop-nicolai` in `the-dust-settles` and `the-lady-and-the-bishop`.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh bishop-nicolai
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/bishop-nicolai/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 154 of 3,900 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 15 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 5 over a limit: a 19.3° kink where Run repeats and the foot goes 11.2 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1. mm from the front and 1.1 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored him beside `townsman`, a figure from a paid model maker, with names hidden and the order swapped. Both put him first, 65% and 85% sure. The first gave 8, 6, 7, 6, 6 for face, body, clothes, hands and finish against 6, 7, 6, 6, 5. The second gave 8, 6, 7, 6, 6 against 6, 6, 6, 5, 4. John has not yet looked at it.

Known faults:

- The chain of the medallion is painted on the robe.
- The hands are folded and run together where they touch.
- Close up the veil looks a little ghosted at its edges, since its slopes come from the painting.
- The face does not move in speech.
