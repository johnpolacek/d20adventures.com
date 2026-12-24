# Lady Astrid Blackthorn at the ball

Astrid Blackthorn, dressed for the masked ball in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. She cost no money.

The front was painted from her own card, `public/stage/fixtures/welcome-to-kordavos/astrid-ball-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 61,999 | 2.07 MB | 4096 | `04c3c9e765188fda6c54fa6076f54a98dacaf7099e99c605f3ea82c7c2508044` |
| `lod1.glb` | 22,900 | 0.87 MB | 2048 | `e07dc056499fb8fc2daea7bd3d2cf8ef569bb603c77be1fd4b2e6b2121c62d36` |
| `lod2.glb` | 6,740 | 0.38 MB | 512 | `7f334290bff645813eb3ca8d5f8d785681db7aebc5c0f36d4615c11fac13506c` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

Plays  in .

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh astrid-ball
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/astrid-ball/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 245 of 3,749 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 9 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 8 over a limit: a 19.3° kink where Run repeats and the hips goes 40.9 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1.2 mm from the front and 1.5 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored her beside `wollandora`, with names hidden and the order swapped. One put her first, 55% sure and one put `wollandora` first, 55% sure. The first gave 8, 7, 6, 5, 7 for face, body, clothes, hands and finish against 8, 7, 8, 6, 5. The second gave 7, 7, 6, 4, 7 against 7, 7, 7, 5, 5. Before that: 0 to 2 beside `wollandora`. The elbow and the skirt came through the mantle when she walked. The mantle is narrower and hangs further out. John has not yet looked at it.

Known faults:

- The shawl hangs down the back as a mantle. On the card it lies over the arms.
- All of the hair is pinned up, with no loose locks.
- The mantle is stiff for so light a cloth.
- The hands are pale and smooth close up.
- The face does not move in speech.
