# Thalbern (Opus 5.6)

A trial of Thalbern made on this Mac, with no paid model maker and no paid rigger. Claude Opus 5.6 wrote every step here. It cost no money: the reference pictures came from the Codex CLI on a ChatGPT login.

Frozen 2026-12-21 at 5:52 PM Central, before the other Thalberns were looked at:

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 208,018 | 25.8 MB | 4096 | `b86dc3532092f2501b2bdb02d03f58e43d33952e89997d36c0501b19012301cb` |
| `lod1.glb` | 67,993 | 6.9 MB | 2048 | `48f5e0cf2567ea62f137d46b6ea01c3ecf8b7e7c532ef67fcc0ce7c9492127d6` |
| `lod2.glb` | 10,853 | 0.5 MB | 512 | `ab3aa07725e55e3ba24fa36a214a142a63fa077f2fae5faf831e9f694d0b2191` |

No adventure casts him. The game plays `thalbern-hand-sculpt`.

## How he is made

1. Pictures. Codex paints the head, body, hands and gear from each side, from the two cards. The prompts are in `make/prompts`. `ref.ts` sends one.
2. Relief. DAViD reads the surface's slope from each picture (`normals.py`, `normals3.py`), and `surf.py` turns slopes into depth. MediaPipe finds the points of the face (`lm.py`).
3. Head. `head1.py` to `head6.py` join the front, sides and back into one closed skin, then lay out and simplify it in Blender 5.3. `eyes.py`, `skin1.py`, `skin2.py` and `bake.py` make the eyes and the skin's textures.
4. Hair. `hair1.py` to `hair4.py` lay ribbons along the direction the hair takes in the pictures. The beard, brows and lashes are ribbons too.
5. Hands. `hands1.py`, `hands2.py`, `hands3b.py` and `hands4.py`.
6. Outfit. `body1.py` and `skinb.py` build the clothes as tubes round each limb, with relief from the pictures. `outn.py` bakes the fine normals, `cowl.py` the wool, and `gear.py` the sword, dagger, quiver, pouch, soles and neck.
7. Rig. `rig.py` places 52 bones under Mixamo's names and works out each point's shares.
8. Packing. `make.sh` runs `gather.py`, `rig.py` and `glb.py`, then `clips.ts` and `finish.ts` beside this file. The clips are the library's CC0 moves, put on his bones and planted on the ground by `pose.ts`.

`shoot.ts` photographs any figure on the asset page from a list of shots. `make/blind.py` lays those pictures out with no names for judges.

## How he compares

Blind judges, three to a subject, out of 10. 7 is a good shipped RPG. The judges were Claude Opus 5.6 as well.

| Subject | Opus 5.6 | `thalbern-hand-sculpt` | `thalbern-new` |
| --- | --- | --- | --- |
| Face up close | 6.6 | 5.7 | 4.3 |
| Face like the card | 6.7 | 7.2 | 5.2 |
| Hands | 6.7 | 4.6 | 2.5 |
| Body, all sides | 6.4 | 6.7 | 4.3 |
| Walk | 6.3 | 6.7 | 4.4 |
| Shoot | 6.5 | 5.5 | 4.1 |
| Swing | 6.3 | 5.5 | 4.3 |
| Middle distance | 6.6 | 5.9 | 4.2 |
| Far away | 5.7 | 5.9 | 3.5 |

- He passes the weights, arms, legs, clips and weapons checks. He fails the mesh check, 851 of 3,966 sampled faces, as all three do.
- Known faults: a hard hairline, a seam across the neck, torn skin at the right thumb, trousers too shiny, a bow and dagger that float, a planted foot that slides 7.2 cm a step, and no facial expressions.

## Making him again

```sh
export THALBERN_WORK=$HOME/Desktop/d20-asset-library/thalbern-opus/work
zsh asset-library/characters/thalbern-opus/build/make/make.sh
```

- `make.sh` does step 8 only. It needs what steps 1 to 7 leave in `THALBERN_WORK`.
- `lm.py`, in step 2, also needs mediapipe 0.10.14. `uv` no longer finds it for this Mac, so it is left out of `requirements.txt`.
- The painted pictures are in `~/Desktop/d20-asset-library/thalbern-opus/refs`, on the owner's Mac. They are not in the repository.
- Codex paints a new picture each time, so painting them again gives a different man. Steps 3 to 6 hold measurements taken from these pictures.
- The levels are read-only on disk, so a rebuild stops there. Make them writable first.

## New cards

`card-front.webp` and `card-back.webp` are a new pair, painted by Codex from the cards the game uses. The dagger is sheathed and the light is warmer. Nothing uses them yet.
