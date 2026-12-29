# Opt-In Playtesting & Diagnostics System

## 1. Goals & Principles

Give D20 Adventures actionable visibility into how real players experience local solo desktop sessions — where adventures stall, how AI Game Masters perform, and what technical failures (WebAssembly, Meshopt, KTX2, WebGL, asset loading, GM provider errors) occur — while keeping the desktop app local-first, account-free, and strictly privacy-respecting.

Core guardrails:
- **Opt-in only, disabled by default.** Two independent permissions:
  1. **Gameplay statistics & technical diagnostics** (`statsAndDiagnostics`)
  2. **Adventure transcripts** (`transcripts`, solo desktop sessions only, explicitly disclosed as *not anonymous*)
- **No account required.** Participation is never required to play.
- **Zero gameplay blocking.** Local bounded queue + exponential backoff + offline support; every telemetry or diagnostic hook is fail-safe.
- **Strict independence.** Turning off either toggle immediately stops collection and clears queued data for that channel only.
- **No third-party analytics SDKs.** Built directly on existing Next.js, Convex, and private S3 (`AWS_BUCKET_DATA`) infrastructure.
- **No automatic AI evaluation.** Shared transcripts are stored privately for human admin review and manual offline export to existing eval tooling (`scene-judge`, `failure-sample`, D20 Bench). Automated external AI judging remains disabled unless separately disclosed and budget-gated.
- **Production collection gated.** Ingestion defaults to disabled in `NODE_ENV === "production"` until `PLAYTESTING_INGEST_ENABLED=1` is explicitly enabled.

---

## 2. Codebase Audit Summary

Key architectural realities verified before implementation:
- **Convex security (`convex/serverSecret.ts`)**: Convex has no Clerk auth config; all server functions use `serverQuery`/`serverMutation`/`serverAction` verified by `STORE_SERVER_SECRET` via `lib/convex/server.ts`. Admin auth happens in Next.js (`requireAdmin()` / `ADMIN_USER_IDS` in `lib/auth-utils.ts`).
- **Private object storage (`lib/aws.ts`, `lib/s3-utils.ts`, `lib/feedback/store.ts`)**: `AWS_BUCKET_DATA` is already used for private feedback notes/screenshots and hosted voice clips.
- **Middleware & Vercel Fluid CPU (`proxy.ts`, `scripts/vercel-guard.ts`)**: Public and unauthenticated desktop endpoints should stay off Clerk's `proxy.ts` matcher to avoid middleware CPU. Route handlers must avoid `setInterval`/SSE and stay under `maxDuration <= 60`.
- **Desktop webview CSP (`apps/desktop/src-tauri/tauri.conf.json`)**: `connect-src` blocks direct external HTTPS requests from the webview. All network calls (telemetry uploads, deletion, feedback) route through the Node runtime (`runtime.cjs`) via Tauri IPC, matching `account_command` and `check_update`.
- **Covert Cargo WASM / rendering diagnostic gaps discovered**:
  - `packages/stage/src/figures/gltf.ts` catches KTX2 failures silently and falls back to plain `.glb`; `MeshoptDecoder.ready` WASM failures bubble without structured classification.
  - `packages/stage/src/stage.ts` has zero `webglcontextlost` / `webglcontextrestored` listeners and never surfaces `programErrors()` at runtime.
  - `apps/desktop/src/files-scheduler.ts` ignores `FetchResult.failed` when calling `onReady()`.
  - Audit suspects for the reported Covert Cargo WebAssembly error (to verify alongside telemetry): `tauri.conf.json` CSP lacks `'wasm-unsafe-eval'` / `worker-src 'self' blob:`, and `apps/desktop/src-tauri/src/files.rs` serves `.wasm`/`.js` as `application/octet-stream` instead of `application/wasm` / `application/javascript`.
- **Existing GM evaluation & D20 Bench formats**:
  - Canonical turn records use `StoryBeat[]` (`packages/gm-core/src/story/beats.ts`).
  - `apps/desktop/scripts/scene-judge.ts` and `round-sample.ts` consume `SampledRound` (`{ id, adventure, order, encounterId, sceneRound, kind, story, characters, before }`).
  - `packages/bench/src/details.ts` uses `TranscriptEntry[]` (`turn`, `chapter`, `command`, `ask`, `beat`, `health`, `note`).
  - `apps/desktop/runtime/llm.ts` already accepts `onCall` (`CallMeter`) and `onSchema` (`SchemaMeter`) hooks that `runtime/main.ts` does not yet wire.

---

## 3. Architecture & Data Flow

```text
Desktop App (Webview + Stage + Rust + Node runtime.cjs)
  ├─ Local Diagnostic Ring Buffer (always-on locally, max 200 entries / 256 KB, sanitized)
  │    └─ Inspect / Copy JSON / Export file in Settings, or Attach to voluntary Feedback
  ├─ Opt-in Preferences + Pseudonymous Identity (<app_data_dir>/playtesting-prefs.json, 0600)
  │    ├─ installationId (random UUID, never hardware fingerprint)
  │    ├─ installationSecret (32-byte random hex, stored 0600 locally only; hashed server-side)
  │    ├─ statsAndDiagnostics: boolean (default false)
  │    └─ transcripts: boolean (default false)
  └─ Bounded Local Upload Queues (<app_data_dir>/playtesting-queue.json)
       ├─ Stats/Diagnostics batch queue (max 500 events / 50 batches, exponential backoff)
       └─ Solo Transcript queue (max 10 sessions, solo mode only, exponential backoff)
               │  (via non-locking Tauri command -> runtime.cjs -> HTTPS POST)
               ▼
Next.js Ingestion Routes (off Clerk matcher in proxy.ts, maxDuration = 30)
  ├─ POST /api/playtesting/events      (<= 128 KB, schema v1, secret-bound, rate-limited)
  ├─ POST /api/playtesting/transcript  (<= 512 KB, solo-only, schema v1, secret-bound, rate-limited)
  └─ POST /api/playtesting/delete      (self-service deletion verified by installationSecret)
               │
               ├──► Convex (convex/playtesting.ts via STORE_SERVER_SECRET)
               │      ├─ playtestInstallations  (installationId, secretHash, firstSeen, lastSeen, latestMeta)
               │      ├─ playtestSessions       (pre-aggregated session summary, encounter durations, GM stats, status, isSynthetic)
               │      ├─ playtestEvents         (deduplicated by eventId; 30-day retention)
               │      ├─ playtestErrors         (indexed by fingerprint/category/os/version; 180-day retention)
               │      └─ playtestRateLimits     (hourly per-installation & per-IP-HMAC counters)
               │
               └──► Private S3 (AWS_BUCKET_DATA via lib/playtesting/s3.ts)
                      └─ playtesting/transcripts/<installationId>/<sessionId>.json  (90-day retention)

Admin Dashboard (/admin/playtesting & /admin/playtesting/[sessionId], Clerk + ADMIN_USER_IDS)
  ├─ Overview metrics, filters, drop-off funnel, GM latency, error groups, recent sessions
  ├─ Strictly separated Real vs Synthetic dataset toggle + admin Seed / Clear Synthetic / Purge Expired
  └─ Session detail: metadata, encounter progression, unified timeline with inline errors,
     on-demand private transcript reader, linked feedback, and offline SampledRound/Regression JSON export
```

---

## 4. Storage, Bandwidth & Cost Evaluation

Tiered retention keeps database growth small without sacrificing trend analysis:
- `playtestEvents` (fine-grained timeline rows): **30 days**
- Private S3 transcripts (`playtesting/transcripts/`): **90 days**
- `playtestSessions` (pre-aggregated summaries) & `playtestErrors`: **180 days**

Estimated monthly operating costs (assuming ~4 sessions/player/mo, ~60 events/session, ~4 batched uploads/session, ~35% transcript opt-in @ ~80 KB avg):

| Opted-In Active Players / Mo | Convex DB Storage | Convex Calls / Mo | S3 Storage + Requests | Vercel Invocations / Mo | Est. Marginal Cost |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **100** | ~8 MB (Free: 0.5 GB) | ~6k (Free: 1M) | ~12 MB (~$0.01) | ~1.6k (Hobby: 100k) | **~$0 / mo** |
| **1,000** | ~80 MB | ~60k | ~120 MB / 360 MB 90d (~$0.06) | ~16k | **~$0–$1 / mo** |
| **10,000** | ~650 MB (30d events / 180d sessions) | ~600k | ~3.6 GB 90d (~$0.25) | ~160k (requires Pro) | **~$2–$5 / mo** (+ Pro tier if not already on Pro) |

Keeping pre-aggregated metrics on `playtestSessions` ensures `/admin/playtesting` overview reads only session/error summaries (never scanning raw event rows) and never touches S3 until an admin explicitly opens a single session's transcript.

---

## 5. Implementation Phases

1. **Shared Telemetry Package (`packages/gm-core/src/telemetry/`)**
   - `schema.ts`: Versioned (`schemaVersion: 1`) Zod schemas for stats events, error categories, transcripts, and ingestion envelopes.
   - `sanitize.ts`: Secret/API-key/token/path/email redaction, payload field stripping, error fingerprinting, and error classification (WASM, Meshopt, KTX2, WebGL, asset load, missing asset, GM provider, runtime exception).
   - `eval-adapters.ts`: Pure converters from `SharedTranscriptV1` to `SampledRound[]` (for `scene-judge`/`failure-sample`/`judge-labels`), `@d20/bench` `TranscriptEntry[]`, and redacted regression fixtures.
   - `queue.ts`: Pure bounded local queue with separate stats/transcript channels, deduplication, exponential backoff with jitter, consent-withdrawal purging, and offline resilience.
2. **Convex & Private S3 Layer (`convex/schema.ts`, `convex/playtesting.ts`, `lib/playtesting/`)**
   - Five new Convex tables (`playtestInstallations`, `playtestSessions`, `playtestEvents`, `playtestErrors`, `playtestRateLimits`) with proper indexes.
   - Idempotent ingestion mutations (preventing duplicate event counting and duplicate session counts), installation secret binding/verification, rate limiting, retention purge, self-service deletion, and synthetic seed/purge helpers.
   - `lib/playtesting/s3.ts`: Private S3 storage/retrieval/prefix-deletion for shared transcripts (with local dev/test fallback when S3 isn't configured for synthetic fixtures).
   - `lib/playtesting/metrics.ts`: Pure aggregation engine computing overview KPIs, active timelines, adventure completion rates, encounter drop-off funnels, GM latency percentiles by provider/model, error rates by platform/version, and top failure fingerprints.
3. **API Routes, Security & Privacy Policy**
   - `POST /api/playtesting/events`, `POST /api/playtesting/transcript`, `POST /api/playtesting/delete` (excluded from Clerk `proxy.ts` matcher and verified in `scripts/vercel-guard.ts`).
   - Admin routes `POST /api/admin/playtesting/seed`, `POST /api/admin/playtesting/purge`, `GET /api/admin/playtesting/sessions/[sessionId]/export` (all strictly gated by `requireAdmin()`).
   - Optional `diagnostics` + `playtestingSessionId` linking in `packages/ui/src/feedback-rules.ts` and `packages/ui/src/stage/feedback.tsx`.
   - Updated `app/privacy/page.tsx` documenting opt-in playtesting, non-anonymous transcripts, retention windows, and self-service deletion.
4. **Stage & Desktop Instrumentation**
   - `packages/stage/src/diagnostics.ts`: Zero-dependency, fail-safe diagnostic emitter hooked into `gltf.ts` (Meshopt WASM + KTX2 fallback/incomplete textures), `stage.ts` (`webglcontextlost`/`webglcontextrestored`, `programErrors()`, painted fallback), `models.ts`, `standees.ts`, `materials/library.ts`.
   - `apps/desktop/src-tauri/src/main.rs`: Expose lightweight `app_info` (version, OS, arch) and non-locking `playtesting_command` IPC route to `runtime.cjs`.
   - `apps/desktop/runtime/playtesting.ts` & `runtime/main.ts`: File-backed preferences, 0600 identity, bounded queue flushing with backoff, crash-recovery marker, GM call/schema metering via `localLlm` `onCall`/`onSchema` hooks.
   - `apps/desktop/src/diagnostics.ts` & `src/playtesting.ts`: Webview diagnostic ring buffer, session tracker (start vs resume, completed vs interrupted, encounter durations, suggested vs custom actions, settings changes), solo transcript builder.
   - `apps/desktop/src/scene-stats.ts`: How each scene ran on the player's computer, from the stage's own frame gaps (`packages/stage/src/frame-pace.ts`). `scene_loaded` as a scene first shows (wait, download time, longest freeze) and `scene_played` as the player leaves it (seconds, frame rate, freezes, resolution scale). Both fold into `scenes` on `playtestSessions`, and `/admin/playtesting` lists them by graphics chip. `pnpm perf scenes` measures the same numbers here.
   - A new event type goes live on Convex and the site before the app that sends it. The site refuses a whole batch that holds a type it does not know, and the app then drops that batch.
5. **Desktop Player UI**
   - First-run & update "Help Improve D20 Adventures" modal (`apps/desktop/src/playtesting-prompt.tsx`) using `@d20/ui/dialog` and `@d20/ui/switch`.
   - Settings "Playtesting & Diagnostics" section in `apps/desktop/src/pages.tsx`: independent toggles, queue status, self-service "Delete my shared data" with `AlertDialog` confirmation, and Local Diagnostic Buffer viewer (inspect, copy JSON, export `.json`, clear).
   - Voluntary feedback diagnostics attachment toggle in `packages/ui/src/stage/feedback.tsx` + `stage-play.tsx`.
6. **Admin Playtesting Dashboard (`/admin/playtesting`)**
   - Ledger Desk overview (`app/admin/playtesting/page.tsx`) + filter bar + KPIs + charts/tables + real/synthetic dataset separation + sidebar entry (`components/admin/admin-sidebar.tsx`).
   - Session detail view (`app/admin/playtesting/[sessionId]/page.tsx`) with metadata, encounter progression, unified timeline with errors in place, private S3 transcript viewer (`.up-chronicle-*`), linked player feedback, and eval/regression JSON export.
7. **Verification & Tests**
   - Unit & integration tests covering consent gating, channel independence, sanitization, offline queue bounds & backoff, deduplication, session start/resume/interrupt/complete lifecycle, access control, rate limits, self-service deletion, and eval adapters.
   - Synthetic sessions exercising normal completion, resumed save, Covert Cargo WebAssembly/KTX2 failures, GM timeouts/retries, WebGL context loss, and shared transcripts.
   - `pnpm typecheck`, `pnpm test:gm-core`, `pnpm --filter @d20/gm-core test && check`, `pnpm --filter @d20/stage test && check`, `pnpm --filter @d20/desktop test && check`, `pnpm test:store`, plus live browser visual inspection of Settings, opt-in prompt, and `/admin/playtesting`.
