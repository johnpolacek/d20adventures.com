# Hooded guard

Garrick in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. He cost no money.

The front was painted from his own card, `public/stage/fixtures/welcome-to-kordavos/garrick-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 65,000 | 2.24 MB | 4096 | `92711234ccf7bbc591c2086d1dccf8f1d4ad8bdbeb086c24e399c4bbaab4f1e7` |
| `lod1.glb` | 23,799 | 0.89 MB | 2048 | `6cc243063401df558412a2e38ec83d6fafcefa9205511dcb1aadd59bc281960f` |
| `lod2.glb` | 6,990 | 0.37 MB | 512 | `2c6c78971ff506550af0f83eb971573b3ef8383703b1a031b5baa255e071845c` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

Plays `garrick` in `the-entrance-to-the-black-market`.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh garrick
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/garrick/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 146 of 3,986 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 20 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 2 over a limit: a 28.0° kink where Run repeats and the hips goes 53.7 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1.4 mm from the front and 1.3 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored him beside `caravan-guard-b`, with names hidden and the order swapped. Both put him first, 70% and 60% sure. The first gave 7, 7, 8, 5, 6 for face, body, clothes, hands and finish against 7, 6, 6, 5, 5. The second gave 7, 7, 7, 5, 6 against 7, 7, 7, 5, 5. John has not yet looked at it.

Known faults:

- The pouch is painted, not made.
- A small dark patch shows under the chin.
- Dark gaps show between the face and the hood.
- The back of the cloak is plain.
- The face does not move in speech.
