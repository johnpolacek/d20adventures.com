# Hooded archer

Liora, on the roof with the archers in The Ambush in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. They cost no money.

The front was painted from their own card, `public/stage/fixtures/welcome-to-kordavos/cowl-archer-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 67,998 | 1.94 MB | 4096 | `6afd514864626cccfb1d59a5daf10403a22b3291e8ff4974a4cc48599454c594` |
| `lod1.glb` | 24,700 | 0.81 MB | 2048 | `58ab9628d2595b89ba7e7dbaffdfa0cfa46fdcd47453752e0de634e9a5a62310` |
| `lod2.glb` | 7,238 | 0.38 MB | 512 | `de9e841084f237ccad40b285a3856ea46720da491e7f6f720ebe2767b0bc5f85` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

Plays `liora` in `the-ambush`.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh liora
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/liora/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 221 of 3,739 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 15 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 2 over a limit: a 19.1° kink where Run repeats and the hips goes 45.6 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1. mm from the front and 1.1 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored them beside `caravan-guard-b`, with names hidden and the order swapped. One called it a tie, 50% sure and one put `caravan-guard-b` first, 60% sure. The first gave 7, 7, 7, 4, 6 for face, body, clothes, hands and finish against 7, 6, 7, 5, 6. The second gave 6, 7, 7, 5, 5 against 7, 6, 7, 5, 6. John has not yet looked at it. The quiver was moved in against the back after the judges had seen the figure.

Known faults:

- A thin jagged edge shows at the temple, just inside the hood.
- The quiver has no strap.
- The rim of the hood shows a gap beside the cheek close up.
- The cloak, hood and leather are all near black, so they run together in poor light.
- The face does not move in speech.
