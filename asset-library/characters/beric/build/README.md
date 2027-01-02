# Beric

A scarred hired sword in Welcome to Kordavos. He stands in the Dragonbone Inn and An Unsolicited Opportunity. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-23. He cost no money.

His front was painted from his own card, `public/stage/fixtures/welcome-to-kordavos/photoreal/beric-front.webp`. His coat was painted down to the waist, and its tails were painted apart, laid flat. The scars were wiped from the side picture of his head, where they fell in other places, so only the front’s show.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 68,000 | 2.61 MB | 4096 | `2d4694f846b8d6b94cebc8192372e21a54796b64612b225db3789e7aba5f5bbe` |
| `lod1.glb` | 24,699 | 1.11 MB | 2048 | `770a1e9a10b25117f82b4ef0ec2bb9eed2b1cc714a8570ead5059794761ea809` |
| `lod2.glb` | 7,239 | 0.52 MB | 512 | `ca4045902a1eb3f62f5f47e3a736e616421d5df2710be8ff56f4f374c1e5b931` |

Clips: Idle, Walk, Talk, Run, Hit, Fall, Sword Idle, Swing, Block, Sidestep.

## What he added to the method

- `hangs`, used for the tails of a long coat: one flat picture bent round his hips, that follows his thighs by three quarters. With less his legs came through it when he ran.
- `arm.fold`, used here for a sewn seam: its stitches broke into teeth on top of the shoulder, where front and back meet.
- `gear` with `hand`: his grapnel is fixed in his left hand, and his iron hook hangs on his belt.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh beric
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/beric/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 172 of 3,704 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 10 clips |
| Weapons | Passes, Sword Idle, Swing and Block with a sword |
| Arms | 30 over a limit, at both shoulders in most clips, as `merchant` and Barok are |
| Legs | 2 over a limit: Run has a 27.5° kink where it repeats, and a thigh goes 15.5 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 1.6 mm from the front and 1.9 mm from the side |
| In play, `look=play` | Stands right in both of his encounters |

Two blind judges scored him beside `townsman`, a figure from a paid model maker, with names hidden and the order swapped. Both put him first, 92% and 90% sure. The first gave 8, 7, 7, 6, 7 for face, body, clothes, hands and finish against 6, 6, 5, 5, 4. The second gave 8, 7, 6, 6, 6 against 6, 6, 5, 4, 4. John has not yet looked at it.

Known faults:

- His face does not move when he talks.
- The tails of his coat are smoother than the rest of it, and join it at a hard line round the waist.
- The grapnel sits loosely in his hand from straight ahead.
- His hair is painted on a plain cap with a hard outline.
- A knee still shows through the tails for a moment in Swing.
