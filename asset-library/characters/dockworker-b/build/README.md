# Dockworker in a Kerchief

A dockworker at the long table of the Silver Serpent Tavern in Welcome to Kordavos. She sits. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. She cost no money.

The front was painted from her own card, `public/stage/fixtures/welcome-to-kordavos/dockworker-b-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 64,999 | 2.34 MB | 4096 | `330db6b5db494b53f10d438cc95ed41435da71e22a62a1c169c7b575b3ceb245` |
| `lod1.glb` | 23,299 | 1.29 MB | 2048 | `61be5c44cd9c41a44d2f6b776d75f5a8b8f5204953e3537aadff235463bcedff` |
| `lod2.glb` | 6,840 | 0.47 MB | 512 | `46962a550367975b5bb2c961d10a6feed876e10af69bef44a79943dfb94bfde7` |

Clips: Idle, Walk, Talk, Run, Hit, Fall, Seated.

Plays `dockworker-b` in `the-silver-serpent-tavern` (sitting).

## What she added to the method

- `head.tuck` and `head.under`: an open neck runs down into the shirt with no gap or dark ring.
- Her coil of rope is `gear` on her back, and her tankard is held by its handle.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh dockworker-b
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/dockworker-b/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 159 of 3,930 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 7 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 12 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 2 over a limit: a 28.7° kink where Run repeats and the back goes 10.2 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1.1 mm from the front and 1.4 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored her beside `teamster-tunic`, a figure from a paid model maker, with names hidden and the order swapped. One put her first, 65% sure and one put `teamster-tunic` first, 55% sure. The first gave 8, 7, 7, 5, 6 for face, body, clothes, hands and finish against 5, 7, 7, 6, 6. The second gave 7, 7, 6, 5, 5 against 6, 7, 7, 6, 6. Her neck and the coil were mended after, and she has not been judged again. John has not yet looked at it.

Known faults:

- The coil of rope on her back reads as a ridged slab.
- The sleeve has folds painted as chevrons.
- The face does not move in speech.
