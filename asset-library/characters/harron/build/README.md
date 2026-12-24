# Harron

The bartender of the Silver Serpent Tavern in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. He cost no money.

The front was painted from his own card, `public/stage/fixtures/welcome-to-kordavos/harron-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 67,999 | 2.36 MB | 4096 | `3b88485e8d23e6b90b992246bc817849009fc18f5a196289d0d1a61059aa6f6b` |
| `lod1.glb` | 24,700 | 0.96 MB | 2048 | `bdeabb0632fcef05fa3a92c35c79a8d375da0a3890a4b5a94cc45b544223f1f4` |
| `lod2.glb` | 7,239 | 0.40 MB | 512 | `3112fc7808f56f3b9f424c3a53a161beb991d449fc962e159facdeb26d723707` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

Plays `harron` in `the-silver-serpent-tavern`.

## What he added to the method

- `hangs[].front`: the skirt of his apron hangs before him and swings with his legs.
- His tankard is held by its handle, as `gear` with `hand`.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh harron
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/harron/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 136 of 3,674 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 14 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 2 over a limit: a 19.1° kink where Run repeats and the foot goes 10.8 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 0.8 mm from the front and 1.1 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored him beside `teamster-tunic`, a figure from a paid model maker, with names hidden and the order swapped. Both put him first, 70% and 65% sure. The first gave 8, 7, 6, 3, 6 for face, body, clothes, hands and finish against 5, 6, 7, 6, 6. The second gave 8, 7, 6, 3, 6 against 6, 6, 6, 7, 6. Both named a pale, mangled right hand. It held a cloth then, which was taken away after. John has not yet looked at it.

Known faults:

- The apron’s skirt is a cloth of its own, and a line shows where it meets the bib.
- The stains and his forearms look smeared from close by.
- The apron has no straps behind.
- The face does not move in speech.
