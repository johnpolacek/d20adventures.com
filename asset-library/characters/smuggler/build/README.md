# Smuggler

A smuggler in a tricorn, at a table of the Silver Serpent Tavern in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. He cost no money.

The front was painted from his own card, `public/stage/fixtures/welcome-to-kordavos/smuggler-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 74,000 | 2.28 MB | 4096 | `f80281b7e14baf062f42384e9e7e5c672a2dd1748ac50e6e84e13be692149da2` |
| `lod1.glb` | 26,500 | 1.17 MB | 2048 | `8cbc6b247c1390596db77e92c205964ba6b9558438648ad2c41fa9a3aa5e303f` |
| `lod2.glb` | 7,740 | 0.44 MB | 512 | `dd4279f2ed44af4bd070373248a37b6b69956ae876cb8234eecd0e78f9683302` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

Plays `smuggler` in `the-silver-serpent-tavern`.

## What he added to the method

- `hangs[].drape`: round ridges, tight shaded valleys and an uneven hem, so coat tails no longer hang as flat boards.
- Slits in the picture of a hanging cloth are filled dark, where the grey ground used to show.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh smuggler
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/smuggler/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 163 of 3,652 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 11 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 2 over a limit: a 19.1° kink where Run repeats and the hips goes 17.6 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1.1 mm from the front and 1.3 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored him beside `milos-hi3d`, a figure from a paid model maker, with names hidden and the order swapped. Both put him first, 55% and 62% sure. The first gave 7.5, 7, 7, 5.5, 6 for face, body, clothes, hands and finish against 7, 7, 6, 6, 6.5. The second gave 7, 7, 7, 5, 6 against 7, 6, 6, 5, 7. Before that: 0 to 2 beside `milos-hi3d`. What the judges named was mended after each. John has not yet looked at it.

Known faults:

- His hat is puffy, with crosses that look stuck on.
- His sabre is thin and pale.
- The face does not move in speech.
