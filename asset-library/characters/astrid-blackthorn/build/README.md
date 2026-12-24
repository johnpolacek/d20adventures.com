# Lady Astrid Blackthorn

Lady Astrid Blackthorn in her armour, in every scene of Welcome to Kordavos but her own ball, where [astrid-ball](../../astrid-ball/build/README.md) stands in for her. Made by [the guide for extras](../../../pipeline/extras/README.md). Claude Opus 5.6 wrote every step, 2026-12-24. She cost no money.

The front was painted from her own card, `public/stage/fixtures/welcome-to-kordavos/astrid-blackthorn-front.webp`, and the other views from that.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 62,000 | 2.16 MB | 4096 | `6d92724574fbdef1cf7c33b9894f49f2d4ab4c7eeda47ac5a504674f787a9c7e` |
| `lod1.glb` | 22,399 | 0.90 MB | 2048 | `f4d7e868ca58859668d0f6ac036e67376956a405ca4058299c7cf4e88f5d126d` |
| `lod2.glb` | 6,587 | 0.40 MB | 512 | `6ba4199e2f96a46042d7a43d4c98034106b758b353c87607ef2584cb6e542fc8` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

Plays `astrid-blackthorn` in `a-distraction`, `an-invitation`, `big-empty`, `final-confrontation`, `forgotten-temple`, `into-the-catacombs`, `the-aftermath`, `the-beast-escapes`, `the-blackthorns`, `the-dust-settles`, `the-hunt-for-the-assassin`, `the-sealed-door`, `through-the-labyrinth` and `vengeance-of-the-blackthorn`.

To build again:

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh astrid-blackthorn
```

The pictures are on the owner's Mac, in `~/Desktop/d20-asset-library/astrid-blackthorn/refs`.

## Checks

| Check | Result |
| --- | --- |
| Mesh | Fails, 158 of 3,815 sampled faces folded. `townsman` has 142 of 3,930 |
| Weights | Passes |
| Clips | Passes, 6 clips |
| Weapons | Passes, with no weapon clips to check |
| Review | Passes |
| Arms | 6 over a limit, at the shoulders in most clips, as `merchant` and Barok are |
| Legs | 2 over a limit: a 19.2° kink where Run repeats and the back goes 42.9 cm below the ground in Fall |
| Head against the pictures | The face is fitted within 0.9 mm from the front and 1.3 mm from the side |
| In play, `look=play` | Seen right in every encounter below |

Two blind judges scored her beside `larya-kinswoman`, with names hidden and the order swapped. Both put her first, 80% and 80% sure. The first gave 8, 7, 7, 5, 6 for face, body, clothes, hands and finish against 6, 6, 5, 5, 5. The second gave 8, 7, 8, 6, 6 against 7, 7, 6, 5, 6. John has not yet looked at it.

Known faults:

- A small dark mark shows on each side of the neck, just above the scarf.
- In An Invitation the card shows a letter in the hand. The figure holds the sword there.
- The quiver has no strap.
- The long hair is one smooth slab from behind.
- The face does not move in speech.
