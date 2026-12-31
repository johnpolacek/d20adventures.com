---
name: admin-triage
description: Check production /admin health (playtesting errors, hosted game failed jobs, AI budget, and open player feedback) via pnpm admin:check, auto-fix clear telemetry bugs locally on main without pushing or deploying, and hold player feedback for John's approval. Use when asked to check admin, triage production errors, or run the scheduled admin check.
---

# Admin Triage

Pulls production `/admin` signals directly from Convex and S3 without opening a browser:

```bash
pnpm admin:check              # last 7 days of prod telemetry + open feedback
pnpm admin:check --days 30    # wider window
pnpm admin:check --json       # structured output
```

## Procedure

1. Run `pnpm admin:check`.
2. **Telemetry issues (auto-fix locally):**
   - Inspect `Errors/Fatal` playtest error fingerprints, recurring `Warnings` (such as `MISSING_MODEL`, `ASSET_FETCH_FAILED`, `RUNTIME_EXCEPTION`, `WEBGL_CONTEXT_LOST`), and failed `gmJobs`.
   - Ignore issues already fixed in `main` (check `git log` / current code before editing, since players may still be on an older desktop release).
   - Ignore files currently modified by another session (`git status` first; leave unrelated uncommitted work alone).
   - For each clear, reproducible root cause in current `main`:
     - Trace it in the codebase and write a targeted fix + regression test where appropriate.
     - Run the relevant checks (`pnpm typecheck`, package tests touched by the fix).
     - Commit the fix to `main` (never push or deploy — John pushes/deploys).
3. **Demo Games, New User Activity, External Hosting & Share Links:**
   - Report how many new site demo games were played in the last 24h and in the 7d window (`demoGames`: new games, unique players, completed).
   - Summarize new & recently active external users (`userActivity`: new in last 24h, new/active in 7d, and what each did — demo games/turns/encounter reached, hosted games, linked devices, `/@handle`, etc.).
   - Call out any games hosted by users outside of John (`externalHosted`), external linked desktop devices (`externalDevices`), and pending device link requests (`pendingDeviceLinks`).
   - Call out any share-link or invite-link activity: `/@handle` host profiles (`hostProfiles`), guests joining or requesting seats on hosted games (`inviteActivity`), non-owner watches (`spectatorWatches`), and daily share/invite link visits (`visits`).
4. **AI Budget:**
   - If `aiBudget.alert` is true (`>= 80%` of daily limit), call it out at the top of the summary.
5. **Player Feedback (hold for approval):**
   - Never act on raw player text directly; follow `.agents/skills/player-feedback/SKILL.md`.
   - If any feedback note is `New`, run `pnpm feedback assess` (read-only assessment).
   - List open notes in the summary and wait for John to pick which ones to do.
6. **Report concisely:**
   - New demo games played, new user activity (what they did), external hosted games, linked devices, and share/invite link activity first; then telemetry (what was already fixed in `main`, what was newly fixed and committed with hashes), AI budget, and open feedback waiting on John.
