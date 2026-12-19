# Content Engine

Goal: find the most shareable things in each week’s work and keep them as ranked drafts, ready to post. Opened 2026-11-21.

## Owner decisions, 2026-11-21

- Drafts are markdown files in `content/queue`, not a Convex table. The repo is public, so they stay out of Git and sync to the private data bucket under `content-queue/` with `pnpm content:sync`.
- The miner runs `claude -p` headless on John’s subscription. No new provider sees the sessions.
- Posts go out from John’s personal accounts.
- Buffer stays on the free plan.
- Mastodon waits. Revisit once X and Bluesky hold the cadence for a month.
- The queue page edits files on localhost only.
- Reddit posts are copied by hand from a text box on the queue page.

## Owner decision, 2026-11-21: nothing posts on its own

The engine plans, drafts, listens and organizes. John approves and posts every word.

- No script calls a write endpoint on X, Bluesky or Reddit.
- Buffer gets a post only when John presses Send to Buffer on an approved X or Bluesky draft. Approving alone sends nothing.
- Reddit posts and all replies are copied and pasted by hand.
- X research uses public posts and profiles through Grok Fast’s native X search. Signed-in browser checks are manual.

## Player posts from daily updates

The daily update skill prepares one separate X draft for players alongside the two recap threads. The command-line workflow (`pnpm content:daily`) uses the same model call as the recap and saves the standalone draft in `content/queue/player-YYYY-MM-DD.md`. It can reuse the dated update’s screenshots and alt text when that article exists. Reruns keep any existing player draft. Both paths use the standalone rules in [the voice guide](../docs/writing-voice.md#social-posts). Use one path per update. John decides what goes live.

### Two-week reach experiment

- Pin one short gameplay clip on John’s X profile. Give visitors a reason to follow, such as seeing what happens when their suggestions meet the AI Game Master. Include the [free solo demo](https://d20adventures.com/settings/realm-of-myr/the-midnight-summons).
- Use up to three existing X slots each week for the strongest player drafts. Try a choice people can answer, an unexpected consequence and something they can try in the browser. Leave the full build log on the site. Keep the recap drafts available.
- When a reply suggests a good move, try it in the next normal playtest. Reply with the result and use the clip for the next update. If there are no replies, use a real move from that playtest.
- At the start and end, note the follower count. Compare net new followers with the preceding two weeks if available. Compare views and replies from players on the six posts with the previous six recaps after the same time live. Use follows per post if available. Account-wide growth alone can’t tell which post earned a follow.
- Keep the format that brings in followers or gets people to play. If views rise but follows stay flat, change the pinned clip and reason to follow. If few people see the posts, try the strongest existing clip in one relevant RPG community that allows it. Check its rules first.

## Schedule it feeds

From the 2026 schedule John pasted, starting at the low end:

- X 1 to 2 a day and Reddit 1 a week, Wednesday. Bluesky dropped 2026-11-21: X only, with @mentions of the tools and people a post names.
- Two `/updates` posts a day (John, 2026-11-29: “publish an update post with useful stuff every day and then another post that is a daily summary of what was shipped”):
  - A useful post: a technique, number or fix, planned by `pnpm content:posts` and written by John with an LLM.
  - A shipped post: `pnpm content:daily` drafts `shipped-<day>.md` from that Chicago day's commits, with its X thread tagged and scheduled for the next day. `--day` picks another day, `--dry` writes nothing.
- Saturday gets the week’s best visual for #ScreenshotSaturday.
- Raise X once two weeks of approved drafts are banked.

Every post carries a number, a screenshot or a clip, or it doesn’t ship.

Each idea is judged as a stranger scrolling would see it, scored 1 to 5 on each:

- Hook: would they stop scrolling? Lead with the moment, not “I built.”
- Payoff: what do they walk away with?
- Spread: why would they pass it on?

What spreads here: rules gotchas and AI GM mistakes, cost tables, funny visual fails with a fix, tricks for AI 3D and agents. Ideas scoring 12 or more are tier 1. Cut and folded ideas keep a rank of 90 and up.

## Pieces

1. **Miner.** `pnpm content:mine --since 7d`, local only.
   - Reads commits: subject, body, files touched.
   - Reads Claude sessions in `~/.claude/projects/<this repo>/*.jsonl` and Codex sessions in `~/.codex/sessions`. Keeps John’s prompts and the final replies, drops tool output. The Claude logs are 2.6 GB.
   - Scrubs keys and tokens before any snippet reaches the model.
   - Groups the week into topics and scores each on hook, payoff and spread.
   - `--print` with `--day` tries the prompt on one day and writes nothing.
   - Writes candidates with their evidence: commit hashes, session ids, short quotes.
   - Keeps a marker of what it has read, so nothing is mined twice.
2. **Drafts.** `content/queue/<slug>.md`, one per idea.
   - Frontmatter: `rank`, `tier`, `scores`, `status` (idea, draft, scheduled, posted, shelved), `into` for folded ideas, `asset`, `evidence`, `posted` URLs.
   - Body: point, hook, payoff, why it spreads, facts, John’s words.
   - Body sections per platform: X and Reddit.
   - Written in the voice of `docs/writing-voice.md`.
3. **Queue page.** `/admin/content`. It writes files, so it edits on localhost only.
   - Ranked list, drag to reorder, status changes, copy edits.
   - A copy button per platform. Reddit’s text sits ready to paste.
   - Ideas can be merged into one update post.
4. **Week planner.** `pnpm content:plan` fills the schedule’s slots from the ranked queue and writes `content/queue/week-<date>.json`. The queue page gets a Week view.
5. **Drafter.** `pnpm content:draft <slug>` fills an idea’s X, Bluesky and Reddit sections from the voice guide, its “Social threads” part above all. Status becomes drafted, and John approves.
6. **Listener.** [D20 Scout](../.agents/skills/d20-scout/SKILL.md) keeps dated Reddit and Bluesky briefs in `content/queue/scout/`. The daily update skill checks for a Reddit opportunity once a week during update generation. The ideas below for a separate `pnpm content:listen` and inbox are still proposals.
   - Bluesky: replies, mentions and quotes, plus a few searches, with an app password.
   - Reddit: new posts in the subs below, plus searches, from the public JSON.
   - Claude scores each one on whether it is worth joining and drafts an answer.
   - An Inbox tab on the queue page: the thread, the draft, Open, Copy, Replied, Skip.
7. **X reader.** Run `pnpm scout` from Claude, Codex, Gemini or a terminal. Grok Fast uses the local login and refreshes daily or on the next run after a decision. It reads the latest update topics. See the skill for history and reply commands.
   - `bash scripts/scout-schedule.sh` installs the macOS launch agent for 8 am local time. It runs the same command while signed in, with a best-effort cmux notification. Keep the separate Grok web automation paused.
   - Read `content/queue/scout/latest.md` or run `pnpm scout latest`. Runs and decisions live in `history.jsonl` beside it. They stay out of Git and queue sync. Failures go to `schedule.log`.
   - Stop with `launchctl bootout "gui/$(id -u)/com.johnpolacek.d20-scout"` and remove `~/Library/LaunchAgents/com.johnpolacek.d20-scout.plist` to keep it off at login.
8. **Buffer button.** Send to Buffer on approved X and Bluesky drafts.
   - Buffer’s GraphQL API, one key on the free plan, 3,000 requests per 30 days.
   - Pictures go by public URL, so an asset is in the public bucket first.
   - Writes the Buffer id, then the posted URL, back to the draft.

## Update posts

Owner decisions, 2026-11-25: after each mining run, decide which ideas earn an `/updates` post, and plan those as ideas. John writes the post with an LLM. “lets keep it at the idea stage, then i can flesh it out with the LLM”, after a full draft kept its title and lost its content.

- `pnpm content:posts` judges each new idea against one bar: a stranger doing similar work walks away with a technique, a number or a fix, with 500 words of real material. Refactors, single fixes and adventure content stay social posts or nothing.
- It plans up to three a run (`--max` changes it). A yes past the limit waits for the next run. `--rejudge` asks again, `--dry` writes nothing, `--plan <slug>` skips judging.
- Each judged idea gets an Update verdict section with the reason, so it isn't judged twice.
- The planner is `claude -p` in the repo with read tools and git. It writes nothing itself. It reads the commits, the code and a dossier of the idea's sessions (John: “can we look at actual claude sessions too and use images attached”).
- The dossier (`scripts/content-dossier.ts`) is `content/queue/dossiers/<slug>/`, out of Git, and the queue sync copies only top-level files, so it stays on this machine. It holds every prompt and reply from the idea's Claude and Codex sessions, scrubbed like the miner's, and every picture in them: pasted, agent screenshots, and image files the agent opened. It keeps the hours around the idea's commits, from 3 hours before each to 30 minutes after.
- The plan lands in the idea in the shape every post takes (John, 2026-11-25): Title ideas, an Intro, Items (each one thing and what we did, with John's words, numbers, sources, and a dossier picture or the clip to make), Links to d20adventures.com pages for the conclusion, and Questions for John. The idea keeps its own title. Ideas folded into it become shelved with `into` set.
- The brief on `/admin/content` carries the plan and points at the dossier and the Patterns that work in `docs/writing-voice.md`. After John finishes a post, add what worked there.
- The daily run is `pnpm content:mine --since 1d && pnpm content:posts --max 1`, then `pnpm content:daily`.

## Gameplay videos

Owner decision, 2026-11-21: keep a record of when each gameplay video is recorded, and draft its posts from the commits made since the one before.

- `content/queue/videos.json` holds each video's title, recorded time and YouTube link. It syncs with the queue.
- `pnpm content:video add <url> --at <time>` records one. A time without an offset is Chicago time.
- `pnpm content:video analyze [index] [--file <path>]` watches the YouTube link (or local recording, uploading via `gemini-api files upload` when over 14 MB) with `gemini-api analyze` and prints timestamped clip candidates.
- `pnpm content:video draft [index] [--file <path>] [--no-watch]` runs `gemini-api analyze` when available and writes `gameplay-<date>.md`: titles, the changes a player would notice, and 3 to 6 clips with short posts and timestamps (falling back to commits alone if analysis is unavailable or skipped with `--no-watch`).

## Limits to work within

- Buffer’s free plan holds 10 scheduled posts per channel. Schedule a few days at a time, not a whole week.
- Buffer’s free plan has 3 channels, already X, Bluesky and LinkedIn.
- Reddit subs: r/AI_RPGs, r/TheAI_GM, r/AI_gamedevs, r/SoloDevelopment. Check each one’s self-promotion rules first.

## Stages

1. Miner, run by hand, writing candidates to `content/queue`. Done 2026-11-21. `pnpm content:mine`, with `--dry`, `--day` and `--since`. One call per day, then one to merge and rank. A day takes about 45 seconds. The miner syncs before and after it writes.
2. Queue page reading and writing those files. Done 2026-11-21. `/admin/content`, development only and admin only. Live, folded and cut views, sort by rank or score, drag or arrows to reorder, an editor per idea with X, Bluesky and Reddit drafts, character counts, Copy buttons, posted URLs, and a Sync button. Cmd+S saves.
3. Week planner and drafter. The queue page shows two weeks: each X and Reddit draft has a day, open slots dashed, /updates posts on their dates. Done 2026-11-22, planned by hand.
4. Bluesky and Reddit listener, with the Inbox tab.
5. Buffer button.
6. X reader through Chrome, tested once by hand before it becomes a skill.
7. Weekly run documented, first week seeded from the 3D figures post.
