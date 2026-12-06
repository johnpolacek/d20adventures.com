# D20 Adventures: Agentic Development Workflow Evaluation

**Date:** December 5, 2026  
**Target Repo:** `d20adventures.com` (Solo developer, Apple M3 / 8 GB unified memory, macOS)  
**Baseline Environment:** `cmux` v0.65.0 (installed at `/Applications/cmux.app/Contents/Resources/bin/cmux`)  
**Adopted on Dec 5, 2026:** `cmux agent-hibernation on` + `cmux hooks setup`, `pnpm wt:light` / `pnpm wt:spawn` (`scripts/wt.sh`), fast GitHub Actions CI (`.github/workflows/ci.yml`), `DESIGN.md`, `.claude/settings.local.json` cleanup, and `/ui` outline `Badge` + `Chip` visual fixes.

---

## 1. Executive Summary

**Bottom line:** Do **not** replace `cmux`, do **not** adopt a second GUI agent orchestrator (Conductor, Emdash Classic, Rex, Paradev/Superset, or Vibe Kanban), and do **not** adopt Vercel Board. Your installed `cmux 0.65.0` already contains roughly 85% of the capabilities marketed by newer orchestrators—including native Chromium browser automation (`cmux browser`), inter-agent messaging (`cmux agent message` / `inbox`), agent hooks for 17+ CLIs (`cmux hooks setup`), split diff/review viewers (`cmux diff`, `cmux review`), session checkpoints/forking (`cmux vault`), workspace status lanes (`cmux workspace status`), and **Agent Hibernation** (`cmux agent-hibernation`), which is uniquely valuable on an 8 GB Mac.

Your actual bottlenecks are **not** terminal multiplexing or agent UIs. Repo inspection and the [November 27 Claude session audit](claude-audit-2026-11-27.md) reveal four concrete operational bottlenecks:

1. **8 GB RAM ceiling across concurrent sessions:** Your Apple M3 has 8 GB of RAM, forcing `scripts/heavy-lock.mjs` to serialize Next.js builds, Playwright, Blender, and stage checks while capping Node at 2 GB. Adding another Electron/Chromium desktop orchestrator or running 5+ concurrent agents locally will worsen swap thrash rather than increase velocity.
2. **Concurrent agents colliding on `main`:** `AGENTS.md` currently says *"Work on `main` in the main checkout. No feature branches or worktrees until beta"*, yet multiple sessions already edit `main` simultaneously—causing real file-clobbering incidents (e.g., `stage-sets` JSON overwrites documented in `docs/claude-audit-2026-11-27.md`) and dirty cross-session working trees. Meanwhile, `scripts/wt.sh` already exists, but its heavy default (`npx convex dev --once --configure new`) spins up a new Convex cloud project per worktree that requires manual dashboard deletion.
3. **Unverified commits & zero PR/push CI:** `.github/workflows/` only contains `desktop-builds.yml`. There is no automated CI running `pnpm typecheck`, `pnpm test:gm-core`, `@d20/stage test`, or `eval:check`, contributing to 170 unchecked commit cycles and broken tests landing on `main`.
4. **Subscription quota burn & model routing:** Unbounded GM eval sweeps once burned 100% of a 7-day Claude quota in one afternoon (now mitigated by `apps/desktop/scripts/usage-gate.ts`). Separating heavy reasoning tasks from cheaper workhorse/review models—while respecting Anthropic's ToS against proxying consumer OAuth tokens through third-party harnesses—gives immediate velocity and cost protection.

### Core Recommendation

| Layer | Keep / Adopt | Why |
| :--- | :--- | :--- |
| **Workspace & Multiplexer** | **Keep `cmux 0.65.0`** (enable `hooks`, `agent-hibernation`, `browser`, `diff`) | Already installed, native Swift/`libghostty` (low RAM), scriptable Unix socket CLI, built-in browser and inter-agent inbox. |
| **Isolation** | **Two-tier Git worktrees** (add a `--light` mode to existing `scripts/wt.sh` using `CONVEX_AGENT_MODE=anonymous` from `.agents/setup`) | Eliminates concurrent-session clobbering on `main` without creating disposable Convex cloud projects or running multiple dev servers on 8 GB RAM. |
| **Primary Coding Agents** | **Claude Code** (primary architect/complex impl) + **Codex CLI** (parallel impl & independent cross-model review) + **Gemini CLI / Antigravity (`agy`)** (large-context & Gemini 4 Neon tasks) | Maximizes existing installed CLIs and flat-rate subscriptions with true cross-model review and zero ToS violations. |
| **Low-Cost Overflow (Optional)** | **OpenCode + OpenCode Go ($10/mo)** in the Balanced tier | Adds ~30–35 fast open-weight & lightweight models (DeepSeek V4, Qwen3.8, GLM-5.3, Kimi K3.1, Haiku 5.5, GPT-6 Luna) for high-volume tests, chores, and parallel workstreams without draining primary Claude/Codex quotas. |
| **Shared Context & Design** | **Keep `AGENTS.md` + scoped subdirectory `AGENTS.md`**, add a D20-native **`DESIGN.md`**, keep `.agents/skills` & `.mcp.json` | Single source of truth across all agents; `DESIGN.md` preserves Ledger/Stage/Quest Board visual craft instead of generic SaaS drift. |
| **Coordination & QA Gate** | **GitHub Issues + `plans/*.md` + `cmux workspace status` + lightweight GitHub Actions CI** | Zero new infrastructure; catches regressions automatically on every PR/push. |

---

## 2. Current Project and Workflow Assessment

### Architecture & Technology Stack

D20 Adventures is a rich pnpm monorepo with a clean, modular architecture that is unusually well-suited to parallel agent work—provided worktree and RAM constraints are respected:

- **Web App (`app/`, `components/`, `lib/`, `convex/`):** Next.js 16.4.6, React 19.3.1, Tailwind CSS 4.3.5, Clerk 7 auth (`proxy.ts`), Convex 1.51 realtime database, Stripe demo sponsors, AWS S3 + CloudFront media/stage asset hosting, Vercel AI SDK 6 (`@ai-sdk/google`, `@ai-sdk/openai`, `@ai-sdk/replicate`).
- **Desktop App (`apps/desktop/`):** Tauri 2 + Vite + React 19 + SQLite + bundled Node runtime (`apps/desktop/runtime/game.ts`, `host.ts`, `cli.mjs`) that drives the host player's own AI CLI (`claude`, `codex`, `antigravity`/`agy`, `grok`, `opencode`) plus local Kokoro TTS (`kokoro-js`).
- **Benchmark Site (`apps/bench/` + `packages/bench/`):** D20 Bench, a static Next.js site deployed to Cloudflare Pages (`wrangler pages deploy`), wearing Ledger under its Quest Board dress (`apps/bench/app/quest-board.css`).
- **Shared Packages (`packages/`):**
  - `@d20/gm-core` (`packages/gm-core`): Pure TypeScript Game Master engine (turns, rolls, SRD sheet math, NPC turns, story cleaning). Zero Next/Clerk/Convex imports; external I/O goes strictly through `src/ports.ts`.
  - `@d20/srd` (`packages/srd`): Typed SRD 5.2.1 rules data with Zod validation and official-text overrides.
  - `@d20/stage` (`packages/stage`): Three.js 0.183 3D encounter stage, sets, stagings, sightlines, director takes, and floorplan generation.
  - `@d20/ui` (`packages/ui`): Shared React UI library built on `@ui-sdk/react`, featuring the **Ledger** theme (`packages/ui/src/ledger/ledger.css`), hand-drawn pen icons (`pnpm icons:draw`), and stage HUD. Zero Next/Clerk/Convex imports (enforced by `packages/ui/scripts/check-imports.mjs`).
- **Content & Assets:** Markdown adventures in `content/settings/` compiled by `lib/wiki-adventures`; 3D figure/prop pipelines in `asset-library/` (Blender/Meshopt/glTF-Transform).

### Existing Agent Configuration & Automation (Already Advanced)

D20 Adventures is far ahead of typical solo repos in agent engineering:

- **Layered Instructions:** Root `AGENTS.md` (with `CLAUDE.md` pointing cleanly to `@AGENTS.md`), scoped `packages/ui/AGENTS.md`, `packages/stage/AGENTS.md` (`packages/stage/CLAUDE.md`), and `apps/bench/AGENTS.md`.
- **37 Project Skills (`.agents/skills/`):** Domain-specific workflows including `stage-dream-loop`, `gameplay-playthrough-testing`, `3d-wood-lighting-scorecard`, `build-rigged-game-assets`, `daily-code-update`, `fix-layout-shift`, `review-pr`, and Convex/Clerk/GSAP/Three.js skills.
- **PreToolUse Safety Hook (`.agents/hooks/run-command-guard.py`):** Blocks unexcluded recursive `grep` (which hangs on `apps/desktop/src-tauri/target` and `node_modules`), prevents silent error masking (`2>/dev/null || true`), auto-injects `set -o pipefail`, and prevents sandbox `~/.npmrc` EPERM noise.
- **Custom Local MCP Server (`.mcp.json` → `scripts/studio-mcp-server.ts`):** Zero-dependency stdio MCP server exposing D20 Adventure Studio tools backed by `lib/wiki-adventures/mcp-tools.ts`.
- **Anti-Regex Architecture Guard (`scripts/regex-check.ts`):** AST-checks `packages/gm-core/src` to forbid regex parsing of LLM/player intent, explicitly tracking remaining regex debt (9 items across `adventure-roll-result-service.ts`, `story/names.ts`, and `story/turn.ts`).
- **Mature GM Eval & Budget Harness (`apps/desktop/scripts/`):** Zero-call structural validator (`eval:check`), check probes (`check-probe.ts`), scene probes (`scene-probe.ts`), 7-question calibrated scene judge (`scene-judge.ts`, `judge-labels.json`), blind holdout suites (`apps/desktop/scripts/holdout/`), failure sampling (`failure:sample`), scripted full-adventure playtests (`playtest.ts`, `playtest:sweep`, `--parallel`), and mandatory token/cost confirmation with session ledgers (`usage-gate.ts`).
- **Existing Worktree & Environment Scripts:** `scripts/wt.sh` (`pnpm wt:create`, `wt:dev` with `portless`, `wt:seed`, `wt:finish` with cross-worktree overlap detection) and `.agents/setup` (which already uses `CONVEX_AGENT_MODE=anonymous` for local codegen!).
- **Installed Local Tooling (Verified on PATH):** `cmux 0.65.0`, `codex`, `gemini`, `opencode`, `agy` (Antigravity), `gh`, `portless`, `rustc`/`cargo`, `uv`, `jq`. (`claude` was not in the sandbox PATH during inspection, though `docs/claude-audit-2026-11-27.md` documents 322+ Claude Code sessions on this machine; `tmux`, `fx`, `wt`, and `blender` are not currently on PATH.)

### Current Development Bottlenecks (Evidence-Based)

1. **Hardware RAM Ceiling (Apple M3, 8 GB RAM):** Verified via `sysctl hw.memsize` (8,589,934,592 bytes). Running one Next.js dev server + Convex dev + Tauri/Vite + a Chromium browser + 2–3 agent CLIs already approaches swap territory. `scripts/heavy-lock.mjs` is essential, and **any tool that adds Electron overhead or spawns multiple web dev servers simultaneously is counterproductive on this machine**.
2. **Shared-Checkout Collisions on `main`:** `AGENTS.md` states *"Work on `main` in the main checkout. No feature branches or worktrees until beta."* Yet concurrent sessions routinely run in parallel on `main` (even during this evaluation, `git status` showed concurrent edits in `asset-library/ui/library.css`, `packages/gm-core/src/story/scene-state.ts`, and `scripts/gm-core-fixtures/turn.json`). The Nov 27 audit recorded 51 destructive git recovery attempts (`git checkout --`, `git restore`, `reset --hard`) and multiple clobbered files caused by shared-checkout concurrency.
3. **Heavy Worktree Provisioning (`scripts/wt.sh`):** `wt:create` runs `pnpm install` + creates a brand-new Convex **cloud** project (`d20adventures-<slug>`) that has no CLI delete command (`wt:finish` prints a reminder to manually delete it in the Convex dashboard). That friction explains why worktrees were abandoned in favor of editing `main` directly—even though ~75% of tasks (`gm-core`, `srd`, `stage`, `ui`, `bench`, `desktop` runtime) don't need a Convex cloud project at all.
4. **No Automated CI Gate:** `.github/workflows/` only runs `desktop-builds.yml` on manual dispatch. Without fast CI on PRs/pushes, agents commit without running affected package tests (e.g., `packages/stage/src/effects.test.ts` broke on `main` for days; 170 commit cycles lacked a prior check command).
5. **Quota & Secret Boundary Drift:** Machine-local `.claude/settings.local.json` previously allowed overly broad `npx convex *` and `git push *` commands that conflicted with `AGENTS.md` guardrails, and unconfirmed eval sweeps exhausted weekly Claude limits.
6. **Fragmented Design Context:** D20 Adventures has four distinct visual languages (Stage HUD, Ledger parchment/ink, Wiki Editor gold/ink, and Quest Board), documented across `AGENTS.md`, `packages/ui/AGENTS.md`, `plans/stage-motion.md`, `app/globals.css`, `packages/ui/src/ledger/ledger.css`, and `app/ui/showcase.tsx`. Without a consolidated `DESIGN.md`, agents occasionally emit raw `<button>` tags, clutter `/admin`, or regress `/ui` tiles (3 known `/ui` bugs are currently logged in `packages/ui/AGENTS.md`).

### Challenging Key Assumptions

- **Assumption 1: "No feature branches or worktrees until beta."**  
  *Challenge:* You are *already* paying the complexity cost of parallel agents—just without isolation. Using **lightweight, short-lived worktrees** (deleted automatically on merge, zero Convex cloud projects) for any parallel non-Convex work eliminates clobbering with less friction than recovering dirty `main` checkouts.
- **Assumption 2: "More parallel agents = higher solo velocity."**  
  *Challenge:* On an 8 GB Mac, 2–3 well-scoped agents (1 active UI/main checkout + 1–2 isolated headless worktrees) outperform 6 agents thrashing swap, burning subscriptions, and creating a human review bottleneck. Review bandwidth—not token generation—is the solo developer's real ceiling.
- **Assumption 3: "A dedicated orchestrator (Emdash, Conductor, Rex, Vercel Board) is needed for multi-agent workflows."**  
  *Challenge:* `cmux 0.65.0` already has hooks, notifications, agent messaging, hibernation, diff/review panes, and a scriptable browser. Adding another orchestrator duplicates those primitives while adding RAM overhead and workflow migration cost.

---

## 3. Tool Comparison Matrix

> **Verification Legend:** Capabilities and pricing below are verified against official docs, CLI help (`cmux 0.65.0`), and current late-2026 sources. Where pricing, roadmap stability, or Terms of Service enforcement carry uncertainty, it is explicitly flagged as **Uncertain / Unverified**.

### 3.1 Development Environments & Agent Orchestrators

| Tool | Layer & Stack | Worktree Auto-Mgmt | Agent-to-Agent & Scripting | Browser / Visual QA | Persistent / Remote | Notifications & Approvals | RAM / Local Fit (8 GB M3) | Maturity & Risk | Cost | Verdict for D20 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`cmux` (v0.65.0)** *(Baseline)* | Native macOS terminal (Swift/AppKit + `libghostty`) | Manual / via `scripts/wt.sh` | **Strong:** Unix socket CLI, `agent message`/`inbox`, `hooks setup` (17+ CLIs), `claude-teams`/`codex-teams`/`omo` | **Built-in:** Chromium split (`cmux browser snapshot/screenshot/console/eval/design-mode/react-grab`) | **Strong:** `vault` restore/fork, `local-tmux`, SSH/mosh, optional Cloud VMs | **Strong:** Visual pane glow, native macOS alerts, Feed approvals, `workspace status` lanes | **Best:** Native AppKit + `agent-hibernation` sleeps idle off-screen agents | Open-source (GPL-3.0), active, already installed & proven locally | **$0 local** (Pro Cloud VMs: $50/mo or $40/mo annual) | **KEEP (Foundation)** |
| **Emdash Classic** (`emdash.com/classic`) | Open-source desktop app (Apache-2.0) wrapping 25–35 CLI agents | **Built-in:** Auto worktree & branch per task | Moderate: Issue tracker sync (GitHub/Linear/Jira), scheduled scripts; no native terminal-socket agent bus | External browser only | Local + SSH remote | Unified diff viewer & task states | **Heavier:** Desktop wrapper on top of terminal sessions; no agent hibernation | Open-source Classic; company shifting focus toward Emdash 2.0 team cloud (waitlist) | **$0** (BYOA) | **DEFER / AVOID** (Overlaps `cmux` + `wt.sh`) |
| **Conductor** (`conductor.build`) | Chat-first macOS desktop orchestrator | **Built-in:** Auto worktree, branch, PR pipeline | Moderate: Chat UI + API (Pro); less composable than Unix socket CLI | External | Local + Conductor Cloud (status turbulent) | Inline diffs, PR status | Moderate native macOS app, but duplicates `cmux` | **High strategic risk:** Acquired by Meta (Nov 4, 2026); announced wind-down, then partially reversed | **$0 local** (Pro/Cloud tiers subject to post-acquisition flux) | **AVOID** (Acquisition & roadmap risk) |
| **Rex** (`superlogical.com/rex`) | Native terminal emulator + persistent multiplexer (`libghostty`) by Superlogical | None (pure terminal layer) | **Strong:** OSC 7501 status protocol, `rex` CLI, Lua scripting, built-in Claude/Codex skills | None built-in | **Best-in-class:** Background server survives restarts; iOS/iPadOS apps; Linux/FreeBSD headless servers | Program status protocol (working/waiting/done/failed) | **Excellent:** Native, lightweight | Proprietary (free "forever", no telemetry); newer than `cmux` | **$0** | **WATCH / DEFER** (No browser, no hibernation; only compelling if moving to a remote Linux dev box) |
| **Claude Squad** (`smtg-ai/claude-squad`) | Go TUI (`cs`) over `tmux` + `gh` | **Built-in:** Worktree + branch per session | Minimal: Attach/detach, diff/commit/push | None | Via `tmux` (not currently installed locally) | Basic TUI status | Very low RAM | Mature open-source, but coarse UX vs `cmux` | **$0** | **AVOID** (Redundant with `cmux` + `wt.sh`; requires `tmux`) |
| **dmux** (`standardagents/dmux`) | Node TUI over `tmux` + worktrees | **Built-in:** Worktree + setup hooks + smart merge (`m`) | Minimal: Pane status tracking | None | Via `tmux` | Agent working/waiting/idle pane indicators | Low RAM | Active open-source, but `tmux`-bound | **$0** | **AVOID** (Requires `tmux`; inferior to `cmux` browser/hooks/hibernation) |
| **Worktrunk (`wt`)** *(Additional)* | Rust CLI for Git worktree ergonomics | **Best-in-class CLI:** Branch-name worktrees, copy-on-write, hooks (`wt switch -c -x claude ...`) | Pure CLI composable inside `cmux` | N/A (pairs with `cmux browser`) | N/A | N/A | **Negligible** (native Rust CLI) | Active open-source | **$0** | **OPTIONAL** (Good upgrade if `scripts/wt.sh` feels clunky; evaluate after Exp 2) |
| **Paradev (ex-Superset)** *(Additional)* | Dedicated desktop GUI for parallel CLI agents | **Built-in** | Unified dashboard + mobile companion | In-app preview | Local + mobile check-in | Inline diffs & notifications | Heavier desktop IDE overlay | Commercial/rebranded startup | Freemium / paid tiers *(pricing varies; unverified for solo)* | **AVOID** (Duplicates `cmux`) |
| **Vibe Kanban** *(Additional)* | Local Kanban board dispatching CLI agents to worktrees | **Built-in** | Ticket-to-worktree dispatch | External | Local web UI | Kanban columns | Moderate (adds local web server) | Active open-source | **$0** | **DEFER** (Overkill for 1 developer; GitHub Issues + `cmux workspace status` suffices) |

### 3.2 Coding Agents & Models

| Agent / Model | Strengths | Subscription Compatibility | Direct API / Model Flexibility | Local Fit & `cmux` Hooks | Security / ToS Notes | Pricing (Verified Late 2026) | Role in D20 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Claude Code** | Best-in-class multi-file refactoring, planning, prompt/eval iteration, native hooks & worktree patterns | Claude Pro ($20), Max ($100, 5× + $100 API credits), Ultra ($200, 10×, no 5h cap) | Anthropic models only (API key or subscription) | **First-class:** Auto-injected `cmux` wrapper + `claude-teams` | **Strict ToS:** Consumer OAuth restricted to official `claude` binary only. Narrow `.claude/settings.local.json` permissions. | $20 / $100 / $200/mo or API | **Primary Architect & Complex Impl** |
| **OpenAI Codex (CLI + macOS App)** | Strong autonomous bug-fixing, rules/test implementation, independent code review, built-in worktrees & Cloud handoff | Bundled in ChatGPT Plus ($20), Pro 100 ($100), Pro 200 ($200), Pro 500 ($500) | OpenAI models (`GPT-6.1/6.2 Sol`, `GPT-6 Luna`) via sub or API | **First-class:** Already installed; `cmux hooks codex install` + `codex-teams` | Clean sandbox execution modes | $20 / $100 / $200 / $500/mo or API | **Parallel Implementer & Independent Reviewer** |
| **Gemini CLI / Antigravity (`agy`)** | 1M-token context window, strong large-repo analysis, web/search grounding, MCP support | Free tier (1,000 req/day on Flash/shared models via Google login); **Google AI Pro ($19.99/mo)** = 1,500 req/day + **Gemini 4 Neon** access; Ultra ($99.99–$199.99/mo) | Google Gemini family (note: Google's active CLI investment is shifting toward Antigravity) | **First-class:** Both `gemini` and `agy` already installed; `cmux hooks` supports both | Note: Gemini 4 Neon is **not** on free tier; thinking tokens billed on API | $0 free tier; $19.99/mo AI Pro; API pay-go | **Long-Context Research, Architecture & Frontend Visual Audits** |
| **Gemini 4 Neon (Model)** | Frontier reasoning & end-to-end engineering, 1M context, configurable thinking levels, **95% prompt cache discount** | Google AI Pro / Ultra (in Google ecosystems) | API via Google Cloud / AI Studio ($3.00/M input, **$0.15/M cached input**, $15.00/M output incl. thinking; 50% off Batch) | Usable via Antigravity, Gemini CLI (Pro/API), OpenCode, or `fx` | Output pricing includes thinking tokens—monitor thinking level (`low`/`medium` for routine tasks) | API pay-go or Google AI Pro ($19.99/mo) | **High-Context Architecture, Cross-Model Review, Complex Debugging** |
| **OpenCode + OpenCode Go** | Open-source (MIT) multi-provider harness (75+ providers); Go bundles ~30–35 tested agentic models (DeepSeek V4 Pro/Flash, GLM-5.3, Kimi K3.1 Pro, Qwen3.8 Max/Flash, Haiku 5.5, GPT-6 Luna, Gemini 4 Argon, Grok 4.7) | **OpenCode Go:** $10/mo (or Go Plus $40/mo) with dollar-equivalent pool (~$15–$200/model value), 20% 5-hour cap, 50% weekly cap; also supports ChatGPT/Copilot logins & BYOK | **Highest flexibility** (75+ providers + Ollama) | **First-class:** Already installed; `cmux hooks opencode install --project` + `cmux omo` | **Avoid** routing Anthropic consumer OAuth tokens through OpenCode (violates Anthropic Usage Policy); use OpenCode Go or API keys instead | **$0 OSS**; Go $10/mo; Go Plus $40/mo | **Cost-Efficient Overflow, Test Writing, High-Volume Chores** |
| **`fx` (`fx.sh` by Vercel Labs)** | Ultra-lightweight (~6 MiB Zig binary), microsecond startup, shell-native scrollback, embeddable (`libfx` / Wasm) | Supports API keys, Vercel AI Gateway, Ollama, and select provider logins (e.g., Codex/Grok) | Model-agnostic | Runs cleanly in any `cmux` pane, but lacks dedicated `cmux hooks` preset | Experimental / research-grade maturity; fewer guardrails & MCP/plugin ecosystem than OpenCode | **$0 OSS** (Apache-2.0) + model API costs | **DEFER** (Cool for CI/scripting later, but no advantage over installed `gemini`/`opencode`/`agy` today) |
| **Local Models (Ollama / MLX)** | Zero marginal token cost, offline privacy | N/A | Open weights (3B–7B quantized on 8 GB RAM) | N/A | Completely private | **$0** | **AVOID on 8 GB M3** (Quality too low for TS/5e/Three.js; starves RAM needed by dev servers) |

### 3.3 Coordination & Supporting Tools

| Tool | What It Actually Solves | Pros for D20 Adventures | Cons / Friction | Cost | Verdict |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Vercel Board** (`vercel.com/board-getting-started.md`) | Headless cloud message board (`vb` CLI) for multi-agent swarms syncing with Slack/GitHub/Linear | Zero DB setup; native two-way GitHub sync | Experimental status; cloud dependency; Vercel CLI has documented `.git` file edge cases in Git worktrees; overkill when 1 human manages 2–3 local agents in `cmux` | **$0 while experimental** (Vercel Pro/Agent/Sandbox fees if using cloud agents) | **DEFER** (`cmux agent message` + GitHub Issues + `plans/*.md` covers solo needs locally) |
| **Git Worktrees** (`scripts/wt.sh`) | Filesystem & branch isolation for parallel agents | Eliminates `main` clobbering; already partially built in `scripts/wt.sh` | Full Convex cloud provisioning per worktree creates dashboard cleanup debt; shared S3 & Clerk dev instance | **$0** | **ADOPT (Two-Tier Mode)** |
| **GitHub Issues + PRs + Actions** | Persistent task backlog, async diff review, automated test/typecheck gates | Standard, zero vendor lock-in, works with `gh` CLI and `cmux pr`, closes the "170 unchecked commits" gap | Tiny PR creation overhead (mitigated by `gh pr create` + squash merge) | **$0** (GitHub free tier for public/open-source AGPL repo!) | **ADOPT** |
| **`AGENTS.md`** (root + scoped) | Single source of truth for repo commands, architecture, guardrails | Already read natively by Claude Code (via `CLAUDE.md` `@AGENTS.md`), Codex, OpenCode, Gemini/Antigravity | Can drift if stale rules linger (as noted in Nov 27 audit) | **$0** | **KEEP & TIGHTEN** |
| **`DESIGN.md`** (inspired by `vercel.com/design.md`) | Explicit aesthetic, token, typography, and component contract for UI agents | Stops agents emitting generic SaaS styles or raw `<button>` tags; consolidates Ledger + Stage HUD + Quest Board rules | Needs brief updates when tokens evolve | **$0** | **ADOPT (D20-Native Version)** |
| **MCP Servers** (`.mcp.json`) | Structured tool access (`d20-studio` adventure compiler tools) | Already built (`scripts/studio-mcp-server.ts`), zero external dependencies | Too many MCP servers bloat agent context windows | **$0** | **KEEP LEAN** |
| **Agent Skills** (`.agents/skills/`) | On-demand procedural playbooks loaded only when relevant | 37 skills already present; keeps root `AGENTS.md` minimal | Keep skill triggers accurate; avoid duplicating `AGENTS.md` rules | **$0** | **KEEP & EXPAND SELECTIVELY** |

---

## 4. Recommended Development Environment: `cmux` as the Foundation

### What `cmux 0.65.0` Already Gives You (Underutilized Today)

Inspecting `/Applications/cmux.app/Contents/Resources/bin/cmux` directly confirms that your existing `cmux` installation already includes features many developers pay for or install separate apps to get:

1. **Multi-Agent Lifecycle Hooks (`cmux hooks setup`):** First-class status, notification, and Feed approval integration for Claude Code (auto-injected), Codex, Gemini CLI, OpenCode (`--project` supported), Antigravity (`agy`), Grok, Amp, Pi, and more.
2. **Agent Hibernation (`cmux agent-hibernation on`):** Automatically stops idle, off-screen coding agents and preserves their session for instant in-place resume (`cmux agent wake <surface>`). **On an 8 GB Apple M3, this is a killer feature**—it lets you keep 4–6 workspaces organized without keeping 4–6 live Node/LLM CLI processes resident in RAM.
3. **Native Inter-Agent Messaging (`cmux agent message` & `cmux agent inbox`):** Agents can pass structured handoffs (e.g., Planner → Implementer → Reviewer) via the Unix socket without fragile terminal keystroke injection.
4. **Built-in Programmable Browser (`cmux browser`):** Chromium split right beside your terminal with `open-split`, `snapshot -i`, `screenshot`, `click/fill/eval`, `console list`, `errors list`, `get styles/box`, `design-mode`, `react-grab`, and `state save/load` (for reusable authenticated Clerk test sessions!). This directly cuts Playwright launch overhead for quick visual checks on 8 GB RAM.
5. **Built-in Review & Session Recovery (`cmux diff`, `cmux review`, `cmux vault`, `cmux top`/`memory`):** View branch/last-turn diffs in a split pane, checkpoint and fork sessions (`vault checkpoint` / `vault fork`), and monitor per-workspace memory consumption (`cmux memory --all`) right from the CLI.
6. **Workspace Organization (`cmux workspace status`, `cmux pr`, `cmux todo`, `cmux set-progress`):** Tracks lane status, linked PRs, progress bars, and notifications in the vertical sidebar without needing a separate Kanban web server.

### What `cmux` Does *Not* Do—and Why You Still Don't Need Another Orchestrator

| Missing in `cmux` | Why Other Orchestrators Still Lose | Better Composable Fix |
| :--- | :--- | :--- |
| **Automatic Git Worktree + Env Setup** | Conductor (Meta acquisition/wind-down flux), Emdash Classic (extra desktop app, no hibernation/browser), dmux/Claude Squad (require `tmux`, no browser) | Add a `--light` flag to existing `scripts/wt.sh` + a 25-line `scripts/cmux-spawn.sh` wrapper that calls `wt:create --light` and `cmux workspace create --cwd <path> --command <agent>`. |
| **Automated CI / Merge Protection** | Local orchestrators can't enforce clean checks across commits/PRs | Add `.github/workflows/ci.yml` running fast unit/typecheck/regex/stage-plan checks on GitHub's free runners (zero local RAM!). |
| **Persistent Multi-Day Backlog** | Vibe Kanban & Vercel Board add another UI/service to maintain | Use **GitHub Issues** (for discrete tasks/bugs) + existing **`plans/*.md`** (for multi-phase architecture specs) + `cmux workspace status` (for active lanes). |

### Verdict on Emdash Classic, Conductor, and Rex

- **Emdash Classic:** Good Apache-2.0 tool if you *didn't* already use `cmux`, or if you lived inside Linear/Jira tickets. On top of `cmux`, it is redundant, adds another desktop app on 8 GB RAM, and lacks `cmux`'s embedded programmable browser and agent hibernation.
- **Conductor:** **Hard pass right now.** Following Meta's November 2026 acquisition and the subsequent wind-down/reversal whipsaw, betting a solo workflow on Conductor introduces needless platform risk when `cmux` is open-source and already on your machine.
- **Rex:** Architecturally impressive (true persistent server, OSC 7501, iOS app, Lua scripting, free forever). Worth watching if you ever move heavy builds/agents onto an always-on headless Linux box or Mac Mini over Tailscale. Today on a single local MacBook, switching from `cmux` to Rex would *lose* the built-in programmable browser, `agent-hibernation`, and open-source transparency while still requiring your own worktree wrapper.

---

## 5. Recommended Model Strategy

### Core Principle: Subscriptions First, Specialization by Task, Zero ToS Violations

1. **Keep official subscriptions inside their official binaries:** Run Claude Pro/Max inside official `claude`, ChatGPT Plus/Pro inside `codex`, and Google AI Pro inside `gemini` / `agy`. **Do not** proxy Anthropic consumer OAuth tokens into OpenCode or third-party wrappers—Anthropic's 2026 Usage Policy explicitly prohibits it and enforces lockouts.
2. **Use cross-model diversity as a quality multiplier:** Having the *same* model family write and review code produces correlated blind spots. Implementing with Claude Code (or Codex) and running an independent review pass with Codex (or Gemini 4 Neon) catches real edge cases—especially in SRD 5.2.1 math, state machines, and Convex mutations.
3. **Exploit prompt caching & batching where APIs are used:** Gemini 4 Neon's API offers a **95% cached input discount** ($0.15/M cached vs $3.00/M standard) and **50% off Batch API**, making it dramatically cheaper for repeated whole-repo reviews or offline eval analysis than naive uncached API loops.
4. **Skip local models on this Mac:** An 8 GB Apple M3 can only fit 4B–7B quantized models cleanly alongside macOS, and even then will evict Next.js/Tauri/browser memory into swap. Cloud free tiers (Gemini CLI 1,000 req/day) and OpenCode Go ($10/mo) beat local 7B models decisively in both quality and system responsiveness.

### Task-to-Model Specialization Matrix

| Task Type | Primary Choice | Secondary / Budget Choice | Why |
| :--- | :--- | :--- | :--- |
| **Architecture, State Machines, Complex `gm-core` / Convex Design** | **Claude Code** (Opus/Sonnet via Claude sub) | **Gemini 4 Neon** (via Antigravity / Google AI Pro) | Strongest multi-file architectural discipline and adherence to strict invariants (`ports.ts`, `regex-check.ts`). |
| **Bounded Feature Implementation & SRD Rules Math** | **Codex CLI** (`GPT-6.1/6.2 Sol` via ChatGPT Plus/Pro) | **Claude Code** | Fast, thorough at writing deterministic unit tests (`packages/gm-core/test/sheet/*`) and clean TypeScript diffs in isolated worktrees. |
| **Independent Code & Security Review** | **Cross-model opposite:** Codex reviews Claude's PRs; Claude or **Gemini 4 Neon** reviews Codex's PRs | **Gemini CLI** (free tier for quick sanity scans) | Eliminates single-model blind spots; catches broken tests, missing `paid()` budget wrappers, and `AGENTS.md` violations. |
| **Frontend Craft (Ledger, Stage HUD, `/ui`, CSS, Playwright)** | **Claude Code** or **Gemini 4 Neon** + `cmux browser` screenshots | **Codex** with strict `DESIGN.md` | Visual verification via screenshots matters more than raw model choice; pairing `DESIGN.md` + `cmux browser screenshot` closes the loop. |
| **Large-Context Repo Audits, Docs, Content Mining, Adventure Compilers** | **Gemini 4 Neon** (1M context via `agy` / Gemini CLI) | **Gemini CLI** (free tier) | 1M context ingests entire `packages/srd`, `plans/`, or multi-encounter adventure markdown without aggressive chunking. |
| **High-Volume Boilerplate, Unit Test Expansion, Repetitive Chores** | **OpenCode + OpenCode Go ($10/mo)** (DeepSeek V4 Pro/Flash, Qwen3.8 Max, Kimi K3.1 Pro, GLM-5.3, Haiku 5.5) | **Gemini CLI** (free tier) | Offloads high-token grunt work so primary Claude/Codex 5-hour and weekly quotas stay full for hard engineering. |

### Does `fx` (`fx.sh`) Beat Gemini CLI or OpenCode for D20 Adventures?

**Not right now.** `fx` is an impressive ~6 MiB Zig binary from Vercel Labs with microsecond startup and embeddability (`libfx`), which makes it interesting for lightweight CI bots or shell pipelines later. However, for daily D20 Adventures development today:

- **vs. OpenCode:** OpenCode is already installed on your machine, has native `cmux hooks opencode install --project` support, supports 75+ providers, and pairs seamlessly with OpenCode Go ($10/mo). `fx` is still experimental with a smaller plugin/MCP ecosystem.
- **vs. Gemini CLI / Antigravity (`agy`):** To use **Gemini 4 Neon** via `fx`, you must pay raw Google API rates ($3/M input, $15/M output including thinking tokens). Using Gemini 4 Neon via **Google AI Pro ($19.99/mo)** inside Antigravity (`agy`) / Gemini CLI gives predictable flat-rate access without per-token thinking-bill surprises.

**Recommendation:** Defer `fx` until you want to embed a tiny headless agent inside GitHub Actions or a custom D20 CLI script.

---

## 6. Agent Coordination Strategy & Shared Context

### 6.1 Single Source of Truth (Zero Drift Across Agents)

Never maintain separate rulebooks for Claude, Codex, Gemini, and OpenCode. Use a strict **hub-and-spoke** structure already pioneered in your repo:

1. **Root `AGENTS.md` (Operational Contract — Keep Minimal):** Repo layout, fast check commands, hard guardrails (no regex on model/player prose, `ports.ts` boundary, `paid()` budget wrapper, manual-only deploys), and pointers to domain docs.
2. **Provider Shims (1-Line Pointers Only):** Keep `CLAUDE.md` as `@AGENTS.md` (and add `.gemini/GEMINI.md` or Codex/OpenCode config pointing to `AGENTS.md` only if an agent doesn't auto-read `AGENTS.md`—Codex, OpenCode, and Antigravity already read `AGENTS.md` natively).
3. **Scoped Subdirectory `AGENTS.md`:** Keep `packages/ui/AGENTS.md`, `packages/stage/AGENTS.md`, and `apps/bench/AGENTS.md`—plus consider a concise `packages/gm-core/AGENTS.md` summarizing the `ports.ts`, `regex-check.ts`, and pure-engine rules so agents editing `gm-core` never miss them.
4. **Add a Project-Specific `DESIGN.md` (High-ROI Addition):**
   - **Do NOT copy Vercel's Geist SaaS aesthetic.** Adopt Vercel's `DESIGN.md` *format* to codify D20 Adventures' own distinctive fantasy craft:
     - **Surface Map:** When to use **Stage UI** (dark theatrical canvas, HUD, dice, journal), **Ledger** (`LedgerPage` / `LedgerDesk`, warm parchment `#fff7eb`, sepia ink `#4a2800`, cobalt `#2b4a7e`, brass `#b7832c`, crimson `#7a1f1c`, `up-*` classes), **Wiki Editor** (`editor-gold-*` / `editor-ink-*`), and **Quest Board** (`apps/bench/app/quest-board.css`).
     - **Typography Contract:** `Cinzel` (`--font-display`), `Literata` (`--font-serif`), `Rethink Sans` (`--font-body`), `Syne Mono` (`--font-mono`).
     - **Hard UI Invariants:** Always use `@d20/ui` wrappers (never raw `<button>`, `<input>`, `<textarea>`, `<label>`), always import icons from `@d20/ui/pen-icons` (never `lucide-react` directly; run `pnpm icons:draw` + `pnpm icons:check`), buttons never shift width on loading (`loading` + `loadingLabel` / `Steady`), popups use UI SDK top layer outside clickable cards, every component has a tile on `/ui`.
     - **Anti-Patterns ("Never Do This"):** No generic white Tailwind SaaS cards, no neon purple/blue gradients, no raw Lucide stroke icons, no cramped enterprise dashboards on `/admin`.
   - Reference `DESIGN.md` with one line in root `AGENTS.md` (*"Before touching UI/CSS, read `DESIGN.md` and `packages/ui/AGENTS.md`."*).
5. **Shared Skills (`.agents/skills/`) & Lean MCP (`.mcp.json`):** Keep procedural playbooks in `.agents/skills/` (loaded on demand) and keep `.mcp.json` minimal (`d20-studio`) so startup context stays small.
6. **Definition of Done (DoD) Checklist in `AGENTS.md`:** Require every agent to report exact check commands run and pass/fail exit codes before declaring a task done (preventing the 170 unchecked commit cycles from the Nov 27 audit).
7. **Plans as Lightweight ADRs (`plans/*.md`):** Your existing `plans/srd-rules.md` ("Owner decisions" dated sections) and `plans/gm-evals-v2.md` ("Principles & Layer Boundaries") already act as high-signal ADRs. Keep that exact pattern—don't add a separate `docs/adr/` bureaucracy.

### 6.2 Autonomous Development Workflow (8-Step Lifecycle)

Here is how your desired lifecycle maps to what is **reliably automatable today** vs. where **human gates must stay**:

| Step | Action | Automation Reliability Today | Tooling & Guardrail |
| :--- | :--- | :--- | :--- |
| **1. Define Outcome** | You write a short GitHub Issue (or section in `plans/*.md`) with acceptance criteria and touched packages. | **Human-owned** (2–5 min) | Keep issues scoped to 1 module or clear contract boundary. |
| **2. Plan & Decompose** | Planning agent inspects codebase, checks `AGENTS.md`/`DESIGN.md`, splits into 1–3 independent tasks with explicit file ownership (disjoint globs). | **High reliability** (human reviews 10-line plan) | Claude Code or Gemini 4 Neon in `cmux` Workspace 1 (`main`, read-only planning). |
| **3. Spawn Isolated Worktrees** | One command creates lightweight worktrees + `cmux` workspaces for each independent task. | **Fully automatable** | Enhanced `scripts/wt.sh --light` (`CONVEX_AGENT_MODE=anonymous`, no cloud Convex project) + `cmux workspace create`. Cap at **2–3 concurrent agents** on 8 GB RAM. |
| **4. Implement** | Implementation agents execute in parallel worktrees using assigned models (e.g., Claude Code on `gm-core`, Codex on `packages/ui`). | **High reliability** for bounded specs | `cmux hooks` notifies on finish/blocked; `cmux agent-hibernation` sleeps idle panes. |
| **5. Self-Validate** | Each agent runs package-scoped fast checks (`typecheck`, `test:gm-core`, `@d20/stage test`, `icons:check`, `eval:check`) and `cmux browser screenshot` for UI changes. | **Fully automatable** | Heavy commands automatically serialize through `scripts/heavy-lock.mjs`. |
| **6. Independent Cross-Model Review** | A fresh agent from a **different model family** reads `git diff main...HEAD`, checks `AGENTS.md` / `DESIGN.md` / security boundaries, and writes findings. | **High reliability** | Triggered via `cmux agent message` or a review pane (`codex review` / Claude review pass). |
| **7. Integration & Gameplay Eval** | PR opens via `gh pr create`; GitHub Actions runs full fast check suite on cloud runners. For GM/gameplay changes, you explicitly approve a targeted, budgeted probe/playtest (`--only`, `--budget`, `--yes`). | **CI: Fully automated; Model Evals: Human-gated** | Keeps `usage-gate.ts` human approval before spending LLM eval quota. |
| **8. Human Review & Ship** | You inspect `cmux diff` (or GitHub PR), approve/merge, delete the worktree, and manually run `! pnpm convex:deploy --yes` / `! pnpm deploy:site` when ready. | **Human-owned** (mandatory gate) | Preserves human control over `main`, production Convex schema, S3 assets, and public deploys. |

### 6.3 Two-Tier Worktree Policy (Fixing `scripts/wt.sh`)

To resolve the tension between `AGENTS.md` ("no worktrees") and concurrent-session file clobbering without creating Convex dashboard clutter:

- **Tier 1 — Lightweight Worktrees (`wt:create --light <branch>` — 80% of tasks):**
  - Used for: `packages/gm-core`, `packages/srd`, `packages/stage`, `packages/ui`, `apps/bench`, `apps/desktop` runtime/tests, `content/settings`, docs/skills.
  - Runs `git worktree add`, `pnpm install --frozen-lockfile --ignore-scripts --prefer-offline`, and `CONVEX_AGENT_MODE=anonymous npx convex dev --once --typecheck disable` (copied from `.agents/setup`!) so `convex/_generated` exists for `tsc` with **zero Convex cloud project created** and **zero dev server running**.
  - Cleanup is instant (`git worktree remove` + `git branch -d`, zero dashboard clicks).
- **Tier 2 — Full App Worktree (Existing `wt:create <branch>` — 20% of tasks):**
  - Used *only* when modifying `convex/` schema/mutations or running live authenticated end-to-end flows while another full dev server is already running. Limit to **at most 1 active full dev server** at a time on 8 GB RAM.

### 6.4 Vercel Board vs. `cmux` + GitHub Issues + Scripts

**Verdict: Skip Vercel Board.** Vercel Board is genuinely interesting for multi-human teams running asynchronous cloud swarms across Slack, Linear, and Vercel Sandboxes. For a solo developer running 2–3 local agents on a MacBook inside `cmux`:
- `cmux agent message` / `cmux agent inbox` already provides local agent-to-agent messaging with zero cloud dependency.
- GitHub Issues + PRs already give durable history, labels, diffs, and CI checks on your public AGPL repo for $0.
- Avoiding Vercel Board also avoids documented Vercel CLI + Git worktree linking quirks (`ENOTDIR` on `.git` pointer files) and experimental API churn.

---

## 7. Architecture Diagram

```mermaid
flowchart TD
    Lead["Solo Lead (John)"] -->|Defines Issue / Plan| Backlog["GitHub Issues + plans/*.md"]
    Lead -->|Controls| Cmux["cmux v0.65.0 (Native Swift + libghostty, Agent Hibernation ON)"]

    subgraph SharedCtx ["Shared Context (Single Source of Truth)"]
        AgentsMD["AGENTS.md + Scoped AGENTS.md"]
        DesignMD["DESIGN.md (Ledger / Stage / Quest Board)"]
        Skills[".agents/skills/ (37 skills) + .agents/hooks/"]
        MCP[".mcp.json (d20-studio stdio MCP)"]
    end

    Cmux --> WS1["WS 1: Main Checkout (Next.js + Convex Dev + Planning)"]
    Cmux --> WS2["WS 2: Light Worktree A (e.g. gm-core / SRD)"]
    Cmux --> WS3["WS 3: Light Worktree B (e.g. packages/ui / stage)"]
    Cmux --> Browser["cmux browser split (Chromium: snapshot, screenshot, console)"]

    WS1 -.-> SharedCtx
    WS2 -.-> SharedCtx
    WS3 -.-> SharedCtx

    WS2 -->|Claude Code / Codex| Lock["scripts/heavy-lock.mjs (2GB Node cap, serializes Playwright/Build/Stage)"]
    WS3 -->|Codex / OpenCode Go| Lock
    WS3 <-->|Visual QA| Browser

    WS2 -->|"cmux agent message"| Rev["Cross-Model Reviewer (Opposite Model Family)"]
    WS3 -->|"cmux agent message"| Rev
    Rev -->|"cmux diff / gh pr create"| PR["GitHub PR + Free Actions CI (typecheck, gm-core, srd, stage, eval:check)"]

    PR -->|Human Approval + Usage-Gated Evals| Merge["Merge to main + Remove Light Worktree"]
    Merge -->|Manual Only: ! command| Prod["Prod Deploy (Convex -> Vercel -> S3/CloudFront)"]
```

---

## 8. Estimated Monthly Costs

> **Important Distinction:** Coding agent subscriptions/APIs (what you pay to *build* D20 Adventures) are strictly separated below from D20 Adventures' own *runtime* AI costs (what the live app spends to *run* the demo GM).

### 8.1 Coding Agent Tooling Budgets (Incremental Monthly Spend Above Existing Subscriptions)

Assumptions for baseline ("Existing"): You already run `cmux` ($0), GitHub ($0 for public repo), `codex`, `gemini`, `opencode`, `agy`, and historically Claude Code. Because your exact active paid subscription tiers were not read from billing accounts, all three tiers below list **incremental** spend clearly alongside what baseline subscriptions cover.

| Tier (Ceiling) | Setup & Subscriptions | Incremental Monthly Cost | Effective Parallel Capacity (on 8 GB M3) | Trade-Offs & Hidden Cost Notes |
| :--- | :--- | :--- | :--- | :--- |
| **Minimal ($0/mo ceiling)** | `cmux` (free local) + existing Claude/Codex/Google subscriptions + Gemini CLI free tier (1,000 req/day) + OpenCode (OSS, free models) + GitHub Actions (free on public AGPL repo) + `scripts/wt.sh --light` | **$0 / mo** | 2 active agents (e.g., 1 Claude Code + 1 Codex or Gemini CLI) | Relies strictly on existing subscription 5-hour/weekly caps. Heavy GM eval sweeps (`playtest:sweep`) will still eat Claude quota unless strictly gated with `usage-gate.ts`. |
| **Balanced (up to $50/mo ceiling)** *(Recommended)* | Everything in Minimal **+** **OpenCode Go ($10/mo)** for high-volume test/chore overflow **+** **Google AI Pro ($19.99/mo)** (if not already active) for **Gemini 4 Neon** access via Antigravity/Gemini CLI (1,500 req/day + 5 TB Drive) **+** optional **$10–$20/mo** API buffer (Gemini 4 Neon cached API or Anthropic/OpenAI API for headless review scripts) | **$10 – $50 / mo** *(typical: **$30/mo**)* | 2–3 concurrent agents across 3 distinct model families with minimal quota throttling | Best ROI for a solo dev. OpenCode Go's rolling caps (20%/5h, 50%/week) discourage runaway loops while offloading routine work from Claude/Codex. |
| **Heavy (up to $150/mo ceiling)** | Balanced **+** **Claude Max upgrade (+$80/mo over Pro, $100/mo total; includes 5× Pro usage + $100 API credits)** *OR* **Codex Pro 100 (+$80/mo over Plus)** *OR* **cmux Pro ($40–$50/mo annual/monthly)** to offload 2–5 cloud VMs (20 vCPUs / 40 GB RAM pool) off your 8 GB Mac | **$90 – $150 / mo** | 3–5 concurrent agents (including remote cloud VM builds/Playwright runs without local RAM pressure) | Only justified if you routinely hit Claude/Codex weekly caps *or* your 8 GB Mac becomes a daily bottleneck during parallel Next.js/Playwright/Blender runs. *(Note: upgrading hardware RAM later may beat recurring cloud VM fees over 18+ months.)* |

### 8.2 D20 Adventures Runtime AI & Hosting Costs (Separate Operating Budget)

Verified directly from [lib/gm-server/budget.ts](../lib/gm-server/budget.ts) and [package.json](../package.json):

- **Live Website Demo GM:** Runs on Google Gemini (`gemini-3.5-flash-lite` at $0.30/M input, $2.50/M output; `gemini-3.1-flash-tts-preview` at $1/M input, $20/M output; `gemini-decision-1` at $0.10/M input; generated images estimated at $0.02 each). Protected by a hard Convex daily cap (**default $1/day = max ~$30/mo** unless raised on `/admin`), paid first by **Demo Sponsors** (`convex/sponsors.ts`).
- **Desktop Hosted Games:** **$0 to you**—the host player runs their own CLI (`claude`, `codex`, `agy`, `grok`, `opencode`) locally via `apps/desktop/runtime/cli.mjs` and local Kokoro TTS (`kokoro-js`).
- **Dev / Eval Runs (`apps/desktop/scripts/`):** Currently consume your personal Claude CLI quota (not the site budget). Moving exploratory `--runs 1` or D20 Bench cross-provider runs to cheap APIs (`gemini-3.5-flash-lite`, OpenCode Go models, or cached Gemini 4 Neon) prevents evals from starving your coding quota.
- **Hidden Costs to Watch:**
  1. **Thinking tokens on Gemini 4 Neon API:** Output tokens ($15/M) *include* internal reasoning tokens—set low/medium thinking for routine tasks and maximize prompt caching ($0.15/M cached).
  2. **Convex cloud projects from full worktrees:** Creating forgotten `d20adventures-<slug>` projects via `wt:create` can hit Convex free project limits—solved by `--light` mode (`CONVEX_AGENT_MODE=anonymous`).
  3. **Vercel Hobby deploy limit:** Already noted in `AGENTS.md` (100 deploys/day, handled by manual `pnpm deploy:site`).
  4. **Playwright / 3D Asset API runs:** Paid asset generation (`assets:pilot --pay`) stays human-approved.

---

## 9. Project-Specific Opportunities

### 9.1 AI GameMaster (`packages/gm-core`, `apps/desktop/scripts/`, `apps/bench`)
- **Automated Regression Triage on `gm-evals-v2`:** Your `plans/gm-evals-v2.md` Phase 1–6.1 code is already built and verified zero-call; agents can systematically clear the remaining **9 regex debt items** in `scripts/regex-check.ts` (replacing prose matching in `story/names.ts`, `story/turn.ts`, and `adventure-roll-result-service.ts` with typed schema fields) with zero LLM spend during development.
- **Budget-Safe Eval Loop:** Wrap `check-probe.ts`, `scene-probe.ts`, and `playtest.ts` with mandatory `--only`, `--budget`, and `--session` flags in an agent workflow skill so an agent can propose a hypothesis, print the `usage-gate.ts` forecast, wait for your `y`, and then compare `--baseline` scorecards automatically.
- **Failure-Sample Mining:** Schedule a weekly read-only agent pass over `apps/desktop/scripts/failure-samples/` + recent `playtest` traces to cluster new GM failure modes and draft new `check-probes.json` cases (never touching `holdout/`).

### 9.2 Game Mechanics & SRD 5.2.1 (`packages/srd`, `packages/gm-core/src/sheet`)
- **Pure-Engine Unit Test Expansion (Zero LLM Cost, High Parallelism):** `packages/gm-core/src/sheet/` and `packages/srd/` are pure TypeScript with zero framework imports. Agents (even cheaper Codex / OpenCode Go models) can autonomously write and verify exhaustive SRD 5.2.1 edge-case suites—such as the missing tactical space/cover tests (`space.ts`), Influence attitude edge cases (`world-state.test.ts`), spell material component edge cases, and multi-class/level-up math—in lightweight worktrees in under 15 seconds per test run (`pnpm --filter @d20/gm-core test`).
- **Mutation / Property-Based Edge Case Discovery:** Delegate an autonomous Codex or Gemini 4 Neon session to audit `packages/gm-core/src/sheet/` against `packages/srd/sources/official/srd-5.2.1.txt` to surface silent rule mismatches as GitHub Issues.

### 9.3 Frontend & 3D Stage (`packages/ui`, `packages/stage`, `app/`, `apps/bench`)
- **`DESIGN.md` + `cmux browser` Visual Iteration Loop:** Instead of launching heavy Playwright for every CSS tweak, an agent running inside `cmux` opens `cmux browser open-split http://localhost:3000/ui`, captures screenshots (`cmux browser screenshot`), checks `cmux browser console list` and `cmux browser errors list`, inspects computed styles (`cmux browser get styles`), edits `packages/ui/src/`, and re-captures—all inside the existing browser pane with minimal extra RAM.
- **Immediate Quick Wins Already Documented:** Fix the 3 known `/ui` regressions in `packages/ui/AGENTS.md` (outline badge, white card, dialog title) and replace the raw `<button>` in `components/adventure/turn-character-list.tsx:78` flagged in the Nov 27 audit.
- **3D Stage Automated QA:** Pair `pnpm stage:plans:check`, `pnpm stage:director`, `pnpm --filter @d20/stage test`, and `scripts/stage-verify.ts --look=play` with `stage-dream-loop` so stage/lighting agents iterate against quantitative brightness/sightline/float bars instead of subjective guesses.

### 9.4 Quality Assurance & Autonomous Gameplay
- **Two-Layer Gameplay Validation:**
  1. *Fast Deterministic Layer (CI on every PR):* `pnpm test:gm-core`, `@d20/gm-core test`, `@d20/desktop test`, `@d20/stage test`, `test:store`, `test:srd`, `stage:plans:check`, `stage:director`, `packages:check`, `eval:check`, and `wiki-adventures` bridge checks.
  2. *Live Browser / Playthrough Layer (On-demand before releases):* Use `.agents/skills/gameplay-playthrough-testing/SKILL.md` with saved Clerk auth state (`cmux browser state save/load` or Playwright) so an agent plays through *Midnight Summons* / *Covert Cargo* as a real player, logging console errors, broken images, layout shifts, and mechanical/narrative faults into a structured bug report.
- **Cross-Model PR Review Agent:** Before merging any non-trivial worktree branch, run a 60-second read-only review pass with the *opposite* model (e.g., Codex reviewing Claude's diff) explicitly checking `AGENTS.md`, `DESIGN.md`, `paid()` budget coverage, and missing tests.

### 9.5 Safe Parallel Workstreams (Low Merge-Conflict Matrix)

Because D20 Adventures has clean package boundaries, these pairs/triples run cleanly in parallel lightweight worktrees with near-zero merge conflicts:

| Track A (Independent) | Track B (Independent) | Track C (Independent) | Shared Files to Avoid Editing Simultaneously |
| :--- | :--- | :--- | :--- |
| `packages/gm-core/src/sheet/*` + unit tests | `packages/ui/src/*` + `app/ui/showcase.tsx` | `content/settings/*` adventures + `wiki-adventures` checks | `package.json`, `pnpm-lock.yaml`, `AGENTS.md`, `packages/gm-core/src/types/*` |
| `packages/stage/src/sets/*` + `stage-plans` | `apps/bench/*` (D20 Bench site) | `packages/srd/*` data/overrides | `packages/stage/src/sets/index.ts`, `lib/images-manifest.json` |
| `apps/desktop/scripts/*` eval harness | `app/(marketing)` / Ledger pages | `scripts/*` tooling & CI workflows | `convex/schema.ts`, `convex/_generated/*` |

**Rule of Thumb:** Never run two agents simultaneously on `convex/schema.ts`, `packages/gm-core/src/types/`, or `pnpm-lock.yaml`. Keep `convex/` changes serialized in your primary workspace.

---

## 10. Five Practical Experiments

Every experiment below uses a **real D20 Adventures task** that delivers permanent value to the repo even if you discard the tooling change afterward.

### Experiment 1: Supercharge the Existing `cmux` Workflow (Zero New Tools)
- **Objective:** Measure how much productivity and RAM headroom you gain by enabling `cmux 0.65.0`'s built-in features (`hooks`, `agent-hibernation`, `browser`, `diff`, `memory`) plus a lightweight `--light` worktree helper.
- **Tools & Models:** `cmux 0.65.0` (existing), `codex`, `gemini` / `agy`, `claude` (existing).
- **Setup Requirements:**
  1. Run `cmux hooks setup` (or per-agent `cmux hooks codex install`, `cmux hooks opencode install --project`).
  2. Enable `cmux agent-hibernation on`.
  3. Add a lightweight `--light` option to `scripts/wt.sh` (using `CONVEX_AGENT_MODE=anonymous npx convex dev --once --typecheck disable`, matching `.agents/setup`) and a small helper `scripts/cmux-wt.sh <branch> <agent>` that creates the worktree and opens a named `cmux` workspace.
- **Execution Steps:**
  1. Record baseline RAM (`cmux memory --all` + Activity Monitor memory pressure) during a normal 3-workspace session.
  2. Enable hooks + hibernation and run 1 full day of normal D20 tasks across 3 workspaces (1 active UI, 2 background agents).
  3. Use `cmux agent message` once to hand a finished diff from Implementer → Reviewer, and inspect it with `cmux diff --branch`.
- **Estimated Cost:** **$0** incremental.
- **Estimated Effort:** 45–60 minutes setup, 1 day observation.
- **Success Criteria:** Zero missed agent completion/approval prompts; measurably lower memory pressure with idle workspaces hibernated; spawning an isolated workspace takes `< 15 seconds` with zero Convex cloud projects created.
- **Potential Failure Modes:** `cmux hooks` shell quoting quirks; hibernation pausing a pane running a background watcher you expected to stay live (mitigate by keeping dev servers in a dedicated non-agent workspace).
- **Comparison vs. Existing Workflow:** Compare setup time, swap usage, and number of manual window-switching / `git status` cleanup interruptions against your current `main`-only `cmux` routine.

### Experiment 2: Parallel Feature Development with Lightweight Worktrees
- **Objective:** Prove that two concurrent agents can complete two real, independent D20 tasks in parallel with **zero file clobbering** and clean merges—testing whether the `AGENTS.md` "no worktrees" rule should be updated.
- **Tools & Models:** `cmux` + `scripts/wt.sh --light` + **Claude Code** (Worktree A) + **Codex CLI** (Worktree B) + `gh` CLI.
- **Real D20 Tasks:**
  - *Worktree A (`feat/gm-asks-field`):* Clear the 1 tracked regex debt in `packages/gm-core/src/story/turn.ts` (add an explicit `asks` field on line beats so `scripts/regex-check.ts` drops that debt entry) + run `pnpm test:gm-core` & `pnpm --filter @d20/gm-core test`.
  - *Worktree B (`fix/turn-button-wrapper`):* Fix the raw `<button>` violation in `components/adventure/turn-character-list.tsx:78` (replace with `@d20/ui` `Button variant="plain"`) + add the missing `packages/gm-core/test/sheet/world-state.test.ts` Influence edge cases (or a separate `packages/ui` fix) + run `pnpm typecheck`.
- **Setup Requirements:** Clean `main` checkout; `scripts/wt.sh --light` from Experiment 1.
- **Execution Steps:**
  1. Spawn Worktree A and Worktree B in separate `cmux` workspaces simultaneously.
  2. Dispatch both prompts with explicit file ownership boundaries.
  3. When each finishes, run cross-model review (`codex` reviews Worktree A; `claude` reviews Worktree B) using `cmux diff --branch`.
  4. Merge A, rebase/merge B cleanly, run `pnpm typecheck && pnpm test:gm-core`, and remove both worktrees.
- **Estimated Cost:** **$0** incremental (uses existing subscriptions).
- **Estimated Effort:** 60–90 minutes total wall-clock time.
- **Success Criteria:** Both tasks pass all checks and merge cleanly with zero clobbered edits, zero manual Convex dashboard cleanups, and wall-clock time ≥30% faster than sequential execution.
- **Potential Failure Modes:** `pnpm install` inside worktree taking too long or failing offline (mitigate with `--prefer-offline --ignore-scripts`); both agents accidentally touching `AGENTS.md` or lockfiles.
- **Comparison vs. Existing Workflow:** Compare merge friction, dirty-tree incidents (0 vs. historical collisions on `main`), and wall-clock completion time against doing both sequentially on `main`.

### Experiment 3: Head-to-Head Coding Agent Comparison on Identical D20 Task
- **Objective:** Empirically measure code quality, speed, adherence to `AGENTS.md`, and cost across **Claude Code**, **Codex CLI**, and **OpenCode (with OpenCode Go or Gemini 4 Neon)** on the exact same real D20 task.
- **Tools & Models:** 3 identical lightweight worktrees branched from the same commit (`cmp-claude`, `cmp-codex`, `cmp-opencode`), running Claude Code, Codex (`GPT-6.1/6.2 Sol`), and OpenCode (DeepSeek V4 Pro or Gemini 4 Neon).
- **Real D20 Task:** Implement the remaining deterministic unit tests for `packages/gm-core/src/sheet/space.ts` (from `plans/gm-evals-v2.md` §1.1: out-of-reach melee refusal, ranged-in-melee Disadvantage, wall/furniture floor cover, Opportunity Attack triggers) **OR** clear the 3 regex debt items in `packages/gm-core/src/story/names.ts` (`names` field on line beats).
- **Setup Requirements:** One written 15-line task spec with identical prompt text pasted verbatim into all 3 agents.
- **Execution Steps:**
  1. Create 3 worktrees from the exact same `HEAD` SHA.
  2. Run each agent sequentially (to avoid 8 GB RAM skewing timings), recording wall-clock time, number of human nudges required, test pass/fail on first attempt, and `AGENTS.md` compliance.
  3. Score all 3 diffs blind (or have a fourth pass inspect edge-case coverage), merge the best single implementation, and delete the other two worktrees.
- **Estimated Cost:** **$0** (using existing subs + Gemini free tier) or **~$2–$10** if testing OpenCode Go / Gemini 4 Neon API.
- **Estimated Effort:** 60–90 minutes.
- **Success Criteria:** Clear empirical scorecard showing which agent gives the best quality-per-dollar for pure TypeScript/SRD tasks, plus a merged, tested improvement to `packages/gm-core`.
- **Potential Failure Modes:** Unfair prompt drift between runs (prevent by using an identical prompt file); testing a trivial task that doesn't differentiate models (pick a task with subtle SRD/schema invariants).
- **Comparison vs. Existing Workflow:** Replaces anecdotal model impressions with hard D20-specific data to lock in your daily model-routing table.

### Experiment 4: `DESIGN.md` + Automated Frontend Validation via `cmux browser`
- **Objective:** Test whether adding a D20-native `DESIGN.md` paired with `cmux browser` screenshot/console verification measurably improves agent-led UI work without drifting into generic SaaS styling.
- **Tools & Models:** `cmux browser` (built-in Chromium split), Claude Code or Gemini 4 Neon, `pnpm typecheck` (`icons:check`), existing `/ui` showcase (`app/ui/showcase.tsx`).
- **Real D20 Task:**
  1. Author a concise `DESIGN.md` (~120–180 lines) capturing Stage HUD, Ledger (`ledger.css`), Wiki Editor, Quest Board, typography, `@d20/ui` wrapper rules, and anti-patterns.
  2. Fix the **3 documented `/ui` regressions** listed in `packages/ui/AGENTS.md` (*"The outline badge, the white card and the dialog title look wrong on `/ui`."*), verified visually via `cmux browser`.
- **Setup Requirements:** Single dev server running (`pnpm dev:web` on `:3000`); `cmux browser open-split http://localhost:3000/ui`.
- **Execution Steps:**
  1. Have the agent capture "before" screenshots of `/ui` (light & dark Ledger + Stage tabs) using `cmux browser screenshot` and check `cmux browser errors list`.
  2. Point the agent at `DESIGN.md` + `packages/ui/AGENTS.md` to fix the 3 tile regressions.
  3. Agent re-captures "after" screenshots, verifies zero console errors, runs `pnpm typecheck`, and presents before/after images for your 30-second visual approval.
- **Estimated Cost:** **$0** incremental.
- **Estimated Effort:** 60–90 minutes.
- **Success Criteria:** All 3 `/ui` regressions fixed cleanly on the first or second pass; zero raw HTML controls or `lucide-react` leaks; `DESIGN.md` proves concise enough (<200 lines) to keep as permanent repo context.
- **Potential Failure Modes:** Over-prescriptive `DESIGN.md` causing rigid or cluttered layouts (remember the Nov 27 audit warning: keep `AGENTS.md` and `DESIGN.md` crisp and principle-driven, not bloated).
- **Comparison vs. Existing Workflow:** Compare iteration cycles and human CSS-tweaking effort against previous manual browser-refresh UI loops.

### Experiment 5: Budget-Gated Autonomous Gameplay Testing & Bug Discovery
- **Objective:** Validate a repeatable, quota-safe autonomous playthrough workflow that catches real narrative, mechanical, and UI/audio regressions without risking another weekly-quota wipeout.
- **Tools & Models:** Existing `apps/desktop/scripts/eval-check.ts`, `playtest.ts` + `usage-gate.ts` (`--budget`, `--session`), `.agents/skills/gameplay-playthrough-testing/SKILL.md`, `cmux browser` (with `state save/load` for Clerk auth) or Playwright (`scripts/heavy-lock.mjs`).
- **Real D20 Task:** Run a focused playthrough & bug hunt on *The Midnight Summons* (the reference adventure in `plans/srd-rules.md`):
  1. Zero-call validation (`pnpm --dir apps/desktop eval:check` + `pnpm test:wiki-adventures:midnight-bridge`).
  2. One budgeted scripted playtest run (`--runs 1 --budget 300k --session exp5-playthrough`) after explicit `usage-gate.ts` confirmation, followed by `failure:sample` on any flagged rounds.
  3. One live browser playthrough in `cmux browser` (or Playwright) acting as a real player through character select → opening encounter → dice roll → NPC reply, capturing console errors, failed asset fetches, and any stuck turn states.
- **Setup Requirements:** Local dev server (`pnpm dev:web`), test Clerk credentials loaded cleanly via browser state (never pasted into prompts or committed).
- **Execution Steps:**
  1. Run zero-call checks first (abort early if structural checks fail).
  2. Review `usage-gate.ts` token projection and approve `--yes`.
  3. Run browser player agent with a structured bug-report schema (Severity, Repro steps, Console/Network errors, Screenshot path, Suspected file).
  4. Triage findings into GitHub Issues—do **not** auto-fix during the QA pass (separation of discovery and patching).
- **Estimated Cost:** **$0** incremental (strictly capped ≤300k fresh tokens inside existing plan, or <$1 via `gemini-3.5-flash-lite` on web demo).
- **Estimated Effort:** 60 minutes.
- **Success Criteria:** Zero unapproved quota spend; produces a reproducible, evidence-backed QA report (screenshots + trace + console logs) finding ≥1 real bug or verifying clean end-to-end health on both engine and browser layers.
- **Potential Failure Modes:** Clerk auth expiration mid-run; heavy Playwright + Next dev server swapping on 8 GB RAM (mitigate by running `cmux agent-hibernation` on all other panes and letting `scripts/heavy-lock.mjs` guard Playwright).
- **Comparison vs. Existing Workflow:** Replaces ad-hoc manual playtesting and unbudgeted full sweeps with a disciplined, capped, repeatable QA loop.

---

## 11. Prioritized Adoption Roadmap

### Phase A — Week 1 (Zero Spend, Immediate Pain Relief)
1. **Enable `cmux` built-ins (30 min):** Run `cmux hooks setup`, turn on `cmux agent-hibernation on`, test `cmux browser open-split` and `cmux diff`.
2. **Tighten local permissions (15 min):** Clean up `.claude/settings.local.json` (remove broad `Bash(npx convex *)` and `Bash(git push *)` flagged in the Nov 27 audit) so all agents honor `AGENTS.md` safety rails.
3. **Add fast GitHub Actions CI (45 min):** Create `.github/workflows/ci.yml` running `pnpm typecheck`, `pnpm test:gm-core`, `pnpm --filter @d20/gm-core test`, `pnpm --filter @d20/desktop test`, `pnpm --filter @d20/stage test`, `pnpm test:store`, `pnpm test:srd`, `pnpm stage:plans:check`, `pnpm stage:director`, `pnpm packages:check`, and `pnpm --dir apps/desktop eval:check`. (Free on your public repo, zero local RAM.)
4. **Run Experiment 1 & Experiment 2:** Add `--light` worktree mode to `scripts/wt.sh`, run two parallel tasks cleanly, and update `AGENTS.md` to reflect the two-tier worktree policy.

### Phase B — Weeks 2–3 (Quality & Frontend Craft)
5. **Run Experiment 4:** Create a concise, D20-native `DESIGN.md` and fix the 3 `/ui` regressions using `cmux browser`.
6. **Run Experiment 3:** Benchmark Claude Code vs. Codex vs. OpenCode/Gemini 4 Neon on one bounded `gm-core` task to lock in your personal model-routing defaults.
7. **Standardize cross-model PR review:** Add a short reusable review prompt/skill so every non-trivial worktree branch gets a 60-second opposite-model review before merge.

### Phase C — Weeks 4+ (Scale Only Where Bottlenecks Prove Real)
8. **Run Experiment 5:** Establish a pre-release budgeted gameplay QA routine (zero-call checks → capped playtest → browser playthrough).
9. **Optional Balanced Spend ($10–$30/mo):** Add **OpenCode Go ($10/mo)** if you start hitting Claude/Codex rolling caps on routine tests/chores, and **Google AI Pro ($19.99/mo)** if you want steady **Gemini 4 Neon** access for large-context audits and visual reviews.
10. **Re-evaluate Hardware / Cloud Offload Only If Needed:** If 8 GB RAM still bottlenecks you after enabling `cmux agent-hibernation` and GitHub Actions CI, compare **cmux Pro Cloud VMs ($40–$50/mo)** against saving toward a 24 GB+ Apple Silicon machine (which pays back in ~12–18 months with zero recurring fees).

---

## 12. Risks and Limitations

1. **8 GB RAM Hard Ceiling:** Even with `cmux agent-hibernation` and `scripts/heavy-lock.mjs`, running two full Next.js + Convex + Tauri dev stacks locally will thrash swap. Enforce the rule: **max 1 live web/desktop dev server**, **max 2–3 active local agents** (the rest headless in lightweight worktrees or hibernated).
2. **Shared Dev Infrastructure Across Worktrees:** As `scripts/wt.sh` already warns, S3 buckets and your Clerk dev instance are **shared** across worktrees. Never run two parallel agents that mutate Clerk test users, upload S3 assets, or edit `convex/schema.ts`.
3. **Anthropic Subscription ToS Risk:** Routing Claude Pro/Max/Ultra OAuth credentials through third-party harnesses (OpenCode plugins, unofficial proxies) violates Anthropic's 2026 Usage Policy and risks account lockouts. Always run Claude subscriptions exclusively through the official `claude` binary inside `cmux`.
4. **Eval & Thinking-Token Cost Surprises:** Scripted GM playtest sweeps can consume millions of tokens quickly, and Gemini 4 Neon's API bills internal thinking tokens at output rates ($15/M). Always enforce `apps/desktop/scripts/usage-gate.ts` (`--budget`, `--max-calls`, `--session`) and never bypass confirmation prompts in automated loops.
5. **Credential & Secret Exposure:** As documented in `docs/claude-audit-2026-11-27.md`, agents previously attempted to inspect `~/.cache/huggingface/token`, run `npx convex env list`, read external `.env.local` files, and hit production Convex (`--prod`). Keep production deploys and secret operations human-only (`!`), keep `.env.local` minimal, and never pass secrets into agent prompts.
6. **Architectural Drift Under Parallelism:** Parallel agents can silently diverge on shared types or conventions (`packages/gm-core/src/types/`, `DESIGN.md`, `regex-check.ts`). Mitigate via disjoint file ownership in plans, mandatory cross-model diff review, and fast GitHub Actions CI.
7. **Tool Churn & Vendor Lock-In:** The 2026 agent tooling market is volatile (exemplified by Meta's acquisition and wind-down whipsaw of Conductor, and experimental tools like Vercel Board and `fx`). Relying on composable, open-standard primitives (`cmux`, Git worktrees, GitHub Issues/Actions, `AGENTS.md`, `DESIGN.md`) ensures any single agent CLI can be swapped in 5 minutes.

---

## 13. Tools to Avoid or Defer

| Tool | Decision | Concrete Reason |
| :--- | :--- | :--- |
| **Conductor** (`conductor.build`) | **Avoid** | Acquired by Meta (Nov 2026) with an initial wind-down notice followed by a partial reversal; high roadmap uncertainty and completely redundant with `cmux 0.65.0`. |
| **Emdash Classic** (`emdash.com/classic`) | **Defer / Avoid** | Duplicates `cmux` + `wt.sh`, adds another desktop app layer on an 8 GB Mac, lacks `cmux`'s built-in programmable browser and hibernation, while vendor focus shifts toward Emdash 2.0 cloud. |
| **Rex** (`superlogical.com/rex`) | **Defer** | Great persistent multiplexer, but proprietary and lacks `cmux`'s embedded browser and agent hibernation. Only revisit if you move development to a headless remote Linux server. |
| **Claude Squad** & **dmux** | **Avoid** | Both require `tmux` (not installed) and solve a subset of what `cmux 0.65.0` already solves natively with better UX, hooks, and browser tooling. |
| **Vercel Board** (`vercel.com/board-getting-started.md`) | **Defer** | Experimental cloud coordination layer built for multi-person/cloud swarms; unnecessary overhead for a solo dev with `cmux agent message` + GitHub Issues + `plans/*.md`, plus known Vercel CLI worktree edge cases. |
| **Paradev (Superset)** & **Vibe Kanban** | **Avoid / Defer** | Extra GUI/web layers on an 8 GB Mac that duplicate `cmux` workspaces, `cmux diff`, and GitHub Issues. |
| **`fx` (`fx.sh`)** | **Defer** | Promising ~6 MiB Zig harness, but still experimental and offers no flat-rate Gemini 4 Neon advantage over Google AI Pro (`agy`/`gemini`) or model breadth advantage over installed `opencode`. Revisit for lightweight CI scripts later. |
| **Local LLMs (Ollama / LM Studio)** | **Avoid** | On 8 GB unified memory, quantized 4B–7B models produce subpar TypeScript/5e/Three.js code while starving Next.js/Tauri/Chromium of RAM. |
| **Custom Multi-Agent Orchestration Framework** | **Avoid** | A 25-line shell wrapper combining `scripts/wt.sh --light` and `cmux workspace create` gives 95% of the value with zero maintenance tax. |

---

## 14. Sources and Documentation Links

### External Tools, Pricing & Documentation (Verified Late 2026)
- **cmux (Manaflow AI):** [cmux.com](https://cmux.com) · [github.com/manaflow-ai/cmux](https://github.com/manaflow-ai/cmux) · Local CLI verified: `cmux 0.65.0 (108)` (`cmux --help`, `cmux help agents`, `cmux help browser`, `cmux docs agents`)
- **Emdash Classic:** [emdash.com/classic](https://emdash.com/classic)
- **Conductor:** [conductor.build](https://conductor.build) (Meta acquisition & plan updates, Nov 2026)
- **Rex (Superlogical):** [superlogical.com/rex/docs/what-is-rex](https://www.superlogical.com/rex/docs/what-is-rex)
- **Claude Squad:** [github.com/smtg-ai/claude-squad](https://github.com/smtg-ai/claude-squad)
- **dmux:** [github.com/standardagents/dmux](https://github.com/standardagents/dmux) · [dmux.ai](https://dmux.ai)
- **Worktrunk:** [worktrunk.dev](https://worktrunk.dev)
- **Paradev (formerly Superset):** [paradev.com](https://paradev.com)
- **Claude Code & Pricing:** [claude.com](https://claude.com) (Pro $20, Max $100, Ultra $200; Consumer OAuth Usage Policy)
- **OpenAI Codex & Pricing:** [openai.com](https://openai.com) (Bundled in ChatGPT Plus $20, Pro 100/200/500, or API)
- **Gemini CLI & Gemini 4 Neon:** [geminicli.com](https://geminicli.com) · [ai.google.dev](https://ai.google.dev) · [antigravity.google](https://antigravity.google) (Free 1,000 req/day, Google AI Pro $19.99/mo, Gemini 4 Neon API $3.00/M in / $0.15/M cached / $15.00/M out)
- **fx (Vercel Labs):** [fx.sh](https://fx.sh)
- **OpenCode & OpenCode Go:** [opencode.ai](https://opencode.ai) · [opencode.ai/go](https://opencode.ai/go/) (Go $10/mo, Go Plus $40/mo)
- **Vercel Board:** [vercel.com/board-getting-started.md](https://vercel.com/board-getting-started.md)
- **Vercel DESIGN.md:** [vercel.com/design.md](https://vercel.com/design.md)

### Internal Repository Files Inspected
- [AGENTS.md](../AGENTS.md) · [CLAUDE.md](../CLAUDE.md) · [README.md](../README.md) · [package.json](../package.json) · [pnpm-workspace.yaml](../pnpm-workspace.yaml)
- [packages/ui/AGENTS.md](../packages/ui/AGENTS.md) · [packages/stage/AGENTS.md](../packages/stage/AGENTS.md) · [apps/bench/AGENTS.md](../apps/bench/AGENTS.md)
- [scripts/wt.sh](../scripts/wt.sh) · [scripts/heavy-lock.mjs](../scripts/heavy-lock.mjs) · [scripts/regex-check.ts](../scripts/regex-check.ts) · [scripts/studio-mcp-server.ts](../scripts/studio-mcp-server.ts)
- [.agents/setup](../.agents/setup) · [.agents/hooks.json](../.agents/hooks.json) · [.agents/hooks/run-command-guard.py](../.agents/hooks/run-command-guard.py) · [.mcp.json](../.mcp.json)
- [docs/claude-audit-2026-11-27.md](claude-audit-2026-11-27.md) · [plans/gm-evals-v2.md](../plans/gm-evals-v2.md) · [plans/srd-rules.md](../plans/srd-rules.md)
- [lib/gm-server/budget.ts](../lib/gm-server/budget.ts) · [apps/desktop/scripts/usage-gate.ts](../apps/desktop/scripts/usage-gate.ts) · [apps/desktop/runtime/cli.mjs](../apps/desktop/runtime/cli.mjs)
- [app/globals.css](../app/globals.css) · [packages/ui/src/ledger/ledger.css](../packages/ui/src/ledger/ledger.css) · [.github/workflows/desktop-builds.yml](../.github/workflows/desktop-builds.yml)

---

## 15. Concise Recommended Daily Workflow

1. **Morning Triage (5 min — Workspace 1, `main`):** Pick 1–3 independent GitHub Issues (or substages from `plans/*.md`) with disjoint file ownership. Keep `cmux agent-hibernation on`.
2. **Plan Before Coding (5 min — Claude Code or Gemini 4 Neon):** Have the planning agent inspect touched files and output a 10-line plan naming exact files, invariants (`AGENTS.md` / `DESIGN.md`), and verification commands. Approve or trim.
3. **Dispatch Parallel Workers (1 min — Max 2–3 Active Agents):**
   - *Backend / Rules / Eval task:* Spawn a lightweight worktree (`scripts/wt.sh --light <branch>`) in a new `cmux` workspace → assign to **Claude Code** or **Codex**.
   - *UI / Stage / Bench task:* Either run in a second lightweight worktree or your primary dev-server workspace with `cmux browser open-split` for visual verification.
   - *Routine tests / chores (optional):* Offload to **OpenCode Go** so primary quotas stay fresh.
4. **Wait on Notifications, Don't Babysit:** Let `cmux` blue-ring notifications and hooks alert you only when an agent finishes or asks a question; off-screen agents hibernate automatically to protect your 8 GB RAM.
5. **Cross-Model Review + Fast Checks (5 min):** Before touching the code yourself, send the branch diff to an opposite-model reviewer (`cmux agent message` or fresh pane) to check bugs, `AGENTS.md`/`DESIGN.md` compliance, and missing tests.
6. **Inspect, Merge & Clean (3 min):** Review in `cmux diff --branch` (or GitHub PR once GitHub Actions CI is green), squash-merge to `main`, delete the lightweight worktree, and—only when releasing—manually run `! pnpm convex:deploy --yes` and `! pnpm deploy:site`.
