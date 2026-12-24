# Joran Antonov

Joran Antonov, Elara’s missing brother, in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. He cost no money.

The front was painted from his own card, `public/stage/fixtures/welcome-to-kordavos/joran-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 65,000 | 2.34 MB | 4096 | `112ba5622672ff3395828858d64d674914a32762f3c3c0d5b62d759b3cefb7f5` |
| `lod1.glb` | 23,800 | 0.92 MB | 2048 | `e3c74be4ea08f8970cc2a775cf9ea11214412d47fe6fefe709a33b9e7a348bea` |
| `lod2.glb` | 6,990 | 0.40 MB | 512 | `fd97a2d3d9a941259d3ba301a0d02f8de62df6093857de5d02c8f48b6332335a` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

Plays `joran-antonov` in `final-confrontation` and `the-new-dawn`.

## What he added to the method

- The long cloak starts well up inside the short cape, so no gap shows between them.
- The key is held by its shaft, with the ring under the fist.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh joran-antonov
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/joran-antonov/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 151 of 3,936 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 19 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 6 over a limit: a 19.3° kink where Run repeats and the hips goes 53.5 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1. mm from the front and 1. mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored him beside `milos-hi3d`, a figure from a paid model maker, with names hidden and the order swapped. Both put `milos-hi3d` first, 55% and 70% sure. The first gave 8, 7, 7, 4, 6 for face, body, clothes, hands and finish against 7, 7, 7, 6, 7. The second gave 7, 6, 6, 4, 6 against 7, 7, 8, 6, 7. John has not yet looked at it.

Known faults:

- The wrists are paler than the sleeves and look set on.
- The long cloak is one plain sheet.
- The face does not move in speech.
