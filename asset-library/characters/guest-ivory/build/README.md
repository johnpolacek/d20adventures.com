# Lady in ivory

The guest in ivory at the masquerade in Welcome to Kordavos, one figure for three people. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. They cost no money.

The front was painted from their own card, `public/stage/fixtures/welcome-to-kordavos/guest-ivory-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 55,999 | 2.23 MB | 4096 | `13988d0d9adba0b0d7fdeb48c083bfb167bd6ca3e775c4054871213e3dc4d931` |
| `lod1.glb` | 20,600 | 0.96 MB | 2048 | `24ac3f1a6c41add50f21c381a0a856db3d52aefa9bc080cd86515a7d750e0127` |
| `lod2.glb` | 6,090 | 0.39 MB | 512 | `ee28d3e186421c99d9e63c02695b81bf471be355bc7c3e2c9406919a887989b7` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

Plays `guest-ivory`, `guest-ivory-3` and `guest-ivory-6` in `a-distraction`, `death-to-the-murderer`, `inside-the-ball`, `the-blackthorns` and `the-speech`.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh guest-ivory
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/guest-ivory/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 138 of 3,942 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 7 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 6 over a limit: a 19.3° kink where Run repeats and the foot goes 8.9 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1.1 mm from the front and 1.1 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored them beside `townswoman`, with names hidden and the order swapped. Both put `townswoman` first, 75% and 80% sure. The first gave 7, 6, 7, 4, 6 for face, body, clothes, hands and finish against 8, 7, 8, 5, 7. The second gave 7, 6, 6, 4, 5 against 8, 8, 7, 5, 7. Before that: 0 to 2 beside `townswoman`. A hard seam ran round the neck. It is gone. John has not yet looked at it.

Known faults:

- The three are the same figure.
- The veil is made solid, not see-through.
- The shoes are blocky under the hem.
- The hands are smooth close up, and the grip on the fan is loose.
- The face does not move in speech.
