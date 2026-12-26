# Gentleman in a sun mask

The guest in gold at the masquerade in Welcome to Kordavos, one figure for two people. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. They cost no money.

The front was painted from their own card, `public/stage/fixtures/welcome-to-kordavos/guest-gold-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 67,997 | 2.59 MB | 4096 | `844563a2ecc8d578e67d90197df88563d187022523d36abaece8c4c44588764b` |
| `lod1.glb` | 24,700 | 1.38 MB | 2048 | `625dc051870e578455a4d9e78371275535c4dc6876731c021922f30100014729` |
| `lod2.glb` | 7,240 | 0.44 MB | 512 | `5ce25eec590998c32764eeecb0963394d52f61a565243819c1080087584ba344` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

Plays `guest-gold` and `guest-gold-2` in `a-distraction`, `death-to-the-murderer`, `inside-the-ball`, `the-blackthorns` and `the-speech`.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh guest-gold
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/guest-gold/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 286 of 3,703 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 15 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 2 over a limit: a 26.4° kink where Run repeats and the hips goes 39.0 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1.3 mm from the front and 1.4 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored them beside `townsman`, a figure from a paid model maker, with names hidden and the order swapped. Both put them first, 80% and 70% sure. The first gave 7, 7, 8, 6, 6 for face, body, clothes, hands and finish against 6, 6, 5, 5, 4. The second gave 7, 7, 8, 5, 6 against 6, 7, 6, 5, 5. John has not yet looked at it.

Known faults:

- The two are the same figure.
- The rays of the sun mask are one flat plate.
- The mask is painted on the face, not a piece of its own.
- The face does not move in speech.
