# Townswoman

A background figure made on this Mac with no paid model maker and no paid rigger, to see whether the way [Thalbern (Opus 5.6)](../../thalbern-opus/build/README.md) was made suits people who are not featured. Claude Opus 5.6 wrote every step. It cost no money: the pictures came from the Codex CLI on a ChatGPT login. She took 37 minutes from the first picture to a finished model, 2026-12-21, and her head and neck were corrected later that evening, using hands, bones and code already made for Thalbern.

She stands in the crowd at Harvest Square, in Welcome to Kordavos (`crowdFigures` in `asset-library/looks.ts`). She is on no adventure's cast.

| File | Triangles | Size | Textures | SHA-256 |
| --- | --- | --- | --- | --- |
| `lod0.glb` | 52,999 | 2.21 MB | 4096 | `65817016fcda64ede0f930723b2701d4bdd2a3a5495324015412bb155730999e` |
| `lod1.glb` | 19,700 | 0.86 MB | 2048 | `4535e247916d141202fbd40abb3a1005d373823a372d6641e1af1f003b7193a3` |
| `lod2.glb` | 5,839 | 0.33 MB | 512 | `c7d517f204e8b65e592c3ed1e994127435818f681ad80e5ec86a69cfd68b2fd7` |

Clips: Idle, Walk, Talk, Run, Hit, Fall.

## How she is made

She was the first figure made by [the guide for extras](../../../pipeline/extras/README.md), and her scripts moved there when it was written, 2026-12-22. This folder keeps what is hers alone: `person.json`, what was measured off her pictures, and `prompts`, what Codex was asked to paint. `recipe` is 1 in `person.json`, so the scripts leave out what later figures added and still make her files to the byte.

```sh
export PERSON_REFS=$HOME/Desktop/d20-asset-library/townswoman-opus/refs PERSON_WORK=$(mktemp -d)
zsh asset-library/pipeline/extras/make.sh townswoman
```

The pictures are on the owner's Mac, not in the repository.

## How she compares

The judges saw her before her head and neck were corrected. She has not been judged again. The checks below are of the corrected figure.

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
| Mesh | Fails, 75 of 3,639 sampled faces folded | Fails, 142 of 3,930 |
| Weights | Passes | Passes |
| Clips | Passes | Passes |
| Arms | 10 over a limit, all in Talk, Run and Fall | 36 over, across 10 clips |
| Legs | 6 over a limit, in Walk, Run and Fall | 11 over, across 10 clips |
| Weapons | None carried | None carried |

Known faults:

- In full profile the iris is a little grey. A small bluish fleck shows where the knot meets the neck.
- The weave on top of her shoulders is sharp in places and blurred in others.
- One corner of the apron's hem is doubled.
- The skirt is closed underneath and stiff. It stands up like a bell when she falls, and stretches in a run.
- The boots have patches of a second colour on their inner sides.
- Her face does not move.
