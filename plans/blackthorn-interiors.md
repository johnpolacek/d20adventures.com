# Blackthorn Mansion interiors

Build five layouts for the six existing set IDs. Give both ballrooms the same architecture, crowd system, lights and working curtain. Keep one upstairs corridor. Build the missing rooms beyond its doors as close views within their encounters. Keep the checked-in routes, footprints, cast marks, lenses and cuts. Rebuild the visible house wherever the current geometry falls short.

The first review is a playable sequence. Walk in from the [grounds](blackthorn-grounds.md), watch the bard, reveal the drake, see Thaddeus fall and follow the assassin through the east doors into *The Chase*. If the player cannot recognize the balcony from both sides or can see the cage early, fix that before furnishing the private wing.

## One house through the night

Follow the [Myr art direction](../content/settings/realm-of-myr/art-direction.md) and [mansion description](../content/settings/realm-of-myr/adventures/welcome-to-kordavos/locations/blackthorn-mansion.md). Carry the pale stone, black iron and gilt of the entrance through to white veined marble. Let the chandeliers break into long, soft reflections under the dancers. Leave the middle of the floor clear enough to see a hood cross it later. Frame the stage with deep crimson velvet. Give the painted vault enough relief to hold the upward camera.

Repeat the twisted black tree in a circle on door fittings and stair rails. Hang the Asterian gold eagle and sunburst on navy over older Valkaran oak and antler carving. Upstairs, pass from polished stone into quieter carpet, paneling and worn hardwood. Below, let the same stair finish in damp granite and hand-forged iron. Reserve Drakovan marks for the archive. Keep lettering out of the art.

Match the east doors, rail profile, moon direction, hedge and warm spill to the [finished grounds](../asset-library/scorecards/environment-review.md#blackthorn-grounds-17-december-2026). Use the 5.4 m gallery height and the rope landing as common measurements. Render just the exterior visible from inside. Leave the grounds build alone.

## Build in this order

1. **Record Original.** Run `pnpm stage:brief` for all six full IDs below. Save the openings, camera paths, performance and plans with cast. Start from [checked-in sets](../packages/stage/src/sets/realm-of-myr) and [stagings](../packages/stage/src/stagings/welcome-to-kordavos). The old mansion and halls scripts rewrite several rooms and contain stale cast data. Keep a switchable Asset Library preview with a stable ID and `play: false` for each set. Share structure through a mansion builder in `playedSet`, dress by staging in `builtPlay` and clean up on scene change.
2. **Prove 28, 31, 37 and 38 together.** Finish one column bay, a chandelier, the floor, dais, curtain and balcony at gameplay distance. Test the 16 staged figures plus 26 background guests in 31. Show matched Original and preview frames, a replay from the covered stage through the escape, and an overhead view. Settle crowd density, concealment, route clarity and frame cost before repeating bays.
3. **Finish 29 and 30, then the stairs and wing.** Test speakers against the crowd. Block both landings and the full corridor before detailing the doors. Prove the inside of Astrid's room, the desk, the tapestry and the bottle mechanism with the actual interaction states before making final props.
4. **Play the branches.** Start at 27. Stay through the song or slip away in 31. From 32 take each stair, cross between wings, enter 35, visit 36 and backtrack. Return to 37 willingly, when caught and when time runs out. Exercise the shorter song after two searches. Try immediate pursuit and staying with Thaddeus in 38. Check the handoff to 39 each way.

## Camera and story contract

All IDs start with `realm-of-myr/blackthorn-`. The 11 [encounters](../content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters) have 75 authored views today. The first camera in each row opens the scene. Count new interior views separately.

| Encounter | Set and views | What has to read in play |
| --- | --- | --- |
| 28. Inside the Ball | `ballroom` 7 | `ballroom` leads from masks across marble to the covered dais. Keep west refreshments and gems accessible. Check the ceiling in `vault` and the east doors in reverse. |
| 29. The Blackthorns | `ballroom` 8 | `astrid` and `thaddeus` separate faces from gilding as masks come off. Check the version without Astrid. Keep the conversation framed without an empty speaker shot. |
| 30. The Lady and the Bishop | `ballroom` 8 | `seraphina` and `bishop` share a cooler east alcove with warm light on the lowered masks. Keep musicians visible beyond. Use matching figure variants where available. Never float a second mask over illustrated faces. |
| 31. A Distraction | `ballroom` 8 | `stage` stays guarded and covered. Read Aelindor's entrance from the far doors in `aelindor`. Cue his arrival on the elf's appearance. Let the room turn toward the music without a spell effect. |
| 32. Through the Halls | `stair-hall` 4 | `hall` must distinguish family, master and cellar routes at a glance. Light the upper portraits in `gallery`. Give `down` real descending treads that match the cellar reverse. |
| 33. The Ranger's Quarters | `corridor` 4 | `astridDoor` ends the portrait walk in carved branches and animals. No guards. On entry, cut inside to pelts, maps, trophies and a desk, then bow, chest and bookcase. The pivot shelf conceals a shallow chimney niche for the M.A. journal. |
| 34. The Lavish Corridor | `corridor` 6 | `thaddeusDoor` faces the east master door on the same 30 m walk. Frame two guards against conquest tapestries. Check both `guards` and `guard` and remove the sentries on return to 33. |
| 35. Thaddeus Blackthorn's Private Chambers | `study` 5 | `study` sets a cold harbor window against the east hearth. Rake firelight across the scabbard, cabinet idol and mahogany desk. Keep ordinary papers outside the locked drawer. Behind the tapestry give the private study its own cot and law books. |
| 36. The Wine Cellar | `wine-cellar` 7 | `cellar` looks between two banks of casks. Keep the bottle ordinary even in `farRack`. Show the latch, then the small archive only as discovered. Check `stair` for footsteps, Clive and Mira, and their departure. |
| 37. The Speech | `ballroom-drake` 9 | `stage` opens closed. Pull velvet back on “a curtain is drawn back”. Check iron, creature and floor shadow in `drake`. Eamon's illusion must still appear if the drake died or was lost. Stage silent Seraphina at the back and let her slip out once. No assassin yet. |
| 38. Death to the Murderer | `ballroom-drake` 9 | `stage` retains the reveal. Time the hood, blade, `fall` and scattering guests. Keep the run clear through the columns to `balcony` at the east doors. Show the rope only on escape. No Seraphina. |

## What drives a reveal

The current Speech set loads with its curtain already gathered and its drake on stage. Even the earlier ballroom contains a cage. Build a closed curtain with real folds and side returns. Suppress hidden objects, labels, hotspots, shadows and reflections until their cue. Check free orbit and Isometric too. Rebuild the settled state on direct load, skip, reduced motion and reentry.

Extend the [Stage scenery cue](../packages/stage/src/stage.ts) and [desktop playback](../apps/desktop/src/stage-play.tsx) to handle independent intro beats. Bind interactions to explicit [saved encounter state](../packages/gm-core/src/sheet/hazards-state.ts) for the turn being shown. Supply historical state for replay and hosted viewers. Never infer success from player or GM prose. Unknown state stays closed.

- **Astrid.** The staging ends at a locked door. Add explicit door and niche outcomes, a bounded interior and camera marks inside encounter 33. Preserve the encounter clock and party. No passage behind the shelf.
- **Thaddeus.** Separate `desk-lightning-ward`, `desk-drawer-lock`, `mahogany-desk-drawer` and `blackthorn-ledger` from `tapestry-hidden-door` and `private-study-door`. A detected or disarmed trap does not open a drawer. Show lightning only if sprung.
- **Cellar.** Distinguish `hidden-alcove-latch`, `bottle-latch`, `vault-lightning-ward`, `vault-lock`, `drakovan-vault-door` and `drakovan-archive-ledger`. Wait for the warning and each hero's action before the actual staff arrival. The intro never calls their names. On alarm Mira leaves first, then Clive.
- **Across rooms.** Any of three searches can set `mansion.foundJournal`. It cannot select which prop opened. Likewise `mansion.foundAlcove` cannot unlock the vault. Test finding each clue first, failing, leaving and returning. Never place the Key of Ilmarin, the Oath Stone or a route to the tunnels here.

Resolve two content conflicts before changing rules or routing. The hall prose describes one stair up and one down. The plan and hotspots give two upward approaches and a separate descent. Keep all three destinations and recommend matching the description to the plan. Astrid's door calls for DC 15 in the hotspot and main notes, but DC 13 in the Sneak advice. Recommend aligning the advice to DC 15. The renderer should only see the outcome.

## Light and materials

Follow [Lighting an interior](../asset-library/README.md#lighting-an-interior). The two ballrooms have room bounds and eight point lights each. The other four sets lack room definitions. Fit enclosed volumes and unobstructed reflection probes before dressing. Treat the balcony as exterior. Check the threshold in motion for light leaks and exposure jumps.

Use `interiorLighting` with one to three cached shadow lights per active room and at most ten active lights including the probe. Aim the three ballroom chandeliers down the center at z = 3, −7 and −17. Let the hall chandelier pick out tread edges, the corridor pair skim carved doors, the hearth rake the desk and cellar torches catch the hoops. Check bounced color, contact shadows and reflections on marble, glass and dark armor. No global daylight indoors.

Reuse the kit first. Test grain direction, end grain, bevels and roughness under moving light on one door, desk corner and barrel. Check Patch before sourcing anything missing and use the [prop workflow](../asset-library/props/README.md) for signature pieces. Instance repeated parts. Prioritize near surfaces and silhouettes. Keep illustrated NPCs visible and record figure gaps separately.

## Acceptance and promotion

- **Art.** Score `ballroom / astrid / stage` (28, 29, 31), `hall / down / gallery`, `astridDoor / thaddeusDoor / guards`, `study / desk / cabinet`, `cellar / farRack / stair` and `stage / fall / balcony` (37, 38). Also inspect every opening, revealed interior, speaker, reverse and midpoint. Freeze matched High targets with cast at device scale 2. Check alignment, whole frames and three native crops each. Lock two to four critical features per shot including source, pool, shadow and reflection. Get approval before spending credits.
- **Judging.** Aim for the grounds' 9/10 standard. Require at least 8/10 on every scored frame and every critical feature passing. Score shape, materials, lighting, detail and close-up separately. Follow the [dream loop](../.agents/skills/stage-dream-loop/SKILL.md) for independent blind comparisons, preservation and the five-round limit. Keep Original on ties. Record misses even if a preview wins.
- **Runtime.** Compare matched empty and populated shots. Require a blind win without a slowdown. Measure Original, preview and ordinary play with cast. Run `pnpm stage:verify --set=realm-of-myr/blackthorn-ballroom --look=play --alternative="$BUILD" --interior --tiers=balanced,high --min-fps=12` for each fitted preview, then repeat with `--motion`. Omit the override for defaults and the interior check for unfitted originals. That is 300 checks per build before added cameras. Require 12 FPS, at most 300 calls and 2.5 million triangles, cast light at least 45 and no shader errors. Check three, four and five heroes.
- **Release.** Check preview plans and sight lines separately. Follow the [live comparison](../asset-library/README.md#building-a-live-comparison) in Stage and Isometric. Switch twice after moving. Promote the two ballrooms together. Regenerate plans and run `stage:plans:check`, `stage:check`, `stage:director`, Stage and desktop tests and checks, Kordavos bridge and state tests, `typecheck` and `packages:check`. Verify a cold Balanced desktop package with its look manifest and assets, then all 11 scenes at ordinary `look=play`. File camera sheets, targets, best frames, scores and performance in the [review](../asset-library/scorecards/environment-review.md). Only then mark the [adventure checklist](welcome-to-kordavos-3d.md).
