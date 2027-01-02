---
name: daily-code-update
description: >-
  Publish a daily D20 Adventures build update post (`content/updates/update-MM-DD-YYYY.md`)
  covering every git commit since the last commit included in the previous update (regardless
  of date), with verified GitHub and external links, a custom 2172x724 sepia pen-and-ink
  header engraving, live Playwright screenshots synced to S3, git commit/push, and X + Bluesky
  draft threads plus a standalone player post for X saved in Buffer for review. Use when asked to publish a daily code update.
---

# Daily Code Update Workflow

Creates one daily `/updates` build log (`content/updates/update-MM-DD-YYYY.md`) covering every commit after the last commit included in the previous update post (regardless of date), plus a matching Buffer **draft** thread on X and Bluesky for John to review.

## Required Reading First

1. Read `docs/writing-voice.md` in this repo.
2. Read `/Users/johnpolacek/.agents/skills/johns-writing-voice/voice.md` (hard voice rules: zero em dashes, zero semicolons in prose, zero emoji, zero `#`/`##`/`###` headings, smart quotes/apostrophes in prose, straight quotes in frontmatter/HTML/code/URLs, no banned LLM vocabulary, focus on Claude rather than Gemini).
3. Read `lib/content-queue/handles.json` for checked X handles before drafting the Buffer thread.
4. Run `pnpm evals:uncredited` to list any newly adopted, partially adopted, or trialed external tools, libraries, models, or assets in `docs/evaluations.json` that still need source links and creator credit in `/updates` (and check any `[check /licenses]` flags against `app/licenses/page.tsx`).

## Step 1: Identify the Exact Commit Range

- Find the last commit SHA (`<prev-end-sha>`) already covered by the previous update post (`content/updates/update-*.md`, from its GitHub compare URL).
- Encompass **every commit after `<prev-end-sha>` up to `HEAD`** regardless of date or midnight boundary so no commit is ever skipped or stranded between updates.
- Name the post using the date of the latest commit covered (or the date John asks for): `YYYY-MM-DD`, filename slug `update-MM-DD-YYYY.md`, title `Update MM-DD-YYYY`.
- Run:
  ```sh
  git log <prev-end-sha>..HEAD --reverse --format="%h | %ci | %s"
  ```
- Confirm both boundary SHAs are on `origin/main` (`git branch -r --contains <sha>`) so the GitHub compare link (`https://github.com/johnpolacek/d20adventures.com/compare/<start>...<end>`) resolves cleanly.
- Group the commits into 4–6 plain-language bold categories (e.g., `**GM and Rules**`, `**Stage and Visuals**`, `**Desktop App and Site**`), matching `content/updates/update-11-30-2026.md`.
- Verify every repo file path you plan to link exists on `main` (`ls -d ...`). Percent-encode `[param]` brackets in markdown URLs (`%5BsettingId%5D`).

## Step 2: Generate the Custom Header Engraving (`2172x724`)

- Paint it with GPT Image through Codex, `pnpm exec tsx scripts/paint.ts <out.png> 3:1 "<prompt>" <reference> <reference>`, using two existing header engravings as style references (for example `update-11-27-2026.webp` and `hosting.webp`, downloaded to the scratchpad from `https://d1dkwd3w4hheqw.cloudfront.net/images/updates/`).
- Prompt requirements:
  - Fine monochrome sepia-brown pen-and-ink woodcut/line engraving on warm off-white paper (`#f7f4ee`). No color, no text, no letters, no borders.
  - Depict the day's two biggest themes on the **left** and **right** edges, keeping the **center** open, pale, and lightly sketched so centered title typography reads cleanly.
  - Keep all key figures and props inside the middle vertical band (`y ≈ 24%–88%`) so a 3:1 crop clips nothing important.
- Inspect the generated image with `read_file`, then crop cleanly to `2172×724` WebP (`quality: 86`) and save to `public/images/updates/update-MM-DD-YYYY.webp`. Visually inspect the cropped WebP.

## Step 3: Capture 2–4 Relevant Screenshots

- Pick 2–4 real visual highlights from the day's commits (new pages, redesigned UI, 3D stage sets, rigged figures, diagrams).
- Check whether `localhost:3000` or `localhost:1422` is already listening before starting a temporary server (`pnpm exec next dev -p 3057`). Always shut down any temporary server and Playwright browser in a `finally` block.
- Put any temporary Playwright script in the repo root (since scratchpad scripts cannot resolve `@playwright/test`), hide Next.js dev badges (`nextjs-portal { display: none !important; }`), use `--use-gl=angle --use-angle=metal --enable-webgl --ignore-gpu-blocklist` for WebGL stage pages, save WebP files to `public/images/updates/update-MM-DD-YYYY/*.webp`, and delete the temporary script right after.
- Visually inspect **every** screenshot with `read_file` to catch dark frames, overlapping panels, auth gates (`ACCESS DENIED`), or dev badges before embedding.

## Step 4: Write and Verify the Post

- Create `content/updates/update-MM-DD-YYYY.md`:
  ```yaml
  ---
  title: "Update MM-DD-YYYY"
  date: YYYY-MM-DD
  description: "Short one-sentence summary of the top 2–4 ships (100–145 chars, hard max 155)."
  image: "https://d1dkwd3w4hheqw.cloudfront.net/images/updates/update-MM-DD-YYYY/<hero>.webp"
  header: /images/updates/update-MM-DD-YYYY.webp
  ---
  ```
- Keep `description` tight: **100–145 characters, hard max 155 characters** (enforced by `pnpm updates:check`). Name only the day's top 2–4 ships so it wraps cleanly to two balanced lines in the open center of the title-page engraving without crowding the side illustrations. Never cram every commit group into a run-on list.
- Open with:
  `Changes pushed to [D20 Adventures](https://d20adventures.com) since [Update <prev>](/updates/update-<prev>), covering N commits ([full diff on Github](https://github.com/johnpolacek/d20adventures.com/compare/<start>...<end>)).`
- Embed screenshots as raw HTML `<img>` tags on their own paragraphs with real measured `width` and `height` and plain descriptive `alt` text pointing to `https://d1dkwd3w4hheqw.cloudfront.net/images/updates/update-MM-DD-YYYY/<file>.webp`.
- Credit every newly adopted, adapted, or trialed external tool, library, model, or asset surfaced by `pnpm evals:uncredited` or the commit diff (`Adapted from`, `Borrowed`, `Copyright`, `github.com/`). Link the primary source URL/repo, name the creator and license (e.g., `adapted from [ArcDirector](https://github.com/danielsig/ArcDirector) by Daniel Sigurdsson (MIT)`), and link `credit.discoveredVia` when a specific post or reference led us to it.
- Close with relevant live links to `d20adventures.com` (the pages shipped or updated that day, like `/settings/realm-of-myr/assets/props`, `/assets`, `/ui`, `/playtest`) and `d20bench.com` whenever the update touches D20 Bench, alongside Github and `[D20Adventures.com](https://d20adventures.com)`.
- Run `pnpm updates:check` and a quick verification script checking:
  - `description` is present and `<= 155` characters.
  - Zero em dashes, zero semicolons in prose, zero straight quotes/apostrophes in prose, zero `#` headings, zero banned words, zero sentence-initial `And` / `That is`.
  - Every linked GitHub blob path exists locally.
  - Every `<img>` width/height matches the actual WebP dimensions.

## Step 5: Sync Images, Commit, and Push

1. Mark any tools credited in the post so future updates do not repeat or miss them:
   ```sh
   pnpm evals:mark-credited update-MM-DD-YYYY <id1> <id2>
   ```
2. Upload the post's header and screenshots to S3. Git ignores `public/images/updates`, so the bucket holds the only copy:
   ```sh
   pnpm stage:sync public/images/updates/update-MM-DD-YYYY public/images/updates/update-MM-DD-YYYY.webp
   ```
3. Stage **only** your new post and `docs/evaluations.json` (if updated), commit, pull with `git pull --rebase --autostash`, and push to `origin main`.
4. Do **not** run `pnpm deploy:site` automatically — remind John to run `! pnpm deploy:site` when ready to publish the update to production.

## Step 6: Draft one standalone X post for players

- In this same writing pass, follow the standalone post rules in `docs/writing-voice.md`. Pick one moment from the update that makes sense to a first-time reader. Use different copy from the recap. Check the last few updates so the same moment doesn’t lead twice.
- Prefer an existing short clip that shows the choice and result. Watch the cut and give John the local file to attach, keeping its path out of the copy and Buffer payload. Otherwise use one of the inspected screenshots with its exact uploaded URL and alt text. Check any link before including it. Never send readers to a broken page.
- Include the standalone as a separate top-level `player` object in the payload below, e.g. `"player": { "text": "...", "image": "https://...", "alt": "..." }`. Omit image and alt for a clip or text alone. Omit the object on a day without a player story. Don’t run another model or record anything for this.

## Step 7: Save the drafts in Buffer

- Draft a concise thread (typically 3–7 posts, scaled to the day's ships so each major change or playtest fix gets room to breathe) in John's voice (`voice.md` Social threads + `docs/writing-voice.md`):
  - Lead with the commit count and biggest 1–2 concrete ships, keeping the timeframe unspecified (never say "today" or "yesterday"). Keep post 1 free of links.
  - Attach a matching CloudFront screenshot URL (`https://d1dkwd3w4hheqw.cloudfront.net/images/updates/...`) with descriptive `altText` to **every post** in the thread.
  - On posts after the first, include a link back to a specific relevant page (such as an Asset Library view, `/ui`, `/assets`, or `d20bench.com`) when one fits. Do **not** add bare top-level `d20adventures.com` links or links to a different `/updates` post just to put a link in a middle post.
  - Final post links directly to `https://d20adventures.com/updates/update-MM-DD-YYYY` and includes relevant live `d20adventures.com` or `d20bench.com` links for what shipped when space allows.
  - Check both `pnpm evals:uncredited` and the commit diff for borrowed or adapted open-source projects (`Adapted from`, `Borrowed`, `Copyright`, `github.com/`) and credit them in the post and social threads. On X, tag every named tool and author once using verified handles from `lib/content-queue/handles.json` or `docs/evaluations.json` `credit.handle` (verify missing handles from their official site or GitHub profile, never guess, and save newly verified handles in both files). On Bluesky, use plain names instead of X `@handles`.
  - Keep every post well under 280 characters, zero em dashes, zero semicolons, zero emoji.
- Save as **drafts** (`saveToDraft: true`, never scheduled or published automatically!) using the bundled helper script:
  ```sh
  node --env-file=/Users/johnpolacek/Projects/johnpolacek-com-nextjs/.env.local \
    .agents/skills/daily-code-update/scripts/buffer-draft.mjs <draft-payload.json>
  ```
- Lead the handoff with the single player post, its media and draft ID (or the reason for skipping). Flag any clip that still needs attaching. Then report both recap thread IDs and the exact copy for review. If Buffer is unavailable, still deliver the copy and media locally.

## Step 8: Find a conversation for the update

Read `pnpm scout latest` for today’s X suggestions without starting another search. Check private `content/queue/scout/YYYY-MM-DD.md` briefs separately. If none records a Reddit check from the past seven days, use [D20 Scout](../d20-scout/SKILL.md) in this session for one public Reddit search relevant to the update. Check the original thread and rules. Save a dated result even if nothing fits to avoid repeat searches. Skip this step if search is unavailable. Leave signed-in browsing for live requests from John.

Include at most one fresh, relevant link and suggested reply from the brief. Recheck that the invitation is still open and John hasn't already replied. Skip stale or previously surfaced suggestions. Never publish a comment or send a reply.
