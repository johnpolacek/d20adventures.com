---
name: stage-dream-loop
description: Raise a built stage set's look toward a painted target, round by round. An image model paints one of the set's own shots as the finished game would draw it, the set is built toward that picture, and a fresh judge scores the live frame against it until it reaches the bar or stalls. Use when asked for a "dream loop", to make a set look much better, to "get this set to 8", or to close the gap between a set and a picture of it.
---

# Stage dream loop

A picture of the finished set is the target. Build toward it, have someone who did not build it score the gap, and go again.

The idea is from [achimala/dream-loop](https://github.com/achimala/dream-loop), fitted to sets built in `packages/stage`. The scoring habits are `workflow-score-to-target`, beside this skill. Read `packages/stage/AGENTS.md` first.

Use the loop for a built environment, including one with old paintings still in its spec when the game uses `play: true`. For a scene that actually plays as a painting, see “Painted sets” in `lab/stage-art/README.md`.

Before choosing a shot, read [Building the next environment](../../../asset-library/README.md#building-the-next-environment). It carries the Dragonbone Inn and Valkarr Forest Trail reviews, with the checks for moving cameras and shared sets.

## What outranks the target

- The target says how things look, never where they stand. Walls, doors, rails, cover and the cast's spots stay where the set and its stagings put them.
- After a change to a set or a staging: `pnpm stage:plans`, then `pnpm stage:check`, `pnpm stage:plans:check` and `pnpm stage:director`. A round that fails them is not scored.
- Each shot stays inside 300 draw calls and 2.5 million triangles (`scripts/stage-verify.ts`). `capture.ts --fps` prints both.
- Frames are judged at device scale 2, whole and as native-pixel crops. A whole frame shown small hides blocky models.
- Measure what can be measured: drift, frame rate, calls, triangles. The judge scores only the rest.
- A set's loop changes that set and its own builder. Trees and other shared builders also stand in painted sets, whose paintings were made over them, so a gap in one is reported and not fixed here.

## Setup

Reuse a running dev server when available. Set `STAGE_BASE` to its URL for verification. Start the server below only if none is running.

```sh
pnpm exec next dev -p 3057
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --user-data-dir=<scratchpad>/chrome-profile --remote-debugging-port=9478 --force-device-scale-factor=2 --disable-features=CalculateNativeWinOcclusion --disable-backgrounding-occluded-windows --disable-renderer-backgrounding
export STAGE_ART_DESKTOP=~/Desktop/<set>-dream
S="staging=<adventure>/<encounter>"
```

Stop only the server and Chrome you started when the loop ends.

For a set the game plays in a look (`play: true` in `asset-library/looks.ts`), judge it as it is played: `capture.ts --page=stage --heroes "--q=staging=<adventure>/<encounter>&look=play"`, with its cast as their figures. Paint the targets from those frames, cast and all, and copy the look's entry into `asset-library/looks-earlier.ts` before the first round, so the library can switch the place between before and after, live.

## 1. Pick the shots

Pick one to three of the staging's own shots for scoring. Include the opening and a difficult reverse or close-up. Every round captures the same shots at the same tier and size. List the remaining cameras and encounters as preservation checks. Watch each important move, especially the first frame that reveals a threat.

## 2. Capture round 0 and paint the target

```sh
node --import tsx lab/stage-art/capture.ts --name=<set>-r0 --tier=ultra --camera --fps "--q=$S&cast=off" --shots=<shot>,<shot>
node --env-file-if-exists=.env --env-file-if-exists=.env.local --import tsx lab/stage-art/repaint.ts <set>-r0-<shot> target --cli --as=<set>-target-<shot> "--place=<what the shot shows>" "--detail=<its materials and its light>"
node --import tsx lab/stage-art/repaint.ts drift <set>-r0-<shot> <set>-target-<shot>
```

- For a played look, use the cast and `&look=play` as above. Use the empty plate in the example for a blockout. The target is that frame as the finished game would draw it, not a film still or concept art.
- `--cli` paints through the active asset painter (default: `gemini-api` with `gemini-nano-banana-3` on `GEMINI_IMAGE_API_KEY`; pass `--painter=codex` or `ASSET_PAINTER=codex` to switch back to Codex CLI). Without `--cli` it calls `gpt-image-2` directly, so ask first.
- `--detail` names real materials and the light, as `GATE.detail` in `repaint.ts` does. Never ask for flat or simple art. Name what the set has: the barge's wooden shutters came back as canvas when the wording said awnings.
- Paint one target at a time if two at once are refused with a 429.
- Drift is how well the painter kept the plate's edges. Chance is 75% within 8 px, and GPT Image 2 scored 98%. Paint again when a target falls well short, or adds, moves or drops anything.
- The target lands in `public/stage-lab/` and in the Desktop folder. Send it to the owner, then start. Stop and ask only if it reads as a different place or style than the adventure's art.
- The target does not change during the loop.
- Once the target is approved, write down **2–4 critical features per shot** (the hero prop, nearest surface, main silhouette, or key light that must hold up for the shot to read finished). They stay fixed for the loop and gate Done individually.
- Record `r0` as the initial `best` frame for each shot.

## 3. A round

1. Build toward the target: models, materials, textures, light, dressing. Sets are in `packages/stage/src/sets`, their parts in `builders`, `kit` and `materials`. Look for textures, models and skies on Poly Haven first, as `packages/stage/AGENTS.md` says. For a model worth generating, see “Asset library” in `lab/stage-art/README.md`. Keep each round focused on one or two targeted gaps so regressions are easy to isolate.
2. Run the checks above.
3. Capture again as `--name=<set>-r<n>`, with the same flags.
4. Cut three crops per shot, the same rectangles from the live frame and the target: the nearest surface, the main prop, a light (covering the shot's critical features). Check the two pictures are the same size first.
5. Hand them to the judge, plus the pairwise and preservation gates against `best`.
6. If the round is `WORSE` or fails preservation, revert or fix the regression before moving on. Promote it to `best` only when pairwise is `BETTER` and preservation is `yes` (a `SAME` round does not replace `best`). Then fix the next gap the judge named, failing critical features and the lowest line first.

```sh
node -e 'const s=require("sharp");const [,src,out,l,t]=process.argv;s(src).extract({left:+l,top:+t,width:900,height:600}).toFile(out)' <picture> <crop>.png <left> <top>
```

Live frames are `lab/stage-art/raw/captures/<set>-r<n>-<shot>.png`. Copy each round's frames to the Desktop folder.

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

From round 1 onward, run two small isolated checks in fresh subagents (separate from the main judge so neither contaminates the other):

### 1. Pairwise check (`BETTER` / `WORSE` / `SAME`)

Randomize the order of `best` and the current frame as `Frame A` and `Frame B`. Do not tell the subagent which is newer or what changed. Give it the target and both frames:

> Open the target, Frame A, and Frame B for each shot. Decide which frame matches the target better overall in shape, materials, lighting, and detail: `A BETTER`, `B BETTER`, or `SAME`. Name the deciding visible difference for each shot. Do not guess which is newer.

Unblind the verdict into `BETTER`, `WORSE`, or `SAME` for the current round. On multi-shot sets, a round is `WORSE` if any shot got clearly worse without a deliberate trade-off.

### 2. Preservation check (`yes` / `no`)

Give a separate fresh subagent `before` (`best`), `after` (current), and a one-line summary of the intended edit (nothing else — no target, no scores):

> Compare `before` and `after` for each shot. Intended edit: `<one line>`. Treat changes inside that edit as intended and acceptable. Answer `yes` or `no`: did every non-targeted part keep its shape, materials, lighting, framing, and detail without visible corruption or regression? Return JSON: `{"answer": "yes" | "no", "shot": "<shot>", "evidence": "<matched-view comparison>"}`.

A `no` blocks promoting the round to `best` until the regression is fixed or reverted.

## When to stop

- Done: every shot scores 8 or the bar the owner named, every critical feature is `pass`, preservation is `yes`, the checks pass and the budget holds.
- Promote to `best`: only when the pairwise check is `BETTER` (or on round 0) and preservation is `yes`. If pairwise is `WORSE`, revert the round's changes before starting the next round rather than stacking fixes on a regression.
- Stalling: two rounds in a row fail to earn a `BETTER` pairwise verdict, or the best total has not risen a full point in two rounds, or the judge named the same gap twice. Stop tuning and make one large change: rebuild the model, relight the set, replace the textures.
- Stalled: the large change did not produce a `BETTER` verdict or raise the score. Stop and show the owner the target, the best frame and the gaps.
- Five rounds short of the bar, unless the owner set another limit: stop and report.
- A higher score never pays for a failed check, a failed critical feature, a preservation failure, or a broken budget.
- A score rise under half a point without a `BETTER` pairwise verdict is noise, not progress. On the barge the score moved 0.3 between rounds with no clear cause.

Past the bar, if the owner wants more, paint a new target from the current plate and loop again.

## Verify the build

Run the [comparison and play checks](../../../asset-library/README.md#taking-a-comparison-into-play) for the requested destination. Review every gameplay camera with cast, including the weakest shot. Test the game's Balanced tier as well as the art review tier. A comparison stays separate until the owner chooses it. After promotion, rerun the checks with no alternative selected. Include the measured build id and slowest shot in the report.

## Report

For each shot: the score by round, such as “5.5 → 7 → 8.5”, pairwise verdicts and any reverted rounds, critical-feature pass/fail results, preservation status, the target beside the first and best frames, what is still short and why, and which numbers were measured and which judged.
