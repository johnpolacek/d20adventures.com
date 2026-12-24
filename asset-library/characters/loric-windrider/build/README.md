# Loric Windrider

Loric Windrider, the dock foreman in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. He cost no money.

The front was painted from his own card, `public/stage/fixtures/welcome-to-kordavos/loric-windrider-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 67,998 | 2.71 MB | 4096 | `3cbb31701244c5b823a00222c57df6ecd22bd0321f2a730e789b4e11c89a2e1a` |
| `lod1.glb` | 24,700 | 1.04 MB | 2048 | `1c7d29c190a383f05d8b099341de1a3b5398c1f2411cab4e75e4956d8dadc6ea` |
| `lod2.glb` | 7,240 | 0.39 MB | 512 | `6720a04f9a7878d2c2590672f88b5b926888d883966b03582c42d2b763af0ab7` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

Plays `loric-windrider` in `arrival-at-the-docks`.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh loric-windrider
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/loric-windrider/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 63 of 3,680 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 15 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 2 over a limit: a 19.1° kink where Run repeats and the foot goes 10.5 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1. mm from the front and 1.1 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored him beside `teamster-tunic`, a figure from a paid model maker, with names hidden and the order swapped. Both put him first, 85% and 70% sure. The first gave 8, 8, 6, 6, 7 for face, body, clothes, hands and finish against 5, 6, 7, 5, 5. The second gave 8, 7, 5, 6, 6 against 5, 6, 7, 5, 5. John has not yet looked at it.

Known faults:

- The stains on his shirt and apron look like blotches from afar.
- The hook and the gloves stand a little off his apron.
- The apron has no strap round his back, and is stiff.
- The face does not move in speech.
