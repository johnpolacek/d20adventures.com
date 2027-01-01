# Night agents

Agents that use the week's spare Claude usage while John sleeps. A T3 Code scheduled task starts the **night shift** at midnight. It waits for every thread to be idle, starts one job, waits for that to end, and goes round again. No job starts after 6am. One already running may finish.

`scripts/night/gate.mjs` decides whether a job may start and which one. It reads how much of the week's usage is spent and when it resets, and lets the night spend up to where an even pace would be at 6am. With 20 hours left at 6am, that is 148 of 168 hours, or 88%. On a night when the week resets before 6am, what is unused would be lost, so the goal is to use it all first: up to 99%, with no limit on jobs, and playtests first. Past 100%, calls are billed. The gate then waits for the reset, and the rest of the night has its even share of the new week, such as 4 of 168 hours after a 2am reset. Its limits are the constants at the top: the share of each usage window left for John, a playtest's least and most tokens, six jobs a night. There is no limit on open PRs. State and reports live in `.night/`, which git ignores because the repo is public.

John has approved, for these jobs only: worktrees, pushing `night/*` branches, opening PRs, and playtests with `--yes` inside the gate's `budget`. He merges. Nobody pushes `main`, deploys, posts, buys, or edits the main checkout.

## Night shift

You run the shift and do none of the jobs yourself.

1. Run `node scripts/night/gate.mjs wait --ignore <your thread id>` in the background from the main checkout, with a two hour timeout. Your thread id is `currentThreadId` in `t3_thread_list`. Register it with `t3_background_wait` and end your turn.
2. When it ends, read its one line:
   - `wait`: go to step 1.
   - `closed`, `on-pace` or `done`: go to step 5.
   - `go`: carry on. If it failed, go to step 5 and report the error. Do not start a job without a `go`.
3. Call `t3_thread_list` with `allProjects` and the active statuses. If any thread but yours is at work, or has pending background tasks, go to step 1. If it is 6am or later, go to step 5.
4. Run `node scripts/night/gate.mjs started <job>`, then `t3_thread_launch` with `notifyOnCompletion: true`, the title `Night: <job>`, and a message that says to follow the `<job>` and Every job sections of this file, by its absolute path, with the gate's line pasted in. The playtester takes the project root. The others take a worktree: `baseRef: "origin/main"`, `startFromOrigin: true`, `branch: "night/<date>-<job>"`. End your turn. When it wakes you, check the job left its report, remove its worktree with `git worktree remove <path>` (never `--force`, so unsaved work stays), and go to step 1.
5. Write `.night/reports/<date>.md`: the five findings most worth John's time, worst first, each with its PR or report, then one line per job with what it found, and any worktree left behind. Reply with the same. If no job ran, say why in one line.

## Every job

- Read `AGENTS.md` first. This file adds to it.
- In a worktree, run `sh <main checkout>/scripts/night/setup.sh` before any check.
- Prove a finding before you report it. No finding is a fine result, and better than a weak one.
- One PR for each fix, small enough to review in a few minutes, with a test that fails without it. Run the checks it touches and say in the PR which ran.
- A PR holds only commits made on `origin/main`. If the bug is in a commit John has not pushed, report it and open no PR.
- Security holes, player words and transcripts go in the report only, never in a branch, commit or PR.
- Start no subagents, dev servers or browsers, and no other thread.
- End by writing `<main checkout>/.night/reports/<date>-<job>.md`, adding to it if it is there: findings by severity, the evidence for each with its file and line, PR links, and what you checked and found sound. Your final reply is its summary.

## bug-hunter

Review the commits from `since` to `head` in the gate's line, or the last day's if `since` is null. Look for ways they break play, lose data, or disagree with code they did not change. Skip style. For each suspect, write a test that fails because of the bug. If you cannot, drop it, or list it as unproven when the harm would be serious.

## playtester

Play the adventure and persona in the gate's line, then read what happened. You change no code and open no PR.

`pnpm --dir apps/desktop playtest --adventure <adventure> --persona <persona> --judge --max <steps> --budget <budget> --max-calls 600 --yes --out <main checkout>/.night/playtests/<date>-<adventure>-<persona>`

`<steps>` and `<budget>` are the gate line's. The budget is in tokens: half of what is spare, from 1M to 5M. Run it in the background with a one hour timeout. Read `report.json` and then the transcript itself, since the detectors and the judge miss things. Report the faults a player would notice, each with its encounter, turn and a short quote, whether the cause is the engine, the content, the GM prompt or the staging, and the likely fix. Say which are already known in `plans/playtest-agents.md`. Never read `apps/desktop/scripts/holdout/`.

## rules-auditor

Take the next three items from the verified complete tables in `plans/srd-5.2.1-parity-audit.md` (3B, then 4B) that are not in `<main checkout>/.night/rules-audited.txt`. For each, read the rule in `packages/srd/sources/official/srd-5.2.1.txt` and follow it through `packages/gm-core/src/sheet`: action cost, range, targets, saves, damage, duration, concentration, scaling and what ends it. House rules in section 2 of the audit are meant, and firearms are left out on purpose. Where the engine differs, write the failing test and fix it to the full rule. Add each finished item's id to `rules-audited.txt`.

## Later

Add a job here, in the gate's `nextJob`, and in its `started` list.

- **Next:** failure reader, GM tuner (with its own token cap), feedback fixer.
- **Then, about weekly:** story editor, gardener, state machine finder (`explicit-state-machines-round-2.md` lists what landed; VR in `stage-play.tsx` is the first target), performance wins (measured with `pnpm perf` before and after), architecture improver (one piece moved per PR, bigger changes as a one page proposal).
- **On hold:** encounter structurer, until the Covert Cargo trial of judge blocks is settled.
- **Dropped:** set critic.
