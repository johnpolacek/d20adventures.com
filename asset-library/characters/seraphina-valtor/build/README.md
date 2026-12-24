# Seraphina Valtor

Seraphina Valtor, a noblewoman in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. She cost no money.

The front was painted from her own card, `public/stage/fixtures/welcome-to-kordavos/seraphina-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 62,000 | 2.79 MB | 4096 | `b141ad87a8c6bf23e578d526b1ac777e1ee965c06489d4e5d30393ae05547999` |
| `lod1.glb` | 22,899 | 1.15 MB | 2048 | `75edd430ca42fead4ba8fbe8065efa29699f80ffba9afe076a96ba03ba33ac0c` |
| `lod2.glb` | 6,740 | 0.40 MB | 512 | `b3e50d1be9e0b6dc5e67d0a3561d1137ffa6d9493721a76aed42b8c20e7a8c1a` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

Plays `seraphina-valtor` in `the-dust-settles`, `the-lady-and-the-bishop`, `the-new-dawn` and `the-speech`.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh seraphina-valtor
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/seraphina-valtor/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 184 of 3,797 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 19 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 6 over a limit: a 19.3° kink where Run repeats and the hips goes 37.5 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1. mm from the front and 1. mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored her beside `wollandora`, with names hidden and the order swapped. One put her first, 55% sure and one put `wollandora` first, 55% sure. The first gave 7, 7, 7, 5, 7 for face, body, clothes, hands and finish against 8, 7, 8, 4, 4. The second gave 7, 7, 7, 5, 7 against 8, 7, 8, 5, 5. John has not yet looked at it.

Known faults:

- A faint ledge crosses the top of the forehead, just under the hair.
- The face does not move in speech.
