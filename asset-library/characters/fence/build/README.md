# Trinket-seller

The trinket-seller of the lower districts in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. They cost no money.

The front was painted from their own card, `public/stage/fixtures/welcome-to-kordavos/fence-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 67,998 | 2.46 MB | 4096 | `3f0f73605a43a7ab264d3c20b9fae2edb3fbc4894463ec4ce195ba7465aab796` |
| `lod1.glb` | 24,699 | 0.97 MB | 2048 | `eefe96af1e655dc4eb24758559fb763d8b9c7c00dc742984cec956931873f4d9` |
| `lod2.glb` | 7,232 | 0.41 MB | 512 | `7e6c59c97e20e477dc5e6d663372b6d48d97ab698202c681cb3078cb14db9fc0` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

Plays `fence` in `finding-the-black-market` and `welcome-to-the-lower-districts`.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh fence
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/fence/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 176 of 3,713 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 12 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 2 over a limit: a 19.1° kink where Run repeats and the head goes 10.0 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1.1 mm from the front and 1.3 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored them beside `teamster-tunic`, a figure from a paid model maker, with names hidden and the order swapped. One put them first, 57% sure and one put `teamster-tunic` first, 65% sure. The first gave 8, 6, 6, 4, 6 for face, body, clothes, hands and finish against 5, 7, 7, 5, 5. The second gave 8, 7, 5, 5, 5 against 6, 7, 8, 7, 7. John has not yet looked at it.

Known faults:

- The strap round the neck is painted, not made.
- The face does not move in speech.
