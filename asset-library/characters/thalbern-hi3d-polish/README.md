# Thalbern, polished game figure

[Open the matched comparison](http://localhost:3000/settings/realm-of-myr/assets?id=thalbern&v=thalbern-hi3d-polish&lod=0&clip=Idle&at=0.6&compare=1&view=face). The link opens at 0.6 seconds in Idle. Select **Polished** or **Previous**, or press **B**. The camera, clip, held time and detail level stay put. **K** toggles playback. **Face** and **Full figure** reframe the view. **H** hides the panels.

[Compare Shoot at 1.4 seconds](http://localhost:3000/settings/realm-of-myr/assets?id=thalbern&v=thalbern-hi3d-polish&lod=0&clip=Shoot&at=1.4&compare=1). Use the arrow keys to step through the shot. The prop is added by the viewer, so review hand contact there.

The four adventures and the stock Human Ranger now use `thalbern-hi3d-polish`. The [previous Hi3D figure](http://localhost:3000/settings/realm-of-myr/assets?id=thalbern&v=thalbern-hi3d&compare=1) remains in version history. Choose any older model and press **B** to compare it with Polished. The two generated plates and their prompts are in `art/`. The original cards are unchanged.

## What changed

The existing Hi3D body, costume, stowed gear, Hyper3D skeleton and 20 retargeted clips are the starting point. The three levels share the same 59 bones and are authored at 1.82 m. The original figure and its service cost remain credited in the metadata. This pass used local processing and no further paid model, rig or cloud render.

- A local sculpt relieves the brow, eye beds and nose. A cylindrical portrait unwrap blends the new plate with the existing skin at the temples and jaw. Thalbern's asymmetric scars and dark beard come from the card.
- The eye surfaces sit about 5 mm deeper than the first trial. The upper lids cover more of each iris and have a separate strip of skin in the texture for blinks. A smaller painted catchlight and reduced specular strength keep the room lights from washing out the pupils. The three lid controls support blinks. Eye tracking, speech and other facial expressions remain out of scope.
- Separate albedo, roughness, metal and tangent normal maps carry the grain of the hide and scarf. Hair follows the original sculpt. A trial with additional swept locks crossed the existing ridges in profile, so the delivered version bakes the fibre direction into the surface.
- The shoulder weights are fitted against edge stretch in actual poses. Local surface corrections separate the cuff and other tight folds. Hips are corrected against posed sole geometry, including between samples. The two fast cycles and Strafe blend across the loop. The Shoot pass keeps the original 1.5 second cue. The upper body and hands ease back to their initial pose for repeat playback.
- `src/shoot.mjs` contains this rig's wrist, elbow and finger keys. The right collarbone follows the elbow as it moves back. The solver fits both arms at every sample and shares twist with the sleeve bones. The right wrist's `d20PosedShot` glTF extra tells the renderer to preserve the authored finger tracks in Shoot and use the close-up prop. Other clips and unmarked figures use the standard poses. The shot still starts without a separate animation for taking an arrow from the quiver.
- `src/webbing.py` replaces overlapping triangles and two loose fragments between the middle and ring fingers. The repaired skin and warmer hand colours apply throughout this variant. Only Shoot animates the three hand shapes and the elbow correction. `src/hands.py` defines the finger curves in wrist space for the closed and open poses. `src/correct.mjs` samples the final skin at 1.4 and 1.6 seconds and exports the corrections as sparse glTF morph targets.
- At the deepest bend, the right upper arm and forearm turn slightly toward each other. The solver cancels each turn on the next joint to keep the wrist and hand in place. `src/sleeve.py` fits the outer curve and inner folds of the green sleeve to that pose. The `Elbow.R` shape blends in over samples 22 to 34 and out over samples 51 to 60 at 30 fps. It stays active as the fingers open. A vertex colour correction shades the inner fold during the bend. The check measures sleeve depth and the difference in arm rotation across the joint at 1.4 seconds in each exported file.
- LOD2 is a second reduction of LOD1 with locked material boundaries and smaller texture maps. Finger normals help preserve the knuckles during reduction. Each level gets its own fitted hand and elbow shapes. The original LOD2 supplies a light contact proxy during the build.

## Review notes

The library comparison was checked at a held Idle pose using both buttons and B. The browser exercised Idle, Walk, Shoot and Swing at each level. The output has 199,984, 20,232 and 6,373 triangles. Rebuilding locally produced identical GLB hashes.

The automatic mesh, clip, weight, equipment and leg gates pass. The arm report flags the peak reach of Dodge on both sides, Fall and Combo. Those raised arms are intentional in the source motion. The gait measurements still show some slip, especially in Sneak. The largest model is about 8.15 MB compared with 4.04 MB for the previous version.

The shared arm check now applies the animated corrective shapes. The earlier bone-only check missed these Shoot warnings. Keep them visible when revisiting the mesh.

| Level | Frames to inspect in the library |
| --- | --- |
| LOD0 | Left hand stretch 2.7× at 0.87 s, right hand stretch 2.3× at 0.93 s |
| LOD1 | Right shoulder compression 3.2× at 0.50 s, right elbow section 0.38 of rest at 1.50 s |
| LOD2 | Left shoulder stretch 2.3× at 1.40 s, right elbow section 0.37 of rest at 1.13 s |

The outer sleeve still measures 44, 43 and 39 mm at 1.4 s. That local depth and the narrowest section through the entire clip measure different things. Run `pnpm assets:arms thalbern-hi3d-polish Shoot --lod=1` and `pnpm assets:review thalbern-hi3d-polish --move=Shoot@1.50` from the repo root to inspect the middle level.

## Rebuild locally

Start in this directory with the repository's pnpm dependencies installed. The three original GLBs, `character.json` and `figure.json` must be present in `../thalbern-hi3d/`. The input checksums in `art/original.sha256` guard against accidentally applying these landmarks to a different head. Use Node 24, uv, Python 3.12 and local Blender 5.3. The scripts use the repository's memory lock.

```sh
bash src/run.sh setup
bash src/run.sh build
bash src/run.sh check
# With the local web app running on port 3000, or BASE set to its URL
bash src/run.sh proof
# Optional 30 fps MP4 with the local FFmpeg executable and libx264
node ../../../scripts/heavy-lock.mjs shoot-preview -- node src/view.mjs proof shoot reel
# After fetching the old thalbern-rodin-plain trial locally
node ../../../scripts/heavy-lock.mjs thalbern-history -- node src/view.mjs history
# Optional half-speed comparison. Save the previous polished lod0.glb before rebuilding.
PREVIOUS_GLB=work/previous.glb node ../../../scripts/heavy-lock.mjs sleeve-preview -- node src/view.mjs proof shoot sleeve reel
```

The build replaces the local GLBs, figure metadata and `Thalbern-polished.blend`. Save hand edits separately. The Blender file contains LOD0, packed textures and 20 actions with Idle selected. To inspect Shoot, mute Idle, then enable Shoot in the NLA tracks for both the armature and the mesh shape keys. Blender imports the shape positions but skips animated vertex colours. Check the fold shadow in the library. The GLB export comes directly from the fitted mesh data to preserve the game's bone transforms. The scripts do not read changes back from Blender.

The local `work/` directory holds intermediate textures, mesh data and check logs. The original atlas, finish and face patch are extracted losslessly from the source GLB. The proof step captures the real library canvas, records control screenshots and makes comparison sheets in `proof/`. The sheets only crop, resize and label the originals. GLBs, Blender scenes and captures stay local following library practice.

Review `eyes.webp` at full size for the upper lid seam and pupil reflections. For Shoot, review `shoot.webp`, `hands.webp`, `shoot-lods.webp` and `sleeve-lods.webp`. Run `node ../../../scripts/heavy-lock.mjs sleeve-review -- node src/view.mjs shoot sweep` for 16 frames tracking the elbow in `work/`. For a comparison with an earlier pass, copy the following files inside `proof/` before running proof again.

| Comparison sheet | Earlier captures | Copy each file as |
| --- | --- | --- |
| `eye-revision.webp` | `after-eyes-{front,left}.webp` | `previous-eyes-{front,left}.webp` |
| `shoot-revision.webp` | `after-shot-{140,high}.webp` | `previous-shot-{140,high}.webp` |
| `arm-revision.webp` | `after-shot-{low,back,knuckles}.webp` | `earlier-{low,back,knuckles}.webp` |
| `sleeve-revision.webp` | `after-sleeve-{rear,upper,side}.webp` | `previous-sleeve-{rear,upper,side}.webp` |

## Applying the method to another figure

Start with the [shared close-up review](../../README.md#close-up-review-and-polish). The steps below describe the custom work that may follow it.

1. Start from an approved skinned asset with cleared rights. Save its hashes. Capture front, side and moving baselines in the library. Generate aligned reference plates with the same framing, landmarks and distinctive marks.
2. Reuse the extraction, surface conditioning, pose sampling, four-weight solver, texture padding and comparison harness. Set the bind transform, vertex attributes, joint names, garment regions and training poses from the new body. This implementation expects a Hi3D/Hyper3D human with the specific topology and material layout in the input hashes.
3. Fit the eye landmarks, aperture, projection, hair flow, lip and scar registration by hand. Check the extrema of a blink before simplifying. Replace the wrist landmarks and finger curves for the new hands. Fit the sleeve sections, twist angles and timing to the new costume and clip. The webbing repair targets defects in this scan and should be omitted on a different mesh. Adjust clearance and ground contact for that costume. Keep any intentional airborne phase.
4. Rebuild the distance levels with the seams locked. Run all gates and inspect pose captures at each level. Arm and leg tools print warnings even on exit code zero. Review those lines. Give the trial its own folder, an empty cast, a `body` pointing to the original and a `compareLabel`. Leave the game's figure mapping alone.

## Sources and licenses

- The project supplies the original cards, atlas and Hi3D v3.0 on fal model with Hyper3D rig. The derivative retains the source asset's terms. This pass makes no new claim to redistribution rights. The generated reference plates were made for this trial with OpenAI image generation. See [prompts](art/prompts.md).
- The original brief lists the embedded clips from [Quaternius Universal Animation Library](https://quaternius.itch.io/universal-animation-library), its [second collection](https://quaternius.itch.io/universal-animation-library-2) and [Mesh2Motion](https://github.com/Mesh2Motion/mesh2motion-app). The asset library records these animations as CC0. No external character mesh or rig was added.
- Build tools use the repository lockfile for glTF Transform and meshoptimizer (MIT), sharp and Playwright (Apache-2.0). [Python versions](src/requirements.txt) pin NumPy and SciPy (BSD) and mapbox-earcut (ISC). Blender is GPL software used locally to make the editable scene. These build tools are separate from the runtime asset.
