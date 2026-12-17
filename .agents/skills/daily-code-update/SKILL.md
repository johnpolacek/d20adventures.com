---
name: daily-code-update
description: >-
  Publish a daily D20 Adventures build update post (`content/updates/update-MM-DD-YYYY.md`)
  from the previous day's git commits (excluding today), with verified GitHub and external
  links, a custom 2172x724 sepia pen-and-ink header engraving, live Playwright screenshots
  synced to S3, git commit/push, and X + Bluesky draft threads saved in Buffer for review.
  Use when asked to publish yesterday's or a given day's daily code update.
---

# Daily Code Update Workflow

Creates one daily `/updates` build log (`content/updates/update-MM-DD-YYYY.md`) for a completed Chicago calendar day (default: **yesterday**, never including commits from today), plus a matching Buffer **draft** thread on X and Bluesky for John to review.

## Required Reading First

1. Read `docs/writing-voice.md` in this repo.
2. Read `/Users/johnpolacek/.agents/skills/johns-writing-voice/voice.md` (hard voice rules: zero em dashes, zero semicolons in prose, zero emoji, zero `#`/`##`/`###` headings, smart quotes/apostrophes in prose, straight quotes in frontmatter/HTML/code/URLs, no banned LLM vocabulary, focus on Claude rather than Gemini).
3. Read `lib/content-queue/handles.json` for checked X handles before drafting the Buffer thread.

## Step 1: Identify the Exact Commit Range

- Target day defaults to **yesterday** in `America/Chicago` (`YYYY-MM-DD`, filename slug `update-MM-DD-YYYY.md`, title `Update MM-DD-YYYY`).
- Find the last commit already covered by the previous update post (`content/updates/update-*.md` or `gameplay-*.md`), or start at `00:00:00` Chicago time of the target day.
- End strictly before `00:00:00` Chicago time of the next day (`--before="<next-day> 00:00:00 -0600"` or `-0500` during CDT) so **zero commits from today** leak in.
- Run:
  ```sh
  git log <prev-end-sha>..HEAD --before="<next-day> 00:00:00 <tz>" --reverse --format="%h | %ci | %s"
  ```
- Confirm both boundary SHAs are on `origin/main` (`git branch -r --contains <sha>`) so the GitHub compare link (`https://github.com/johnpolacek/d20adventures.com/compare/<start>...<end>`) resolves cleanly.
- Group the commits into 4–6 plain-language bold categories (e.g., `**GM and Rules**`, `**Stage and Visuals**`, `**Desktop App and Site**`), matching `content/updates/update-11-30-2026.md`.
- Verify every repo file path you plan to link exists on `main` (`ls -d ...`). Percent-encode `[param]` brackets in markdown URLs (`%5BsettingId%5D`).

## Step 2: Generate the Custom Header Engraving (`2172x724`)

- Launch the `image-generator` subagent using two existing header engravings as style references (for example `public/images/updates/update-11-27-2026.webp` and `public/images/updates/hosting.webp`).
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
  image: "https://d20-public.s3.us-east-1.amazonaws.com/images/updates/update-MM-DD-YYYY/<hero>.webp"
  header: /images/updates/update-MM-DD-YYYY.webp
  ---
  ```
- Keep `description` tight: **100–145 characters, hard max 155 characters** (enforced by `pnpm updates:check`). Name only the day's top 2–4 ships so it wraps cleanly to two balanced lines in the open center of the title-page engraving without crowding the side illustrations. Never cram every commit group into a run-on list.
- Open with:
  `Changes pushed to [D20 Adventures](https://d20adventures.com) since [Update <prev>](/updates/update-<prev>), covering N commits ([full diff on Github](https://github.com/johnpolacek/d20adventures.com/compare/<start>...<end>)).`
- Embed screenshots as raw HTML `<img>` tags on their own paragraphs with real measured `width` and `height` and plain descriptive `alt` text pointing to `https://d20-public.s3.us-east-1.amazonaws.com/images/updates/update-MM-DD-YYYY/<file>.webp`.
- Close with relevant live links to `d20adventures.com` (the pages shipped or updated that day, like `/settings/realm-of-myr/assets?tab=props`, `/assets`, `/ui`, `/playtest`) and `d20bench.com` whenever the update touches D20 Bench, alongside Github and `[D20Adventures.com](https://d20adventures.com)`.
- Run `pnpm updates:check` and a quick verification script checking:
  - `description` is present and `<= 155` characters.
  - Zero em dashes, zero semicolons in prose, zero straight quotes/apostrophes in prose, zero `#` headings, zero banned words, zero sentence-initial `And` / `That is`.
  - Every linked GitHub blob path exists locally.
  - Every `<img>` width/height matches the actual WebP dimensions.

## Step 5: Sync Images, Commit, and Push

1. Upload the post's screenshot folder to S3:
   ```sh
   pnpm stage:sync public/images/updates/update-MM-DD-YYYY
   ```
2. Stage **only** your new post and image files, commit, pull with `git pull --rebase --autostash`, and push to `origin main`.
3. Do **not** run `pnpm deploy:site` automatically — remind John to run `! pnpm deploy:site` when ready to publish the update to production.

## Step 6: Save X and Bluesky Thread Drafts in Buffer

- Draft a concise 3–4 post thread in John's voice (`voice.md` Social threads + `docs/writing-voice.md`):
  - Lead with the commit count and biggest 1–2 concrete ships, keeping the timeframe unspecified (never say "today" or "yesterday").
  - Attach the S3 screenshot URLs (`https://d20-public.s3.us-east-1.amazonaws.com/images/updates/...`) to posts 1–3 with descriptive `altText`.
  - Final post links directly to `https://d20adventures.com/updates/update-MM-DD-YYYY` and includes relevant live `d20adventures.com` or `d20bench.com` links for what shipped when space allows.
  - Check the commit diff for borrowed or adapted open-source projects (`Adapted from`, `Borrowed`, `Copyright`, `github.com/`) and credit them in the post and social threads. On X, tag every named tool and author once using checked handles from `lib/content-queue/handles.json` (verify missing handles from their official site or GitHub profile, never guess). On Bluesky, use plain names instead of X `@handles`.
  - Keep every post well under 280 characters, zero em dashes, zero semicolons, zero emoji.
- Save as **drafts** (`saveToDraft: true`, never scheduled or published automatically!) using the bundled helper script:
  ```sh
  node --env-file=/Users/johnpolacek/Projects/johnpolacek-com-nextjs/.env.local \
    .agents/skills/daily-code-update/scripts/buffer-draft.mjs <draft-payload.json>
  ```
- Report the Buffer draft IDs (X and Bluesky) and the exact draft copy back to John for review.
