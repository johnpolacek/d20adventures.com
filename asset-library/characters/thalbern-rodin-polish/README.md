# Thalbern, Rodin Polished

[Compare Rodin Polished with the game figure](http://localhost:3000/settings/realm-of-myr/assets?id=thalbern&v=thalbern-rodin-polish&compare=1&view=face&lod=0&clip=Idle&at=0.6) in the local Asset Library. Press **B** to swap models at a held camera and frame. Select **Rodin Gen-2.5** in the earlier versions to see the unmodified Rodin. **K** plays or pauses. **H** hides the panels. [Inspect the arms](http://localhost:3000/settings/realm-of-myr/assets?id=thalbern&v=thalbern-rodin-polish&compare=1&lod=0&clip=Shoot&at=1.4) on the same rig.

This is a local trial. The game and public library still use `thalbern-hi3d-polish`. The trial has an empty cast and points back to the Rodin entry through `trialOf`. No character mapping or shared renderer setting changes.

## The experiment

How close can the cached 50,000 triangle Rodin figure get to the polished Hi3D model? The source records list $0.60 and $2.30 respectively, including rigging. This pass used no new service calls. Those figures exclude the artist time, reference images and local compute used here.

The original Rodin mesh, diffuse, normal and material maps, and Hyper3D skeleton supply the body. The two existing generated [portrait and swatch plates](../thalbern-hi3d-polish/art/prompts.md) and some of the previous workshop scripts supply the same facial identity, material samples, blink and motion treatment. No vertices or skin weights from Hi3D are used. The portrait was developed from Hi3D artwork, so this measures the cheaper body with an approved portrait already available. A new character still needs that art.

## What changed

The eyes now sit under the brow and follow the eyelids through a blink. Cheek and jaw detail survives a three-quarter close-up. Look at the profile, ears, hairline, scarf and shoulder seams to see where Hi3D still has better underlying geometry. The Rodin face also has a longer jaw and a narrower nose. I would keep the current game figure for dialogue close-ups and try Rodin on supporting characters with approved portrait art.

| Level | Rodin Polished triangles | MiB | Hi3D Polished triangles | MiB |
| --- | ---: | ---: | ---: | ---: |
| 0 | 175,218 | 9.07 | 199,984 | 8.15 |
| 1 | 24,408 | 1.68 | 20,232 | 1.48 |
| 2 | 6,946 | 0.93 | 6,373 | 0.90 |

The lower price is for the source mesh and rig. This finished version takes more bytes at every level. For another trial, start from the card alone and record the time spent cleaning the mesh and fitting the portrait before choosing a default generator.

## Checks and limits

The asset checks cover mesh folds, joint weights, clips, limbs, held items and all three exports. The 20 clips share 59 bones. Shoot uses four corrective shapes. The arm checker still reports the height of the raised arm at 119 degrees on all levels. Its measurements of compression and stretch are within limits for that clip. At the middle level, refitting the underarm reduced peak right shoulder compression from 7.4 to 2.7 times.

Inspect Dodge at 0.30 s, Combo at 0.70 s and Throw at 0.27 s if developing the close model further. The shoulders stretch or compress beyond the checker’s limits there. Dodge, Fall and Combo also trigger raised arm advisories. Treat this as a local comparison, with the current assignment unchanged.

## Rebuild

Work from this folder in a checkout with the project dependencies installed, the shared free clips in `../../moves` and the original local `../thalbern-rodin/pilot/rigged-all.glb`. The model cache is not in git. Keep the original cached inputs and [hashes](src/base.sha256) together. The checksums stop the build if the sources have changed. Use local Blender 5.3 in /Applications and uv with Python 3.12.

```sh
bash src/run.sh setup
bash src/run.sh build
bash src/run.sh check
```

The build runs the standard pilot on an isolated scratch copy with no payment flag. It rescales mesh, skeleton, bind and animation translations to 1.82 m before retargeting. It writes `lod0.glb`, `lod1.glb`, `lod2.glb`, the metadata and `Thalbern-Rodin-Polished.blend`. Open the latter to edit the packed maps, mesh, armature, actions and four corrective shapes. Select matching NLA tracks on the rig and shape keys when previewing a different action. The scripts are the rebuild source. Save manual variations separately before rebuilding.

With the website running locally (`pnpm dev:web` from the root if necessary), run `bash src/run.sh proof`. It needs Playwright Chromium. Full captures and comparison sheets go to `proof/`. The last preview injects the local file only into its own Playwright page for the ranger shot in Broken Silence. No stage data is written. The binary models, editable project, captures and intermediate files stay local following the figure library convention.

## Applying the technique

1. Use [the shared close-up review](../../README.md#close-up-review-and-polish) on an approved base. Lock the inputs. Check real bind dimensions, axis, joint order, texture channels and action timing. `size.mjs` and `extract.mjs` here assume a single Rodin primitive and the project's 56 joint human base.
2. Fit the face from the front and profile. `sculpt.py` adds curvature and local resolution, sculpts the bridge and brow, cuts the eye openings, and improves the triangles around the animated eyelid loops. `temples.mjs` carries skin and beard grain around the sides of the cylindrical chart. Refit all measurements and masks for another head.
3. Preserve seams while easing tight folds. `clearance.py` repairs a small tunnel in this particular right cuff. `relax.py` and `shade.py` use local Blender surface queries to separate tight folds and bake short-range occlusion into the costume. `maps.mjs` separates roughness and relief from painted light. Refit the fabric, leather and skin colours for new clothing.
4. Measure the pose under the final clips. `drape.py` adjusts shoulder weights. `hands.py` refits the shared pose shapes to Rodin's finger lengths and sleeve volume. These curves are specific to this anatomy. Keep all four corrective shapes synchronized with the skeleton and check them again after reduction.
5. Review each exported level against the original and current release. See [the manifest](manifest.json) for sockets, clip sources and timing. Outfit and stowed gear are fixed. The viewer adds and removes hand props by action. The stage handles collision.

## Dependencies and rights

The project supplies both reference cards, the cached Rodin Gen-2.5 model made through fal, and the Hyper3D rig. This derivative retains their existing terms. Keep the original generation records and the project's commercial usage rights with any release. The two OpenAI-generated plates are credited in the linked prompt record. The project records Quaternius Universal Animation Library 1 and 2 and Mesh2Motion clips as CC0.

Node dependencies follow the repo lockfile. glTF Transform, meshoptimizer and Three.js are MIT. sharp and Playwright are Apache-2.0. The [Python pins](../thalbern-hi3d-polish/src/requirements.txt) cover NumPy and SciPy under BSD and mapbox-earcut under ISC. Blender is a local GPL build tool. No new third-party mesh, rig or remote render is required.

## Local evidence

The Asset Library review captured 14 views per model at each detail level. The scripts check all nine model files against the capture hashes before assembling comparison sheets. Open [portraits](proof/portrait.webp), [full figures](proof/front.webp), [motion](proof/movement.webp), [the shoulder and hands](proof/pose-checks.webp) or [the forest shot](proof/forest.webp) after running the proof step. The forest comparison uses the game figure's motion metadata in both views.

On this build, all 20 clips played in the library at full detail. Idle, Walk, Shoot and Swing played at the two lower levels. Version history, B, rotation and zoom worked. The browser reported no errors. The viewer warned about the old Three.js shadow setting and Clerk development keys. The verification flags refer to the asset build and focused checks. The full website test suite was outside this trial.
