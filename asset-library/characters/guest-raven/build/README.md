# Gentleman in a raven mask

The guest in the raven mask at the masquerade in Welcome to Kordavos, one figure for three people. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. They cost no money.

The front was painted from their own card, `public/stage/fixtures/welcome-to-kordavos/guest-raven-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 59,000 | 1.97 MB | 4096 | `4ad38fdfd3701488b4b6023d4d74aad5bb7a124b226df040ecc39287fbe41887` |
| `lod1.glb` | 21,498 | 0.82 MB | 2048 | `1915a4ee06407961f2f4b8f207cf7b483e7b08174c9e4679e03c570115ed578b` |
| `lod2.glb` | 6,340 | 0.38 MB | 512 | `85f6dbd83d3b8db83bd6d1c7bda5c7f953e934bc58e151a9b799b4ed1f7d9432` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

Plays `guest-raven`, `guest-raven-4` and `guest-raven-7` in `a-distraction`, `entry-to-the-ball`, `inside-the-ball` and `the-lady-and-the-bishop`.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh guest-raven
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/guest-raven/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 175 of 3,608 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 18 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 9 over a limit: a 19.3° kink where Run repeats and the foot goes 20.1 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1.1 mm from the front and 1.1 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored them beside `townsman`, a figure from a paid model maker, with names hidden and the order swapped. Both put them first, 65% and 60% sure. The first gave 7, 7, 6, 4, 7 for face, body, clothes, hands and finish against 6, 7, 6, 5, 5. The second gave 7, 6, 6, 4, 6 against 6, 7, 6, 5, 5. John has not yet looked at it.

Known faults:

- The three are the same figure.
- The hands are paler than the wrists and smooth close up.
- The coat has long painted streaks down its back.
- The face does not move in speech.
