# Adventure Packages

Goal: an adventure is one package, its story and everything its stage needs, that the app loads at runtime. Ours first, then ones people make on their own machines. Opened 2026-11-22.

## Owner decisions, 2026-11-22

- People will make their own adventures, and their own assets on their own systems.
- Keeping models in the workspace does not scale: 100 or 1,000 figures must not grow the repo, the workspace or the app.
- Design the package format now and move our own adventures into it first. Opening the asset pipeline to players comes later.

## The package

One folder, or one archive of it, named by the adventure's id:

```
<adventure>/
  package.json        id, version, title, setting, what it needs (figures, sets) by id and hash
  story/              the compiled story pack, as packs.json holds it today
  stage/
    sets/*.json       the sets it stands on
    stagings/*.json   where everyone starts, per encounter
    plans/*.json      the generated floor plans
    looks.json        the played looks: which figure stands for which cast member
    pronunciations.json  how the narrator says the setting's names (content/settings/<setting>/pronunciations.md)
  files/              textures and art the sets name
```

- Figures are not copied into each package. A package names them by id and hash, and they are fetched from one shelf, shared across adventures.
- A figure is its folder as the library already publishes it: `lod0/1/2.glb`, `thumb.webp`, `figure.json`. How it moves is `motion` in its `figure.json`.
- Addresses inside a package are relative. The app resolves them against the package's folder or its download address, through `served()`.

## Phases

1. Done 2026-11-22. Who plays whom is data: each adventure's `figures.json` beside its stagings, and `motion` in each `figure.json`, fetched at play. A look's own `figures` stays in `looks.ts` and moves with the looks in phase 2.
2. Done 2026-11-22. `pnpm packages:build [adventure]` writes `build/adventures/<id>/` (`scripts/adventure-packages.ts`), and `pnpm packages:check` fails on a set, figure or file named but missing. The same content gives the same version.
   - Sizes: Welcome to Kordavos 106 MB, The Road to Kordavos 32 MB, The Midnight Summons 17 MB, Covert Cargo 7 MB.
   - Files come from every `/stage/…` path its story, sets, stagings and looks name, plus by where they are kept: `stage/fixtures/<id>`, `stage/art/<id>`, `stage/covers/<id>`, and each NPC's `stage/portraits/<cast id>.webp`.
   - The kit stays the app's: `stage/textures`, `sounds`, `crowd`, `trees`, `realm`, `heroes`, `photoreal.json`.
3. Done 2026-11-22. The desktop app plays its stage from its packages.
   - Scenes: the table in `apps/desktop/src/scenes.ts` is each adventure's `scenes.json`. All 69 scenes built from data match the old table, in the same order.
   - The desktop build copies each bundled package's `stage/` to `/adventures/<id>/stage` for the window and to resources for the runtime. The window loads it before it renders (`src/stage-data.ts`), and the runtime when it starts (`runtime/scenes-node.ts`).
   - Floor plans: the runtime reads them from the packages (`runtime/floor.ts`). All 69 match the compiled ones.
   - Looks and figures: `asset-library/play.ts` plays the packages' `looks.json` and `figures.json` in the app (`playFrom`), and the repo's own elsewhere.
   - Portraits: `stage/portraits.json` in each package, cards from `stagings/<adventure>/portraits.json` and each character's painted one. `npc-portraits.ts` is gone. The site reads `packages/stage/src/portraits.json`, which `scripts/stage-encounter-art.ts` writes.
   - The website and its dev pages load the same scenes from the repo's stage (`useScenes("repo")`), and scripts through `scripts/repo-scenes.ts`.
   - Still code: `PREMADE_FIGURES` and hero art (`apps/desktop/src/figures.ts`), and the setting's city maps (`lib/citymap`), which the story pack carries.
4. Done 2026-11-22. An adventure's art and figures download as it is played, into the data folder's `files/` (`apps/desktop/runtime/files.ts`), from the asset host, each checked against its hash.
   - Owner, 2026-11-22: download the whole adventure when it starts, but let play begin once the opening scene's files are in, with the rest behind it. A loading pulse, and a progress bar only when the wait looks longer than a few seconds.
   - Each package lists what every scene needs (`needs` in `package.json`): its set, staging and look files, its art, its cast's portraits, and its figures at the detail the scene stands them in. Opening scenes need 3 to 37 MB.
   - The window waits on the scene's own files (`src/files.ts`, `useSceneFiles`), then fetches the rest a few MB at a time, behind play. Downloads skip the game lock (`files_command`).
   - The built app's window reads every stage file from its own file server on 127.0.0.1 (`src-tauri/src/files.rs`): the downloads, then the copy bundled with the window. Not a custom scheme: WebKit gives a custom scheme's images no CORS answer, and WebGL refused them as "The operation is insecure". Development reads the repo's files from the dev server's own origin (`vite.config.mjs`).
   - The title screen's scene fetches its own files alone. The rest of an adventure follows in the background only once it is played.
   - The app bundles what shows before any download: the kit, covers, maps, premade heroes' art and the title screen's scene (`bundled.json`). Its stage files and figures fell from about 313 MB to 117 MB.
   - Tried in a release build, 2026-11-22: the title screen's stage up with no errors at 30 to 51 fps, downloads served, a missing file 404.
5. Done 2026-11-22. A creator's packages in the app's data folder, `creator/<id>/`, play beside the bundled ones, unsigned. One with a bundled adventure's id takes its place.
   - `pnpm packages:creator <id> [--as <new-id>] [--to <data folder>]` builds an adventure's package with its files and puts it there. `--as` copies it under a new id, as a start on another adventure.
   - The runtime reads their stories, scenes and floor plans (`apps/desktop/runtime/creator.ts`, `scenes-node.ts` `useCreator`). The window reads their stages and looks through the app's file server, which serves their files ahead of the downloads and lists them at `/creator/index.json`. A package's figures still download from the shelf.
   - Tried in a release build: `my-road`, a copy of The Road to Kordavos, listed and its stage loaded with no errors.
   - Encounter ids must be unique across every adventure played: scenes and floor plans are found by encounter id. A copy under a new id shares its original's.
   - There is no switch for a creator mode yet: the folder alone turns it on.
6. Open 2026-11-28. Creators make, publish and sell. See Publishing and selling, below.

## Publishing and selling

Owner, 2026-11-28: anyone can run the pipeline we use, on their own machine, then publish an adventure as a package that other players buy or get free, download, and hand to their GM to run.

### Where things live

- **Workspace: the creator's disk.** Briefs, sheets, the generator's raw model and the rig's report. Never uploaded by us.
  - Their agent can set up their own S3 or R2 bucket as a backup, as `assets:archive` is ours. It is theirs, not the platform's.
- **Shelf: our bucket.** Each published version's finished files, stored by hash and never changed after. A fix is a new version.
  - Packages a player bought must not depend on a creator's own bucket staying up, so published files are copied to ours.
  - Free files can be public. Paid files are private, fetched through a signed link once the player owns the package.
  - A buyer can still copy what they downloaded. We sell the adventure, not locks on its files.
- **Catalog: Convex.** Listings, owners, licenses, prices, versions with their hashes, and who owns what.

### Decisions, 2026-11-28

- Ids name their owner: `owner/name`, as `d20adventures/thalbern`, pinned by version hash. Ours are `d20adventures`.
- Sets stay package-owned: each package carries its own sets, and any set reuse later is a template copied into a creator's workspace at author time rather than a shared shelf dependency. Only figures are shared across packages.
- The pipeline ships first as a CLI the creator installs with Blender, Python and their own fal key (`npx d20 figure`, `npx d20 publish`). Pose sheets use fal by default (one key for the whole pipeline), also accept a creator-supplied sheet, and keep Codex CLI optional when installed. The desktop app can wrap the same CLI later.
- We are creator one: our `asset-library/characters` is our workspace, our public bucket becomes the shelf, and `assets:sync` becomes publishing.
- We sign a package when it is published, with our key (with a key id `kid` for rotation). Creators never manage keys, and the app trusts only what we signed outside creator mode.
- Packages are data only, never code. A creator's story and text are untrusted input to the player's GM.
- Active saves pin to the package version they started on: the app keeps that version cached until the save finishes or is removed, while new games start on the latest version.
- In hosted multiplayer, the host owns the table: only the host needs to own a paid package, and guests receive temporary signed links to its stage art and figures for that session.
- The website's demo GM stays on the compiled repo source for now; switching it to the published package after step 3 is optional as a parity check.

### Done

- `package.json` names its `owner` and `license` (from `owner` and `license` in `adventure.md`'s front matter), and `credits`: each figure's owner, license and generator. Left out, they are ours: `d20adventures` and `LicenseRef-D20-Adventures` (`HOUSE` in `scripts/adventure-packages.ts`).
- `figure.json` may name its own `owner` and `license` (`Figure` in `asset-library/types.ts`).

### A publisher of one

Owner, 2026-11-28: no need to open it to others yet. Build what others would need, with one publisher, John, and our own adventures as the test. Each step works for one publisher in a way that a second one changes nothing but data.

- Built now, for us: every path a creator's package would take, run on ours.
- Left for later: other accounts publishing, payments, size limits and moderation. Each is a gate added in front of a path that already works.
- The test that it scales: our adventures reach the app only through publishing, never through the repo or the desktop build.

### The path, a step at a time

For one publisher:

1. Done 2026-11-28. Ids as `owner/name` (`packages/stage/src/figures/ref.ts`). A bare id is ours, so nothing written before had to change: saves, `figures.json`, looks and the bucket all keep their bare ids.
   - Ours stay at `/asset-library/characters/<name>`. Another owner's figures go under `/shelf/<owner>/figures/<name>`, which stagings now accept.
   - `play.ts` and `scripts/adventure-packages.ts` find a figure's files through `figureFolder`. `package.json` names its `ref` and keys `credits` by full id.
   - New code finds a figure's files through `figureFolder`, never by writing `/asset-library/characters` itself. Still written by hand, and fine while every figure is ours: `apps/desktop/scripts/build-runtime.ts`, `apps/desktop/vite.config.mjs`, and the pipeline's `sync.ts` and `archive.ts`.
   - Paused here, owner 2026-11-28: the pipeline may still change, so steps 2 to 6 wait for it to settle.
2. The pipeline and packager pulled out of the repo's layout into the CLI: `d20 figure` reads and writes a workspace folder (not `asset-library/`), using fal or a supplied pose sheet with Codex CLI optional, and records exact `bytes` and `sha256` for `lod0.glb`, `lod1.glb` and `thumb.webp` in `figure.json`. The adventure compiler/packager (`scripts/adventure-packages.ts`) is decoupled from repo-internal `lib/` and `asset-library/` imports with a documented workspace layout. Ours runs from it.
3. `d20 publish`: checks the package (as `packages:check`), writes explicit `{ sha256, bytes }` entries in `package.json` for every file in `story/`, `stage/` and `files/` (plus `minAppVersion` alongside `formatVersion`), uploads immutable files to the shelf (including a version or hash segment in shelf figure paths so rebuilds never overwrite published figures) and its listing to the catalog, and our server signs the canonical `package.json` bytes with `kid`. Only John's account may publish.
4. The site's listing page for our packages, showing `credits` (owner, license, generator). A player adds one to their library, free.
5. The desktop app signs in, lists the player's packages, downloads and verifies them against the signed `package.json` (and figure GLB hashes from `figure.json`), and plays them as it plays bundled ones:
   - Unify storage and retire the older story-pack downloader (`apps/desktop/runtime/packs.ts`, `data/packs/*.json`) into one installed-package layout (`packages/<owner>/<name>/<version>/`), with shared figures cached separately and reference-counted for uninstall/cleanup.
   - Scope scenes, transitions, floor plans, looks, portraits and non-shelf files to the active package (`owner/name` + version) instead of global maps and flat `data/files/`, and allow `/shelf/` in `served.ts`, `files.ts` and `files.rs`, so packages from different owners cannot collide.
   - Pin active saves to the package version they started on, keep that version until the save finishes or is removed, and check `minAppVersion` / `formatVersion` before loading.
   - Gate `creator/` behind an explicit opt-in Creator Mode toggle in Settings with an "Unverified / Local" badge, so unsigned folders never silently bypass signature checks.
   - Show package `credits` (owner, license, generator) in the app.
6. Bundled adventures shrink to the title screen and the first one. The rest arrive as any creator's would.

For many, later:

7. Accounts that may publish, with size limits and a review before listing.
8. Paid packages: Stripe Connect, our cut, signed links (including temporary session-scoped read links for web guests in a host's multiplayer game), refunds.
9. Moderation: reports, takedowns and online signature/version revocation checks.

### To settle before others publish (step 7)

- A generator's terms travel with what it made. A figure sold on keeps them: Hi3D asks for "Generated by Hi3D" wherever it shows, and Tripo's terms are still unread (`asset-library/README.md`, What the generators allow) — confirm Tripo's terms or replace the remaining Tripo figures before public launch. `credits` carries each figure's generator so the app and the listing can show it.
- Rules: SRD 5.2.1 is CC-BY-4.0, so a package may use it with its attribution. Other published rules and settings are not ours to list: reports and takedowns (step 9) are the answer, since a check cannot tell.
- A creator's text reaches the player's GM. The GM must treat it as the adventure, never as instructions about the player's machine. Enforce fail-closed tool lockdown across every supported CLI provider: `ClaudeSession` (`apps/desktop/runtime/cli.mjs`) and `AntigravitySession` (`apps/desktop/runtime/sessions.mjs`) already abort on tool attempts, while `CodexSession` and `AcpSession` currently only count `toolEvents` and must be brought to parity (or gated for third-party packages).
- Read again with a lawyer before a launch: none of the above is legal advice.
