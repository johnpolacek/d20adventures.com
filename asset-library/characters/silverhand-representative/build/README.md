# Silverhand's representative

Silverhand’s buyer at the auction in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. He cost no money.

The front was painted from his own card, `public/stage/fixtures/welcome-to-kordavos/silverhand-representative-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 61,999 | 1.97 MB | 4096 | `3524207657dd4df30957c8a5d1df4ce1395b042bab93fda90aca505df1184d13` |
| `lod1.glb` | 22,899 | 0.81 MB | 2048 | `c77b003409c4b926793ca7b8b5bbcec16f624e28a7f83c71bd72f45fccc583c7` |
| `lod2.glb` | 6,740 | 0.35 MB | 512 | `2ad865f31009297884934c0072f0df49bb9f395ec10eb412f78e5cbb75707a43` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

Plays `silverhand-representative` in `a-relic-of-old-valkara`, `shadowing-silverhand`, `the-auction-begins` and `the-winning-bid`.

## What he added to the method

- `hangs.even`: the painting of the cloak is drawn out to a full square, so its gold border runs along the very edge.
- On his card the short cloak hangs from one shoulder. Here it hangs from both.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh silverhand-representative
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/silverhand-representative/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 188 of 3,767 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 15 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 2 over a limit: a 19.3° kink where Run repeats and the hips goes 20.1 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 0.9 mm from the front and 1.1 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored him beside `reinhard-jerkin`, a figure from a paid model maker, with names hidden and the order swapped. Both put `reinhard-jerkin` first, 58% and 60% sure. The first gave 8, 7, 6, 5, 6 for face, body, clothes, hands and finish against 7, 7, 8, 5, 7. The second gave 8, 7, 6, 5, 6 against 7, 7, 8, 5, 7. John has not yet looked at it.

Known faults:

- The cloak hangs from both shoulders, not one as on the card.
- The hands are pale and smooth beside the clothes, with little shown at the joints.
- The leather and the cloak are dark, so their layers run together from a distance.
- The face does not move in speech.
