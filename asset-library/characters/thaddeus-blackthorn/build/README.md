# Lord Thaddeus Blackthorn

Lord Thaddeus Blackthorn, who gives the masked ball in Welcome to Kordavos. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. He cost no money.

The front was painted from his own card, `public/stage/fixtures/welcome-to-kordavos/thaddeus-blackthorn-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 61,999 | 2.28 MB | 4096 | `101cdc49ff590d8d81f1c27d626f1c1bcd14f79d674591914067b5856a00724e` |
| `lod1.glb` | 22,900 | 0.90 MB | 2048 | `1247a6877e468751e1ed13c28bf1cbdebfd3200269195ae7d733e785941ac545` |
| `lod2.glb` | 6,739 | 0.36 MB | 512 | `b3850afabcd4a55b559ec84fa683c0c7b7d3a5429db405952cc55738bc7d2510` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

Plays `thaddeus-blackthorn` in `death-to-the-murderer`, `the-blackthorns` and `the-speech`.

## What he added to the method

- `hangs.even`, new for him: the painting of the cloak is drawn out to a full square, so its gold border runs along the very edge.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh thaddeus-blackthorn
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/thaddeus-blackthorn/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 150 of 3,773 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 16 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 2 over a limit: a 19.1° kink where Run repeats and the hips goes 32.4 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1.2 mm from the front and 1.2 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored him beside `dmitri-kaftan`, a figure from a paid model maker, with names hidden and the order swapped. One put him first, 65% sure and one called it a tie, 55% sure. The first gave 8, 7, 8, 5, 7 for face, body, clothes, hands and finish against 7, 7, 7, 6, 7. The second gave 7, 7, 7, 5, 6 against 7, 7, 7, 6, 7. John has not yet looked at it.

Known faults:

- The hands are pale beside the sleeves, and the raised one is stiff.
- The velvet sleeves carry painted streaks that show up close.
- The embroidery breaks at the top of his left shoulder.
- The face does not move in speech.
