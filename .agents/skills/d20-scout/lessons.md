# Lessons Learned Building D20 Adventures & D20 Bench

Topics John has hands-on experience with and can answer directly on X and Reddit. Link a matching `/updates/...` article or `d20bench.com` only when it directly answers the question; leave links out rather than forcing a fit.

## Desktop App, BYO Subscriptions & Hosting
- **Tauri + local Node runtime for BYO AI subscriptions:** Shipping a notarized macOS Tauri app that runs a player's own Claude Code, Codex or Gemini CLI subscription locally so players host full games without the developer paying per-player API costs.
- **Free browser demo vs. desktop hosting:** Keeping a free browser demo sustainable with hard daily AI spend caps and Stripe demo sponsors while routing full campaigns to desktop hosting.
- **Zero-CPU realtime multiplayer on Vercel + Convex:** Replacing SSE and polling loops in Next.js route handlers with Convex reactive subscriptions so idle browser tabs burn zero Vercel Fluid CPU, plus host-streamed narration and parallel exploration lanes.

## AI Game Master & Rules Architecture
- **Splitting LLM vs. deterministic engine:** Code owns dice, 5E SRD rules, HP, spell slots, sight/light, inventory and 3D positioning; the LLM handles narration and structured rulings. Link: `https://d20adventures.com/updates/training-an-ai-game-master-on-5e-rules`
- **Zero-regex LLM integration:** Never parsing player or model intent with regex on prose; using structured output schemas and authored fields instead, enforced in CI.
- **Explicit state machines for AI games:** Running turns, combat, exploration and world state (NPC attitudes, quests, flags) on explicit state machines so the model cannot drift or invent exits.
- **Preventing LLM RPG failure modes:** Stopping knowledge leaks (separating GM notes and unseen foes from player state and journal), dead-NPC actions, PC agency hijacking, NPC line repetition and sycophancy.
- **Judged encounters:** Using a separate judge model to evaluate narrative exit conditions rather than trusting the narrating GM to self-police transitions.
- **Engine-owned spatial placement:** GM names relative stances (`beside`, `behind`, `doorway`), code resolves exact 3D coordinates, plus zero-LLM point-and-click Move, Jump and Sneak.

## AI Evals, Playtest Agents & D20 Bench
- **Building a real-world LLM benchmark:** Turning actual gameplay failures into a two-part benchmark (single-turn ruling probes + multi-turn playthroughs) instead of synthetic trivia. Link: `https://d20bench.com`
- **Automated AI playtesting loops:** Headless playtests with AI agents playing heroes and a judge model scoring every round on concrete failure modes. Link: `https://d20adventures.com/updates/keep-an-ai-game-master-honest-with-claude-code-playtest-agents`
- **Benchmark saturation & versioning:** Freezing `bench-v1` when top models hit the ceiling, harvesting harder failures into `bench-v2`, adding multi-step sequence probes and paired controls, and never comparing scores across versions.
- **Handling LLM non-determinism in evals:** Running every probe/plan 3x, tracking flaky vs. always-fail, gating prompt changes against baselines, and keeping held-out suites blind while tuning.
- **Calibrating LLM-as-a-judge:** Validating a judge against labeled dev/test splits and requiring 80%+ precision/recall on both good and bad rounds before trusting verdicts.
- **Eliminating eval artifacts:** Dedicated test fixtures instead of reskinned premades, sending real saved state in prompts, and logging raw model JSON beside parsed schemas.

## 3D Worlds, Three.js, Shaders & WebXR
- **Iterative AI-assisted 3D environments:** Building Three.js sets against painted targets, scoring headless Chrome renders on an anchored rubric, and iterating to a target score.
- **Isometric cutaway rooms in Three.js:** Slicing enclosed 3D rooms open like tabletop dioramas so interiors stay readable. Link: `https://d20adventures.com/updates/cut-away-isometric-rooms-in-threejs`
- **Browser 3D performance at scale (40+ sets):** Meshopt compression (~60% smaller GLBs), GPU cleanup on scene switches, and an automated perf scorecard tracking bundle sizes, headless Chrome FPS and memory leaks.
- **Procedural GPU spell VFX & camera direction:** 300+ staged spell effects, condition shaders, auto-introducing NPCs with camera cuts, speaking gaze, and drifting-world movement (scrolling the riverbank while the boat stays put).
- **WebXR VR tabletop play:** Running the same Three.js stage in VR.

## 3D Characters & AI Asset Pipelines
- **2D art to rigged 3D figures for ~$2.30:** Turning painted character cards into rigged, animated GLBs with Hi3D + Blender (not Tripo), dedicated face textures, sculpted hands, IK pose tuning and separate weapon/equipment sockets. Link: `https://d20adventures.com/updates/turn-your-character-art-into-animated-3d-figures-with-hi3d-and-blender`
- **Zero-cost 3D crowd figures:** Generating dozens of background NPCs and 60-person crowds for free without burning paid 3D credits.
- **Asset Library for faster AI art iteration:** Versioned cards, fixed camera shots, live browser previews and side-by-side comparisons, plus headless local Blender for props. Link: `https://d20adventures.com/updates/iterate-faster-on-ai-art-with-an-asset-library`

## Real-Time Voice & Audio
- **Free local TTS for AI games:** Pricing cloud TTS on a real game, picking Kokoro by ear, and running it free locally in both the desktop app and browser for narrator and character voices. Link: `https://d20adventures.com/updates/add-real-time-voice-to-your-games-ai-generated-text`
- **Spatial stage audio & voice input:** Camera-following spatial soundscapes and voice input for player turns.

## UI Systems & Multi-Agent Dev Workflow
- **One React design system across surfaces:** Sharing `@d20/ui` (on Vercel's UI SDK) across a 3D game HUD, parchment docs/admin pages, desktop app, D20 Bench and VR with a live `/ui` catalog. Link: `https://d20adventures.com/updates/building-a-design-system-for-a-game-platform-with-ui-sdk`
- **Running multiple coding agents on an 8 GB Mac:** Shared heavy-command locks, single-Chrome browser locking, `AGENTS.md` + skills, and tracking evaluated tools in a JSON registry.
