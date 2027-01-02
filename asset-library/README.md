# Asset library

Making a figure? Start with [the current build](#the-way-a-shipped-figure-is-made-now). For someone in a crowd who is not featured, use [extras](pipeline/extras/README.md), which costs nothing. For a returning character, [review the existing model](#close-up-review-and-polish) before buying another. Keep each candidate under a new ID.

The workspace for the game's 3D assets: every character's files, the pipeline that makes them, the clips they play and the isometric looks of the places they stand in. The page that shows it all is `/settings/<setting>/assets`, the same link in the workspace and on the site.

Written 2026-11-14, brought up to date 2026-11-15, the second time after The Midnight Summons got its looks and its two figures, and on 2026-11-16 when The Midnight Summons began to play in them. The game's own sets, stagings and paintings are untouched by anything here: a look the game plays in changes a copy of its set as it is built (Played in the game, below).

## Where things are

| What | Where | In git? |
|---|---|---|
| A character, all of it | `asset-library/characters/<id>/` | the small files |
| The pipeline | `asset-library/pipeline/` | yes |
| The clips every figure plays | `packages/stage/src/figures/clips.ts`, re-exported by `asset-library/clips.ts` | yes |
| The isometric look of a set | `asset-library/looks.ts` | yes |
| What a figure holds | `packages/stage/src/figures/props.ts`, re-exported by `asset-library/props.ts` | yes |
| A look played in the game | `asset-library/play.ts`. Who stands as which figure: `packages/stage/src/stagings/<adventure>/figures.json`. How each moves: `motion` in its `figure.json` | yes |
| Modelled trees for a look | `asset-library/trees.ts`, files in `public/stage/trees` | yes |
| Spell effects | `packages/gm-core/src/story/spell-visual.ts`, `packages/stage/src/spell-traces.ts`, `public/effects/`. [Review and capture instructions](scorecards/spell-effects.md) | yes |
| Scorecards | `asset-library/scorecards/` | yes |
| The page | `asset-library/ui/library.tsx`, shown at `/settings/<setting>/assets` | yes |
| What the page lists | `asset-library/library.ts` | yes |
| A live scene: the cut-away, figures in a stage | `asset-library/scene.ts`, `iso.ts`, `figures.ts` | yes |
| The stage lab, for captures and spikes | `lab/stage-art/` (`viewer.tsx`, `lab.ts`, `capture.ts`) | yes |
| Sets and stagings | `packages/stage/src/sets`, `stagings` | yes |
| The Sounds tab: every cue under `public/stage/sounds`, its takes, its use and its credit from `SOURCES.md` | `asset-library/sounds.ts` | yes |

Models, sheets and check pictures are too heavy for git and are left out by `asset-library/.gitignore`. A character's brief, joints, reports and thumbnail are kept.

## Body language

Open [Thalbern in the Asset Library](/settings/realm-of-myr/assets?id=thalbern&lod=1&clip=Idle&posture=kneel&gesture=examine&at=0.6). Under Clip, choose a Posture and a Gesture. The figure holds the posture as the gesture loops. Pause or step through it with the arrow keys. Copy the address to share that frame. Select a clip to clear both choices.

Open [The Shipment](/dev/stage?staging=covert-cargo/the-shipment&look=play). In Body language, choose a figure, posture and gesture, then Play pose. Try Thalbern with kneel and examine. A gesture plays once. Reset pose releases the stance.

An authored action or line can include either cue or both, as in `{actor: thalbern, posture: kneel, gesture: examine}` or `{speaker: Reinhard, to: 1749159962941, gesture: nod}`. Use the names in `packages/gm-core/src/story/beats.ts`. The GM uses the same fields. Cues last at most through the paragraph. They never move a character on the map or apply a condition.

The renderer uses a figure’s Talk, Greet or Pray clip when it can replace standing idle. Otherwise `packages/stage/src/figures/body-language.ts` moves the head, torso and arms on the existing rig. Attacks, falls and hand props take priority. Cards and beasts skip these cues.

## Weapons

Open [Weapons](/settings/realm-of-myr/assets?tab=weapons) to switch stock heroes and weapons in the gameplay renderer. Choose Ready, Attack, Throw or Stow. Drag to orbit and scroll to zoom. Freeze impact stops a strike at contact. Freeze release stops just before the weapon or ammunition leaves the hand. The URL keeps the hero, weapon, shield and action. In combat opens the selected attack in a staged encounter with the scene’s own cast.

The sheet IDs in `packages/stage/src/figures/armory.ts` select the model and move. Rigid weapons use the shared Blender builder in `props/weapon_kit.py`. Each profile in `parts.json` lists height, two radii, optional lateral offset in centimetres and optional tilt in degrees. A part may take `turn`, degrees about the grip, and `phase`, which turns its cross-section. The flail’s chain, the whip’s lash and a crossbow’s string and bolt move by themselves (`packages/stage/src/figures/weapon-parts.ts`). A figure plays its own clip for a move if it has one. Otherwise `weapon-poses.ts` beside it poses the arms. The list holds every SRD weapon but the firearms, which the game leaves out. Run `pnpm assets:playback --weapons` to check all stock heroes, including grip alignment on two-handed strikes, release timing, recovery and stow.

### What each figure is armed with

`packages/stage/src/figures/kits.ts` says what a figure wears and fights with when its model or its stat block says otherwise: a mace for Varchk, whose model has a sword. It changes looks only, never the attack, its roll or its damage. A hero’s sheet wins over it.

- `weapons` is what it is seen fighting with. `own` names a piece it was modelled with, to draw it, sheathe it or leave it out. `hung` hangs another at the belt. `holds` is a staff. `as` tells apart several people who share a figure, by cast id.
- Find a place on the belt with `pipeline/hang.ts`. `worn.ts` builds the sheath or the loop.
- The Asset Library shows the figure as it was made. See a kit on the stage.
- A weapon leaves the belt as it is drawn. An extra’s is a piece of its own (`gear-<name>`). A Hi3D figure is one skin, so its weapon is cut free first: say where it lies in `characters/<id>/gear.json` and run `pipeline/part-gear.ts <id>`. It costs nothing and keeps the picture. `pilot.ts` cuts it again after a rebuild. The models as they were lie in `uncut/` beside it. To change a cut, copy them back first.

## Equipment

Open [Equipment](/settings/realm-of-myr/assets?tab=equipment). Choose a hero and fit armor, a shield, a weapon, a pack or quiver, a cloak and an amulet. Back view turns the figure around. Reset view returns to the front. Walk, Attack and Fall show the same outfit in motion. Choose a hand item, then Hold or Use. A named enchanted weapon selects its matching base. Clear gear removes the added layers. Copy the URL to share the setup.

Try [Lyra reading a spellbook](/settings/realm-of-myr/assets?tab=equipment&hero=lyra-scholar&gear=none&armor=&back=&guard=&pose=use&tool=book) or [Branka with the Holy Avenger](/settings/realm-of-myr/assets?tab=equipment&hero=branka-hi3d&gear=longsword&armor=breastplate&guard=heater&magic=holy-avenger&cloak=cloak-of-protection&pose=attack).

Armor, packs, quivers, cloaks and amulets are experimental previews only. Choose them explicitly in Equipment. They fit over the original clothing and may obscure details or double up on belts and armor. In play, heroes keep their original outfits. The desktop reads weapons, shields and their active magic from the sheet and uses the same item poses as the preview. A story action with `object.use` plays the item's motion, independent of the rule that spends a charge or consumes a potion. Showing and handing over objects still use the hand-off poses.

Run `pnpm assets:playback --equipment --weapons` to sample the stock cast through equipment changes, walking, attacks, falls, tool grips and cleanup. Inspect close fits from the side and back in the library. The checks do not measure every possible cloth intersection.

## Combat preview

Choose **Combat preview** under **Effects**, or **Combat** on a spell card. Choose the Old Standing Stones, the riverboat cabin or the Valkarr Forest Trail. **Swap** reverses the roles. **Cast** or the space bar repeats the action. The arrows step through filtered spells.

- Try **Shield** on the caster. **Dismiss** clears a lasting effect. In play the spell ends when the game says it does.
- Pick **Fireball** and tap the ground to aim. Drag to orbit. **Reset view** restores the camera and the default aim.
- Choose **Magic Missile** and **Split darts** to hit Reinhard and Silas in the cabin. The preview brings Silas in from the doorway so all three people fit.
- Select **Weapons** to try the attacks. The figures close the distance for melee. In combat each figure uses its available moves and equipment.
- For attacks, compare **Hit**, **Miss**, **Critical**, **Block**, **Shield spell** and **Fall**. **Block** throws sparks from a physical shield. **Shield spell** sends two ripples around the defender. **Cinematic** follows shots and adjusts the lens for blasts and critical hits. Turn it off for a fixed comparison. Reduced motion starts with a fixed camera and waits for a manual cast.

Copy the address to share the setup, including aim and camera mode. The preview uses the game's animations and effects without rolling dice or changing a saved game.

### A staff that glows on entrance

Give the caster's entrance a `staffGlow` element in the staging, as in [Wollandora's rescue](../packages/stage/src/stagings/the-midnight-summons/timely-rescue.json). The [intro](../content/settings/realm-of-myr/adventures/the-midnight-summons/encounters/timely-rescue.md) brings her on from the tree line. The light follows the staff through her line. Her first nature effect releases it. Skipping past the cast clears the light, and rewinding restores it.

Use the same element on the entrance and the effect. For an outward wave, leave the target empty. The staff is the origin and the caster takes no hit. The glow adds no rules effect.

## Sharing it

Anyone with the link can open the library: `https://d20adventures.com/settings/realm-of-myr/assets`. It is left out of search.

```sh
pnpm assets:sync                  # publish: upload what changed, then the index
pnpm assets:sync --dry            # list what would upload
pnpm assets:sync thalbern-rodin   # one character's files, then the index
```

```sh
pnpm assets:archive               # every file of every character, trials too, to the private bucket
pnpm assets:archive --prune       # then delete the heavy local files
pnpm assets:fetch thalbern-rodin  # bring a pruned character back
```

- The workspace holds no models, so it stays small however many characters there are (the owner, 2026-11-22: "keeping shipped figures does not scale"). They live in the buckets (`pipeline/archive.ts`).
- `assets:sync` archives what it published, then prunes figures untouched for a week (`--prune --idle=7`), so this needs no step of its own.
- Prune deletes only files git ignores, each only once the private bucket holds it byte for byte. A file the page shows is kept until the public bucket holds it too: sync, then prune.
- The site's dev server and the desktop build take a pruned figure's published copy from the site. A trial is not published: fetch it before working on it.
- Fetch a figure before rebuilding it: the pipeline reads its source files from disk.
- Fetch brings back only missing files. A file on disk that differs from the bucket's is kept and named, since the bucket is only as new as the last archive: a fetch once wrote an old `figure.json` over the one in git. Archive after a rebuild so the bucket keeps up.

- Set `body` for a trial on an existing model or `trialOf` for an independent study of the same character. Both name a parent figure. The library shows them under Local trials and omits them from public sync.

### One card a character

The owner, 2026-11-20: "i'm not sure which is the live one when there are multiple, and the labels aren't clear as to how and when they were generated. i would expect that each character would have one library listing". Until then every figure had a card of its own, eight of them Thalbern.

- **Play line** plays the same line in each character's game voice. The library reads the character sheet and uses the game's `assignCastVoices` with the selected narrator, defaulting to Emma. Set `voice` on the character sheet to pin a choice across adventures. The `mx_` voices are mixed from Kokoro's own (`MIXED_VOICES` in `packages/ui/src/sound/voices.ts`), and `fx_masked` and `fx_whisper` are altered after they speak (`packages/ui/src/sound/altered.ts`). Both are given only by naming them there, though a player may choose an `mx_` voice for a hero. Figures and local trials share it. Cards can play the same recording. Extras without a character sheet have no assigned voice.
- **Pause**, **K** or **Space** holds the recording, face and body. **B** keeps the same syllable across versions. To refresh the recordings and mouth tracks, run `pnpm exec tsx asset-library/pipeline/voice-previews.ts` (name voices to do only those) with the desktop narrator built, its model cached and ffmpeg installed. Only the chosen recording loads on play.
- A character has one card, whatever number of figures were made of them (`library.ts`, `versions`). Figures that share a cast id are one character's, and a local trial joins its parent’s card.
- The card shows the current version: the one an adventure's `figures.json` names, or else the newest that is no trial. It says who made the model, the day, and how many versions there are. In the Game marks a figure a played look stands (`plays`).
- Open **Controls** for version history. Select any earlier release or local trial, then press **B** to switch between it and the current version. The camera and paused time stay put. If the selected version lacks the requested detail or clip, the viewer uses an available one and restores the selection on return. Previewing never reassigns a role.
- Give each release a new folder and figure ID. Keep the old files and include the same cast IDs in both figures. Set `previous` in the new `figure.json` to the ID it replaces for the default B comparison. `compareLabel` is its short button label. Rebuilding under an existing ID replaces that build and creates no history entry.
- To assign the new model, update the adventures’ `figures.json`, any matching overrides in `looks.ts` and the stock catalogue and retired IDs in `packages/gm-core/src/host/figures.ts` if applicable. A published variant can reuse a base with `variantOf`. Keep `body` and `trialOf` off a release brief.
- `figure.json` keeps `source.made`, the day the model was generated, through every rebuild, and `source.built`, the day of the last one. `pilot.ts` used to write today as `made` each time, so every rebuilt figure said the day it was last touched. The eleven wrong ones were put right from git, by the day each model's answer was first committed.
- A rebuild keeps `thumb` when the model is the same: `pilot.ts` used to drop it, and a rebuilt figure's card went back to the grey pose sheet.
- Addresses (`address.ts`): the path names what is open, and the query holds only what is not at its default. `/characters/<character>` opens the current version and `?v=<figure id>` another. Places, props and effects work the same way, such as `/places/dragonbone-inn?view=stage`. A character whose id is an old number goes by name. The first links (`?id=`, `?env=`, `?tab=`) are redirected. `views.ts` and `thumbs.ts` still send `?id=` with `v`, since they know a figure and not its character.
- Pose Tuner. Open `/characters/thalbern?v=thalbern-hi3d&clip=Shoot&at=1.27` and choose Controls, then Pose. Scrub first. Drag a dot to move, Shift-drag to twist, or use the arrow keys to nudge. Undo with Cmd/Ctrl Z and redo with Shift added. Copy Pose JSON before changing frames or closing Pose. Edits stay in the viewer.
- A copied `ClipPose` identifies the figure, clip and time in seconds. Pass it as the fourth argument to `armed.after(clip, time, weight, patch)` on that frame. Call `armed.before()` before sampling the mixer. Each quaternion post-multiplies that bone’s local rotation after IK. The hip offset is in its parent’s coordinates. For a whole shot, adjust `FigureSpec.shot` against `SHOT` in `packages/stage/src/figures/shot.ts`.
- `pnpm assets:arms thalbern-hi3d Shoot` measures the baked clip. Add `--played` to measure joint angles, skin stretch and pinching with the runtime grip and IK on a fingered rig.
- The public page reads the published index: it shows one card a character after the next `pnpm assets:sync`. An index from before has no `versions`, and the page then shows each character's one figure.

- The public bucket gets what the page shows, under `asset-library/characters/<id>/`: the rigged copies, the thumbnail and `figure.json`. The site serves them at `/asset-library/...`.
- The private bucket gets what a character was made from, under the same path: the brief, the sheets, the joints, the generator's answer, the source model and the rig's report. That is the backup.
- `library.json` is the page's index, every character and place gathered from the repo. It is uploaded last and read from the bucket, so a sync shows on the site within a minute, with no deploy.
- Anything the page can load, a visitor can download. The rigged models are public files.

### What the generators allow

Read 2026-11-22, since every shipped figure is a public file. Not legal advice: read again before a launch.

- fal marks Hi3D v3.0, Hyper3D Rigging, Rodin v2.5 and Tripo H3.1 "Commercial use". Its own terms (`fal.ai/terms`, 2026-09-08) give no ownership of what a model makes, promise nothing about infringement, and say a partner's own terms may apply.
- Hi3D (`hi3d.ai/legal/terms-of-use.html`, 4.3): we own what we make, subject to the plan. Anything shared in public or used commercially must be credited "Created with Hi3D" or "Generated by Hi3D", or the license can be revoked. The library says "Generated by Hi3D" on each card and version (`credit` in `ui/library.tsx`), and so do `/licenses` and the desktop app's Licenses section.
- Hyper3D (`hyper3d.ai/legal/terms`, 5(b)): Rodin's output is not limited, subject to third-party terms. Its rigging and stock clips are not named there.
- Tripo: its terms refuse a script (403). Not read. Branka, Garlan, Lyra, Milos and Poppen are still Tripo's.
- A place is assembled live in the visitor's browser, on the public page as in the workspace (`scene.ts`): pick a variant, an encounter or the empty set, and Stage or Isometric. The camera is the visitor's and goes anywhere: drag to turn, scroll to move toward the pointer, right-drag to slide, W A S D or arrows to fly, Q and E for down and up, Z and C to orbit, `[` `]` or `-` `=` to zoom/dolly, and Shift for speed (shared across every 3D view via `@d20/stage/kit/camera-keys`). The card at the top right holds every jump: Camera (the game's own framings in Stage, and Wide, Overhead, Everyone and the encounter's groups in Isometric), then Cast, which stands the camera in front of that person, as a click on them does. Out of doors a look can ask for the whole set under its sky (`isowhole`), and not a model on a board. A look can also `join` other sets that stand in the same world, each at its place in this one: the Gates join the festival square, 112 metres up the street. The game's own sets are untouched by it. Between the two the portcullis is let most of the way down (`portcullisGap` on the gatehouse): an iron grille across the arch, with room to walk under. A scene with a cast opens close on them. In a whole place the views on people (Everyone and the encounter's groups) stand near eye level on the side their faces are, wherever about there nothing built and the fewest others are in the way. In a cut-away room they look down from where the room is seen.
  - Stage is the set as built, with the cast where the encounter opens. A painted set's paintings are left out, since they hold the camera to fixed points.
  - Isometric is the set's look (`looks.ts`), or its room cut open. Cast members with a figure in the library stand as figures: at full detail when three or fewer stand in the scene, at the middle level when more do.
  - The sets and stagings come with the deploy, so a new set shows after a push, not after a sync.
  - Painted, for a set with paintings, is the set as the game plays it: the camera stands on its painted points and turns and zooms there, the jumps are the points and then the cast. A set whose paintings have been replaced also shows Paint: Current, or a day, to see the paintings as they stood then (`&view=painted&paint=2026-11-11`).

### Painting versions

The owner, 2026-11-23: "it would be nice to be able to have the old and new version available to navigate into in the asset library".

- `paintings.json` lists each replaced painting: when the current one was made, what changed, and the earlier ones, newest first. `paintings.ts` reads it.
- An earlier file sits beside its painting in `public/stage/paintings/<set>/earlier/<name>-<day>.webp`, out of git, and `pnpm stage:sync public/stage/paintings` puts it in the public bucket. No dots inside the name: the set's schema refuses them.
- Images lists the current painting only, with how many versions it has. Opened, it lists them, and `&v=<day>` opens an earlier one.
- The Images tab on the site shows versions after the next `pnpm assets:sync`. The Painted view comes with the deploy.

### Building the next environment

Run `pnpm stage:brief "Old Standing Stones"` with the place name or full set id. It finds the story files, cast and authored cameras without showing the competing art. Follow the [stage dream loop](../.agents/skills/stage-dream-loop/SKILL.md) for the brief, rounds, blind reviews and stopping rule. Save the opening, a reverse angle and the closest story detail. For each, write what the player should notice first and what must stay hidden. Track the weakest view with the best one.

- **Start from the playable space.** Save the original marks, cover, routes, cast, camera paths and the generated floor plan. A fresh build can replace every visible surface. Use the same anchors for the new forms and for collision. Compare the regenerated plan with the original layout. Look for a camera clearance edit that silently removed a solid. Check every encounter sharing the set, including package-only scenes in the adventure’s `stage/scenes.json`.
- **Give each view a reason to look closer.** At Dragonbone Inn, blue light through the narrow windows separates the hearth from the back of the room. Four full tankards mark the party's table. Coins mark the watchers' quieter one. A tray that improved one shot blocked another. Check the table from both seats. Read the skull's jaw in silhouette, then the fire and carvings at conversation distance. Reduce detail on small fittings before sacrificing that silhouette. Light the watchers enough to read their faces.
- **Build depth in layers.** At Valkarr, heavy branches frame a path through a dark foreground, pale mist catches between the trunks and the far trees overlap beyond it. Keep wet reflections local to canopy gaps. Use the Stage's `mist` banks for movement and lens focus for distance blur. Test each separately. If a bank crosses the cast or a straight edge appears against the floor, move it behind the action and check the full orbit. Preserve the dark horizon. Tune the figure's fill and rim light before raising exposure across the forest.
- **Judge in motion.** Walk the approach and play the reveal with the cast present. Check the near and far ends of the move, the midpoint and the instant a subject comes out of cover. Look for fog edges, duplicate shadows, foliage clipping, focus jumps and early reveals. Check the cuts in story order. A better still can make a worse scene.

### Lighting an interior

Start new live rooms with one to three visible sources. Aim a low fire across stone, an overhead fixture down onto the action, or a wall lamp back at the plaster. Pick only the ones the place has. Use the [Dragonbone Inn](scorecards/dragonbone-inn-look.md#firelight-2026-12-13) as a technical example. Its JSON has hand edits. Do not regenerate it from the old script.

Use `interiorLighting` from `@d20/stage/interior-lighting` in a set script or a preview look. It returns ordinary JSON data. The fixture presets supply soft falloff, cached shadows, a soft fire pattern and a 512 or 1024 px map. Place the source just clear of its casing. Set the aim, reach and color for this room in world coordinates, in metres with Y up. An optional `angle` is the half angle in degrees.

```ts
import { interiorLighting } from "@d20/stage/interior-lighting"

const light = interiorLighting({
  fixtures: [
    { kind: "hearth", at: [-3.1, 0.4, 0], target: [-3.9, 0.9, 0.5], color: "#ffb870", intensity: 18, distance: 4 },
    { kind: "overhead", at: [0, 2.6, 0], target: [0, 0.8, 0.3], color: "#ffd09a", intensity: 15, distance: 5 },
    { kind: "wall", at: [3.5, 1.8, 2], target: [4, 1.5, 2.3], color: "#ffad54", intensity: 7, distance: 2 },
  ],
  lights: [{ at: [0, 1.6, -2.7], color: "#839fd8", intensity: 3, distance: 3 }],
  bounce: 0.5,
})
```

- **New set.** Spread `...light` into the room alongside its `box`. The cellar and tunnel kits take `rooms` too. The box must contain the camera and its center must be clear for the six room views. Keep the outdoor lights in `atmosphere`. For hand-authored JSON the equivalent fields are `spots`, `lights` and `probe: { intensity: 0.5, reflections: true }`. The probe captures once after dressing. Stage handles reflections and protects bright pixels from ambient occlusion.
- **New look on an existing set.** Give the preview `roomLights: [light]` for the first room, or `[null, light]` for the second. A plain point array still restores a dated rig. Keep the previous look and game default intact. Avoid stacking `isolamps` on a room. Start sealed interiors with `isofill: "0"` and no sun or hemisphere wash. Add only enough local fill for faces. Count all active sources, including the probe, toward ten. Tune `figenv` under the actual room reflections.
- **Warm against cool.** When a room reads as one brown, give the look `atmosphere: { contrast: { cool, warm, flicker } }`, each 0 to 1, before adding lamps. It grows the keyed flames, sinks the lamps that only fill, and puts the hemisphere's colours in the shade, so set a blue `hemisphere.sky` with it. The Dragonbone Inn uses 0.6 of each.
- **Figures and props.** Keep room shadows and reflected glare out of the base color. Check a face, dark cloth, worn metal and the nearest prop in the intended room. Look for detached feet, duplicate shadows, blown lamp glass, hard circles and fake shafts. Check that practical lights visibly reach the intended surfaces.
- **Proof.** Add `--interior` to the [comparison checks](#building-a-live-comparison) for stagings that visit the lit rooms. Include a camera in each one. The check skips plain rooms and fails if no lit room was exercised. Verify every other staging normally. Compare matched empty and populated shots with the previous build at the same tier and lens. Keep the faster or equally fast result that wins blind and preserves the cast. Check the opening load, room transitions, cast light, calls, triangles and FPS in the scorecard.

```sh
pnpm stage:verify --look=play --interior --set=realm-of-myr/dragonbone-inn --tiers=balanced,high --min-fps=12
```

### Building a live comparison

Start here when rebuilding a place. Keep the existing game default and dated views intact during comparison. Follow the [dream loop's verification steps](../.agents/skills/stage-dream-loop/SKILL.md#verify-the-build) when the build is ready.

For a first 3D look, give its entry in `looks.ts` a `buildId` and set `play: false`. Use that id as `&alternative=<build-id>` on the dev stage and `--alternative=<build-id>` with `stage:verify --look=play` to check the preview and cast light without switching the game. The Asset Library shows the preview directly. Painted is available only on sets with painted camera points.

1. In `alternatives.ts`, register a lazy import from `alternatives/` for the exact set. Label both sides by model and version. Use a stable id matching the alternative's `Look.buildId`. Keep nicknames out of labels and new URLs. Two previews can share a set before either enters play. Give each a distinct build id and `play: false`. Pass either id to the dev stage and verifier. In the library, `look=current` selects the first preview.
2. Route layout through `playedSet` and rendering through `builtPlay` in `play.ts`. The library's `scene.ts` merges an optional `dressing`, but the dev stage takes only the alternative's look. Put geometry needed by both in their shared build path. Scope it to the selected look and dispose it on switches. Keep asset paths serializable and test them as described below before promotion.
3. Use `/settings/<setting>/assets/places/<set>?scene=<adventure>/<staging>&look=<build-id>` in the library. In the game renderer use `/dev/stage?staging=<adventure>/<staging>&look=play&alternative=<build-id>`. Without that last parameter the game renderer opens the played look. The library opens the newest build: set `latest` on the alternative when it is that, and `&look=current` opens the played one. Use the dream loop's `--expect-build` when capturing. Reject screenshots from the wrong build.
4. Benchmark every registered staging with a fresh output folder. Use the set and build ids from the dream loop setup. Repeat with `--motion` and a different folder, then watch actual director takes and transitions. The verifier jumps to each shot.

```sh
STAGE_OUT="test-results/${SET##*/}-$BUILD-r0" pnpm stage:verify \
  --set="$SET" --look=play --alternative="$BUILD" --tiers=balanced,high --min-fps=12
```

5. Confirm the rendered id, expected cast and figure count. Check card fallbacks, shader errors, calls, triangles, cast light and slowest FPS on each tier. Inspect hidden or skipped cast and native crops. Check package-only scenes through the desktop loader with the candidate look supplied locally. The verifier covers registered stagings only.
6. Once the independent design is ready, open both links in a browser. When the room changes size, test each opening shot and a shared position. B uses each room’s opening shot if the previous camera was at the opening or falls outside the new rooms. Use the existing controls in `ui/library.tsx` and camera handling in `ui/scene.tsx`. In Stage and Isometric, select encounters, cast and camera presets. Move freely, then press B twice with controls hidden. Compare position, target and field of view before and after each switch. Check the Look control, reloading each link, dated views and sibling sets. Verify both builds remain fully interactive.
7. Extend `asset-library/environments.test.ts` for layout, build selection and isolation. Run `pnpm exec tsx --test asset-library/*.test.ts`, `pnpm --filter @d20/stage test`, `pnpm --filter @d20/stage check`, `pnpm typecheck`, the dream loop's plan, sight and director checks, and `pnpm packages:check`. Verify candidate map paths on disk separately. Package checks follow the played look.

### Comparing renderer changes

In a 3D place, press R or choose Renderer in Controls. The URL keeps `opt=before` alongside any look, view, tier and shot that is not the default. A switch rebuilds the scene and restores the free camera. H hides the counters for captures. The local [rendering comparison](/settings/realm-of-myr/assets?compare=rendering) has pairs and the [scorecard](scorecards/geometry-detail-optimization.md) has individual shots.

### Taking a comparison into play

1. Preserve the previous look in `looks-earlier.ts`. Keep its original dressing and any dated views that inherited from it. Use the model names in `alternatives.ts`. Check the library's B switch with a moved camera, the cast and a second encounter. Keep a sibling variant such as Dragonbone morning on its own look.
2. Make the finished look the default in `looks.ts` with `play: true`. Give each live 3D build a stable `buildId`. The game, library and dev stage use `builtPlay` in `play.ts`. The plans use the same `playedSet`. Load custom geometry only for the look that needs it. Dispose its meshes, materials and textures on a switch.
3. Put the exact `/stage/…` paths for a custom look's maps in the serializable look. Load those paths with `served()`. The packager reads the look, not shader code. Run `pnpm packages:check` and inspect the built adventure's `stage/looks.json` and `package.json` under `needs`. Check the opening with the desktop package and its Balanced figures before any background download could finish.
4. Verify the ordinary `/dev/stage?staging=<adventure>/<encounter>&look=play` route without a comparison override. With the dev server running, run the following for the set. The verifier prints the live build id, elapsed-time FPS, draw calls, triangles and cast light. Check the slowest shot. Record any skipped cast members and inspect them visually.

```sh
STAGE_OUT=test-results/valkarr-current one-chrome run --cdp -- pnpm exec tsx scripts/stage-verify.ts \
  --set=realm-of-myr/valkarr-forest-trail --look=play --tiers=balanced,high --min-fps=12
```

For a live comparison, repeat with `--alternative=fable` and a different `STAGE_OUT` so the second capture keeps the first intact. Use the same tier, frame size and shot for both. The verifier covers registered stagings. Test any additional package scenes through the desktop loader.

### Before and after of a played look

The owner, 2026-11-23: "i wanted to see the iso view of the before and after".

- A played look that has been worked on keeps its earlier self in `looks-earlier.ts`, under the last day it was played. The place's panel then has a Look row: Before, with the day, and After. Either builds the place live, in Isometric or Stage, and the camera stays where it was across the switch, so the two are compared at one view. `&look=<day>` opens the earlier one.
- The Dragonbone Inn also offers a separate 3D build. Open [the comparison](/settings/realm-of-myr/assets?env=dragonbone-inn&view=iso&scene=welcome-to-kordavos/the-dragonbone-inn&look=astra) or use Controls → Look. Press B for Fable 5.2 (current) or Astra 6.3 (dusk), even with the controls hidden. Morning keeps its own encounter and cameras. The alternate room loads only in the library.
- [Valkarr Forest Trail, Astra 6.3](/settings/realm-of-myr/assets?env=valkarr-forest-trail&view=iso&scene=the-midnight-summons/broken-silence) opens on the game's walking shot. [Fable 5.2](/settings/realm-of-myr/assets?env=valkarr-forest-trail&view=iso&scene=the-midnight-summons/broken-silence&look=fable) keeps the former wood. B changes the build at the same camera position. Both use the encounter's animated cast and shots.
- Press M or choose Materials Before or After to switch surfaces without rebuilding the scene. Use `&materials=before` on the current look in the library or in `/dev/stage-lab?staging=<adventure>/<encounter>&look=play`. After fades fine grit and cobbles at grazing angles and adds warm bounce from stationary fires. A dated look automatically uses the earlier materials. Keep switchable overrides in `surfaces` and flat floor or wall stains in `decals`. Both apply in Stage and Isometric.
- Press X or choose AA Before or After at the same camera. `&aa=before` opens with static resolution, post-paint FXAA on Balanced and High, and 2× MSAA on Ultra. After puts FXAA on Balanced and SMAA on High ahead of the brush. Ultra uses 4× MSAA with alpha-to-coverage on cutouts. The Tier row writes `&tier=balanced`, `high`, `ultra` or `mobile`. Tier changes reload the matching level of detail and restore the camera.
- Watch FPS, DPR and resolution scale in the lower left. Fixed DPR (`&drs=off`) holds both sides at the tier cap or device DPR, whichever is lower. Use `&brush=1` to see the canvas weave on a look that disables the paint filter, such as [the Inn party](/settings/realm-of-myr/assets?env=dragonbone-inn&view=stage&scene=welcome-to-kordavos/the-dragonbone-inn&look=current&shot=party&tier=high&brush=1&drs=off).
- Press P or choose Post Before or After on a live scene. `&post=before` opens the old grade, vignette, grain, bloom and shake. After sharpens live 3D on FXAA tiers and adds depth-masked shafts when the sun is in view. Press Shake in each mode or call `window.__place.shake(0.85, 0.35)` for shake and lens punch. Reduced motion disables both.
- Press F or choose VFX to compare round embers with velocity-stretched sparks at the same camera. Use `&vfx=before` on sets and in the Effects Room.
- Sets and looks can supply `atmosphere.post`. For example, `{ temperature: 0.1, tint: -0.03, contrast: 0.35, saturation: 1.12, gradeStrength: 1, vignette: 0.25, hud: 0.36, bloomThreshold: 1.1, bloomStrength: 0.18 }`. All fields are optional. Positive temperature warms the image and positive tint adds magenta. Vignette darkens the corners, HUD darkens the bottom. High and Ultra use bloom by default. A look can opt Balanced in with `params.bloom: "on"`.
- In a character or prop viewer, use Tone to compare ACES (`&tone=aces`) and AgX. Pause a clip with `&at=0` to hold the pose. Figures with baked hair flow attributes also show a Hair row (`Before` / `After`, `&hair=before`) to compare plain PBR against flow-aligned Kajiya-Kay shading at the same camera and pose.
- A dated look with `plainFigures` leaves the figures' finish off too, as those of the Gates, the river pier and the Valkarr woods do for December 27. B returns to the last dated look opened. Dated entries switch the look and its materials. Changes to the set, staging or engine show on both sides unless you switch them separately.
- Before changing a played look in place, copy its entry in `looks.ts` into `looks-earlier.ts`. A separate alternative leaves that entry alone.

## One command

```sh
pnpm assets list                  # every character, and how far along it is
pnpm assets thalbern              # the free steps: pose sheet, joints, check picture
pnpm assets thalbern --pay        # and the model, then the rig and the shelf
pnpm assets thalbern --redo=rig   # a step again: sheet, joints, model, rig
```

- By default the card, sheet and face are painted with Nano Banana 3 (`gemini-nano-banana-3`) through the `gemini-api` CLI on `GEMINI_IMAGE_API_KEY` (covered by Google AI Pro/Ultra monthly API credits, or billed per image). `--painter=codex` (or `ASSET_PAINTER=codex`) switches back to Codex's image tool on a ChatGPT subscription. `--painter=grok` uses Grok's image tool, which takes no pictures in, so it paints only a card (`paintImage` in `lab/stage-art/gen.ts`).
- A brief whose card is not on disk has one painted from its `who`, front and back, as a hero's standee is, and kept where `card` says. `--redo=card` paints it again.
- Close faces use Google's Apache-2.0 GNM GLR `edge_xxs` TFLite model (`google/glr-v4`, ~33 MB, downloaded on first run into `~/.cache/gnm/prediction/`) via `ai-edge-litert` and `opencv-python-headless`. Full-body joints (`joints.py`) still use MediaPipe 0.10.14, which is gone from PyPI; its wheel, repacked from uv's cache, sits in `~/.cache/d20-wheels` on this Mac, and `build.ts` points uv at it.

A step whose file is already there is left alone. The model is the one step that costs money ($0.60), and it never runs without `--pay`. Do not run it for a batch of characters without the owner's say.

## At a glance

This is the first route, Tripo's, and what `pnpm assets <id> --pay` still runs. A figure made today follows the next section instead: Hi3D and Hyper3D through `pnpm assets:pilot`, $2.30. `/assets` on the site tells the public the same under Version 1. Most people now cost nothing, by [the guide for extras](pipeline/extras/README.md), which is Version 2 there.

| Step | Tool | Time | Cost | Makes |
|---|---|---|---|---|
| 0. Brief | by hand | 2 min | free | `character.json` |
| 1. Pose sheet | `gemini-api` (Nano Banana 3) or Codex CLI | 1 min | API credits / free | `sheet.png`, `apose-front.png`, `apose-back.png` |
| 2. Joints | a pose model | 10 sec | free | `joints.json`, `joints.jpg` |
| 3. Model | Tripo H3.1 on fal | 3 min | $0.60 | `tripo.json`, `source.glb` |
| 4. Rig and detail levels | headless Blender | 8 sec | free | `rig.json`, `lod0.glb`, `lod1.glb`, `lod2.glb` |
| 5. Shelf | `build.ts` | 1 sec | free | `figure.json`, `front.webp` |
| 6. Review | `/settings/realm-of-myr/assets`, frame strips | 5 min | free | |

## The way a shipped figure is made now

Thalbern's was the first, 2026-11-19, and the rest are made the same way. The steps above and below are still how each tool works: this is the order they are used in, and what is looked at between them. It costs $2.30 a figure and about fifteen minutes, most of it waiting.

| Step | Command | Cost | Look at |
|---|---|---|---|
| 1. Brief | `characters/<id>/character.json`, by hand, with `"maker": "hi3d"`, `"face": "close"`, `"gloss": 0.5` and its `borrowed` clips | free | the card: what the hands hold goes in `stow` |
| 2. Sheet, joints, close face | `pnpm assets <id>` | free | `sheet.png` and `joints.jpg` |
| 3. Model and rig | `pnpm assets:pilot <id>`, then `--pay` | $2.10 and $0.20 | what it says: which way the model faces, how far an elbow went |
| 4. Tune | edit the brief, `pnpm assets:pilot <id>` or `--redo=face` | free | the page, `/settings/realm-of-myr/assets?id=<id>` |
| 4a. Human hands | [Fit and check both hands](pipeline/hero-hands.md) with the Thalbern process | free | finger widths, single nails, palm, cuff and contact in motion |
| 4b. Weapons at the belt | `gear.json`, then [`pipeline/part-gear.ts <id>`](#what-each-figure-is-armed-with) | free | the belt with the weapon in and out |
| 5. Pictures | `pnpm assets:review <id>` for a human rig, `pnpm assets:views` for custom framing | free | the [close-up review](#close-up-review-and-polish), each level beside the others |
| 6. Judge | a fresh agent, shown the target and one set of pictures | free | `scorecards/` |
| 7. Ship | the cast id in the adventure's `figures.json`, `motion` in the figure's `figure.json`, then `pnpm assets:sync <id>` | free | the scene, `/dev/stage?staging=<adventure>/<encounter>&look=play` |

- The brief. Copy one that plays the same part: `thalbern-hi3d` for someone who fights with a sword or a bow, `wollandora-hi3d` for someone who casts and carries a staff, `owlbear-hi3d` for a beast. `cast` is the id the stagings know them by, an NPC's `npcs-<number>`. Nothing is held on the sheet: a sword and a bow are put in the hands by the game for the clips named Swing and Shoot (`hold.ts`), and a staff by `holds`. The same goes for anything a clip would take up: a fighter with Swing or Block leaves the shield and the drawn blade off the sheet, scabbard empty, since a part fused to the body can never come off it. A cloak or a coat is said to hang clear of the arms, or the model joins sleeve to side.
- The sheet. The picture decides the model. Look for: arms away from the body, both hands empty and open, the face lit and seen, the back view the same person in the same clothes. A sheet that fails is painted again for nothing: `pnpm assets <id> --redo=sheet,joints,face`. A model made from it is not.
  - Set the expression and eyelid shape on the sheet. A neutral pose made Poppen sleepy, so `poppen-hi3d-bright` asks for round eyes and a closed smile. Use the character's proportions. Enlarging every eye can leave too much white or a bulging profile. A texture can sharpen a pupil, but changing the silhouette needs a new sheet or a local sculpt.
- The model. Hi3D v3.0 on fal from the front and the back, 200,000 triangles. It is rigged by Hyper3D to a human skeleton with fingers, and the clips are copied onto it from the free libraries. Every answer is kept in the folder, so nothing is paid for twice: a build after the first is free and takes half a minute.
- An extra or a crowd figure, someone never seen close: add `"low": { "faces": 10000 }` to its brief, and Hyper3D Low Poly lays the model again at 10,000 triangles before the rig, for $0.20 more (`thalbern-hi3d-low`). Up close it loses the hair, the ears and small gear, so no one the camera frames close gets it.
- A trial, 2026-12-31, dropped: Lady Astrid from four lifelike pictures painted apart, sent at 2048 by 3072, with the paint laid back on her head, as TGL 3D does. John liked the face of `astrid-blackthorn` better, and did not take to the hair. She is kept as a local trial, [`astrid-hi3d`](characters/astrid-hi3d/README.md). Hair made of locks was too slow as well: 93 to 104 ms a frame for one head filling a 2880-wide screen, where her modelled hair took 3 to 5 ms.
- A trial, 2026-11-23: `"maker": "lowpoly"` makes the model straight from the sheet's views with Hyper3D Low Poly's pictures to 3D (`hyper3d/lowpoly/image-to-3d`, $0.20), with no Hi3D before it. The Forest Drake is the first (`plans/four-legged-beasts.md`).
- A trial, 2026-11-30: `"maker": "idol"` makes the model from the sheet's front alone with Idol Max on fal (`speridlabs/idol/max`, $0.20, and $0.10 for its roughness and metal): 30,000 triangles, colour and normal at 2048. Hyper3D rigs it as any other ($0.20), so a figure is $0.50 against Hi3D's $2.30, and the model takes under a minute. Its own rig (SkinTokens, $0.05) is not asked for: it plays only walk, run, jump and idle, and the borrowed clips want Hyper3D's skeleton. Its model faces +x, so `turned` in `pilot.ts` gives it a quarter turn and puts it in fal's storage for the rigger (sent inline, it came back as HTTP 422). `thalbern-idol`, from `thalbern-hi3d`'s sheet, was judged blind beside it at 7 to 6 (`scorecards/thalbern.md`): eyes open and alive, the face as good. Its back is the generator's guess: the arrows are a lump floating over the quiver, the hair a glossy shell. The owner, the same day, close up on the page: "idol is not good. his head looks like a balloon". Seen there: the skull swollen round under a moulded crest of hair, the cheek and jaw in flat facets with the paint smeared across them, the scarf in shards. 30,000 triangles do not hold a face the camera comes close to, and the judges, shown the room's set of pictures, did not see it. Not for anyone framed close. Kept on the shelf as the record.
- A $0 variant of an already-rigged extra (a second guard, another commoner, another coat on a horse): set `"variantOf": "<base-id>"` in `character.json`. It reuses the base figure's model and rig for free (no `--pay`), inherits its pipeline settings, scales to the variant's own `height`, can swap or drop `holds` (`null`), paints a new close-up face onto the head when `"face": "close"` (`pnpm assets <id>`, then `pnpm assets:pilot <id>`), and applies `"recolor"` rules (`pipeline/variant.ts`) to shift outfit or coat colours while protecting painted faces, skin (`keepSkin: false` for horses/beasts) and metal. Unlike `body` trials, a `variantOf` figure is a real character with its own card and is published by `pnpm assets:sync`.
- What the build does for every figure, without being asked: sizes it to the brief's height, makes like points one, keeps textures at 4096, takes the gloss down where it is not metal, paints the sheet's face on and fades it toward the ears, keeps each elbow bent the way an elbow bends, gives a hand back any of its points the rigger hung on the hips or a leg (`handsOwn`), hangs the fingers at ease, and gives the shoulder and the forearm a bone each for the turn a single skin cannot take.
- New humanoid rigs automatically get a [SkinTokens shoulder check](pipeline/skintokens/README.md) in `pnpm assets:pilot`. It runs locally before making the three detail levels. A winning edit keeps the original in the local library as **Original shoulders**. Compare both sides through the clips before choosing the figure for play. Existing rigs, creatures, variants, trials and `--lods` stay out of this step.
- Humanoid rigs also bake offline hair flow tangents, smoothed proxy normals and lock-valley occlusion (`pipeline/hair.ts`, adapted from MIT `vibegameengine/mesh-2-hair`) into `_HAIR_TANGENT` and `_HAIR_PROXY` vertex attributes across `lod0`, `lod1` and `lod2` with zero extra triangles. The Stage and Asset Library shade those vertices with flow-aligned Kajiya-Kay specular and backlight rim (`packages/stage/src/figures/hair.ts`). Run `pnpm assets:pilot <id> --hair` to bake an existing figure for free, or set `"hair": false` in `character.json` to skip or strip it.
- A figure the camera stands close to can have a finish, drawn over its texture for nothing: threads on cloth of one colour, metal and leather cut by their own painting, and strands along the baked hair. Its `growth` also grows loose hairs as the figure loads (`strands.ts`), combed along the sculpted locks and half as many on `lod1`. They need the hair bake. Add it by id in `FINISHES` (`packages/stage/src/figures/finish.ts`). It shows in every scene, on the figure's page here and on the hero pedestal. Garlan, Lyra and Aelar have one. Cloth with the hue of the hair above it takes a `top` in its weave, as Aelar's cloak does. Thalbern had one for a day, and John liked him better without. Painted eye whites came out the colour of skin, so `eye-whites.ts` beside it makes them white for the 15 main characters, each with a row of where its eyes are painted. A new or repainted face needs its row measured. Their pages show a Finish row: Before, After, F or `&finish=before`. A played look's `close` keeps a cast member at `lod0` on High and Ultra in a scene of more than three.
- The lighter copies (`lod1`, `lod2`) are made smaller with the gaps between a texture's pieces first filled from the piece beside them (`padded` in `pilot.ts`). Left dark, a smaller texture blends them into each piece's edge, and the face shows lines: Lyra's down her cheek and from her mouth to her chin, in a cabin that stood six figures at the middle level (the owner, 2026-11-23). `pnpm assets:pilot <id> --lods` makes the copies again from the `lod0.glb` there is, and nothing else.
- The face has a texture of its own in `lod0` and `lod1`, the same size in both, and `lod1` keeps every triangle of it. See A face of its own, under Faces. A figure built before 2026-12-07 gets one the next time it is built, unasked.
- The judge is told nothing of what changed and is shown the card, the sheet and the pictures. Its number is good to a point either way (`scorecards/gates-look.md`). What it is for is the list of faults by name and place: the next free mend is whichever of them the pipeline can reach.
- A figure is not in the game until a look marked `play` stands its cast in a set. Until then it is on the page, under its adventure or Not in a Scene.
- An adventure’s characters are filed under every encounter they are in, in story order. It comes from the staging casts and each encounter’s `moduleOrder`, so there is nothing to set by hand. The adventure’s `figures.json` says who has a 3D figure. Someone who stands as another character’s figure keeps their own card (`standIn`).

What goes wrong, and what to do:

- The image tool refuses after five or six pictures in a few minutes (`429 Too Many Requests`). Nothing is lost: run `pnpm assets <id>` again four minutes later and it goes on from the step that failed.
- A sheet of the front alone (`"sheet": "front"`) gives Hi3D nothing of the back, and it makes one up: Wollandora's leafy mantle came back a plain dark cloak. Paint both views.
- A long cloak that hangs behind the legs is shared out among the shins, and a leg set back comes through it. `"cloak": true` in the brief hangs its back and the flaps beside the legs on bones of its own, clear of the legs in every clip (`pipeline/cloak.ts`). It works best where the cloth is a piece apart from the legs below the middle of the thigh. Silas and Aelar have it. Silas's is an earlier make with slits along its seams, so build him again to close them, and look at his flaps.
- Cloth that hangs far from the arm is the model's weakest part. One skin has no cloth in it: a bell sleeve is carried by the forearm like a board. A long coat or a cloak that hangs straight is fine. If the card has hanging sleeves, say in `stow` that they are close to the arm, or keep the figure it would replace.
- Check hard costume pieces on every new figure. Watch both hips and the back in Sprint, Sneak, Dodge, Fall and the attack clips. Keep sheaths, cases and quivers rigid where they would otherwise bend. Leave cloth, straps and hair free to move.
  - For a simple piece, mark its region in the brief with `"rigidGear": [{ "bone": "Spine2", "from": [0.02, 0.28, -0.22], "to": [-0.13, 0.64, -0.21], "radius": 0.055, "feather": 0.015 }]`. Measure these values on that figure's unposed mesh in POSITION units. The line and radius describe a capsule. The optional feather blends only the outer seam. Use the bone name without the Mixamo prefix, usually Hips for a belt or Spine2 for a quiver. Overlapping capsules on one bone can cover a wider end.
  - The full pilot build applies each region after simplifying each detail level. Variants inherit the regions. Rebuild from the source rig after changing them, since `--lods` starts from the already weighted mesh. A missing joint, an empty region or a rigid overlap across joints stops the build. Check all three levels in motion. If a piece is fused to a moving limb, separate the surfaces and close the seam before binding. [Thalbern](characters/thalbern-scabbard/README.md#rebuild) shows a custom cut, moving pivots and a back socket. Use a separate prop and socket for anything that moves to a hand.
  - A fingered archer with a looping `Bow Idle` clip uses it during a story action with `ready: "bow"`. Author the stance with the arrow nocked. Stage supplies the bow and holds the hands below eye level. `Shoot` plays once for an attack. Check the switch back to idle, then put the bow away.
  - In a fight everyone on a side stands in their looping `Combat Idle`, with or without a weapon, and `Sword Idle` when they have no `Combat Idle`. A cutting blade still takes `Sword Idle` and a bow `Bow Idle`. A figure with none of these stands in Idle, so give anyone who fights one: `"Combat Idle": "m2m/fighting-idle"` in `borrowed`.
- `"splitRobe": true` lets each front panel of a long robe follow the nearer thigh. Use it for a robe open down the front when knees show through the cloth in a stride. Check the sprint and crouch from both sides.
- Two figures may name one cast id (`lyra` and `lyra-hi3d`): they are versions of one character, on one card. See One card a character, below.
- A beast is made the same way with `"creature": true`. Its sheet is asked for as an animal, the rig is still a person's, and it plays the hunched clips (`owlbear-hi3d`).
  - The rigger shares a beast's head between the chest, the collarbones and the head bone, so the head hangs with the back and no turn of the neck moves the face. `crown` in `pilot.ts` gives the head to the head bone, for every `creature`.
  - `"chin": { "Idle Heavy": 25 }` holds the head that many degrees higher in a clip, never past level.
  - `"lit": { "hue": [20, 55], "strength": 3 }` lights texels of that hue from within: its eyes, in the dark. The game's night wants about 3. At 0.4 nothing showed.
  - `"lids": "relax"` smooths folded eyelids in all three directions. It adjusts the face card coordinates to keep the painted eyes in place as the skin moves. Lyra uses this for the outer corners of her eyes.
  - `"lids": "smooth"` smooths a model's own lids and the bags under its eyes, in depth alone, so the painted eyes show. Poppen's Hi3D lids were thick enough that painting his eyes larger changed nothing. It needs the eyes `face.py fit` finds on the model: run `--redo=face` once if `face.json` has no `ownEyes`.
- Look at a shipped figure in the game's own stage before swapping it in: `/dev/stage?staging=<key>&look=play&tier=high&motion=0`. The review room is lit from the front and level with the face. The game looks down on a hunched beast in the dark, and the owlbear that looked sharper in the room showed no face there. `/dev/stage-lab` stands painted cards and no figure.
- The desktop app has its own copies of the shipped figures, taken when it starts (`apps/desktop/scripts/build-runtime.ts`, into `apps/desktop/public/asset-library/characters`). A figure newly named in a `figures.json` or rebuilt after that was not among them: the app was answered a web page for the model, the load failed, and the cast member stood as their flat painted card (the owner, 2026-11-20: "this one is just flat?"). While it is being developed the app now serves a figure from the workspace's own copy, as the site does (`apps/desktop/vite.config.mjs`, `figures`), so a swap or a rebuild shows on the next reload of the scene. The built app carries its copies: build it again after a swap.
- A clip's ending can be cut and the rest eased into: `"Swing": "ual1:Sword_Attack@0-0.44 > ual1:Sword_Attack@1.0-1.53~8"` stops the cut where the blow lands and takes eight frames to come back to guard. Cut at the frame the blade is where it should stop, and look at a strip of frames: cut 0.04 s sooner and the blade never came down.
- A second model of a character is a second $2.10. Everything after the model is free to do again, so mend there first: gloss, the face, the clips, the hands.

## What you need

- Blender 5.3 at `/Applications/Blender.app`. `BLENDER` names another.
- `uv`, which fetches the pose model's Python on its first run.
- `FAL_KEY` in `.env` or `.env.local`, with balance on the fal account.
- `gemini-api` CLI (`v0.7.0+`, e.g. `GEMINI_VERSION=v0.7.0`) with `GEMINI_IMAGE_API_KEY` in `.env.local`, for the pose sheet and close face (or the Codex CLI signed in to ChatGPT with `--painter=codex`).
- A dev server: `pnpm exec next dev -p 3057`. The dev pages need no Convex.
- For captures, a Chrome with remote debugging. `one-chrome run --cdp -- <command>` gives the command its own. See the top of `scripts/stage-verify.ts`.

This Mac has 8 GB. Run one heavy job at a time. A capture at the ultra tier takes free memory close to 20%.

## Characters

### 0. Brief

`asset-library/characters/<id>/character.json`, by hand:

```json
{
  "id": "thalbern",
  "name": "Thalbern",
  "role": "Ranger of the Valkarr Woods",
  "cast": ["thalbern"],
  "height": 1.82,
  "card": { "front": "/stage/fixtures/the-midnight-summons/thalbern-front.webp", "back": "/stage/fixtures/the-midnight-summons/thalbern-back.webp" },
  "who": "Thalbern, a lean, weathered human ranger with short black hair and stubble, in dark studded leather",
  "stow": "The bow is slung across his back beside the quiver, and both blades stay sheathed at his hips.",
  "arms": 40,
  "party": true
}
```

- `cast` is every id the character goes by in the stagings. Branka is `branka` at the gates and `branka-stoneveil` at the inn. It is how the library marks a card 3D.
- `stow` says where what the card's hands hold goes. A generator fuses anything held into the arm.
- `arms` is how far out the arms stand. Use 45 for a bulky outfit, so a sleeve clears the hip.
- `"creature": true` is for a beast that stands upright. Its sheet is then asked for as a living animal, not a person in costume. See A beast, below.
- A staff has nowhere good to go on the sheet. Held, it fuses into the arm. On the back, it is lost, since the model is made from the front. So it is left off the sheet (`stow`) and given back when the figure is shown: `"holds": { "what": "staff", "hand": "R", "length": 2.1 }`. See What a figure holds.

### 1. Pose sheet

- The card, front and back, repainted as a photoreal figure in an A-pose on flat grey.
- The picture decides the model. Image to 3D bakes it into the textures, so a weak sheet cannot be rescued later.
- Arms against the body fuse into it and cannot be rigged. Shadows in the picture end up painted on the model.
- A copy goes to `~/Desktop/d20-asset-library/<id>-sheet.jpg`.

### 2. Joints

- `joints.py` finds 22 points on the A-pose front with a pose model. Shoulders, elbows, wrists, hips, knees, ankles and toes are the model's. The trunk and head are placed between them, and the top of the head is the top of the figure against the grey.
- `joints.jpg` is the points drawn over the picture. Look at it before paying for step 3.
- Checked against hand marks on two characters: 4 to 6 cm off on average, 14 cm at worst, and the found shoulders and knees looked nearer the truth.
- It expects a person. On the owlbear it was sure of nothing (`leastSure` 0.08): arms and hips came out near, the head and the legs wrong. See A beast.
- A robe to the ground hides the legs. On Wollandora the ankles were found up at the hem and were moved down to the boots by hand, and the knees are a guess.
- To move a point, edit `joints.json` and run `--redo=rig`. `--redo=joints` writes the file again and loses the edit.

### 3. Model

- Tripo H3.1 through fal, from the A-pose front alone: about 59,000 triangles, 13 to 16 MB, unrigged. `source.glb` is the source and nothing overwrites it.
- The answer is kept in `tripo.json`. With it there, the model is fetched again without paying.
- `HTTP 403 ... Exhausted balance` means the fal account is empty. Top it up at fal.ai/dashboard/billing. Nothing was charged.
- Made from the front alone, a model's back is invented. Branka's has no shield on it.
- Tripo beat Meshy 7.1 on the same picture: sharper armour, a face nearer the sheet, half the price.

### 4. Rig and detail levels

What `rig.py` does, in order:

1. Welds the mesh. A glTF mesh comes apart along every seam of its texture, and thinned like that the seams tear open.
1. Turns the model to face forward. A generator faces its figure whichever way it likes. Tripo's faces sideways.
2. Stands it on the ground at its height.
3. Builds the skeleton from the joints: 18 bones, the same names and parents for every character.
4. Solves the weights on a stand-in, the mesh remade as one closed outer skin, and hands them to the real mesh.
5. Sets every bone square to the world at rest, so a clip written once plays on anyone.
6. Writes three copies: the mesh as it came, 20,000 triangles and 6,000 triangles, with 2048, 1024 and 512 pixel textures. The first keeps its colour at 4096, as the generator made it: a face is a hundred pixels of a 2048 texture.

`build.ts` reads `rig.json` and says `LOOK AT rig.json` when any of these is off:

| Field | Good | If not |
|---|---|---|
| `weights.solve` | `heat` | `envelope` means the solve gave up. Expect rough bends. |
| `weights.unweighted` | `0` | Loose points will be left behind when it moves. |
| `lods[].turnedAtRest` | empty | A bone is not square. Clips will bend it wrongly. |
| `lods[].joints` | `18` | An extra joint means points with no weights. |

The report cannot see a skeleton that lies across the body. The first Garlan passed every number with his skeleton sideways. Only the frame strips in step 6 showed it.

Nor can it see a figure rigged back to front. The rig tells front from back by the boots reaching forward of the shins, and a robe to the ankles has no shins. Wollandora passed every number facing backward: in the library she showed her back, and in the walk her knees bent the wrong way. `"turn": 2` in her `joints.json` turns her about. It is quarter turns added to the rig's own guess. Look at the first strip of every robed figure.

### GPU texture copies

Keep the original Meshopt GLBs. Generate separate `lodN.ktx2.glb` files from the finished copies. The packer uses UASTC level 2 and Zstandard with mipmaps, linear filtering for data and sRGB filtering for color. It aligns images to 4 × 4 blocks. Faces and normal maps keep the same high quality as the rest. On this Apple Silicon Mac the pinned npm package supplies Basis Universal 1.16.3.

```sh
npm exec --yes --package=@gpu-tex-enc/basis@1.16.4 -- sh -c 'BASISU=basisu-darwin-arm64 pnpm exec node scripts/heavy-lock.mjs ktx2 -- tsx asset-library/pipeline/ktx2.ts "$@"' sh \
  asset-library/characters/{branka-hi3d,garlan-hi3d,lyra-hi3d,milos-hi3d,poppen-hi3d-bright}/lod1.glb \
  asset-library/characters/thalbern-{skintokens,scabbard,hand-sculpt}/lod{0,1}.glb \
  asset-library/props/barrel/lod{0,1}.glb asset-library/props/strongbox/lod0.glb
```

Rebuild the matching copies whenever the originals change. Only enable reviewed copies in `packages/stage/src/figures/gltf.ts`. A device without block compression, a missing sibling or a failed decode falls back to the original. The self-hosted Basis transcoder comes from the installed Three.js release. Sync `public/stage/basis` with stage art and the sibling GLBs with the library. GLBs stay out of git.

Played outdoor casts of four or more on Balanced and Mobile preload the small skin. It uses the same animated bones and its own inverse bind matrices. The camera selects it beyond 20 m under 8% of frame height, with hysteresis. Subjects, followed cast and speakers keep the closer skin.

### 5. Shelf

`figure.json` and `front.webp` are what `/settings/realm-of-myr/assets` reads. A character with a `figure.json` has a 3D mark on its card.

### 5b. Card picture

```sh
pnpm assets:thumbs            # every figure, or name some
```

Takes each figure's picture from the library's own page, as `thumb.webp`, for its card. It wants the dev server and Chrome with remote debugging, as captures do. Take it again after a rig is made again. Without one, a card shows the grey pose sheet.

### Close-up review and polish

For a recurring character, preserve the approved silhouette and motion while testing one change at a time. Thalbern's strongest result came from refining the existing game figure. Keep the source files, hashes, rights, editable project, prompts and build steps in the candidate folder. See [one card per character](#one-card-a-character) for trials and releases.

Run the free checks on the actual exports. With the web app running locally on port 3000, the last two commands also open a temporary headless Chromium browser through Playwright. Set `STAGE_BASE` for another local port.

```sh
pnpm assets:review <id> --check-only
pnpm assets:arms <id> <clip> --lod=1
pnpm assets:review <id> --against=<previous-id> --move=<clip>@<seconds>
pnpm assets:review thalbern-hi3d-polish --against=thalbern-hi3d --move=Shoot@1.4
```

Omit `--against` for a single figure. Without `--move` the tool takes the first available of Shoot, Cast, Swing and Walk and uses the figure's timing when available. Use the same named clips in both versions. For beasts and rigs with other bone names use `assets:views` below. The tool reads each listed GLB, checks clip coverage, texture coordinates, eye materials and animated shape targets, then verifies that the library served those exact bytes. The pilot checks the same features during reduction.

Find individual frames, each figure's `sheet.jpg`, the paired `compare.jpg` at full detail and the hashes, cameras and sample times in `review.json` under `lab/stage-art/raw/figure-reviews/<id>/`. Use `--out=<fresh-folder>` to retain each round. Inspect the full-size frames. A successful run only confirms the files and poses loaded.

1. **Face.** Compare the card, front, profile and oblique views. Check where the lids cover the iris, the pupil direction and the reflection as the head turns. For protruding eyes fit the socket, lid contact and blink together. For glare check the albedo for a painted reflection, then adjust roughness and specular strength locally. Keep each scar on its original side and check for seams at the temples and jaw.
2. **Hands and sleeves.** Follow the [hand finishing process](pipeline/hero-hands.md) for each new human rig. Inspect both sides in `hands.jpg` and check the diameters in `review.json`. Check finger separation, webbing, wrist continuity, cuff clearance and sleeve volume from both sides and behind. Step through the transition in the library with its runtime props. A good wrist position can hide a twisted elbow. `assets:arms` reports the peak twist at bends of at least 60 degrees and its time. Inspect that frame with `--move` and repeat at each LOD. Twist is a diagnostic. Set any limit against the approved pose and costume. Arm stretch includes animated shape corrections on the first skinned primitive and its optional `hand-card`. Joint pinch uses the first skinned primitive. Inspect separate layers visually.
3. **Repair.** Check the unposed mesh first. Repair overlapping faces before fitting weights. Spread rotation across available roll bones and preserve the hand transform. Fit any remaining corrective shapes to the posed surface at each level. Check the frames before, during and after the correction, including loop boundaries. Keep cloth, skin, hair and metal distinct under moving light. Pad texture borders and protect seams when reducing.
4. **Decide.** Run the weight, mesh, clip, arm, leg and equipment checks. Read warnings even on exit code zero. Record faults by clip, time, angle and level. Press **B** in the library for a held comparison. Check the actual game camera in `/dev/stage?staging=<adventure>/<encounter>&look=play` and confirm the intended GLB loads before promotion.

The [polished Thalbern build](characters/thalbern-hi3d-polish/README.md) shows the fitted plates, weight solver, corrective shapes and repeatable source checks. His eye depth, material values, hand curves, sleeve mask, topology fixes and animation keys belong to his mesh. Refit them for the next actor. Set `customBuild` in a custom exporter's `character.json` to its local guide, for example `"README.md#rebuild"`. This keeps standard builds, including `--lods`, from overwriting it. For ordinary builds put `previous` and `compareLabel` in the brief. The builders also preserve them from an older `figure.json`.

### 6. Review

In the library, alone in a lit room:

```
http://localhost:3057/settings/realm-of-myr/assets?id=thalbern&lod=0&clip=Walk
```

A clip can be held and walked through a frame at a time, to catch the moment a fault shows. The Time row has a step back, Pause, a step forward, a slider through the clip and PNG, which saves the frame as it stands under the figure, the clip and the moment. K or Space holds and lets go. The arrows, or comma and full stop, step one frame of thirty a second, and ten with Shift. A held moment is in the address, `at=2.9` in seconds, so a fault can be sent as a link.

As frame strips, which is how a movement is judged:

```sh
S="staging=welcome-to-kordavos/the-dragonbone-inn&paint=0&iso=45,35,40,3.6&isoat=3,-0.95&isolight=1.4,0.3,1.8"
one-chrome run --cdp -- node --import tsx lab/stage-art/capture.ts --name=rig --tier=high "--q=$S&figure=beric:@thalbern:16:Walk" --poses=beric:Walk:8
node asset-library/pipeline/strip.mjs lab/stage-art/raw/captures rig-Walk 8 ~/Desktop/d20-asset-library/thalbern-Walk-strip.jpg 640 1100 692 80
```

In a scene, in place of a cast member's card. `@thalbern` is a figure from the library, and `@thalbern/lod2` its lightest copy:

```
http://localhost:3000/dev/stage?staging=welcome-to-kordavos/the-gates-of-kordavos&tier=high&look=play
```

Look for: hands or arms through the body, torn mesh at the armpits and elbows, feet on the floor, the face at each detail level, and the figure facing the way its cast member does.

For a before and an after, the same pictures every time:

```sh
pnpm assets:views thalbern-rodin --out=$HOME/Desktop/thalbern-before-after/before --moves=Shoot@1.4,Swing@0.4
```

Four sides, a half body, the face from the front and from three quarters, and each named clip held at its moment, at device scale 2, with `sheet.jpg` of them all. Every camera is set from the figure's height and where its head is, so two models of one character are seen from the same points. `STAGE_BASE` names a dev server on another port.

### What a figure holds

Lyra's `lyra-scholar` brief uses `"what": "quarterstaff"` for a wooden staff topped with a miniature armillary sphere. Two brass rings surround a blue stone. Leave her hand open on the sheet. The build keeps the finger weights so the game can close her hand around it. Only a hand already modelled as a fist or around a rod needs rigid fingers. The fingers and thumb are fitted to the pole from the hand's own bones (`clasp` in `hold.ts`), so joints that sit short of the knuckle show at once.

The owner, 2026-11-15, of Wollandora without her staff: "I was expecting to see Wollandora holding her staff like she does in the card image." A figure should hold what its card holds.

- `props.ts` builds the prop in code and stands it on the ground beside the figure. A staff is the one prop so far: two stems wound about each other, an eye at the head, a vine up the lower half.
- That arm is bent to it each frame, after the clip has moved the figure: the wrist is sent out and forward of the shoulder at chest height, the elbow found under it from the arm's two lengths, and the fist turned at the wrist until the staff runs through it, thumb uppermost.
- Where the hand goes is most of whether it looks held. Close in front of the shoulder the arm folds like a wing, and the owner called it "completely unnatural". Lower and farther out, with the forearm level, it is an arm stuck out sideways. Right is where her card has it: the hand at the chest, the elbow hanging at her side, the forearm rising to the hand.
- **What works: a hand modelled round a rod.** `"rod": true` in `holds`, with `"thick"` in centimetres, as wide as the prop. The sheet paints that hand closed round a short rod in flat pure blue, a colour nothing else on a figure is. The generator then models real fingers and a thumb round something. `rig.py` takes out every face the texture colours blue, which leaves the hand with a way through it, and keeps the rod's line, middle and width on the skeleton (`tunnel`). `props.ts` builds the staff that wide from foot to eye and turns the hand the least that brings the rod's line to the staff's. Nothing is guessed, bent or cut. Wollandora's third model is made so, after everything below was tried on her second and the owner turned each down.
- The image tool paints a rod thinner than asked. Asked for 5 cm it gave 3.7. Asked for "very thick, as a drinks can" it gave 5.3, and the model came out at 6.3. Measure the blue on the sheet (`widthCm`), and take the model's own width for the prop.
- The blue gets into the light on the hand: the skin about the rod came out lilac. The rig brings the blue under the green on what lies close about the rod's line, since skin is never bluer than it is green.
- Such a hand holds as the sheet had it: arm let down and a little out, hand at the hip, staff planted beside her. The hand keeps nearly the angle to the forearm it was modelled at. Held up at the chest, that wrist would be bent back on itself.
- Before that: the hand was modelled closed on nothing. `"fist": true` in `holds` has the sheet paint that hand as a fist, knuckles forward, and the staff stands through its middle, drawn in narrow where the fist comes. The first try bent an open hand's mesh shut, and the owner's answer was "her hand on the staff does not look right": from her own side the fingers lay flat like a fan. A hand is one bone, and bending its mesh is not a grip.
- A generator makes a fist as it makes the open hand beside it: palm in toward the thigh, thumb to the front, whatever the sheet asked. Three guesses at the fist's palm, from its shape and from the sheet, were each a quarter or a half turn wrong, and the owner said so each time. What settled it: hide the staff (`figure.getObjectByName("prop:staff").visible = false`) and look at the bare hand from above and from each side, large. Do that first for any held prop. `"palm": "front"` or `"back"` in `holds` is for a model that comes otherwise.
- A fist with a pole through it reads as a fist. The owner: "you seem to be trying to make it like a fist but it needs to be holding the staff". `wrap` in `props.ts` moves the hand's skin off the line the staff takes through it, out to the staff's width, so the fingers and thumb lie round it and none of the staff shows through.
- Even so the staff ran through skin, in at the top of the hand and out under it, and the owner saw it at once: "the staff is going through the hand". Two things answer it. The staff is drawn in to three centimetres across where it is held (`GRIP`), the width a hand closes on, so the hand is not swollen round it. And the skin that lay across the staff's way is taken out, at the hollow between thumb and first finger and under the little finger, so the staff comes out of openings and not through a surface. The staff is pinched at the hand as a result, like a thing worn thin by holding.
- Look at a held thing from low and behind and from low in front, close: those are the views that show it going through.
- The staff stands inside the curl of the fingers, six tenths of the way along the hand. The middle of the fist is nearer the wrist, and a staff set there stands against the heel of the hand.
- The roll that brings the thumb up is read off the fist's turn and shared: most on the forearm, some at the wrist. Found by comparing two directions it spun from frame to frame, and all of it on the one forearm bone wrung the sleeve at the elbow.
- The staff stays planted and turns on its foot as the hand sways, so Idle, Walk and Hit all hold it with nothing written for it.
- `rig.py` reads `holds` from the brief and leaves it on the skeleton. After changing it, run `--redo=rig`.
- The staff is built, not modelled from her card, so it is a plainer staff than the painted one. The thumb does not wrap.

### Faces

The owner, 2026-11-15: "her face is not good". It was the middle detail level, 20,000 triangles and a 1024 texture, seen from a metre. Two things changed, both free:

- A scene with three figures or fewer stands them at full detail.
- Full detail keeps the generator's own 4096 colour. Figures rigged before 2026-11-15 have 2048: `--redo=rig` on each brings them up, then `pnpm assets:thumbs` and `pnpm assets:sync`.

Then the face is taken from the sheet. A generator makes its figure from the sheet's front view and paints it again from memory: a face that was sharp on the sheet comes back soft, with muddy eyes. A second model of Wollandora, made from a better sheet, had worse eyes than the first. The model is the sheet's shape seen from in front, so `rig.py` lays the sheet's own pixels back onto whatever of the head looks forward:

- `"face": "sheet"` in the brief asks for it. It is free, and `--redo=rig` does it on a model already made.
- `"sheet": "front"` paints the front view alone, upright, 1024 by 1536. A face gets half as many pixels again as on the sheet of two views. The back view was only ever a reference: the model is made from the front.
- The sheet is lined up with the head by the top of the figure and the middle of its crown. On Wollandora it landed true. If eyes come out doubled, the head is off the sheet: look at `faceFromSheet` in `rig.json`.
- It fades out where the head turns away from the sheet, so cheeks seen from the side keep the generator's paint, and the join can show as a faint patch.
- Every figure of a person has had it, on the model each already had, for nothing: Thalbern first, then Branka, Garlan, Lyra, Milos and Poppen, 2026-11-15. All had been waxy, with pale or muddy eyes. The owlbear has not: it would want a beast's face found, which the face model may not do.
- A scene with more than three figures stands them at the middle level, whose texture is 1024. The face is on it too, but a quarter as sharp. The Gates' party of six is such a scene. Since 2026-12-07 a painted face has a texture of its own that the middle level keeps whole: A face of its own, below.

`"face": "close"` goes further, and is what Wollandora has. The owner, of the sheet's face on the model: "could we make the face even better?" The sheet's face is 130 pixels across, and it showed.

- `face.py crop` cuts the head from the sheet and enlarges it four times. The image tool paints that again as a sharp photograph of the same head (`face.png`), free.
- It is another picture, with its eyes a little elsewhere, and the model is the sheet's shape. `face.py warp` finds 729 dense landmarks on both faces with Google's GNM GLR (`edge_xxs`) and pulls the close head onto the sheet's across the 398 exterior facial surface points, triangle by triangle. `apose-face.png` is the sheet's head at four times the size with the close head's detail.
- `rig.py` paints the head from that. Under the face it also smooths the generator's own relief and shine, which were a second face a little out of place: eyelids that glinted, a second lip line.
- A model is not quite the sheet's shape. Wollandora's nose stood 5 mm to one side of the sheet's, and a nose painted beside a nose is two noses (the owner: "a weird double image of the nose"). The tip of the model's nose is the point of its face farthest forward, and `face.py` records the sheet's. The paint is moved by the difference, and `rig.json` says how far (`noseSlipMm`). Over 15 mm it is left alone as a wrong point.
- Inside the face everything on its front is painted, however it is turned. The underside of the nose looks down, and left to the generator it kept a second pair of nostrils.
- Even that is not enough when the model's head is not where the sheet's is. The third Wollandora's was two centimetres off: two brows, a smeared nose. So the rig draws the model's own face out flat, as the sheet sees it (`head-own.png`), `face.py fit` finds the same points on it and pulls the close head onto them (`apose-face-fit.png`), and the rig runs again and paints from that. `build.ts` does both passes. `rig.json` says `fitted`. Look at `head-own.png` beside `apose-face-fit.png`: the eyes should be in the same place.
- `face.py fit` also delights and tone-anchors `apose-face-fit.png` against `head-own.png` (lifting studio glare and matching cheek/jaw skin tone to the model's ears and neck while keeping 4x detail) and writes aligned 2D PBR maps from the GNM landmarks: `apose-face-rough.png` (eyes 0.24, lips 0.48, T-zone 0.62, skin 0.72, brows/stubble 0.86) and `apose-face-normal.png` (subtle high-pass scar/pore/stubble micro-normal, flat over eyes). `rig.py` projects roughness and rotates the micro-normal into each triangle's tangent frame; `paint.py` saves a 1024px `face-mask.png` so `pilot.ts`'s global `gloss` pass does not flatten eye and lip roughness back to uniform matte. `build.ts` asks the image tool for flat, shadowless diffuse albedo on new sheets and faces.
- `--redo=face` paints the close head again, which makes another face. To fit and rig again with the one there is: `face.py warp <folder>`, then `--redo=rig`. Neither costs anything.
- Look at `head-crop.png`, `face.png` and `apose-face.png` side by side first. If the close head is another person, paint it again.

A face of its own, 2026-12-07. The owner, of Wollandora in the game: "i don't think wollandora's face in the game matches our quality bar". The paint was good and the model lost it. A model has one texture for the whole body: her face was 250 texels of its 4096 across at full detail and 64 of 1024 at the middle level, where the freckles went and green eyes turned grey. The close head is 450 across.

- `paint.py` leaves two more files in `pilot/paint`. `face-card.png` is the fitted head over the model's own colour, mixed as the paint on the model is, about 700 by 800. `face-card.json` says where each point of the face falls in it. Only a fitted head gets them.
- `pilot.ts` gives the model's points those as second coordinates (`card`), each known by its place in the model's texture. It then cuts the triangles of the face out as a part of their own, whose material, named `face-card`, reads its colour from that texture by them (`carded`). Relief and roughness stay the model's.
- The paint fades out toward the ears, from 3 to 6 cm behind the tip of the nose. Aelar's eyes are 5.7 cm behind his, so they came out as the generator's own. The fade now starts just behind the eyes `face.py fit` finds, 7 cm back at most, and `paint.json` says how deep they are (`eyesBehindNoseMm`). A figure built before 2026-12-29 whose eyes are over 30 mm deep may gain from `--redo=face`.
- Points in the corners of an eye and under a lid are not seen from the front, so the cut left holes there, and the generator's muddy eye showed through as pale patches on the iris. `eye-holes.ts` gives those points their place on the painting. `pilot.ts` runs it for any figure with a row in `eye-whites.ts`. For a figure already built, fetch it and run `node --import tsx asset-library/pipeline/eye-holes.ts <id>`, make its `lod1.ktx2.glb` again if it has one (GPU texture copies), then sync it. The seven main characters that had holes are done.
- A painted face blinks, looks about and speaks once `motion.face` in its `figure.json` says where its features are, in mm from the head joint at rest: `mouth` is its middle and half its width, and `eyes` the point between them, how far apart they are, and half the width and height of one. Take both a little wider than the opening. A lid takes its skin from just over the eye. Aelar, Silas and Reinhard have brows that hang there, so `lid` in their rows of `eye-whites.ts` takes it from under the eye. A build keeps what is there. Look at Blink and Talk on its page (`packages/stage/src/figures/face.ts`). If a crack shows by a nostril as the lips round, make the mouth narrower. Thalbern, Lyra, Poppen, Aelar, Astrid, Silas and Reinhard (`reinhard-jerkin`) have it.
- `lod0` and `lod1` both have it, at one size. `lod1` keeps every triangle of the face, and the rest is thinned to what is left of 20,000 with the points along the cut left where they are. Thinned with the rest, her face was 130 triangles and an eyelid folded down over the eye. `lod2` has none.
- Where the paint is whole, every painted point reads the face's texture. Where it thins, only a point the sheet sees and that faces it. The texture reaches half as far again as the face's oval, so its edge falls on bare skin and hair, where both textures show the same. Stopped inside the paint, it showed at the middle level as a line across the brow.
- The build says `face    a texture of its own, on 2916 and 2916 triangles of lod0 and lod1`. `--lods` keeps it: a `lod0.glb` cut in two is made one again before it is thinned.
- A brief's `most` is the most triangles its `lod0` may have, for a model too heavy for its scenes: `"most": 100000`. The face is cut out first and keeps every triangle, and the rest is thinned to what is left (`lighter`), as `lod1` is. `--lods` applies it to the `lod0.glb` there is, once.
- A figure built before this gets one at its next build, and then wants `pnpm assets:sync`.
- The cast was built again for it that night, the 22 other figures a staging or the hero shelf names, each in half a minute and for nothing: from 876 triangles of face on a caravan guard to 7,863 on Poppen. Every face was looked at on the library's page at both levels (`~/Desktop/d20-hi3d-figures/cast-faces-2026-12-07/`). None is worse, and at the middle level each is as sharp as at full detail. Two faults were there before and are there still, seen against the published copies: `teamster-tunic`'s eyes are a squint with skin where the eye should be, and `caravan-guard-b` has a straight edge down her brow and round her chin where the paint ends on Rodin's coarse head.
- The game's loader needed no change. A variant made in the desktop app recolours the body's texture and may paint its own face there, so it hands the face back to the body's material first (`withoutFaceCard` in `apps/desktop/runtime/glb-texture.ts`).
- Seen: Wollandora at both levels on the library's page, face and three quarters, and at the stones in the game's stage. `~/Desktop/d20-hi3d-figures/wollandora-face/`, with Rodin's at the middle level beside them.

### A beast

The owlbear was the first, on 2026-11-15: 3.3 m, upright, with a person's limbs. It went through for $0.60 on the first try, on the same 18 bones, and Idle, Walk and Hit play on it. What it took:

1. `"creature": true` in the brief, and a `who` that describes the animal. The sheet came back right the first time: upright, feet apart, arms down and out at 40 degrees, claws open, mouth closed. The card's own pose, reared with arms raised, is what the prompt rules out.
2. The joints by hand. The pose model's guess is worth keeping for the arms alone. All 22 points were placed on `apose-front.png` and redrawn with `joints-check.mjs` until the lines lay inside every limb. `headTop` is the tips of the ear tufts, since it sets the scale. `L` is the figure's own left, the picture's right.
3. Nothing else. The rig's report was clean: heat solve, no loose points, 18 joints, arms hanging at 11 and 12 degrees. Paws read as boots for telling front from back.

What looks wrong on it, said plainly:

- The walk is a man's walk on a bear: upright, quick and light, with a man's swinging arms. A beast of that size wants to be slow, heavy and hunched.
- It stands calm with its arms down. The card rears and roars. There is no clip for that, and none for an attack.
- It is slate grey. The card is a deep blue. The sheet lost the colour, and the model follows the sheet.
- One ear tuft came out shorter than the other.
- `relaxHands` treats its claws as fingers and curls them. Nothing looks torn from two metres. Nobody has looked closer.

A beast on four legs has a route of its own since 2026-11-24: `"stance": "four"`, `"maker": "lowpoly"` and `"rig": "quadruped"` with Hyper3D's stock clips, $0.40 (the Forest Drake, `plans/four-legged-beasts.md`). Still untried: wings that open.

## Clips

To add a borrowed clip to a finished figure, edit its `borrowed` recipe in `character.json` and run `pnpm assets:pilot <id> --add-clips`. This retargets missing clips onto the existing exports, including any packed siblings. It measures gaits again and preserves the painted mesh, rig and existing clips. To deliberately replace one clip, also pass `--replace-clip=Walk` with its name. Check the result in the library.

### Reworking a move

One move at a time, tried on one figure, before the rest get it. The sword cut was the first, and `plans/sword-cut.md` is the brief to copy.

1. Brief: what the owner has said of it, what is wrong in numbers, and the numbers wanted, each with its source.
2. Key poses on the real figure, in the asset page's light. Stop for the owner's yes.
3. The move. Use a library clip if one meets the brief. Otherwise pose it as `pipeline/cut.ts` does: joints carried between keys, planted feet solved to the ground, a step kept in the hips.
4. `assets:legs`, `assets:arms` and `assets:weapons`, beside the old clip's results.
5. Old beside new on film, then in a fight on `/dev/stage`. Stop for the owner's yes.
6. The rest, with `pipeline/reclip.ts`. Look at one tall, one short, one heavy and one robed. `lands` moves with the blow.

`pnpm exec tsx asset-library/pipeline/reclip.ts Swing cut <id>` gives a figure the sword cut and writes `"Swing": "cut"` in its brief, so a rebuild makes it again. A figure with a build of its own, as Thalbern has, needs that run again after a rebuild.

`reclip.ts Sidestep dodge <id>` gives it the sidestep the same way (`pipeline/dodge.ts`, 1.05 s). It is posed from the figure's own stance, one foot planted. A robe to the ground sinks less, and a cloak with bones of its own trails out behind. Run both again on Silas and Aelar after a rebuild, since the rebuild hangs their cloaks afresh. Someone with a torch in the left hand (`motion.flame`) holds it out and upright through the cut. The game starts it 0.18 s before a blow struck close would land (`DODGE_AHEAD` in `packages/stage/src/stage.ts`), or the blade goes through whoever it misses.

`pipeline/crossings.ts` bakes two clips for getting over something low, and its first lines are the commands that put them on a figure. `Climb Over` takes them through a window or over a rail. `Vault` is for a fight, over a rail, a table or a barricade with nothing beside it, since the legs swing out a metre to the side. `packages/stage/src/figures/crossings.ts` chooses between them. The stage measures each figure's own clip, so a hand or a foot rests on the sill whatever the length of their legs. A figure without the clips walks over in an arc as before. All 23 stock heroes have them, in a `moves.glb` beside their models, with a climb onto a ledge, a jump, a swim, treading water, a crawl, a ladder and a rope. `pnpm exec tsx asset-library/pipeline/travel.ts [id ...]` makes the file from a figure's own skeleton, about 200 KB, and leaves its models alone. Make it again after rigging a figure anew. A figure gets one by being named in `TRAVELS` (`packages/stage/src/figures/travel.ts`), which also says how each way past something is put together, and then by `pnpm assets:sync`. Robes take clips of their own (`ROBED` there). See them all in the library's Movement tab (`movement.ts`, `ui/movement-room.tsx`), on the game's own stage. A new obstacle there is its boxes, a view and the stops of the way past it.

Run `pnpm assets:coverage` to check the local exports against the adventure cast and stock choices. Add `--json` for individual cards, encounters, unassigned roles and unused clips. Run `pnpm assets:playback` to play each model at level 1 through the Stage mixer in Chrome. Both commands need the local library. Neither calls a generator.

`asset-library/clips.ts` holds Idle, Walk and Hit. They are written as turns per bone, not recorded, and no character owns them. The skeleton has one bone to a hand and a generated figure's fingers come straight and spread, so `relaxHands` bends them in the mesh once, when a figure loads: curled a little toward the palm and drawn together, with the hand brought into line with the forearm. The files on disk are not changed.

- A clip reads two things from the figure: how far out its arms were modelled, so standing arms hang the same on everyone, and where its hips rest.
- To add one, add an entry to `WRITTEN` with a name, a length and a pose for each moment. It then shows as a pill in the library for every figure.
- Garlan and Branka play them unchanged: a tall man and a dwarf of 1.38 m.

### A fight

The owner, 2026-11-16, of the owlbear fight: Thalbern should use his sword or bow, or roll out of the way. The moves are in the same file: Swing, Shoot, Dodge, Claw and Roar, and every rigged figure carries all five.

- The game plays them (`packages/stage/src/figures/models.ts`, `act`). When the story's action has an `arrow`, the attacker plays its ranged move. A `slash` or an `impact` plays its melee move. It turns to face the target, and the effect starts as the move lands (`STRIKE` in `clips.ts`). A figure that the attack misses plays its dodge. `stage.act(id, "Roar")` plays any move by name. Nothing calls Roar on its own yet.
- Which move a character makes is `motion` in its `figure.json`, which a rebuild keeps: Thalbern cuts, shoots and dodges, the owlbear claws, and Wollandora casts and dodges. A figure with clips of its own (the pilot's) names there every clip it plays, and when each blow `lands`.
- His weapons are part of his mesh, a bow slung on his back and blades in their sheaths, and cannot be drawn. So `weapons.ts` builds a sword and a bow in code and puts them in his hand only while Swing or Shoot plays. The ones on his back stay where they are.
- Turns written per bone did not hold a bow up or bring a hand to the jaw: the bow lay along the arm and the drawing hand went above the head. So, as with Wollandora's staff, the arms in Shoot and Swing are solved to points after the clip. In Shoot the bow arm reaches straight out at the target and the drawing hand comes to the jaw. In Swing the hand goes over and behind the shoulder, then forward and down. The bow is stood upright in the world and the blade pointed, whatever the hand is doing. The rest of the body, the legs, the twist and the lunge, is the clip's.
- The hands are not closed on the sword or the bow. They were modelled open.
- A hand made round a rod holds the bow for real, as Wollandora's holds her staff. The owner, 2026-11-16, chose Thalbern's bow hand for it, at $0.60. His brief has `"holds": { "what": "bow", "hand": "L", "rod": true }`, no bow on his back, and the front sheet. `heldBow` and `weaponIn` (`weapons.ts`) put the bow through the way the rig cuts in that hand, as thick as the rod was, and keep it there at all times, in the game and on this page. A hand made round a rod as one holds a staff has the rod nearly along the forearm. So to aim, the hand is turned by the least amount that brings the bow broadside on to the target, canted up to 30 degrees to the side (`bowAim`). The wrist still bends. This was checked on Wollandora's rod hand with a bow put through it, not yet on Thalbern, whose new model is not built.
- The dodge is a duck behind raised arms, not a roll.
- `models.pose(id, clip, seconds, toward)` holds a move at one moment, for captures.
- The weapons and the arms are done in one place, `packages/stage/src/figures/fight.ts`, which the game's figures and the library's character page both use, so the page shows a move as the game plays it. The page offers every move as a clip for any rigged figure.
- A bow can be in either hand: Shoot reaches out with whichever hand holds it. The clip still turns the body for a bow in the left.
- The owner, 2026-11-16, of the new Thalbern drawing: "he does some weird warping". Drawn to the jaw with the body turned side on, as an archer stands, the drawing shoulder is behind the chin. The arm then rose to 126 degrees from hanging, the elbow 17 cm over the shoulder, folded to 37 degrees. A mesh modelled with its arms 40 degrees down crumples at the shoulder and the elbow at that. Now the body turns half as far and the string is drawn to under the chin: 83 to 90 degrees, the elbow at or under the shoulder, through the whole shot. The hand also no longer flies back after the loose, which raised the arm again.

## Environments

Environments are not generated. They are built from code, and 41 exist.

- A set is a JSON spec under `packages/stage/src/sets/<setting>/<set>.json`: atmosphere, rooms, materials and a list of parts. The builders in `packages/stage/src/builders` turn the parts into geometry.
- A staging under `packages/stage/src/stagings/<adventure>/<encounter>.json` puts a cast and shots into a set. 68 exist.
- After changing a set or a staging: `pnpm stage:check`, then `pnpm stage:plans`.
- Seven sets also carry paintings, projected from fixed camera points. How those are made is in the lab README.

Any set can be seen as built, and a set with a room can be seen as an isometric cut-away:

```
http://localhost:3057/settings/realm-of-myr/assets?env=dragonbone-inn&view=iso
http://localhost:3057/dev/stage-lab?staging=welcome-to-kordavos/the-dragonbone-inn&tier=high&paint=0&iso=45,35,40,17&isolight=1.4,0.3,1.8
```

- `iso=azimuth,elevation,distance,lens`. `asset-library/iso.ts` cuts the two near walls, the ceiling and everything outside the room, and lights the room's own lamps.
- 13 of the 41 sets have a room. Out of doors the ground to keep is given, and parts that roof the people over are left out:

```
http://localhost:3057/dev/stage-lab?staging=welcome-to-kordavos/the-gates-of-kordavos&tier=high&paint=0&iso=-35,35,70,24&isoat=1,10&isobox=-36,-14,36,30&isohide=awning
```

- `isobox=x0,z0,x1,z1`. Everything outside it is cut, the scattered crowd is kept inside it, and the set's own sun lights it.

### A look for a place

A set with a room gets an Isometric view for nothing. A set out of doors gets one when it has a look: an entry in `asset-library/looks.ts` under the set's key. Thirteen sets have one so far. Eleven are marked `play`: the Gates, the festival square inside them, the three places of The Midnight Summons, the four of Covert Cargo and the two of the Marquis Road. The Dragonbone Inn and the wrecked docks have looks that are not played. The Gates' entry is the one to copy for a town by day, and the Valkarr trail's for a wood at night.

| Field | What it is |
|---|---|
| `params` | Switches for every view of the place. See below. |
| `shots` | The Camera pills, in order. Each is `iso: "azimuth,elevation,distance,lens"` and `isoat: "x,z,y"`, the point looked at. |
| `open` | The shot a scene with a cast opens on. Without it, `play`. |
| `figures` | A cast id, and the library character who stands there. A cast member whose own id has a figure needs no entry. |
| `cast` | Cast members added to the scene for this view, written as a staging writes them. |
| `materials` | Changes to the set's materials, for this view alone. |
| `edit` | Changes to the set's parts by id, for this view alone. `null` leaves a part out. |
| `rim` | How much of `figrim` each cast member takes, 1 if not named. A beast's fur catches it all over and glows. |
| `tint` | A colour a cast member's figure is multiplied by, to sit a pale model in a night. The game and the library both apply it. |
| `join` | Other sets that stand in the same world, each with where its middle falls in this one and the part types to leave out. `keep`, a box of this set's ground, builds only what of it stands inside. A joined set comes dressed as its own played look dresses it. The game builds joins as the library does (`joinLook` in `play.ts`). |
| `empty` | Boxes of ground cleared of the set's own crowd: where a joined set's people stand, or doors close. |
| `crowdFigures`, `crowdLibrary` | Who the crowd is, near and far. `crowds.ts` gives them to every look by its set: one list of bodies (`crowds/<name>.json`) and the flat pictures taken from them by `pipeline/crowd-cards.mjs`, so nobody changes face or clothes on the way from flat to 3D. The nearest to the lens stand as models, up to 60, or as many as the scene leaves room for under 285 draw calls and 2.48 million triangles. Mobile stands 6. `lod2` needs an Idle clip, and `lod1` is fetched when somebody stands within 5 m. Anyone on the scene’s cast is left out. A body marked `uniform` is never dyed and may be on the cast too. |
| `people` | Crowd groups the view adds to the set's own, written as a set writes them: the walkers who come through a joined gate. |

- `params`: `isowhole: "1"` keeps the whole set under its own sky, and is what an outdoor place wants. Without it the place is a model on a board, cut to `isobox`. `paint: "0"` turns the painterly pass off. `isolight: "gain,ambient,key"`, `isosky`, and `isolamps` (`x,y,z,strength,reach` and, if not a flame's, a colour, joined by `;`) light it. `isohide` leaves out part types that roof people over. `rings` are the cast ids ringed in gold. `shade` darkens the ground under the crowd. `bloom: "on"`. Four more are for night and for woods, below: `isofill`, `isohaze`, `figenv` and `isoclear`.
- A shot's camera stands at the point looked at, plus the distance along the azimuth and elevation. A negative elevation looks up from below that point: the Gates' `arrival` looks at a point 44 m up the gate from 2.6 m off the ground.
- The first shot named `wide` is the place's base view. A look needs one.
- Open on drama. The owner's call, 2026-11-15: a low, wide view that looks up at the place is "dramatic and great", and a high view looking down at the ground is "underwhelming". Give every place an `arrival` like it, set `open: "arrival"`, and keep a look-down `play` for seeing who stands where.
- The views on people (Everyone, and the staging's own group shots) and the front view of each cast member are worked out, not written. They need nothing in the look.
- To find a camera: open the place, fly to the view, and run `__place.view()` in the browser's console. It answers with the camera as a shot is written, `iso` and `isoat`, ready to paste. `__place.stage` is the stage itself.
- A painted set's paintings are left out of both views, so a painted set shows as built.
- A set built to be painted over is bare where its paintings never looked. Its look dresses it, with switches that are off unless a look turns them on, so the set, its paintings and every other painted set stay as they were. The festival square's entry uses them all. `kordavos-harvest-square-conflict` has the same parts and materials under the same names and can copy its `materials` and `edit` whole. `kordavos-square-dawn` and `kordavos-square-funeral` are built of other parts, tenements on flagstones, and can take the plaster and cobble switches alone:
  - `dress: true` on a `house` (framing, windows and plastered gables on its sides and back, a door, chimney pots), a `stall` (a boarded counter, and a jeweller's trays, rugs and strongbox) and a `dome` (plinth, pilasters, windows, cornices, ribs and a lantern). A row takes it in its `item`.
  - Masonry: `render` on a wall makes it an old lime render, stained and cracked, with brick where it has fallen. On cobbled ground, `worn` pits and mottles each stone and puts moss and straw in the joints, and `dust` says how much of the drifted dust is kept.
  - Cloth: `canvas: true` is sewn canvas, in panels with seams, stitches and folds.

### A wood, and a night

The three places of The Midnight Summons were the first woods and the first night sets to get a look, on 2026-11-15. What they taught:

- A night set carries a light on its camera (`atmosphere.fill`), for the game's close shots. From a wide view it lights the near grass and nothing else, and the place goes flat. `isofill: "0.25"` leaves a quarter of it.
- Light a night with the moon alone, and keep it dark. The first looks pooled moonlight under lamps and kept the trail's two shafts of light. The owner, 2026-11-15: "i don't like the spotlight effect of light, just remove", and "it should be darker in the forest". So no lamps, the shafts left out by the look's `edit`, a gain near 1 and `ambient` at 0.06 to 0.1. `isolamps` still takes a colour, for a place that has a real lamp.
- `isohaze` is the share of the set's own haze a whole place keeps, 0.3 if not given. A night wood's haze is thick at ten paces and a wall from forty: the trail keeps 0.12. The stones keep 0.7, to put distance into the valley and veil the bare far bank.
- `figenv` is how much a figure reflects of its own lit room, 0.55 out of doors if not given. At night that makes a figure glow. 0.12 to 0.18 sits it in the place.
- `figrim: "colour,strength"` is a light from the sky on the cast, strongest at their edges (`packages/stage/src/figures/edge-light.ts`). It shows in the cloth's own colours, so it lifts a figure off a dark place without drawing a line round it.
- A wood seen from above is all canopy, so a look-down `play` shows leaves. `isoclear: "x,z,r;..."` leaves out the trees inside those circles: a tree set by hand is dropped, and a scattered wood keeps clear. Clear the side the views look from and no more. A scatter makes up its number elsewhere, so a few trees move.
- To find which tree is in the way, list the trunks: `__place.stage.footprints.filter(f => f.kind === "circle" && f.height > 8)` in the console gives each tree's place and height.
- The arrival shot does the most. A wood has no gate to look up at, so look up at its tallest thing against the sky: the tallest stone with the moon beside it, the great oak under its shaft of light, the cottage under its oak. Tilt up until the ground is the bottom quarter of the frame.
- `materials` can take the daylight out of grass: lit from above by a lamp, the stones' grass went a lawn's green until its tips were moved toward the moon's colour.
- The views on people know trunks from the engine's footprints, and not leaves: the stage keeps no geometry to test a sight line against. A crown is estimated from each trunk's height (`scene.ts`), and a view with a crown across it is passed over. It is an estimate: a low branch can still cross a face.
- The automatic Overhead view is canopy in a wood. It is left in, since a place may have a clearing.
- The ranger's home is the morning after, by day, though its two scenes belong to the same adventure. The set's own sun lights it, as at the Gates.

### Trees

[ProcThreeTree offline trial](comparisons/trees-ptt/README.md) compares the played cottage with two bark options. Run `sh scripts/bake-ptt.sh` to make the local lab pack.

The owner, 2026-11-15, of the trail: "the trees are of low quality, there must be a better source or approach to rendering these to get triple A quality". A set's trees are built from code, sticks and balls of leaf cards, and under a free camera they read as lollipops.

A look can ask for modelled trees with `trees` (`trees.ts`). All three places of The Midnight Summons do.

- The models are in `public/stage/trees`, with a README of where each came from: twenty shapes of six kinds (oak, pine, ash, aspen, dead, and a sapling and two bushes), grown branch by branch by ez-tree, with crowns of cards that are each a photograph of a leafy twig. That, and real branching, is where the difference comes from.
- The first set was four shapes, and the owner's answer was "the trees are better but there needs to be way more variety". From far off every tree of a kind was one silhouette. Variety has to be in the branching: a broken limb, a one-sided crown, a snapped top, a fork, a lean. Each tree is also turned, tilted a little, and made broader, taller, darker or yellower than its neighbour.
- The set is not changed. Its trees are still built, so the engine keeps their footprints. They are given materials of their own and put out of sight, and a model is stood on each footprint, as tall as the tree it replaces times `taller`.
- Grow forest trees. A model grown in the open is as wide as it is tall, and a wood of those is a roof no camera sees through. The shapes here have crowns that start a third to half way up and are half as wide as the tree is tall. `without` leaves a shape out of a wood, and `leaves` gives a species another's leaf card.
- A sapling's leaves hang at the height of an eye. The stones have none, so the views on people there stay clear.
- `rings` are how far the heavy and the middle weights reach from `near`, where the scene is played. `thin` stands only a share of the trees beyond a distance. `kinds` is the mix, and `hero` names a hand-set tree's shape or kind.
- Shadows are the cost. The near trees throw theirs whole, the middle ones their trunks' alone, the far ones none. A second shadow-casting light (`isolight`'s third number) draws every leaf again: the trail has none.
- The files are geometry alone, and one bark and one leaf material serve a species. About 380 trees in the trail come to 700,000 triangles.
- `tint` darkens leaves for a night (`*`), lightens a species, and greys bark (`bark`).
- Under a canopy the horizon is black. A set's night sky is a bright blue down to the ground, and between trunks it showed as a band of daylight. The owner, 2026-11-15: "it should be almost black as the forest canopy blocks all the light". A look's `atmosphere` changes its set's sky, haze and light from all round: the trail's sky and haze go to black at the horizon, and `isohaze` is raised so the far wood fades into it.
- Run `pnpm stage:sync public/stage/trees` after changing the files.

What it is not: a big-budget game's trees. No free source ships those. Leaves have no light through them, one twig picture serves a whole species, nothing sways in the wind, and by day the bark is still plain. The built bushes and ferns are still the set's own.

Joining the three into one wood was weighed and left alone. The trail's own marks put the stones north up the deer trail and the home south, but no set gives a distance, as the festival square does for the Gates. The Gates' join pays because the arch frames the square. Here nothing of one place shows from another: it is night, the haze is thick, and a hundred metres of trunks stand between. The home is by day and cannot share a sky with the other two. Each set's scattered wood would also plant trees in the other's clearing and river, so every scatter would need its own clearings written. If it is ever wanted, join the trail and the stones only.

## Played in the game

The owner, 2026-11-16: The Midnight Summons is played entirely in the new 3D pipeline, on the site and in the desktop app, hosted and joined. No painted sets and no card figures.

- A look with `play: true` (`looks.ts`) is the one the game plays its set in. The three places of The Midnight Summons have it.
- `components/stage/use-stage.ts` is where both the site and the app make their stage. For a played look it builds the set from the look (`play.ts`, `builtPlay`): paintings left out, the look's materials, sky, haze, cleared ground and part edits, then its light (`iso.ts` with `keepCamera`) and its modelled trees once built.
- The camera stays the game's: its shots, the story's aims and its walls. The library's free camera, rings and views stay in the library. The light's direction is taken from the look's `wide` shot.
- Each cast member whose id is in the adventure's `figures.json` (a cast id and the character who stands for it), or named in the look's `figures`, gets a `figure` in the staging and the stage's `figures` flag is on. That is the game's own figures path, `packages/stage/src/figures/models.ts`. A rigged figure with no clips plays the written ones, blends Walk in while its cast member walks, holds what its skeleton says, flashes when struck and is tipped over when down. `figenv` sets how much of a lit room it reflects. Three or fewer figures stand at full detail.
- One with no figure shows as its card, and the console says who. In The Midnight Summons there is none: its cast is Thalbern, Wollandora and the owlbear, and a hosted game of it seats only Thalbern, since it takes no guest's own hero.
- The site serves figures from the public bucket at `/asset-library/characters/<id>/`. The desktop app bundles every figure its adventures' `figures.json` name, with each `figure.json`, at the same path: `apps/desktop/scripts/build-runtime.ts` copies the library's own files when they are on the machine, else fetches the published ones (`D20_FIGURES_FROM` names another site) and keeps them in `node_modules/.cache/d20-figures`. A figure added to a played look goes into the adventure's `figures.json`, and is synced (`pnpm assets:sync`) before it is played. In development the site serves the workspace's own copy at that path (`next.config.ts`), and sends to the bucket for one it has not built, so a figure just built plays at once: `/dev/stage?staging=the-midnight-summons/owlbear-confrontation&look=play` is the game's stage as the game builds it.
- Staging asset URLs now take `/asset-library/characters/...` beside `/stage/...`.

## The page

`/settings/realm-of-myr/assets` is every character and every place in one page.

- Three tabs: Places, Characters and Images. Places and Characters are grids of cards under the adventure each belongs to, with a search and a filter for what has a 3D figure or an Isometric view.
- Characters are the cast of every staging, each person once, and the player hero looks. A card is marked 3D when its cast id is in a character's `cast`.
- Places are the 41 sets as 34 places. A place keeps its variants together: the inn, and the inn at dawn.
- A character opens as its figure, with detail and clip pills, or as its card. A place opens live in the page, edge to edge, by variant and by scene. Isometric comes first and is what a place opens in when it has one. Stage is the other view.
- Images holds every picture by kind: the setting's own, adventure covers, scene art, maps, portraits, set paintings and backgrounds. They are gathered from `public/stage` and from the setting's data in the data bucket. Nothing is copied: the page shows them where the site already serves them.
- A place's picture is one of its paintings, or else the art of a scene set there. It is not a render of the set.
- The page reads the stagings, the sets and the shelf each time it loads. There is no index to keep.

## Known faults

- Arms are fitted to each body: `rig.py` finds the least angle at which a hanging forearm and hand clear what is at the hip, 7 to 22 degrees, and leaves it on the skeleton for the clips. Lyra's free arm hangs at 7, Garlan's sword arm at 22. Milos holds one hand open to the side, as he was modelled.
- Slung gear follows the hips: a thin thing hanging from the belt line, clear of the leg whose weights it was given. Thalbern's bow had 760 such points. Its tip still drifts a little.
- Milos's staff was on his back on the sheet. His model was made from the front, so he has none.
- Crowds outside Kordavos have no list in `crowds.ts` yet and still repeat 16 mirrored and tinted pictures up close.
- Hands are one bone each. `relaxHands` curls and closes the fingers a little, and the arms still stand out from the body. A hand cannot grip, point or rest on a belt.
- Wollandora is her third model, the one with a hand made round a rod. The first and second are kept at `~/Desktop/d20-asset-library/wollandora-first/` and `wollandora-second/`, on the owner's Mac alone: each sync wrote the next over the last in both buckets.
- Her left arm stands out from her side, held off by the wide sleeve this sheet gave her, and a thin strip of that sleeve sticks out stiff. Her skirt stretches between her legs as they part, and her 1.86 m is measured to the top of her wreath.
- Her rig's report says 512 bones on a point, where 4 is the most there can be. The copies carry 18 joints and move rightly, so it is the count that is wrong, and nobody has found why.
- By day the modelled trees' trunks look like smooth clay. The bark's relief does not show.
- The modelled trees stand still. The set's own swayed.
- The owlbear moves as a person does. See A beast.
- The visitor's camera passes through walls and floors.
- Of 34 places, the Gates and the three places of The Midnight Summons have been looked over in every view. Phones have not been tried.

- The 6,000 triangle copy is coarse up close, with small nicks at the hairline. It no longer tears. It is for a room's distance.
- A figure reflects a lit room of its own in the stage, so its metal does not go dark. This is in the lab's loader only, not the game's.
- A model made from the front alone has an invented back. Branka's has no shield on it.
- The walk is on the spot and has not been scored by anyone but its author.
- Fourteen figures at 59,000 triangles each drop the high tier from 60 to 40 frames a second on an M3. At 6,000 they cost nothing.

## The party

Owner, 2026-11-14: only the party is made in 3D for now. The party is Branka, Thalbern, Lyra, Poppen and Milos the cleric. A brief with `"party": true` is one of them. Everyone else stays a card.

Owner, 2026-11-16: a second Thalbern, his bow hand made round a rod, for $0.60. It is built on the owner's Mac, with the steps under Rebuilding Thalbern.

Owner, 2026-11-15: for The Midnight Summons, Wollandora and the owlbear are made in 3D as well, one model each at $0.60. A second try at either needs a new yes. Both were built that day, each on its first model. The owner then cleared a second Wollandora, for her face and her grip on the staff, and a third, with her hand modelled round a rod: $2.40 in all.

- All five were built on 2026-11-14 for $0.60 each, and each rig's report was clean on its first run. Idle, Walk and Hit play on all of them unchanged.
- At the Gates the scene's own party is Branka, Lyra, Poppen and Milos, and the Gates' look (`looks.ts`) adds Thalbern beside them. Until 2026-12-08 every Welcome to Kordavos staging stood Cassia and Yeva, who are not among its premade heroes, and the look stood Lyra and Poppen in their places.

## Rebuilding Thalbern

The game uses [Thalbern with sculpted hands](characters/thalbern-hand-sculpt/README.md#rebuild). The [hand polish](characters/thalbern-hand-polish/README.md) intermediate is a local trial. Both build on the previous [rigid gear and bow release](characters/thalbern-scabbard/README.md#rebuild), which uses [SkinTokens](characters/thalbern-skintokens/README.md#rebuild), the full seed 17 weight transfer selected in the library. The source for that transfer is [Polished](characters/thalbern-hi3d-polish/README.md#rebuild-locally). Keep both Polished and `thalbern-hi3d` intact for comparison. The independent [Oak and Iron study](characters/thalbern-new/README.md#rebuild) has its own build.

### Historical Tripo build

These commands refer only to the first figure, `thalbern`. Its 2026-11-16 approval covered that run only.

On the Mac, from the repository. The free steps first, and stop before the model:

```sh
cp -R asset-library/characters/thalbern ~/Desktop/d20-asset-library/thalbern-first
pnpm assets thalbern --redo=sheet,joints,face,model
```

`model` is named so the run stops there, saying what it costs. Without it the old model would be rigged again with the new joints, and the figures on disk overwritten. Look at `sheet.png`: the left hand closed round a flat blue rod, no bow on his back. Then look at `joints.jpg`, and at `head-crop.png`, `face.png` and `apose-face.png` side by side. Then pay:

```sh
pnpm assets thalbern --redo=model --pay
pnpm assets:thumbs thalbern
pnpm assets:sync
```

Look at `rig.json` for `holds` and `tunnel`, and at him in the library with the Shoot clip, before the sync. The desktop app takes the new figure at its next `prepare:runtime`.

## A pilot: rigged by Meshy, moved by captured motion

The owner, 2026-11-16, of the rod-hand Thalbern drawing a bow: "now his hand looks merged into his chest". Rig.py's skeleton has 18 bones, one to a hand and none to twist an arm. A mesh weighted to it crumples when an arm is raised past level or folded. And every move here is turns written by hand, judged from screenshots. The pilot tries another way on one figure, `thalbern-pilot`, and leaves Thalbern as he is.

- `pnpm assets thalbern-pilot` paints its sheet (build.ts, free) and stops before the model. Do not give it `--pay`: that is build.ts's model and rig.
- `pnpm assets:pilot thalbern-pilot --pay` (`pipeline/pilot.ts`): Tripo H3.1 on fal, the same quality as now, turned to face as the sheet does (`orientation: "align_image"`), $0.60. Then Meshy's rigging on fal (`meshy/rigging/multi-animation`): a Mixamo skeleton with fingers, and seven clips from Meshy's library of 680, $0.20 and $0.12 a clip, $1.04. A walk comes free. The answers are kept (`pilot-model.json`, `pilot-rig.json`), so running it again costs nothing.
- Meshy sends each clip as its own model. They are merged into `lod0.glb` under the names the game plays: Idle (0), Walk, Shoot (224, Archery Shot), Swing (219, Right Hand Sword Slash), Dodge (158, Roll Dodge), Sidestep (156, Stand Dodge), Hit (178, Hit Reaction), Fall (187, Knock Down). Each plays on the spot: the hips keep their rise and fall and lose their way across the ground.
- The library page shows it at `/settings/realm-of-myr/assets?id=thalbern-pilot`, with its own clips and not the written moves. The game loads a figure with its clips inside through `models.ts` as it is, but no weapon is put in its hands yet (`fight.ts` knows rig.py's bones alone), so it shoots and cuts with nothing.
- Its face is the generator's, without the sheet's paint (rig.py), and it has one detail level.
- A second pilot, `thalbern-rodin` (`"maker": "rodin"` in its brief), is made another way again: Rodin Gen-2.5 on fal (`fal-ai/hyper3d/rodin/v2.5`) from the sheet's front and back, in an A-pose, 50,000 triangles, $0.40. Rodin takes up to five pictures in no set order, so the back can be given without a left. Hyper3D's rigging on fal (`hyper3d/rigging`), a human skeleton and up to ten of its stock clips kept on the spot, $0.20. Its stock is listed for free, and the run without `--pay` picks a clip for each of Idle, Walk, Shoot, Swing, Dodge, Hit and Fall by name and keeps them in `pilot-picks.json`, to be looked over and changed before paying. The rigging does not turn a model to face forward, so the run asks which way Rodin's faces before it pays for the rig (`pipeline/facing.ts`: the boots reach forward of the shins, as rig.py tells it). One not facing +z stops there, with the $0.20 unspent. `--facing=ok` sends it anyway.
- Hyper3D's stock, listed 2026-11-16, is 113 clips for a person: dances, guns and sports, with no bow and no sword. So the picks were made by hand: a standing idle (90), a plain walk (89), a gun fired with both arms raised for Shoot (108), a throw for Swing (64), a fall backward (68), and two more, a fighting stance (Guard, 40) and a point forward (Point, 41). They show a raised arm and a folded one. They are not moves the game could play.
- A third, `thalbern-rodin-meshy` (`"body": "thalbern-rodin"` in its brief), makes no model. The owner, 2026-11-16, of the Rodin figure: "i was expecting to see him shoot a bow and swing a sword also", and Hyper3D's stock has neither. So it takes Rodin's model and sheet from `thalbern-rodin` and pays for Meshy's rig and seven clips alone, $1.04: a figure made this way costs $1.44. `pnpm assets:pilot thalbern-rodin-meshy` says so, free.

- Made 2026-11-16, and seen in pictures from the page. Meshy took Rodin's model as it was: 50,000 triangles, the same three 2048 textures, a Mixamo skeleton of 66 bones under `mixamorig:` names, eight clips. Shoot reads as a bow drawn: the bow arm goes out straight with a closed fist, the drawing hand comes to the chin with its fingers curled, and no arm ends in the chest. Swing reads as a cut, wound up across the face and brought down, both fists closed. Worse: the chest armour flares out under both raised arms, the drawing arm's sleeve swells round at the elbow, and the face is Rodin's still, eyes near shut. Neither hand holds a weapon.

- The sheet's face on a pilot, 2026-11-16, free. Rodin's own face was the route's one weakness: eyes all but shut, bruises for scars. `"face": "close"` in the brief of the sheet (`thalbern-rodin`), then `pnpm assets thalbern-rodin` paints the close head and stops before build.ts's model, and `pnpm assets:pilot <id>` paints it on: `pipeline/paint.py` stands the rigged model where the sheet has it and runs rig.py's own painting, read out of that file, then `face.py fit`, then paints again. The textures go into `lod0.glb` as WebP, the colour 4096 wide: a file of 15 MB became 7. `--redo=face` paints again. Four things were learned on the way.
  - The face alone is painted (`ONLY_FACE`, which paint.py sets and rig.py reads). Painted as rig.py paints its own, everything above the neck that looks forward, the sheet's scarf, beard and quiver landed beside the model's: stubble on the neck, blotches on the arrows. A model from two views has gear of its own, not where the sheet has it.
  - `face.py fit --eyes=painted` keeps each eye as open as it was painted. Fitted to lids that are shut, an eye is a slit.
  - Rodin's mesh comes apart along every edge of its texture layout with a normal to each side, 63 degrees apart at the median, and was lit as flat shards: hair, ears and nose cut from card. `pilot.ts` gives every place one normal (`smooth`).
  - A clip is held over where the hips rest, not where it begins: Meshy's Knock Down begins 1.4 m behind the figure.
- How it reads: from the front the face is the sheet's, scars in place and eyes open (`Shoot-front-6.jpg`). Up close and from an angle the side of the nose is patchy, where one front picture is stretched over a surface that turns away, and the brow still hoods the eyes when the head tips down: the lids under the paint are modelled shut. Rodin's bruise shows at the edge of his right cheek.
- Meshy's clips each stand their own way: Idle, Swing and Hit with the hips turned 50 to 65 degrees, Walk and Shoot square. The game will want each clip's heading taken out.

- The owner, 2026-11-16, stepping through the clips: "the arms do weird things and the chest seems slightly concave or flat instead of more filled in". Both were the rig and the clips, not the model, and both are answered in `pilot.ts` for a figure Meshy rigs, free.
  - The chest. At rest it is as deep as Tripo's Thalbern. Meshy's Idle tips the chest 25 degrees off how the figure was modelled and its Walk 10, on a spine Meshy set with a kink in it, and a breastplate tipped forward reads as hollow. `upright` turns the chest back by one turn for the whole clip, 85% of the lean (`UPRIGHT`), at the first joint of the spine. The head and upper arms keep the way they pointed, and the breathing and the stride stay. Shoot at its start is the model as made, to judge the others by.
  - The sword cut. Meshy's Right Hand Sword Slash begins in a wide crouch with the chest 56 degrees over and the arms hung out (the owner: "this looks bad"). It crouches and rises as it goes, so one turn for the whole clip will not do: `upright` takes 55% of each frame's own lean out. The cut starts nearer upright with the chest open. The legs keep their wide bend, which is the clip's own.
  - The shoulders. The mesh is one skin, plates and sleeves together, and Meshy shares the top of each shoulder between the collarbone and the upper arm by degrees: 92% of a pauldron's points were pulled by both, and the cap went after the arm as a wing. The quiver went too. `plates` makes the share steep on top of the shoulder (`PLATE`), so the cap is the collarbone's and the lames the arm's. The cap holds its round and the quiver stays on his back. The chest plate under the cap still fans a little toward the sleeve when the arm goes far back. Taken lower, to 16 cm under the joint, the sleeve met the chest in a row of teeth.

- Clips from a free library, 2026-11-16. The owner, of Meshy's sword cuts and idles: "i don't know about any of these. let's look into other options." Quaternius's Universal Animation Library 1 and 2 (quaternius.itch.io, CC0 on every tier) are free in their Standard tier: 42 clips each beside a rest pose, as GLB, with and without root motion. `pipeline/retarget.ts` plays one on a figure Meshy rigged, and `"borrowed"` in a brief names which, each by the name it is played by. `thalbern-rodin-meshy` has ten beside Meshy's eight, under names that begin with Q, to be judged side by side on its page.
  - What the free tiers hold that the game plays: Idle_Loop, Sword_Idle, Walk_Loop, Jog_Fwd_Loop, Sprint_Loop, Roll, Hit_Chest, Hit_Head, Death01, Sword_Attack and Spell_Simple in the first. Sword_Regular_A, B and C with their recoveries, two combos, Sword_Block, Sword_Dash and Hit_Knockback in the second. No bow in either, and nothing for a beast.
  - Its skeleton is not Mixamo's: 65 bones of Unreal's names (`pelvis`, `upperarm_l`), each lying along another axis, at rest with the arms straight out. So no turn is copied bone to bone. Each of the figure's bones is turned as far as the library's has turned in the world since its rest, from a rest of the figure's own in which its arms and legs point as the library's do. The trunk is not lined up: there the two skeletons only place their joints apart.
  - How they read on Thalbern, in pictures from the page: the idle stands upright with the chest full, the walk is a walk, the sword attack winds up and lunges, the roll goes over, the death ends flat on the ground. No stoop to take out, and no wide crouch.
  - Mesh2Motion (github.com/Mesh2Motion/mesh2motion-app, its models, rigs and clips CC0 and its code MIT) has 234 clips on the same skeleton, one to a file under `static/assets/human/animations`, and among them what the free tiers lack: a bow drawn, held and loosed (`bow-pull`, `bow-pull-hold`, `bow-release`), dodges left, right and back, strafes. Its `bow` is a bow of greeting, hands together, and no shot. Its files are packed with meshopt and keep their turns as 16-bit numbers to be scaled, so they are read through a decoder and element by element: read raw, every bone span and the figure left the picture. On Thalbern the draw has the bow arm straight ahead and the other hand drawn back 90 cm from it at the shoulder, and the loose throws that arm on back. He shoots the way he faces, where Meshy's archer shoots across his body.
  - The owner, of the borrowed clips: "a little better except for the hands look garbled, the loose is a little weird looking". The hands were the copying. A finger curls about the line across its knuckles, which is the hand's own, and a hand lined up by its forearm alone had its palm a part turn off the library's: the fingers of a fist closed sideways through each other. A hand is now lined up whole, by the way its fingers run and its palm faces, and each finger by the way it points. The loose was the clip: `bow-release` is little more than where the drawing arm is thrown to, held. A borrowed clip can now be parts of clips one after another, each cut by seconds and eased into over three frames, and Q Shoot is the draw to 1.5 s and then the release.
  - Then the fists themselves: "the hands look weird on Q Walk where they look stubby and a little garbled". The library's mannequin stands and walks with its fists shut, and a generated hand's fingers are thicker and one skin with the palm, so shut as tight they sink into it. A finger now goes a fifth of the way from how the figure's own was modelled toward how the library's is held (`CURL` in `retarget.ts`): the hand hangs half open with its fingers apart. Half way was still a fist. A weapon's grip is another matter, to be set on the hand that holds it.
  - The borrowed clips play on Hyper3D's rig as well, whose 52 bones carry Mixamo's names without the prefix: `thalbern-rodin` has eight of them. So a figure need not be rigged by Meshy to move: Rodin's model at $0.40 and Hyper3D's rig at $0.20 is $0.60, where Meshy's rig cannot be bought without a clip and makes it $0.72. Which rig bends the armour better is not yet judged: `plates` is applied to Meshy's alone.
  - Another game does this at the other end (github.com/marginsystems/the-lost-storm, MIT): every body is built on Quaternius's own skeleton, so a clip wants almost no fitting, and what fitting there is is done as the clip loads (`src/render/clip-fit.ts`), as a change from the rest pose. It warns when two rests differ by over 12 degrees: it was not made for a figure that rests with its arms 40 degrees down, which is what lining the rests up first is for here. Its `ASSETS.md` also lists Quaternius's packs of animals and monsters with their clips, CC0, which is where a beast's moves might come from.
  - To fetch them: each pack's Standard zip from its itch.io page at no charge, and its `Unreal-Godot/UAL1_Standard.glb` or `UAL2_Standard.glb` put at `asset-library/moves/ual1.glb` or `ual2.glb`. Mesh2Motion's folder of clips goes at `asset-library/moves/m2m/`. The sneak, `kimodo/low-creep`, is made by `asset-library/pipeline/kimodo.py`, whose header says where its clip is. They are not kept in git. `reclip.ts` beside it swaps one clip in figures already built.

- The arms measured, 2026-11-16: `pnpm assets:arms <id> [clip,clip]` (`pipeline/armcheck.ts`). It poses the skinned mesh at every frame of every clip and reports, for each arm, how far the elbow bends, how high the arm is raised from hanging, and how far the worst hundredth of the skin's edges over the upper arm, the forearm, the hand and the shoulder is stretched and crushed. The limits are from MengTo's game-dev-combat-animation skill (github.com/MengTo/Skills, MIT), found on rigs with nothing to twist an arm: an elbow between 10 and 152 degrees, no arm past 105 degrees from hanging, skin stretched at most twice and crushed to no less than a third.
  - Forearms and hands are inside the limits in every clip, on both rigs.
  - The shoulder is where it fails, and the upper arm with it, in every move that acts: stretched 3 to 5 times where the arm meets the trunk. The mesh is one skin, armour and sleeve together, and there are no bones to twist an arm. Standing and walking pass.
  - Not a collarbone left behind. The library's clips lift the collarbone as the arm rises, and were that turn dropped the whole lift would land on the shoulder joint. It is carried: measured on its parent since rest, at its most over a clip, the library's `clavicle_l` and `clavicle_r` turn 16 and 6 degrees in the sword cut and 18 and 23 in the bow draw, and the figure's `LeftShoulder` and `RightShoulder` the same to the degree.
  - The borrowed clips ask less of the arms than Meshy's: its Archery Shot raises the drawing arm 131 degrees and stretches the upper arm 2.8 times, where Mesh2Motion's draw raises it 86 and stretches it 2.1.
  - Hyper3D's rig and Meshy's measure alike: 22 and 24 over a limit in the same eight clips.
  - Where an arm was modelled resting on something, the two are one skin, and the join is drawn out in a sheet as the arm lifts. `pipeline/unfuse.ts` cuts them apart below the armpit. Film it before you keep it. Of the twelve figures tried on 2026-12-31 it was kept on Thalbern alone, whose elbow was joined to his scabbard. The count of faults fell by half or more on all twelve, but on film it tore the cloaks of Silas, Aelar, the elf fighter and caravan guard B, parted the sleeves of the two Covenant men, and opened small holes at the ribs of others.
  - It caught a fix that made things worse. `plates` as first written held the pauldron's cap and crushed the skin under it to an eighth, in a walk. It now takes a quarter off the arm's share on top of the shoulder: a walk passes again, the quiver still stays on his back, and the cap goes a little after the arm.
  - The same skill on a bow: anchor the drawing hand under the jaw, keep that elbow 6 to 8 cm under the arrow, and stand side-on, since the hips' turn is what kept the drawing shoulder from being crushed. Mesh2Motion's draw anchors at the shoulder, 15 cm lower, and its drawing shoulder is crushed to a fifth. To try when the bow is in his hand.

- The legs measured, 2026-11-24: `pnpm assets:legs <id> [clip,clip]` (`pipeline/legcheck.ts`), the arms' check for the legs, taken from a guide to rigging generated figures in Blender. It poses the lightest copy at sixty frames a second and reports how far a planted foot slides in a clip the figure stands in, how far the skin goes below the ground it stands on at rest and at which bone, how far a looping clip's last frame is from its first, how far a knee bends behind the line from hip to ankle, and how far the hips rise and fall. Distances are at the brief's height, as the game shows the figure. The limits are 2 cm for a slide, the floor and a knee, 1 cm for a loop's seam: two pixels at the size the game shows a figure.
  - What it found, on the fourteen figures on disk: every walk is slower than the game moves it. The game plays each walk as a stride of 1.2 metres a second (`STRIDE` in `packages/stage/src/figures/models.ts`). The walks go 0.75 to 1.02, so a planted foot skates 11 to 30 cm a step. Poppen's goes 0.38 and the owlbear's 0.35, and theirs skate 65 and 35 cm.
  - Feet go through the floor in most clips that act: in Thalbern's Swing the front boot's toe goes 12 cm under, seen in a close render in headless Blender, its sole cut flat by the ground. Dodge and Fall put the back 18 to 21 cm under, which a figure lying down shows.
  - A beast with no `LeftFoot` bone, the Forest Drake, is not measured.
  - Walks and sneaks measured another way, 2026-12-31: by the ball of the foot, only while it is down and going back. Before, a low foot swinging ahead counted as planted, so each sneak read about half as fast as it is and the game played it twice too fast. `pnpm assets:legs <id> --write` measures the two speeds again and keeps them in `figure.json`. Runs and sprints keep the speeds chosen by eye.
  - The game now holds a planted foot where it lands (`packages/stage/src/figures/foot-lock.ts`). The check gives the slip as the clip has it, and with the foot held. The second has the 2 cm limit.
  - `assets:legs`, `assets:arms` and `assets:weapons` exit 1 when anything is over a limit.
  - A knee at first was judged by the way the toes point, and a raised leg with its foot pointed down read as bent backward. It is judged by the way the thigh faces.

- The weights read, 2026-11-27: `pnpm assets:weights [id] [--where]` (`pipeline/weightcheck.ts`), before any clip plays. It counts points no bone moves, points that lose a fifth of their pull or more because three.js reads only four bones a point, points out past a shoulder joint pulled by the other arm, and limb and trunk bones that move nothing. Points past a hip joint pulled by the other leg are counted and do not fail: a robe, a coat or a cloak shares them so it does not tear. `--where` gives how high those points are. Adapted from `weight_report` in scenario-labs/skills (`skills/dcc/blender/scenario-blender-rigging`, MIT). Its mirror check is left out, since a generated mesh is not symmetric point for point.
  - What it found, on the 21 figures on disk: no point unweighted, and no arm leak. Elf Fighter, Silas, both Wollandoras and the wolf have points that lose 24 to 30% of their pull. The Rodin owlbear's Neck moves nothing.
  - The leg leaks are on figures in long coats and robes, between the shins and the hips: Elf Fighter, Aelar, Wollandora (Hi3D) and Silas, 4,600 to 7,200 points each, pulled up to 39% by the other leg.
  - Seen in the walk the same day, in headless Blender, as rigged and with the other leg's pull taken off those points. On Silas they are his belt pouches and grappling hook, and the two walks look alike. On Elf Fighter they are the scabbard and the coat's skirt: taken off, the scabbard swings out with the thigh in mid-stride, and as rigged it hangs from the belt. The sharing is what holds slung gear still, as `rig.py` does for its own figures, so a leg leak stays a count and not a fault.
  - The fail line for lost pull, a fifth, was set from this first run: at a tenth, single points failed on figures that look right. It has not been checked by eye.

- Joints that pinch, 2026-11-27: `pnpm assets:arms` now also measures each elbow and wrist, and `pnpm assets:legs` each knee and ankle (`pipeline/pinch.ts`). At every frame it cuts the flesh about the joint into eight rings and compares each ring's spread across the limb with its spread at rest. Under 0.4 is a fault: the ring has been wrung thin. Over 1.5 is marked and not a fault. Adapted from `deformation_report` in scenario-labs/skills, whose measure, the distance to the bone's line, fell on the inside of every bend and failed nearly every clip at its limit of 0.85.
  - The limits were set by eye from close renders in headless Blender. Thalbern (Rodin)'s right wrist in Combo, at 0.30, is wrung to a thin neck at the cuff: the arm check's crush passed it, at 2.9 against 3. His elbows at 0.45 to 0.59 and his knee at 0.76 bend as they should. Wollandora (Hi3D)'s right hand in Idle, at 0.20, is torn into spikes: the arm check's stretch had caught it too. Lyra's knee in Sneak, at 0.34, is a deep crouch with a heavy crease behind it.
  - A swelling over 1.5 was a knee in a coat or a robe every time it was looked for (Aelar, Elf Fighter, Silas, Wollandora): the hem swings out from the leg. Thalbern's left knee swells to 1.6 where his scabbard's tips hang against it.
  - On the 21 figures on disk, the collapses are mostly wrists in the cuts, the shots and the falls: every Thalbern in Shoot and Combo, both owlbears in Fall and Claw Hook, Reinhard in Swing. Of the figures the game plays, `wollandora-rodin` has none.
  - Thalbern's drawing wrist, the same day. In Shoot his right hand rolls 212 degrees on the forearm as he draws. The roll bone (`rolls` in `pilot.ts`) takes 0.75 of at most 110 of it, and the wrist was left the rest, wrung to 0.37. Giving the roll bone more made it worse: skin shared between two bones half a turn apart is drawn in to the line between them, and at 180 degrees the wrist fell to 0.18 and the elbow with it. A hand rolled past 160 degrees on its forearm is now turned back to 160 (`TURN_BACK`), in every clip of every figure as it is built. `thalbern-hi3d` was rebuilt with it: his wrists in Shoot and Combo keep 0.58, his hand turned back by 52 degrees at most, its back to the cheek as he draws, as seen in close renders. The other figures take it when next rebuilt.

- Weapons in hand measured, 2026-12-05: `pnpm assets:weapons [id] [clip,clip]` (`pipeline/weaponcheck.ts`) mirrors `hold.ts`'s right-hand seating against the baked `arming-sword/lod0.glb` (and dagger) on `lod2.glb` at 30 fps. It checks palm-skin-to-grip clearance at rest (`<= 10 mm`), blade-to-forearm angle (`60°..110°` at rest and in guard/idle, `30°..135°` in active strikes), blade-through-body clipping (`0` blade samples `> 5 mm` inside non-hand body triangles via dual-ray parity), and blade floor clearance (`<= 20 mm`).
  - First sweep across all 19 local sword figures: `thalbern-hi3d` passed all 5 clips cleanly (`palm +3.6 mm`, `rest 90.9°`, `0` clips, `0 mm` floor). Every figure still playing the untrimmed `Sword_Attack` (`aelar`, `elf-archer`, `elf-fighter`, `halfling-wayfarer`, `poppen-hi3d`, `poppen-hi3d-bright`, `reinhard*`, `silas`) plunged 14 to 38 cm through the floor at `0.5 s`. Real body-clipping catches: `half-orc-ranger` clips `RightUpLeg` in `Block` (19 mm) and `Combo` (35 mm) and `LeftForeArm` in `Stab` (9 mm); `dwarf-warden` clips `LeftArmHalf` in `Combo` (20 mm). Bulky-gloved figures (`reinhard-jerkin`, `reinhard-kaftan`, `half-orc-brawler`) sit 12–16 mm buried in the palm, while `thalbern-rodin` floats 26 mm off it.

- Mesh parity & clip rig gates, 2026-12-11 (adapted from `img2threejs`, Apache-2.0):
  - `pnpm assets:mesh [id] [--json]` (`pipeline/meshcheck.ts`) runs deterministic 3-ray parity with 2D spatial bucketing to catch folded-through self-intersections on closed meshes and pairwise inter-mesh penetration (with `allowedPairs` and `minDepth` filtering).
  - `pnpm assets:clips [id] [--json]` (`pipeline/clipcheck.ts`) verifies four rig gates with honest `unevaluated` reporting when prerequisites are missing: every visible mesh node is skinned, every clip produces real vertex displacement across sampled frames (no silent clips), looping clips return within `2°` per joint and `2% H` hip drift at `t = duration`, and no undeclared joint scale channels are present.
  - `node --import tsx lab/stage-art/repaint.ts interior <baseline.png> <render.png> [--from=0] [--to=1]` (`interiorDiff` in `lab/stage-art/gen.ts`) measures height-banded mean absolute luminance difference strictly inside the shared foreground silhouette (for example `--from=0 --to=0.19` for a standing figure's head/face).

- Garment transfer, rest-pose baking & face morph QA, 2026-12-20 (adapted from `scenario-labs/skills`, MIT):
  - `pipeline/rig_qa.py` (tested headless in `pipeline/test_rig_qa.py`) adds Blender 5.x helpers for wearable equipment and facial rigs: `robust_weights` / `transfer_weights_robust` (SIGGRAPH Asia 2023 distance+normal-gated transfer with Laplacian weight inpainting and 4-bone WebGL capping), `garment_depth` (per-pose penetration depth relative to rest), `apply_pose_as_rest` (bakes posed rest meshes while preserving all shape keys and modifier order), and `shape_report` / `split_shape_lr` / `mirror_shape_key` (detects empty, mis-cased, or wrong-side morph targets and splits/mirrors facial shapes across `X=0`).

- The owner's choice, 2026-11-16: Rodin's body on Hyper3D's rig, moved by the free clips. `thalbern-rodin` is that figure. Its brief borrows a clip for each name the game plays (Idle, Walk, Shoot, Swing, Dodge, Sidestep, Hit, Fall) and four more, and a brief that borrows has the rigger's own stand-ins taken out, keys and all: the file went from 7.0 MB to 6.0. `plates` is not applied to it: on Hyper3D's weights it changed 3,862 points and the count of faults by one. Next, weapons in his hands, and the bow drawn to the jaw with the hips side-on.

- Weapons in his hands, 2026-11-16: `packages/stage/src/figures/hold.ts`, for a figure with finger bones under Mixamo's names. `fight.ts` stays as it is for the figures rig.py rigged: there a hand is one bone and a clip is written turns, so the weapon stands on an open palm and the arms are put where a shot wants them afterward. Here the clip is a whole move and the hand has fingers. The sword or bow is seated across the palm under the knuckles, the fingers close round it while it shows, a bow stands upright along the line from the drawing hand to the holding one once it is raised, and its string goes back with the drawing hand until the clip looses it (1.5 s into the borrowed Shoot). The page uses it for any figure with such hands. On `thalbern-rodin` the sword shows in Swing, Combo, Block and Sword Idle and the bow in Shoot. Not done: the drawing hand still anchors at the shoulder and not under the jaw, the hips are not side-on, there is no arrow, and the game does not use it yet.

- The owner, 2026-11-17, of the weapons in his hands: "the bow and sword look plain". They were a tube, a box and a flat blade, made to prove the grip. Mesh2Motion's CC0 props were rendered and are cartoons, a toy beside this figure. So the two were made again in code (`weapons.ts`), which every figure shares: a blade of six faces with a flat down its middle that draws in to a point, a guard that rises to ball ends, a grip bound under leather, a wheel pommel. A bow of shaped limbs that thin to horn tips turned forward, a bound grip, a string of two lengths with thickness, and an arrow on it while it is drawn, with a steel head and three feathers, gone when it is loosed. Generated models of his own bow and sword, about $0.40 each, are the next step up if these do not serve.

- The shoulder, two free things tried, 2026-11-17.
  - The bones' shares spread over a wider band about each shoulder (`spread` in `pilot.ts`, each point taking some of the mean of its neighbours' shares). It does not cut the stretch. On `thalbern-rodin` the skin where arm meets trunk was stretched 4.3 times in the bow shot and 4.9 in the sword cut before, and is after, at a reach of 0.16 m and 8 passes. Wider and more stretched it further: 6.7 times in the cut at 0.24 m and 32. What it does help is crushing: the worst of the cut went from an eighth to a fifth. The light setting is kept. The count of faults is 31 either way. So the stretch is the one skin, a pauldron's rim joined to the sleeve under it, and no sharing of weights undoes that.
  - The worst frames seen as the game shows them: `thalbern-rodin` stood in The Midnight Summons' last scene at the set's play shot, held at the six moments the measure calls worst. He is about 160 pixels tall on a screen 900 high, and five centimetres of skin is four pixels. Nothing of the stretch can be seen. The limit of twice was found on another rig seen close, and on ours it is a close-up's fault.
  - To see a figure there: `/dev/stage-lab?staging=the-midnight-summons/back-home&tier=high&look=play&figure=thalbern:@thalbern-rodin::Shoot`.

- Hyper3D's other skinning, tried 2026-11-17 for $0.20: `thalbern-rodin-shell`, the same Rodin model rigged with `skinning_method: "shell"`, which fal describes as "smooth weights on the visible mesh", against the "core" the pilot asks for. It is far worse, and is kept only as the record. Measured as the rigger left both (`--spread=off`): where arm meets trunk the skin is stretched 44 times in the bow shot and 59 in the sword cut, against 4.3 and 4.9. Standing still it is stretched 7 times, against 1.2. Forearms and hands, inside every limit on core, go over on shell. 65 faults over the twelve clips against 31. In pictures the chest breaks into shards in Swing and Shoot: skin bound to a bone it lies near and not to the one it belongs to, as an arm hung beside a body invites. Spreading the shares does not mend it (62 faults). Core stays.

- A helper bone at each shoulder, 2026-11-17 (`helpers` in `pilot.ts`, on the Hyper3D figures). `LeftArmHalf` and `RightArmHalf` are the arm's own bone at rest, children of the collarbone, and turn half as far as the arm in every clip: their keys are written into each clip, so no player has to know of them. What the arm held is theirs at the joint and less with every step down the arm, the arm's own again at the elbow. `--helpers=off` builds without them.
  - Measured on `thalbern-rodin`, the same edges before and after (`pnpm assets:arms thalbern-rodin --parts=<the build without>`): where arm meets trunk the skin is crushed half as far, 2.8 times from 5.3 in the sword cut and 3.7 from 7.0 in the bow shot. It is stretched a little less: 3.9 times from 4.6 in the cut, 3.8 from 4.3 in the shot. 30 faults over the twelve clips from 31. Shares of the turn from 0.35 to 0.65 and reaches from a third of the arm to past the elbow all came within that.
  - The stretch that is left is not at the shoulder. `pnpm assets:arms <id> --where` says where the worst hundredth lies: two or three edges, all under the joint by some 15 cm, in the armpit, where the arm hangs against the ribs at rest and the mesh joins sleeve to side. The count the pilot has been steering by is those edges. No sharing of weights and no bone parts skin the model made as one.
  - By eye the plate over the shoulder sits a little higher and rounder in the sword cut. The cut still reads as awkward, and that is the build of the model: Rodin made him with shoulders 20 cm through on an upper arm 23 cm long, and arms 48 cm from shoulder to wrist where a man of 1.82 m has some 60. Meshy's rig puts the same joints within a centimetre, so it is the model and not the rigging.

- The sword cut, chosen again, 2026-11-17. The owner found the cut awkward with and without the helper bones, so every free sword clip was copied onto `thalbern-rodin-cuts`, a figure kept to choose by, and measured. Quaternius's `Sword_Attack`, the cut until now, is a wide lunge that lifts the sword arm 115 degrees. Its `Sword_Regular_A`, `B`, `C`, `Sword_Dash` and `Melee_Hook` lift it 114 to 167. Two of Mesh2Motion's stay under the limit of 105, both at 87: `one-hand-slash-combo`, two cuts made standing, and `dagger-stab`, a thrust from a guard. `thalbern-rodin` now plays the first as Swing and the second as Thrust. Where arm meets trunk the skin is stretched 1.7 times in the new Swing against 3.9 in the old, and the figure's faults over its clips are 23 from 30. A clip named "Cut" and more shows the sword on the page (`hold.ts`).

- The owner's verdict on the cuts, the same day: Quaternius's `Sword_Attack` is the best of the eight, and the slash and the thrust are lame. It is Swing again and Thrust is gone. A cut is chosen by eye: the measure says which clips the skin survives, not which are worth playing. `pnpm assets:arms <id> <clip> --trace` says where each upper arm points through a clip: in this one the sword arm is out to the side and 99 to 108 degrees up from 0.4 s to 0.9 s.
- Two more checks of the shoulder, 2026-11-17.
  - The height of the joint. `--shoulder=<cm>` moves each shoulder joint up or down with the skin bound as it was. On `thalbern-rodin`, with the helper bones, in the sword cut: as rigged the sword arm's skin is stretched 2.9 times and where it meets the trunk 3.9. 3 cm higher, 3.4 and 4.7. 3 cm lower, 2.5 and 3.6. 6 cm lower, 2.4 and 3.5, and the other shoulder crushed 4.8 times from 2.4. So higher is worse, as the guide that found it says, and Hyper3D's joint is not too high by enough to matter: 3 cm lower is a tenth better by the measure and no different to the eye. It stays where it was rigged. The middle of the arm's skin at the joint lies within a centimetre of the bone, and Meshy put the joint within a centimetre of the same place.
  - Shares by part. There are no parts to keep apart: the mesh is one piece, 24,958 places all joined, and by the colour of its texture the leather plates cover the arm from above the joint to six tenths of the way to the elbow. The plates are the upper arm's skin. `spread` already smooths only between points an edge joins, never across a gap.

- The cut's arm eased, 2026-11-17 (`ease` in `pilot.ts`, a brief's `"eased": { "Swing": 85 }`). An arm is kept from being raised past a limit in a clip, coming to it gently from twenty degrees under, and the forearm and hand come down with it. In `thalbern-rodin`'s Swing the sword arm was raised 115 degrees and is now raised 83 at most (`--trace`). The skin is little better for it: where arm meets trunk it is stretched 3.7 times from 3.9. `thalbern-rodin-cuts` keeps the cut as it was, as "Cut now", to look at beside it.

- The model split into parts, 2026-11-17 (`pnpm assets:parts thalbern-rodin --pay`, Tripo's segmentation on fal, about $0.40: fal lists its price by the unit and not the units). It does not part the plates from the sleeve. 17 parts came back in one GLB, every triangle kept (49,996) and every part textured: head, scarf, quiver, belt, a pouch, two scabbards, trousers, boot cuffs and boots each their own. The right arm is one part from the plate over the shoulder to the wrist, plate and sleeve and bracer together, and the left arm is one part with the chest. So the split is by thing and not by layer, and what the shoulder wants, a plate apart from the sleeve under it, is not in it. Filling the holes under parts (Tripo's part completion, $0.50) was not bought: there is no part to fill under. `pilot-parts.json` keeps the answer and `pilot/parts.glb` the model.

- The bow drawn to the jaw, 2026-11-17 (`draw` in `pilot.ts`, a brief's `"drawn": { "Shoot": { "until": 1.5 } }`). Mesh2Motion's draw, copied, ended with the string hand at the chest, 23 cm under the head and 32 cm out to the side, and the arrow lying 20 degrees across the body from the mark. Now the bow hand is 20 cm higher and the string hand 26 cm from where it was, at the corner of the jaw, and the arrow runs beside the jaw to the bow hand, 3 cm lower at its head than its nock.
  - The drawing arm is set from its elbow: straight back from the shoulder and 12 cm under the arrow, so the arm is raised 102 degrees at the full draw, inside the limit of 105, and 108 after the loose. The hand is where the forearm then reaches the arrow's line: with arms this short that is by the ear and not at the chin, and the elbow is bent 150 degrees, where it is capped. The bow arm is raised 103.
  - What is set beside the face is the knuckle the nock is drawn from (`hold.ts`), 9.5 cm out from the middle of the head and level with its joint, which on this figure is the line of the chin. Set by the wrist the arrow ran through the cheek, as the owner saw: the knuckle lies 7 cm inside the wrist of a hand drawn up like this.
  - Each frame takes a share of the one turn that makes the full draw. Bending every frame to reach on its own swung the elbow over the shoulder, 154 degrees up, as the hand passed it.
  - The skin by the measure: the shoulders are as they were, the drawing shoulder stretched 2.2 times and crushed 3.7. The drawing forearm is crushed 3.3 times at the elbow, from 1.9: the cost of the deeper bend.
  - Not done: the hips turned side-on. They face the mark and the chest is turned 66 degrees from them, as the clip has it. The shoulder's skin hangs on the arm against the chest, which is side-on already, so turning the hips would not help it, and would turn the feet on the ground through the draw.

- Weapons in the game's scene, 2026-11-17. A figure that brings clips of its own and has fingers is armed by `wield` (`hold.ts`) in the game's loader (`models.ts`) and in the stage lab's (`figures.ts`), as the page arms it: bow in hand through Shoot, sword through Swing, nothing in Idle, seen from the play shot of The Midnight Summons' last scene. `__lab.figures[castId].held()` says what is held and how far from the hand. Two faults were found on the way. A weapon was seated under the figure's root in the world's own measures, so a figure already stood at its spot on a stage carried it as far from the hand as the spot is from the stage's middle, metres off: it is now handed straight to the wrist. And a clip held in the lab at once after another still showed the first, the ease between them never run: a held clip now shows whole. What is left of bringing the figure into the game: a cast member whose figure it is (`cast` in its brief), its moves named in the staging, when each blow lands (`STRIKE`), and its files in the public bucket (`pnpm assets:sync`, the owner's to say).
- Thalbern in the game, 2026-11-17. The owner: "add him, the owlbear and Wollandora all into the game and just go for it". `SHIPPED` now stands `thalbern-rodin` for the cast member `thalbern`, and its brief has the cast id, so the library shows it as Thalbern. The figure rig.py made stays as `thalbern`, and the gates' look still names it. `PLAYS` names his clips: Idle, Walk, Hit, Fall, Swing for a blow, Shoot for a shot and Sidestep to get out of the way (the roll, played on the spot, goes nowhere). The cut lands at 0.4 s, where the sword hand is fastest (22 m/s), and the shot at 1.5 s, where the string is let go. The loader (`models.ts`) takes `lands` from the figure's spec before `STRIKE`, and leaves such a figure ungraded, as it leaves rig.py's. `pilot.ts` now makes `lod1.glb` and `lod2.glb` too (20,000 and 6,000 triangles, textures 1024 and 512, by meshoptimizer): the desktop app bundles the middle one and a crowd stands in it. Seen in the game's own loader, the owlbear scene's standoff: standing, the cut and the shot both turned on the owlbear, sword and bow 11 cm from the wrist. Not seen yet: a hit, a walk. His files were synced the same day, and the deployed site serves them.
- A staff for a figure with fingers, 2026-11-17. Wollandora's model is made empty-handed, as before, and her brief's `holds` is left on the skeleton by `pilot.ts` ("staff:R:2.1" on the hips, as rig.py leaves it). `carry` (`hold.ts`) stands the staff by props.ts's measures: planted on the ground, the arm bent to it over whatever the clip did with that arm, the hand turned thumb uppermost, the fingers closed, the bone between arm and trunk kept half way. As its bearer falls the arm goes back to the clip and the staff is let fall beside them. The game's loader, the stage lab and the page all stand it. Tried on Thalbern's skeleton, since hers is not made: standing, a dodge and a fall in the game's loader, and the page. Two faults found on the way. The loader measured a figure's height with what was in its hands, so a staff, and a sword put away in the hand that holds one, made him 15% smaller: it now measures without them. And weapons are seated before the staff, since they want the hand as it was modelled. Not seen: the staff in her own hand, which is smaller, and under her sleeve.

- Wollandora in the game, 2026-11-17. `SHIPPED` names `wollandora-rodin` for her: Rodin's model from the front view alone, so her back is the generator's own, and Hyper3D's rig ($0.60). Her sheet is the older figure's, which paints her right hand closed round a short blue rod (build.ts `rod`), so the model came with the rod in a fist and not empty-handed as the note above says. Three things followed, all free and all in `pilot.ts` for any brief with `holds`. `unrod` cuts out every face the texture colours blue, as rig.py does, and leaves the rod's line and width on the hips as `tunnel`, with ":rod" on `holds`. `unblue` gives what blue is left beside it the colour of the skin, and takes the lilac the rod cast out of the hand: after the face is painted, since that brings the textures in again. And `strays` finds a point the rigger left out of the skinning, which the file gives wholly to the hips: one on her fingers drew a spike 40 cm long from the hand as the arm moved. Thalbern has none. In the game, `carry` (`hold.ts`) reads the way through (`wayThrough`): the staff goes where the rod was and along it, as wide as the rod, and the fingers are held as modelled. The rigger laid her finger bones straight through the fist, so closing them tore the rod's faces apart and would bend the fist wrongly. Seen: four sides and the hand close on the page, her six clips, and in the game's loader at the rescue standing, in a sidestep, hit and fallen with the staff let fall. Not seen: a walk across the stage, her Cast played by the game (nothing asks for it), and her hand from inside, where the cut leaves the fist open to the staff. Her hair is silver behind and blonde in front: the back is the generator's reading of the brief, the front the sheet's.

- The owlbear in the game, 2026-11-17. `SHIPPED` names `owlbear-rodin` for it: Rodin's model from the front and back views, rigged by Hyper3D to the human skeleton ($0.60), so the borrowed clips play on it. The fear was a man in a suit. Standing straight it is one (Idle, Walk), so the game plays the hunched pair, Idle Heavy and Walk Heavy (ual2's Zombie_Idle_Loop and Zombie_Walk_Fwd_Loop), and Claw (ual2's Zombie_Scratch): the right paw winds up for half a second and comes through at 20 m/s at 0.6 s, which is its `lands`. Claw Hook and Roar are in the file and nothing plays them. A figure with no face painted on kept the generator's textures as PNG, 13 MB of its 18: `thin` now packs them as a painted figure's are, and lod0 is 7.5 MB. Seen: four sides and every clip on the page, and in the game's loader at the standoff standing hunched, the swipe at 0.6 s toward Thalbern, hit, and fallen. Not seen: a walk across the stage, and the swipe from close, since the standoff's camera is far and the wood is dark. It has fingers, so the loader seats a sword and a bow in its paws and keeps them hidden: nothing asks an owlbear for either.

- Thalbern from Hi3D, 2026-11-19 (`thalbern-hi3d`, `"maker": "hi3d"`): Hi3D v3.0 on fal (`hitem3d/hi3d/v3.0/multi-view-to-3d`) from the sheet's front and back, each given by name, $2.10 at `2048quality` with texture and PBR, and Hyper3D's rig after it, $0.20. Three things about what comes back, all handled in `pilot.ts` for any brief. It is 1 unit tall where Rodin's is a person's height, and the steps after the rig reach by centimetres, so `sized` makes points, bones, bind and clips as many times larger as its brief's height asks. The rigger returns three points to every triangle, 600,000 for 105,000 places and 49 MB: after `smooth`, like points are made one (`weld`). Its textures are 8192 across, a third of a gigabyte each on a graphics card: `thin` keeps none wider than 4096, and `paint.py` paints at 4096. Its colour has no light in it and its metal is only on metal, but leather comes with a roughness of 0.6 and reads wet: a brief's `gloss` (0.5 for him) is the share of its gloss a figure keeps where it is not metal. The painted face used to stop whole at a depth behind the nose, a ragged step on the cheek: it fades out over the last 3 cm (`rig.py`, `back`), for every pilot figure painted again. Judged blind beside Rodin's: `scorecards/thalbern.md`.

- Thalbern in the game is Hi3D's, 2026-11-19 (the owner: "muh better! let's use the new one"). `SHIPPED` names `thalbern-hi3d`, synced the same day. Rodin's stays as `thalbern-rodin`. lod0 is 11.8 MB and 200,000 triangles where Rodin's was 5.8 MB and 50,000.
- [Thalbern’s hand sculpt](characters/thalbern-hand-sculpt/README.md) is the reference for [finishing new hands](pipeline/hero-hands.md). The four-view generation experiment remains optional.
- [Thalbern (Opus 5.6)](characters/thalbern-opus/build/README.md) is a trial made with no paid model or rig, 2026-12-21. He is on no adventure's cast.
- [Townswoman](characters/townswoman/build/README.md) is a background figure made the same way in under an hour, 2026-12-21, and compared with the paid `townsman`. She is on no adventure's cast.
- [Oak-Warden](characters/oak-warden/build/README.md) is the second background figure, 2026-12-22, made from the shared scripts and [the guide for extras](pipeline/extras/README.md) written while he was built.
- Thalbern's sixth finger, 2026-11-23. The owner: "somehow thalbern got too many fingers". Hi3D modelled each hand with five fingers and a thumb from a sheet with four, and Hyper3D hung two on the ring finger's bones. The build now takes a fifth finger off (`sixth` in `pilot.ts`, `--sixth=off` to keep it): down to the knuckles, splitting the web it shares with its neighbour, the wound plugged in skin colour and smoothed, the fingers beside it drawn in. Judged at rest and in every clip, both hands, in Blender. A hand with four fingers is left alone. To see a hand's fingers, colour each point by the finger bone it hangs on most: the extra shows as a second finger of one colour, or one of none.
  - The owner, of the sword cut at 0.4 s: "why does the figure look so rubbery like gumby", "pay attention to the hand position and the elbow position". Measured, and the same on Rodin's figure, so it is the clip on this skeleton and not the model: the sword arm's elbow is 19° from straight and bent 10° backward and 16° to the side, the forearm stood rolled 103° on the upper arm, the hand is rolled 135° from how it was modelled and the wrist bent 31°, 67° at 0.6 s. The limbs do not stretch, the knees bend as knees, and the skin crosses an elbow or a knee over the same 10 cm on both models.
  - Mended: the roll. The library's skeleton has bones along the forearm for it and a rigged figure has one, so the whole of it came at the elbow. `rolls` (`pilot.ts`) takes the forearm's roll about its own length out of every clip and gives it to the hand, which stays where it was in the world with what it holds, and adds a bone in each forearm that takes three quarters of the hand's roll, up to 110°, with the forearm's skin hung on it from none at the elbow to all at the wrist. The elbow now has 0° of roll in every clip. `--rolls=off` builds without.
  - The hands and the elbow, the same night (the owner: "(o) and (p) together, then (q) if the cut still reads wrong").
    - The sword hand. The game closed every finger by the same three angles from how it was modelled, and seated the grip 3 cm out of the palm: on a hand with slender fingers that is a small fist made under the hilt, with the hilt lying on top of it. `hold.ts` now lays each finger round the grip (`round`): seen from the side a finger is three bones and the grip a circle, the first bone leaves the knuckle along the line that touches the circle and each joint turns the next bone onto it. What a finger was modelled closed by is taken off. Both models' hands close on the hilt, and the bow hand on the bow.
    - The other hand. `hang` (`pilot.ts`) closes each joint of each finger, in every clip, by what it lacks of a hand at ease (22, 30 and 18 degrees from the knuckle out): Hi3D's fingers by up to 27 degrees. `--hang=off` builds without.
    - The elbow. `elbows` (`pilot.ts`) keeps an arm near straight bent 12 degrees at the least, the way an elbow bends, and takes most of its lean to the side out, with the hand facing as it did. The sword arm went 28 degrees past straight in the cut. An arm folded more than 60 degrees is left alone: the dodge's are folded right up. `--elbows=off` builds without.
    - Judged blind after these, on the cut alone: 1 of 2 for the move, the joints and the grip each. "Does the cut still read wrong? Yes": the blade is behind the hand as the blow is counted, the move ends with its tip at the floor and the head bowed, and "that fault belongs to the move itself".
    - The eight cuts tried again, on this body with these mends (`thalbern-hi3d-cuts`, `/settings/realm-of-myr/assets?id=thalbern-hi3d-cuts`, six frames of each in `~/Desktop/thalbern-before-after/audition/`). Ranked blind by letter, out of 6: `Sword_Regular_A` with its recovery ("Cut A", an overhead wind-up and a diagonal cut down) 5.0, `Sword_Attack` ("Cut now") 4.5, `Sword_Regular_B` 3.5, `Sword_Dash` and the slash 3.0, `Sword_Regular_C` 2.0, the stab 1.5, the hook 1.0. The judge: the first is "within a judge's noise" of the second, which "has the best visible strike frame of any cut" and "loses only on the floor-scraping finish and the crouched end pose", and both are "clearly better than everything" below. The owner chose `Sword_Attack` over these by eye on 2026-11-17, and half a point does not overturn that: Swing is not changed. When each cut's sword hand is fastest, for `lands`: now 0.38 s, A 0.25, B 0.27, C 0.65, Dash 0.33.

- Hyper3D Low Poly, 2026-11-23 (`thalbern-hi3d-low`, `"low": { "faces": 10000 }` in its brief, `hyper3d/lowpoly/mesh-to-3d` on fal, $0.20). It lays a new mesh over Hi3D's model and bakes the old textures onto it, at 4096 (`resolution: "High"`), before Hyper3D rigs it ($0.20 more). The brief takes `thalbern-hi3d`'s model, so nothing else is paid.
  - `face_count` is 10,000 at the most, and it counts triangles: 9,938 came back in quads. Asked for 25,000, fal answered HTTP 422 and charged nothing.
  - Seen from the library's views at lod0 against `thalbern-hi3d` (200,000): in full figure, the bow shot and the sword cut the two are hard to tell apart. Up close the hair is cut in planes, the arrows in the quiver are a lump, the ears come to points and there are dark seams under the scarf. Our own 6,000-triangle copy of Hi3D's (`lod2`) is far worse up close: a face of flat facets and a smeared texture.
  - The rig and every mend ran on it as on Hi3D's mesh, and no sixth finger was found. Its lod0 is 5.7 MB where Hi3D's is 11.8 MB.
  - Not shipped. The owner, 2026-11-23: "low poly loses too much at close ups. lets go with (e)": Low Poly makes the whole model of a crowd figure or an extra, someone the camera never comes close to. The cast keep Hi3D's mesh, and their lighter copies stay our own.
- Wollandora, the owlbear and Covert Cargo's cast, 2026-11-19 and 20 (the owner: "do the same thing for wollandora and the owlbear, then document the process and do all the characters for covert cargo"). Nine models, $2.30 each. The way is written up under The way a shipped figure is made now. Pictures of each beside its card and its sheet: `~/Desktop/d20-hi3d-figures/<id>-sheet.jpg`.
  - `wollandora-hi3d`: not shipped. Her face and hair are sharper than Rodin's. Her sheet is of the front alone, so the back is Hi3D's own, a plain dark cloak. And her bell sleeve is carried by the forearm: with the arm bent to her staff it stands out across her chest as dark sheets. Three things were found in it and mended for every figure (`pilot.ts`): cloth hung on finger and hand bones (`fingersOnly`), a fist closed further by `hang`, and the forearm's roll swinging what hangs under it. The sleeve itself is not mended. `SHIPPED` keeps `wollandora-rodin`.
    - Shipped 2026-12-07, the owner's say ("a plus b"), with her face in a texture of its own (Faces, above). The Midnight Summons' `figures.json` names her. She is the shelf's elf druid in place of `wollandora-rodin`, and a saved hero is moved over from it (`RETIRED_STOCK_3D_IDS`). Her brief took Rodin's Sneak, Run and Sprint. Not published until `pnpm assets:sync wollandora-hi3d`.
    - Not mended, and seen at the stones: the sleeve, as dark sheets across her waist from the staff hand.
    - Her weight, mended the same day (the owner: "(e) and (g) now"). 197,000 triangles where Rodin's has 50,000 took the stones' shots from 2.28 to 2.72 million on the high tier, over the 2.5 that `stage-verify` allows. Her brief now says `"most": 100000`: her `lod0` is 99,996 triangles, the face's 2,916 untouched, and every shot at the stones is 2.42 to 2.46 million. Up close the braid is a little softer and nothing else tells. The owlbear fight, with two Hi3D figures, was at 2.55 before her.
    - The owlbear fight, the same night (the owner: "h"). With her lighter it was still 2.51 to 2.58 million in six of its seven shots. `owlbear-hi3d` now says `"most": 100000` too: 100,000 triangles of 200,000, thinned whole, since a beast has no painted face to keep. Every shot is 2.26 to 2.38 million. Its face and chest at both weights are in `~/Desktop/d20-hi3d-figures/cast-faces-2026-12-07/`, and nothing tells them apart.
  - `owlbear-hi3d`: shipped 2026-11-20, the owner's say. The head is sharper, eye and beak and feathers. The body is slighter and paler than Rodin's and has lost its scars. `SHIPPED` names it, and `owlbear-rodin` is kept beside it. Seen in the game's own stage beside Rodin's, at the fight (`/dev/stage?staging=the-midnight-summons/owlbear-confrontation&look=play`): it stands broader, and in the hunched stand its face points at the ground and its eyes do not show, where Rodin's amber eyes do. Rodin's has light painted into its colour and the eyes glow by it. A lit eye or a head held higher in Idle Heavy would mend it, neither tried.
    - Mended the same day, the owner's say ("keep the new one and fix it"). Its head's skin was the head bone's by a third (Rodin's by four fifths): `crown` gives it the head, 25,045 points. `chin` lifts the face 25° in Idle Heavy, Walk Heavy and Claw, from 47°, 59° and 77° under level. `lit` lights its amber eyes, 9,262 texels at 3 times their colour. A hit's flash is now added to what a figure gives off of its own (`models.ts`, `glow`). Seen at the fight beside Rodin's and beside itself as it came: the face and both eyes show, the tufts stand up. `~/Desktop/d20-hi3d-figures/owlbear-in-game/before-after-beast.jpg`.
    - The lift alone, tried first at 35° and at level, moved the face by almost nothing: that is what showed the skin was not the head's.
  - Thalbern's cut, the owner's say 2026-11-20: "keep the current cut, but end it before the crouch and floor scrape". Swing is `ual1:Sword_Attack@0-0.44 > ual1:Sword_Attack@1.0-1.53~8`, 1.03 s for 1.53. The blade is level at the waist at 0.43 s and in the floor at 0.46. It stops at the waist, stays a moment and comes back to guard: `~N` after a part eases into it over N frames, slow at both ends. The blow still lands at 0.38 s. Cut at 0.40 and 0.43 with the usual three frames, the blade went up and came back without a stroke. `~/Desktop/thalbern-before-after/after-6/cut-before-after.jpg`, and `Cut trimmed` on `thalbern-hi3d-cuts`. The six other sword figures still play the whole clip.
  - Not published yet: `thalbern-hi3d` and `owlbear-hi3d` as rebuilt. The site's game plays the bucket's copies until `pnpm assets:sync thalbern-hi3d owlbear-hi3d`.
  - Covert Cargo: `lyra-hi3d` and `poppen-hi3d` from the sheets their older figures were made from, and `reinhard`, `silas`, `elf-fighter`, `elf-archer` and `aelar` from new sheets. `PLAYS` names what each plays. All seven are in `SHIPPED` since 2026-11-21, and the adventure's four places are marked `play` (`looks.ts`), so the whole cast stands as figures in every scene. Those looks keep each set's own light and haze.
  - Made and looked over: Lyra, Poppen, Reinhard and Silas. All four are the card's person, with the face, the coat or the cloak and the gear, and each holds the sword in a closed hand. Poppen's sword is a grown man's, long for a halfling 1.06 m tall. Silas's cloak has a hole the size of a hand in its back, in the model as it came: 196,940 triangles of the 200,000 asked for.
  - `elf-fighter`, `elf-archer` and `aelar` waited a night: the fal account ran out as the first of them was asked for (`HTTP 403 ... Exhausted balance`), with $13.80 of this batch's $20.70 spent and nothing charged for the three. Made 2026-11-20 with balance on the account, $6.90, each in about eleven minutes. All three are the card's person. The fighter's back has two shields, a small one over the large: the back sheet's. A lock of the archer's hair lies across her right eye in a close-up, modelled so. She and Aelar cut with a sword neither carries: the archer has a bow and Aelar a dagger at the belt.
  - Published 2026-11-20: `wollandora-hi3d`, `owlbear-hi3d`, `lyra-hi3d`, `poppen-hi3d`, `reinhard` and `silas`, 500 MB. Every figure of this batch and `thalbern-hi3d` has a `thumb.webp`. The three elves and every thumbnail followed the same day.
  - 2026-11-22: Reinhard's coat was a trench coat of the twentieth century: wide lapels, a storm flap, welt pockets. `reinhard-kaftan` is him in a collarless leather kaftan with toggles and a belt, from a card painted again (`scripts/stage-standees.ts`). `reinhard` stays, as his earlier version. A garment of another shape is another model: paint on the old one cannot make it.
  - 2026-11-23: the owner liked neither coat. He chose from eighteen paintings of the same man in other clothes, made for nothing with the image tool before any model was paid for (`design/stage/refs/reinhard.jpg` is the one chosen). `reinhard-jerkin` is him in a studded green-black jerkin over an embroidered rust tunic, and Covert Cargo's `figures.json` names it. Nothing hangs from it, and it rigged clean the first time. Choose the clothes from paintings first: a model of clothes nobody wanted is $2.30 gone.

- A figure no staging's cast stands for, as both pilots are, is listed on the page under Not in a Scene (`library.ts`). Before that, `/settings/realm-of-myr/assets?id=thalbern-rodin` opened nothing. A sync would publish it with the rest: leave the pilots out of one, or take their `figure.json` away first.
- Hyper3D sends its clips back under their stock names and in the stock's order, not the order asked for. They are renamed by stock name.
- `fal()` (`lab/stage-art/gen.ts`) writes each job's answer address to `lab/stage-art/raw/generations.log` as it is sent, so an answer that was paid for and lost to a dropped poll can still be fetched.
- Not tried: a model made from several views by Tripo. fal's `tripo3d/h3.1/multiview-to-3d` reads its pictures in the order front, left, back and right, so a front and a back cannot be sent without a left. Neither fal's nor Tripo's docs say whether "left" is the figure's own left. Tripo's own API (`openapi.tripo3d.com`, a separate key) takes views by name, and rigs to Mixamo, VRM, Unity or Unreal skeletons for $0.25 (`/v3/animations/rig`).
- Prices, 2026-11-16: fal's pages for each endpoint. Tripo H3.1, image or multiview: $0.20 without texture, $0.30 standard, $0.40 HD, and $0.20 more for detailed geometry, so $0.60 as the pipeline asks for it. Meshy rigging: $0.20, and $0.12 a clip. Hyper3D rigging on fal: $0.20, with beasts, but it wants the model facing +z already. fal has no Tripo rigging.
- Mixamo's own site rigs and animates for free, but has no API, and its terms forbid handing out the raw character and animation files. This library serves its models publicly, so it is not used.

## Not built

- A fall and a talk clip. A roll.
- Blind scoring of looks and movement (`workflow-score-to-target`).
- A home for shipped figures. About 5 MB a character is too heavy for git at 120 characters.
- Props, and monsters that do not stand as a person does. An upright beast goes through as it is (A beast), and a beast on four legs through Hyper3D Low Poly and its quadruped rig (the Forest Drake).
- A heavy walk for a beast. Its Claw and Roar are written, but it still walks as a person does.
- Looks for the other outdoor places. 23 of the 41 sets have neither a room nor a look, so they have no Isometric view.
- The three places of The Midnight Summons joined into one wood, as the Gates join the festival square. Not done, on purpose: see below.
- Any place but the Gates, The Midnight Summons, Covert Cargo and the Marquis Road in the game. The inn and the wrecked docks have looks, not marked `play`.
- Overboard over the triangle budget: three figures at full detail on the river set, 2.85M triangles for 2.5M.
- The owlbear's Roar played by the story on its own.
- Running a step from the page itself.
