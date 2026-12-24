# Dock Boss

The huge, slow-spoken dock hand at a table of the Silver Serpent Tavern in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. He cost no money.

The front was painted from his own card, `public/stage/fixtures/welcome-to-kordavos/dockworker-boss-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 64,999 | 2.53 MB | 4096 | `4ba5beab047b5b491cb3a456bfed3c4c4aae1c980e6967865427647fea60cef6` |
| `lod1.glb` | 23,300 | 1.01 MB | 2048 | `df6bb24a14d7de9f4579dcea12a255d6980b1976768f88a293e4219595ae16d0` |
| `lod2.glb` | 6,840 | 0.43 MB | 512 | `401544132a2e065bb395ecb4aac9fc416d4e6d71e50621d73edf0ec3f40b0da7` |

Clips: Idle, Walk, Talk, Run, Hit, Fall, Seated.

Plays `dockworker-boss` in `the-silver-serpent-tavern` (sitting).

## What he added to the method

- `leg.melt` 34: the dark gap between the torn shirt and the trousers is closed.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh dockworker-boss
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/dockworker-boss/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 160 of 3,905 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 7 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 12 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 2 over a limit: a 27.9° kink where Run repeats and the hips goes 13.3 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1.1 mm from the front and 1.2 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored him beside `teamster-tunic`, a figure from a paid model maker, with names hidden and the order swapped. Both put him first, 80% and 70% sure. The first gave 8, 7, 7, 7, 7 for face, body, clothes, hands and finish against 5, 6, 7, 6, 5. The second gave 7, 6, 6, 5, 7 against 5, 6, 7, 5, 5. Before that: 0 to 2 beside `half-orc-brawler`, then 0 to 2 beside `half-orc-brawler`. What the judges named was mended after each. John has not yet looked at it.

Known faults:

- The bare arms are very muscular for so soft a belly.
- Dirt on the vest and the trousers is painted in blotches.
- A few curls by the right ear are smeared up close.
- The face does not move in speech.
