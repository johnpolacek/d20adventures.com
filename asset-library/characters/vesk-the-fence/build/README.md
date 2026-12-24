# Vesk the Fence

Vesk the Fence, the oily vendor of elven goods in Welcome to Kordavos. His card shows him sitting. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. He cost no money.

The front was painted from his own card, `public/stage/fixtures/welcome-to-kordavos/oily-vendor-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 62,000 | 2.08 MB | 4096 | `d4e9306c154fc3470093b2e97151f7bd866180afde32341b7cfa5c46b56cf398` |
| `lod1.glb` | 22,900 | 0.83 MB | 2048 | `ed58b007cdbc9a745147a64528db307bde842a790b55f44fa6fcfc5b9e3a4ff2` |
| `lod2.glb` | 6,740 | 0.39 MB | 512 | `00147112445720193c659d175d97bed5c5e32e66859e5e0d4c238b01913c24f5` |

Clips: Idle, Walk, Talk, Run, Hit, Fall, Seated.

Plays `vesk-the-fence` in `labyrinthine-stalls` (sitting).

## What he added to the method

- `calm` 0.65: his velvet and his trousers were painted in hard streaks, and judges read them as noise.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh vesk-the-fence
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/vesk-the-fence/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 107 of 3,767 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 7 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 16 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 2 over a limit: a 19.1° kink where Run repeats and the foot goes 11.0 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1.3 mm from the front and 1.5 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored him beside `merchant`, a figure from a paid model maker, with names hidden and the order swapped. Both put `merchant` first, 72% and 75% sure. The first gave 8, 6, 5, 4, 5 for face, body, clothes, hands and finish against 6, 7, 8, 5, 7. The second gave 8, 6, 5, 4, 5 against 6, 7, 8, 5, 7. Before that: 0 to 2 beside `dmitri-kaftan`, then 0 to 2 beside `merchant`. What the judges named was mended after each. John has not yet looked at it.

Known faults:

- The rings on his card are left off.
- His folded hands run together into one shape.
- The tails of his coat are smoother than the jacket over them.
- The face does not move in speech.
