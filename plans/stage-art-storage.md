# Stage Art Out of Git

Status: a plan for John to review, 2026-12-27. Nothing here is built.

## Why

`public/stage` is 341 MB in 1,367 files, about half of a checkout. Git keeps every version of every picture, and this folder grew by about 110 MB in the last week of December, 88 MB of it textures. The bucket already holds all of it, because `pnpm stage:sync` uploads it for the live site.

The catch is that git does one job the bucket does not. A commit says exactly which version of each file it was built with. The bucket holds only the newest file under each name, so an old commit, or a release built from a tag, would get today's art. Whatever replaces git has to keep that.

## The Shape

A list in git names every file and its fingerprint. The files themselves live in the bucket.

- **The list.** `stage-art.lock.json` at the repo root: each path with its SHA-256 and size, sorted, one file to a line so two sessions' changes merge.
- **The store.** Each file goes up once under its fingerprint, `stage-art/<sha256>`, and is never overwritten. The live path, `stage/...`, is still written too, so the site, the desktop app and `served()` do not change.
- **`pnpm stage:pull`.** Fetches what the list names and the folder lacks, over CloudFront, with no keys, so CI and anyone who clones the public repo can run it. It checks each fingerprint and keeps a cache in `node_modules/.cache/d20-stage-art`.
- **`pnpm stage:sync`.** As now, and it also stores the file by fingerprint and writes the list.
- **`pnpm stage:art:check`.** Fails when a file in the folder is not in the list or differs from it, and when the store lacks a file the list names.

What stays in git: the small text files in the folder (JSON, Markdown, licence notes, HTML, JS), 23 files, plus the one WASM file. They are read in diffs and some hold credits.

## What Reads the Folder

Each of these needs the files on disk, so each needs a pull first.

| Reader | Change |
| --- | --- |
| `.github/workflows/ci.yml` | Pull after install, with the folder cached on the list's hash. Desktop prep reads it. |
| `.github/workflows/desktop-builds.yml` | Pull before the build, on Mac, Windows and Linux. |
| `apps/desktop/scripts/build-runtime.ts` | It copies the folder into the app. Fail with "run `pnpm stage:pull`" when a listed file is missing. |
| `apps/desktop/scripts/verify-bundle.ts` | It compares the app with the folder, so a missing file would pass on both sides. Compare with the list instead. |
| `scripts/adventure-packages.ts` | Gathers and hashes files from the folder. Needs the pull only. |
| Tests in `asset-library/*.test.ts` | They check that each texture exists. CI does not run them, so this is a pull on the machine that does. |
| `scripts/desktop-release.sh` | It refuses uncommitted changes by asking git, which will no longer see art. Run `stage:art:check` there too. |
| `scripts/deploy-site.sh` | None. Deploys already leave the folder out. |
| The dev site | None. A file that is not here is already fetched from the bucket. |

## Risks

- **Another session's unsaved art.** Git warns before it overwrites a changed file. `stage:pull` must do the same: if a file on disk matches neither the list nor the last pull, stop and name it.
- **Art made but never synced.** A commit could name a file nobody else can get. `stage:sync` is the only thing that writes the list, and it uploads first. CI runs the check.
- **Leaving the folder behind on a pull.** The commit that stops tracking these files deletes them from every other checkout that pulls it. Each then runs `stage:pull`. John's Mac keeps its files if they are untracked there.
- **The live path changes at sync, before the deploy.** This is true today and stays true. Serving the site from the store instead would fix it, and is not part of this plan.
- **Old history.** `.git` stays about 1 GB. This stops the growth and does not shrink it.

## Why Not Git LFS

It also keeps a fingerprint in git and the file elsewhere, with less code to write. But it adds a second store beside the bucket, with its own storage and transfer limits, and every clone and CI run counts against them.

## Steps

1. Write the list, the store, `stage:pull` and `stage:art:check`, with tests for the overwrite guard. Git still tracks everything, so nothing can break.
2. Add the pull and the check to CI and the desktop builds. Prove it on a fresh clone with `public/stage` deleted: desktop prep, the art tests, `packages:check` and one build on each system.
3. Stop tracking `public/stage/textures`, 120 MB and most of the growth. Run a desktop release that way.
4. Stop tracking the rest of the folder's pictures, sounds and models.
5. Update `AGENTS.md`, `packages/stage/AGENTS.md` and the scripts' headers.

Steps 1 and 2 can be dropped at no cost. Step 3 is undone by adding the files back.

## For John to Decide

- **Textures first, or everything at once?** Textures first. One release proves it on the folder that grows fastest.
- **Keep old files in the store forever?** Yes. They are what lets an old commit build, and the store grows no faster than git does now.
