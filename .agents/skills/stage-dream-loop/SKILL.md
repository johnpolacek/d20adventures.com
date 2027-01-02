---
name: stage-dream-loop
description: Build, rebuild or art-direct a finished 3D game environment in D20 Adventures. Use for any plain request such as “Build the Old Standing Stones”, “generate a 3D environment for the inn”, “make the forest scene” or “try a fresh river pier”. Find its story and cameras, iterate against painted targets in the game renderer and deliver a live Asset Library comparison. Also use for a dream loop, a visual score target or closing the gap between a set and its reference.
---

# Stage dream loop

A picture of the finished set is the target. Build toward it, have someone who did not build it score the gap, and go again.

The idea is from [achimala/dream-loop](https://github.com/achimala/dream-loop), fitted to sets built in `packages/stage`. The scoring habits are `workflow-score-to-target`, beside this skill. Read `packages/stage/AGENTS.md` first.

Use the loop for a built environment, including one with old paintings still in its spec when the game uses `play: true`. For a scene that actually plays as a painting, see “Painted sets” in `lab/stage-art/README.md`.

## A plain request is enough

John does not need to write a brief. Take the place from the request and start. Ask only if no place is named or the name fits several. Anything else in the request outranks these defaults:

- **Build id and label:** the model you are running as, such as `opus-5.6` and “Opus 5.6”. If that id is taken for the set, add a number. Label the current version by the model that made it.
- **Variants:** build every variant of the place, such as a pier with and without its boat, so they match. If a neighboring set seen from it would look inconsistent, tell John and ask before rebuilding it.
- **Signature features:** keep the ones named in the set brief and its source pictures in `references/`.
- **Which plays:** a rebuild of a place already in play stays a preview until John compares the two, even when it wins.

## Phase 0: Concept exploration (brand-new environments)

When inventing a brand-new environment that has no existing set, encounter art, or reference brief (such as a standalone arena or a creator's own adventure location), **do not jump straight into 3D blockouts**:

1. **Generate 3–4 distinct concepts with GPT Image (`pnpm exec tsx scripts/paint.ts <out.png> 3:2 "<prompt>" [reference...]`).** It paints through Codex on a ChatGPT subscription. Save them to a named folder on the Desktop. Vary the architecture, biome, lighting hour, and tactical layout (cover, sightlines, elevation) while staying grounded in D20 Adventures' illustrated 5E / Baldur's Gate 3 fantasy tone. Frame each from an elevated tactical three-quarter gameplay camera so both the arena floor and landmarks read clearly.
2. **Present the concepts side by side and let the user choose.** Name each direction plainly (place, mood, tactical features) and stop for the user's pick (or combination) before writing any 3D geometry or staging.
3. **Carry the chosen concept into round 0.** Use the winning concept as the set's reference art to design the layout, cover, and lighting, build round 0 with the cast in place, paint the camera-matched target plate from round 0, and run the dream loop below until every shot reaches 8+/10.

## Start from a place name

1. Run `pnpm stage:brief "Old Standing Stones"` from the repo root with the requested name. It lists the story files, set, stagings, openings, cast and cameras across adventures, including package-only scenes. Resolve ambiguous titles by setting and adventure. Use the full set id if needed.
2. Read the listed art direction, adventure, location, encounters and stagings. Read the set brief if listed, such as [Old Standing Stones](references/realm-of-myr/old-standing-stones.md). With no brief, derive the purpose, continuity and reveals from the story. Read [Building the next environment](../../../asset-library/README.md#building-the-next-environment) and the comparison instructions below it.
3. For a fresh interpretation, study the original layout, current structural data, camera paths and neighboring scenes first. Keep the competing build's art, implementation, renders and scores out of the design and judging rounds. Develop a distinct concept, then register your own first pass for round 0. Aim for the richness of illustrated 5E fantasy art in live 3D. Replace any geometry, materials, lighting or effects that hold it back.
4. For a place already in play, build a separate interactive 3D version in the Asset Library. Keep the current default during the loop. For an explicit refinement of an existing version, iterate on that version.
5. Check the story hotspots and close camera views for props that need custom work. Reuse existing assets first. For new or revised props, apply the [hero prop workflow](../../../asset-library/props/README.md#choosing-the-source) automatically. Finish local Blender work before starting the capture server and browser. Check the baked swaps in every affected shot.
6. For a live interior, follow [Lighting an interior](../../../asset-library/README.md#lighting-an-interior) before round 0. Name the light source and the surface it reaches in each target. Include the pool, cast shadows and room reflections in the critical features. Use the interior check for the relevant shots.

Work on `main`. Leave other sessions' edits alone. Report blocked repository access immediately. Follow the repo's Patch and Blender instructions. Targets painted through Codex, the default, need no asking, since the ChatGPT subscription covers them. If Codex is out of usage, a target painted with Nano Banana 3 needs no asking either, since John approved those on 2026-12-28. Ask before any other paid service or external generation credits. Continue work that needs no credits while waiting.

## What outranks the target

- Preserve landmarks, routes, collision, cover, cast marks, facing, movement, staging, lenses and cameras. Keep the writing, rules, reveals and discovery conditions intact.
- Regenerate plans with `pnpm stage:plans` for set, staging or played layout changes. Run `pnpm stage:check`, `pnpm stage:plans:check` and `pnpm stage:director`. These check the game default. Check the alternate layout against the same plan and sight lines separately. A failed round is not scored.
- Each shot with the cast must hold at least 12 FPS within 300 draw calls and 2.5 million triangles. Use `scripts/stage-verify.ts` for measured results.
- Frames are judged at device scale 2, whole and as native-pixel crops. A whole frame shown small hides blocky models.
- Measure what can be measured: drift, frame rate, calls, triangles. The judge scores only the rest.
- A set's loop changes that set and its own builder. Trees and other shared builders also stand in painted sets, whose paintings were made over them, so a gap in one is reported and not fixed here.

## Setup

Reuse a running dev server when available. Otherwise start `pnpm exec next dev -p 3057`. Use its actual URL below. Substitute the values from the brief and the registered build. The example assumes the first Stones comparison is ready.

```sh
SET=realm-of-myr/old-standing-stones
S="staging=the-midnight-summons/meeting-at-the-stones&look=play"
BUILD=astra-6.3
SHOT=stones
export STAGE_ART_DESKTOP="$HOME/Desktop/${SET##*/}-dream"
export STAGE_BASE=http://localhost:3000
```

Run every `capture.ts`, `stage-verify.ts` and `stage-passes.mjs` command through `one-chrome run --cdp --`. It starts a Chrome for that command and closes it after. Never start one yourself to keep between rounds. On a machine without `one-chrome`, start Chrome as the top of `scripts/stage-verify.ts` says.

Stop only the server you started when the loop ends.

For a new comparison, use [the same build in both renderers](../../../asset-library/README.md#building-a-live-comparison) from round 0 onward. For a requested edit to the game default, preserve its dated look first and omit `&alternative=…`. Omit `--expect-build` only for legacy looks with no build id.

## 1. Pick the shots

Pick one to three of the staging's own shots for scoring. Include the opening and a difficult reverse or close-up. Every round captures the same shots at the same tier and size. List the remaining cameras and encounters as preservation checks. Watch each important move, especially the first frame that reveals a threat.

Save a short route through the hardest reveal and one control shot outside the intended change. For a shared rendering change, use a different encounter that exercises the same renderer. Record staging, build, cast, camera sequence, move duration, light, tier, viewport and seed where available. Keep the round 0 control for the entire loop so gradual drift stays visible.

Check the pixel dimensions of each PNG against its target before cropping. Dynamic resolution can change them even at device scale 2. For matched art captures, use `stage.setFlags({ dynamicResolution: false, dpr })` with the target's pixel width divided by the stage's CSS width. Reload with the ordinary tier settings for performance checks.

## 2. Capture round 0 and paint the target

```sh
NAME="${SET##*/}-$BUILD"
one-chrome run --cdp -- node --import tsx lab/stage-art/capture.ts --name="$NAME-r0" --page=stage --tier=high --heroes --fps "--q=$S&alternative=$BUILD" "--expect-build=$BUILD"
```

The next step paints with GPT Image through the Codex CLI on a ChatGPT subscription, at no charge per picture. `--painter=nano` paints with Nano Banana 3 on `GEMINI_IMAGE_API_KEY`, and `--api` calls `gpt-image-2` on `OPENAI_API_KEY`. Both are billed. Use `--painter=nano` only when Codex is out of usage, and `--api` only after approval.

```sh
node --env-file-if-exists=.env --env-file-if-exists=.env.local --import tsx lab/stage-art/repaint.ts "$NAME-r0-$SHOT" target --as="$NAME-target-$SHOT" "--time=<the hour, the main light and its color>" "--place=<what the shot shows>" "--detail=<its materials>"
node --import tsx lab/stage-art/repaint.ts drift "$NAME-r0-$SHOT" "$NAME-target-$SHOT"
```

- Paint from the actual gameplay frame with the figures present, keeping the staging, scale and lens. Use original concept art, textures and atmospheric assets where helpful.
- `--detail` names real materials and the light, as `GATE.detail` in `repaint.ts` does. Never ask for flat or simple art. Name what the set has: the barge's wooden shutters came back as canvas when the wording said awnings.
- `--time` holds the hour, such as “Deep night. The main light is cold blue moonlight, and the shadows stay blue.” Without it a night forest came back as day. At night, allow one pool of light by name if the hero needs it, such as “One pool of moonlight may fall on the path beside him.”
- Check the target against the frame for new trees, roots or buildings, and for a changed face, hair or armor color. Paint again if any changed.
- Paint one target at a time if two at once are refused with a 429.
- Drift is how well the painter kept the plate's edges. Chance is 75% within 8 px, and GPT Image 2 scored 98%. Paint again when a target falls well short, or adds, moves or drops anything.
- The target lands in `public/stage-lab/` and in the Desktop folder. Send it to the owner, then start. Stop and ask only if it reads as a different place or style than the adventure's art.
- The target does not change during the loop.
- Once the target is approved, write down **2–4 critical features per shot** (the hero prop, nearest surface, main silhouette, or key light that must hold up for the shot to read finished). They stay fixed for the loop and count individually toward meeting the visual target.
- Record `r0` as the initial `best` frame for each shot.

## 3. A round

1. Build toward the target: models, materials, textures, light, dressing. Sets are in `packages/stage/src/sets`, their parts in `builders`, `kit` and `materials`. Look for textures, models and skies on Poly Haven first, as `packages/stage/AGENTS.md` says. For a model worth generating, see “Asset library” in `lab/stage-art/README.md`. Keep each round focused on one or two targeted gaps so regressions are easy to isolate.
2. Run the checks above. Replay the route and control with the same settings. Compare the frames around the reveal and watch at normal speed. Check who is visible, when the light changes and how the move performs with ordinary resolution settings. Treat an unexplained control regression as a preservation failure. Keep this evidence separate from the blind art score.
3. Capture again as `--name="$NAME-r1"` and so on, with the same flags. Inspect every camera and speaker view with the cast. Replay cuts and moves in story order. Look for repetition, flat surfaces, false scale, distracting motion and anything that gives away a reveal. Use `--glide=from,to,ms` with a distinct capture name to inspect a transition.
4. Cut three crops per shot, the same rectangles from the live frame and the target: the nearest surface, the main prop, a light (covering the shot's critical features). Check the two pictures are the same size first.
5. From round 1, run the pairwise check against `best` first, alone. On `WORSE`, stop there: revert or fix, and start no other reader. On `SAME`, run the judge and skip preservation, since the round cannot be promoted. On `BETTER`, run the judge and preservation. On round 0, run the judge alone.
6. If the round is `WORSE` or fails preservation, revert or fix the regression before moving on. Promote it to `best` only when pairwise is `BETTER` and preservation is `yes` (a `SAME` round does not replace `best`). Then fix the next gap the judge named, failing critical features and the lowest line first.

```sh
node -e 'const s=require("sharp");const [,src,out,l,t]=process.argv;s(src).extract({left:+l,top:+t,width:900,height:600}).toFile(out)' <picture> <crop>.png <left> <top>
```

Live frames are `lab/stage-art/raw/captures/<name>-r<n>-<shot>.webp` (or `.png` with `--png`). Copy each round's frames to the Desktop folder.

## The judge

A fresh subagent each round, never a fork. Give it the file paths, the shot's fixed critical-feature list, and this prompt. Do not give it earlier scores, `best`, or what you changed.

> You are judging a 3D game set against a target picture of the same frame. You did not build it. Judge only what you see.
>
> For each shot you have the target, the live frame, and crops of both at native pixels, cut from the same rectangles. Open every file before scoring.
>
> Where things stand is fixed by the game's rules. Judge how they look, not where they are. The target was enlarged, so it is softer than the live frame up close. Never ask for blur.
>
> Score each shot, 0 to 2 points a line, fractions allowed, 10 in all:
>
> 1. Shape: each thing has the target's form and outline, with no blocky or missing parts.
> 2. Materials: each surface has the target's texture, wear and roughness. Nothing flat, plastic or tiled.
> 3. Light: palette, exposure, contrast, shadows, haze and glow match the target.
> 4. Detail: the small things the target shows are there, such as trim, fittings, joints, clutter and ground cover.
> 5. Close up: the live crops hold at native pixels, with no stair steps and no stretched or smeared texture.
>
> A 10 could be mistaken for the target. An 8 is close, with small gaps only. A 6 is the same place, plainly rougher. A 4 or less is a blockout.
>
> Also grade every named critical feature for each shot as `pass` or `fail`, with one line of visible evidence. A critical feature fails if it still looks blocky, flat, misaligned, or misses key parts from the target, even when the rest of the frame looks strong.
>
> For each shot give the five scores, the total, the critical-feature verdicts, and every gap that costs points, worst first. Name the thing, what is wrong with it, and what would fix it. “The mast looks fake” is no use. “The mast is one smooth cylinder: give it grain, iron bands and a taper” is.
>
> Say so when a model or the lighting needs rebuilding, not tuning. Do not round up. Say what you could not judge.

## Round-over-round gates

From round 1 onward, use up to two small isolated checks, in the order step 5 of a round gives, in fresh subagents (separate from the main judge so neither contaminates the other):

### 1. Pairwise check (`BETTER` / `WORSE` / `SAME`)

Randomize the order of `best` and the current frame as `Frame A` and `Frame B`. If several readers judge the same pair, give half the reverse order. Report split decisions and count a tie as `SAME`. Do not tell the subagent which is newer or what changed. Give it the target and both frames:

> Open the target, Frame A, and Frame B for each shot. Decide which frame matches the target better overall in shape, materials, lighting, and detail: `A BETTER`, `B BETTER`, or `SAME`. Name the deciding visible difference for each shot. Do not guess which is newer.

Unblind the verdict into `BETTER`, `WORSE`, or `SAME` for the current round. On multi-shot sets, a round is `WORSE` if any shot got clearly worse without a deliberate trade-off.

### 2. Preservation check (`yes` / `no`)

Give a separate fresh subagent `before` (`best`), `after` (current), and a one-line summary of the intended edit (nothing else — no target, no scores):

> Compare `before` and `after` for each shot. Intended edit: `<one line>`. Treat changes inside that edit as intended and acceptable. Answer `yes` or `no`: did every non-targeted part keep its shape, materials, lighting, framing, and detail without visible corruption or regression? Return JSON: `{"answer": "yes" | "no", "shot": "<shot>", "evidence": "<matched-view comparison>"}`.

A `no` blocks promoting the round to `best` until the regression is fixed or reverted.

## When to stop

- The visual target is met when every shot scores at least 8/10 (or the owner's target) and every critical feature passes. Track this separately from which version plays.
- Promote to `best`: only when the pairwise check is `BETTER` (or on round 0) and preservation is `yes`. If pairwise is `WORSE`, revert the round's changes before starting the next round rather than stacking fixes on a regression.
- Stalling occurs when two rounds in a row fail to earn a `BETTER` pairwise verdict, the best total has not risen a full point in two rounds, or the judge named the same gap twice. Stop tuning. State a likely cause and what would disprove it. Isolate one layer, such as the loaded mesh, depth, shadows or exposure. Use the result to choose one larger change. Remove diagnostic overrides before comparing again.
- Stalled: the large change did not produce a `BETTER` verdict or raise the score. Stop and show the owner the target, the best frame and the gaps.
- Five rounds short of the bar, unless the owner set another limit: stop and report.
- A higher score never pays for broken gameplay, a failed technical check, a preservation failure or a broken budget.
- A score rise under half a point without a `BETTER` pairwise verdict is noise, not progress. On the barge the score moved 0.3 between rounds with no clear cause.

Past the bar, if the owner wants more, paint a new target from the current plate and loop again.

The control scene and diagnostic approach draw on [Meng To's Alderford review](https://github.com/MengTo/Skills/blob/main/agent-skills/game-development/aaa-realism-persistence/references/review.md), [MIT](../d20-combat-effects/LICENSE).

## Verify the build

Run the [comparison checks](../../../asset-library/README.md#building-a-live-comparison) for every encounter sharing the set. At every stopping point, including a stall or the round limit, select the strongest playable build. Compare the retained version against the game default blind, from matched cameras with the cast. Use one complete build across the set. A tie keeps the incumbent. Require preservation, working gameplay, passing checks and the performance budget.

For a place with no live 3D look yet, or a refinement John asked for, promote the winner without asking again, unless John requested a preview only. For a fresh rebuild of a place already in play, leave the default alone, give John both links and promote when John picks it. A low score or an unfinished visual detail goes on the [improvement list](../../../asset-library/scorecards/environment-review.md). Record the build, target, per-shot scores, missed features and next fix. Mark unscored views explicitly. Follow [Taking a comparison into play](../../../asset-library/README.md#taking-a-comparison-into-play) to keep the previous version and verify ordinary play. If verification fails, keep the last working default and record the blocker.

Put reusable discoveries in the narrowest pipeline doc or tool. Commit only your work on `main`. Do not push.

## Report

Lead with direct Asset Library links to every build and representative game renders. Include a labeled contact sheet of all gameplay cameras and each target beside the first and best frames. Keep the detailed review in an attached report if long.

Separate measured build id, tier, slowest shot, FPS with cast, calls, triangles and light from judged scores. Record scores by round, critical features, blind comparisons, preservation and reversions. Summarize the creative decisions, remaining weaknesses, pipeline improvements, checks and commit hash.
