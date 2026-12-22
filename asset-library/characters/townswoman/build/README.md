# Townswoman

A background figure made on this Mac with no paid model maker and no paid rigger, to see whether the way [Thalbern (Opus 5.6)](../../thalbern-opus/build/README.md) was made suits people who are not featured. Claude Opus 5.6 wrote every step. It cost no money: the pictures came from the Codex CLI on a ChatGPT login. She took 37 minutes from the first picture to a finished model, 2026-12-21, using hands, bones and code already made for Thalbern.

She is a trial, on no adventure's cast.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 52,999 | 2.19 MB | 4096 | `3ee2dcb0c902dc1b94114c76466caa2bc34efff7b6ba60ecdc13d502d9d45ef5` |
| `lod1.glb` | 19,700 | 0.88 MB | 2048 | `ad7ce12ded23232cce42e6f237dc3202a5853bb8e591b7bd018dd714c5de9541` |
| `lod2.glb` | 5,839 | 0.33 MB | 512 | `38af194924e9148133e4b77489c8181c872549cb3d2920f7f24f55c1c8ec630c` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

## How she is made

1. Pictures. Codex paints her front, left and back in an A-pose, then the head larger from each side. The prompts are in `prompts`, and Thalbern's `make/ref.ts` sends them.
2. `person.json` holds what is measured off the pictures: rows for the crown, chin, waist, hem and floor, and points for the shoulder, wrist, knee and ankle.
3. `normals.py` reads each surface's slope with DAViD.
4. `solid.py` builds a tube round each limb, the body and the head from the outlines, presses the slopes into them, and melts them into one closed skin.
5. `label.py` says which part each point belongs to. `lighten.py` thins the skin to three levels in Blender 5.3 and lays each out flat.
6. `bake.py` lays the pictures on: colour, fine shape and sheen. It takes the painted light off the cloth so front, side and back agree.
7. `rig.py` sets 52 bones under Mixamo's names, shares every point among them, and adds Thalbern's hands at her size and in her skin tone.
8. `moves.ts` puts the library's CC0 clips on her bones and packs her. `shelf.py` registers her.

`make.sh` runs steps 3 to 8:

```sh
export PERSON_REFS=$HOME/Desktop/d20-asset-library/townswoman-opus/refs PERSON_WORK=$(mktemp -d)
zsh asset-library/characters/townswoman/build/make.sh
```

The pictures are on the owner's Mac, not in the repository. Codex paints a new picture each time, so another person needs new pictures and a new `person.json`. The scripts read everything else from it, but they have only been tried on her.

## How she compares

Three blind judges scored her beside the paid `townsman` ($2.30), same camera, light and moment, names hidden and order shuffled. The judges were Claude Opus 5.6 too. 5 is acceptable in a shipped game, 8 is excellent for a background figure.

| Subject | Townswoman | `townsman` |
| --- | --- | --- |
| Standing, middle level | 6.4 | 4.6 |
| Head and shoulders, middle level | 6.4 | 6.2 |
| Walk | 6.2 | 4.9 |
| Talk, Hit, Fall | 5.3 | 5.0 |
| Far level | 7.2 | 5.3 |
| Average | 6.3 | 5.2 |

They would accept her as she is in 15 of 15 votes, and him in 4 of 15. Most of what he lost was one fault: his thigh comes through his tunic when he stands and walks.

After the judging, her hands' roughness was written as a small flat map in place of a number, because `assets:review` asks for a map. A picture before and after differs by at most 2 of 255.

| Check | Townswoman | `townsman` |
| --- | --- | --- |
| Mesh | Fails, 81 of 3,641 sampled faces folded | Fails, 142 of 3,930 |
| Weights | Passes | Passes |
| Clips | Passes | Passes |
| Arms | 10 over a limit, all in Talk, Run and Fall | 36 over, across 10 clips |
| Legs | 6 over a limit, in Walk, Run and Fall | 11 over, across 10 clips |
| Weapons | None carried | None carried |

Known faults:

- The hair ends in a blunt dark corner at each temple, and the eye smears a little in full profile.
- One corner of the apron's hem is doubled.
- The skirt is closed underneath and stiff. It stands up like a bell when she falls, and stretches in a run.
- The boots have patches of a second colour on their inner sides.
- Her face does not move.
