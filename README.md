# D20 Adventures

[D20 Adventures](https://d20adventures.com) is an open source platform for building and playing 5e fantasy adventures with an AI Game Master, solo or multiplayer.

## Agent Prompts

Paste one of these into Claude Code, Codex or another coding agent.

Host your own game on your computer with the desktop app, by yourself or with friends who join from the web:

```text
Help me host my own game in D20 Adventures on this computer. I can play by myself or with friends who join from the web.

Follow https://d20adventures.com/host.md. Fetch the raw file so you read all of it.
```

Set up local development:

```text
Clone https://github.com/johnpolacek/d20adventures.com and read README.md and AGENTS.md. Set it up for local development of the website and the desktop app. Check that Node.js 24 or newer, pnpm and Rust are installed, and tell me what is missing before installing anything. Run pnpm install. Copy .env.example to .env.local and walk me through the required section: run npx convex dev to create a Convex dev project, generate STORE_SERVER_SECRET and set it in Convex too, then Clerk and Gemini keys. Ask me for each secret instead of guessing. Then run pnpm dev, which starts Convex, the local website and the desktop app pointed at http://localhost:3000. Confirm http://localhost:3000 loads, I can sign in, and the app opens connected to localhost.
```

Understand how it works:

```text
Clone https://github.com/johnpolacek/d20adventures.com and read README.md and AGENTS.md. Explain the architecture, then follow one player turn from the moment an action is submitted to the narration that comes back, through packages/gm-core and the website or desktop app. Point me to the files that matter at each step.
```

Create your own adventure:

```text
Clone https://github.com/johnpolacek/d20adventures.com and read README.md and AGENTS.md. Walk me through creating my own adventure, one step at a time. Use the adventures under content/settings as examples. Start with the story and encounters in markdown and validate them with lib/wiki-adventures. Then explain what the art and 3D stage for each encounter involve, and ask me how far I want to go before starting on them.
```

## How It Works

Adventures are written in markdown and compiled into encounters. A game master core runs each turn: it orders the party and NPCs, decides when a roll is needed, applies the SRD 5.2.1 rules, and narrates the result with an LLM. Encounters play out on a painted 3D stage with a top-down floor plan.

The same core runs in two places: the website, backed by Convex, and a Tauri desktop app, backed by SQLite.

## Stack

- Next.js 16, React 19, Tailwind 4
- Convex for data, Clerk for auth
- Vercel AI SDK with Gemini and OpenAI models
- Three.js for the encounter stage
- Tauri 2 with a bundled Node runtime for the desktop app
- pnpm workspaces, Playwright

## Layout

| Path | What it is |
| --- | --- |
| `packages/gm-core` | The game master: turn flow, NPC turns, rolls, narrative. No framework imports. It reaches the outside through `src/ports.ts`. |
| `packages/srd` | SRD 5.2.1 as typed data |
| `packages/stage` | Stageview, the 3D encounter stage, plus its sets, stagings and generated floor plans |
| `lib/gm-server` | Binds the core to the website |
| `lib/wiki-adventures` | Compiles and validates markdown adventures |
| `content/settings` | Settings and adventures in markdown |
| `app` | The Next.js site. Server actions live in `app/_actions`. |
| `packages/ui` | `@d20/ui`: shared UI for site and desktop, including the stage HUD, dice and journal |
| `convex` | Database schema and functions |
| `apps/desktop` | The Tauri desktop app. `apps/desktop/runtime` is its Node game runtime. |

## Development

```sh
pnpm install
pnpm dev            # Convex, the website and the desktop app (paired with http://localhost:3000)
pnpm dev:web        # Convex and the website only
pnpm dev:app        # Desktop app alone, pointed at d20adventures.com (for sharing live invite links)
pnpm dev:app:local  # Desktop app alone, pointed at a local website (http://localhost:3000)
pnpm dev:fresh      # Kill ports and clear .next/dev first, then dev
```

Copy `.env.example` to `.env.local` and fill in the required keys: Convex, Clerk, a shared store secret and Gemini.

Hosted games live in the database of whichever website the desktop app is pointed at. `pnpm dev` pairs the app with `http://localhost:3000` so local lobby and stage changes show up immediately without pushing (invite links only work on this computer). Run `pnpm dev:app` — or switch sites in the dev app's header, Hosting page, or party setup — when you want invite links on `d20adventures.com` that friends can join. Each site keeps its own account link.

## Self-Hosting

You can run your own instance of the website and desktop host completely outside `d20adventures.com` (under `AGPL-3.0`; see [License](#license)):

1. **Deploy Convex** (`npx convex deploy`) and set `STORE_SERVER_SECRET` in both Convex (`npx convex env set STORE_SERVER_SECRET <value>`) and your web host environment.
2. **Set up Clerk** for authentication (`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`) and set `NEXT_PUBLIC_APP_URL` to your site's URL.
3. **Configure S3 storage** (`AWS_KEY`, `AWS_SECRET`, `AWS_REGION`, `AWS_BUCKET_DATA`, `AWS_BUCKET_PUBLIC`) for hosted narrator audio clips, character uploads, and stage assets (`pnpm stage:sync`). Set `GOOGLE_GENERATIVE_AI_API_KEY` if you also want the site's built-in solo web demo enabled.
4. **Deploy the Next.js site** (Vercel or any Node host running `pnpm build && pnpm start`).
5. **Point the desktop app at your instance** by launching it with `D20_SITE_URL=https://your-domain.example` so account linking, hosted lobbies, and turn jobs connect to your server instead of `d20adventures.com`.

Note: heavy 3D figure `.glb` files and stage art live in object storage rather than git, so a self-hosted instance can either use your own authored adventures and assets or build packages from the repo's markdown and stage definitions.

## Checks

```sh
pnpm --filter @d20/gm-core test     # Game master tests
pnpm test:srd                       # SRD data checks
pnpm stage:plans:check              # Fails on a stale floor plan
pnpm test                           # Build plus Playwright
```

Run `pnpm stage:plans` after changing a set or a staging.

## Contributing

For features and improvements, please open a PR with a short proposal in `proposals/<slug>/README.md` instead of code changes. For small bugs, typos, and tiny tweaks, a direct code PR is welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for the format and a copy-paste agent prompt.

## License

- **Code:** Licensed under the [GNU Affero General Public License v3.0](LICENSE) (`AGPL-3.0-only`). You are free to run, self-host, modify, and contribute; if you operate a modified version over a network, you must make the modified source available under AGPL-3.0.
- **Realm of Myr content & assets:** The original Realm of Myr setting, adventures, characters, artwork, 3D figures, stage sets, and audio (`LicenseRef-D20-Adventures`) are Copyright John Polacek / D20 Adventures, All Rights Reserved. See [content/settings/realm-of-myr/LICENSE](content/settings/realm-of-myr/LICENSE). Free for personal, non-commercial play on d20adventures.com and in private self-hosted games with friends.

This work includes material from the System Reference Document 5.2.1 ("SRD 5.2.1") by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.
