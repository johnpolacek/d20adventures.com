# Environmental Traversal System

Opened: 2026-12-20.
Status: **Implemented & Verified** — Milestones M1–M6 complete and committed locally on `main`.

## Goal

Give D20 Adventures a unified environmental traversal system combining deterministic SRD 5.2.1 movement mechanics with flexible, structured AI GM adjudication so a player can look at any scene (across all built-in and custom adventures), imagine a physically reasonable way to move through it, describe that intention naturally, and have the game faithfully preview, adjudicate, persist, narrate, and animate the attempt.

## Core Design Principles

1. Respect the player's intended action and route.
2. Never silently substitute a materially different action or route.
3. The rules engine (`packages/gm-core`) determines mechanical outcomes, geometry, distances, costs, and legality.
4. The AI GM interprets creative intent and adjudicates novel environmental uses through structured schemas (zero regex on player prose).
5. The environment (`SetPlan` + authored encounter rules + dynamic runtime state) determines what is physically possible — single source of truth across rules, previews, UI, and 3D stage.
6. Narration and 3D stage animation reflect the exact path and outcome the engine resolved.
7. Players understand foreseeable costs, checks, hazards, and action-economy tradeoffs before committing; rejected pre-attempt actions do not spend resources or end the turn.
8. Creative movement is a first-class strength across all existing and future adventures.

---

## 1. Architecture & Root-Cause Audit (Phase 1)

### 1.1 Original Bug Report Root-Cause Trace (`Battle on the Boat`, Covert Cargo)

Player feedback:
> *"Is the guy close enough for me to run up to him and hit him in one turn?"* → *"not only do you not have an action, but you said 'climb through the window' but I'll make you go around, and no sprint for you either."*

Authored GM Notes (`content/settings/realm-of-myr/adventures/covert-cargo/encounters/battle-on-the-boat.md`):
> *"The main cabin's port windows are lit, unglazed and face the bank across a narrow strip of river water, their shutters propped open... Each window is wide enough for a person to climb through from the boat's side deck (or out from inside), which takes all of one's movement and needs no check; a watcher on the bank must first reach the boat via the gangway or cross the water gap before climbing a window sill."*

Five independent defects compounded into this experience:

1. **Ask-the-GM & previews had no spatial truth (`services/ask-gm.ts` + split-brain `floor-move.ts` vs `moves.ts`)**:
   - `askGM` received no `floor`, no actor coordinates, no `standingWords`, and no routed path preview — only scalar `moveBudget` and the last 10 story beats.
   - `floor-move.ts` (`movementPreview`, used by FloorPlan UI & `/dev/combat-awareness`) passed `swimOpt.shut = false` (allowing dry-to-dry river crossings), while `moves.ts` (`takeMove`) passed `swim.into = inWater(dest)` (`false` for dry deck targets → `shut = true`, turning the river into an impassable wall).
   - `standingWords` (`placement.ts`) and `Where Things Are` (`roll-requirement-service.ts`) printed straight-line Euclidean distances (e.g., 32–36 ft) rather than routed path costs (52–77+ ft).
2. **Route & method intent were dropped (`roll-requirement-service.ts`)**:
   - `rollPickSchema` only modeled `moveTo`, `moveAway`, `moveSpot`, `moveFeet` — no `moveMethod` (`climb`/`vault`/`jump`/`swim`/`crawl`/`fly`), no `moveVia` feature/portal constraint, and no `routeIntent` (`explicit`/`conditional`/`flexible`).
   - Prompt rule 12 omitted `moveTo` on melee attacks (`close`), silently discarding `"climb through the window"`.
   - The only `places` entry with "window" (`windows`) sits on the **riverbank**, not on the boat's side deck or window sill.
3. **Engine routed around the bow instead of through the open window (`river.ts`, `space.ts`, `placement.ts`)**:
   - `river.ts` only emitted a `door` anchor for the forward cabin door; the 16 unglazed windows were emitted solely as solid rects with `top: undefined, height: 1.05` (`3.445 ft`).
   - `routeThrough` had no window portals and priced sill climbing at `(2 * 3.445 + 0.46) * 2 = 14.7 ft`, so going around the bow and through the cabin door was cheaper — silently overriding player intent.
   - Small creatures (`heightOf("Small") = 3.5 ft`) could not climb waist-high tugboat rails (`3.51–3.60 ft`).
   - Encounter prose (*"takes all of one's movement and needs no check"*, *"Silas bars the doorway"*) had no structured data representation read by the solver; Halfling Nimbleness walked straight through Silas barring the doorway.
4. **Dash / sprint unavailable or mutually exclusive with compound intent**:
   - `dash = (pick.check === "dash" && !actionUsed) || !!usedRule?.dash` (`roll-requirement-service.ts`). Saying *"sprint/climb through the window and attack"* selected `check: "attack"`, setting `dash = false`. Once `actionUsed` was true, Dash was forced `false`.
   - Poppen's level-1 character JSON (`covert-cargo/characters/1749307435667.json`, `the-road-to-kordavos/...`) listed `"Cunning Action: Can take a bonus action... to Dash, Disengage, or Hide"` in prose even though `rogue-cunning-action` unlocks at level 2.
5. **Pre-attempt refusals and single-reply architecture consumed the turn (`orchestration/adventure.ts`, `turn-slot.ts`)**:
   - Any `ruling` (`Out Of Reach`, `Total Cover`, `Action Already Used`) executed partial movement and immediately marked the hero's `TurnSlot` `complete` and advanced combat, forfeiting their Action and Bonus Action instead of allowing revision.
   - Helping/Guidance on an ally's roll (`roll-assist.ts`) or `toggleShield` set `actionUsed: true` before the hero's reply, causing `"Action Already Used"` to end the turn without letting the player revise.

### 1.2 3D Stage & Persistence Conflicting Sources of Truth

- **`MoveBeat.path` discarded in 3D choreography (`apps/desktop/src/stage-choreographer.ts`)**: `moveTrails` dropped all intermediate waypoints and re-routed `[from, to]` via naive `Stage.route()` (`routeOver` — single door only, no corner-turning, no water, no climbing, no creature avoidance). When `routeOver` returned `null`, `syncPositions` walked into the wall and teleported via `placeCast`.
- **2D flattening across `MoveBeat`, `Stage`, and `FloorPlan` UI**: `MoveBeat.path`, `FeatureBeat.point`, `SurfaceRegion.shape`, and `spellEffects.at/to` in `beats.ts`/`convex/story.ts` omitted `z`; `Stage.stepTo` (`surface.ts`) ignored water triangles and capped vertical step to `±0.26 m`, causing figures stepping over water/ledges to walk on mid-air at `y = 0`.
- **Unwired SRD sheet mechanics**: `sheet/jump.ts`, `sheet/flight.ts`, `sheet/space.ts:multiLevelMove`, `sheet/mounted.ts`, `sheet/species-traits.ts:adrenalineRushOf/speciesFlightOf/largeFormOf`, `sheet/actions.ts:dazedBlocks`, and `sheet/spell-mechanics/escape-actions.ts:resolveFreedomEscape` existed with unit tests but were never wired into live turn services.
- **Static vs dynamic floor disconnect**: `adventure.hazards` (`locks`/`props`/`secrets`/`surfaces`) and `adventure.worldObjects` (`Arcane Lock`, `Passwall`, `Instant Fortress`) persisted across hosts, but never mutated `Floor` openings/solids in `floorInPlay()`.
- **Adventure audit mismatches across all 7 adventures (87 encounters)**:
  - Only 5 of 41 Myr set plans had `levels`, 2 had stairs `connectors` (`dragonbone-inn` had 1 stair connector with `levels: 0`), 0 had windows/ladders/ropes/crawlspaces/drops.
  - 3 of 5 Myr encounters with `raised` cast (`the-ambush` @ 12m roofs, `the-speech`/`death-to-the-murderer` @ 0.9m stage, `the-new-dawn` @ 4.24m balcony) had `levels: 0, connectors: 0`; `the-chase` (5.4m balcony) had `connectors: 0` and omitted `raised: 5.4` on `party` slots.
  - `kordavos-watchhouse-cell` had an unbroken solid iron-bars wall with `doors: 0` despite `cell-door-lock`.
  - `courtyard-hub.md` authored `ac`/`hp` instead of `armorClass`/`hitPoints` (stripped by `propDefSchema`).
  - Site server `packages/stage/src/plans/index.ts` did not index v2 adventure-local plans (`rules-lab` & future custom/v2 adventures).

---

## 2. General Environmental Traversal Architecture

### 2.1 Clear Separation of Responsibilities

| Layer | Owns | Never Does |
|---|---|---|
| **3D Set / `SetPlan`** (`packages/stage/src/spec/plan.ts`, `scripts/stage-plans.ts`) | Physical geometry: `solids`, `doors`, `places`, `water` (with optional depth), `hazards`, `levels`, `connectors`, **`links` (`TraversalLinkInMetres`)**, and **`drops`**. Derived deterministically from 3D builders (`ctx.opening(...)`, `stage-levels.ts`) or authored directly in JSON for custom/v2 sets. | Never encodes encounter-specific plot rules, HP/AC combat math, or hidden GM prose secrets. |
| **Adventure Encounter Markdown** (`lib/wiki-adventures/`, `commonFrontmatterSchema`) | Semantic encounter rules (`traversal` rules/overrides): binding links to `lockId`/`propId`/`secretId`/`flag`, encounter-specific costs/checks (e.g. `battle-on-the-boat` window `all-movement`, `the-beast-escapes` crane Athletics DC 10), `guardBlockable`, crawlspaces, and dynamic toggles. | Never hardcodes encounter IDs inside `packages/gm-core`. |
| **Rules Engine** (`packages/gm-core/src/sheet/traversal*.ts`) | **Single source of truth** for `effectiveFloor()` (projecting static plan + encounter rules + locks/props/secrets/worldObjects/spells/surfaces), `solveTraversal()` (3D multi-level + link graph + continuous routing + SRD speed switching, climbing, swimming, jumping, crawling, squeezing, flying, falling, OA, cover), `previewMovementAction()` (read-only preview with strict hidden-info filtering), and `validateCreativeTraversal()` (verifying inventory/spells/allies/geometry). | Never regex-parses player prose; never silently drops explicit route constraints; never leaks hidden secrets/traps/enemies. |
| **AI GM** (`services/roll-requirement-service.ts`, `ask-gm.ts`, `npc-turn-*.ts`) | Interprets natural language into structured `MoveIntent` (`moveTo`, `moveVia`, `moveMethod`, `routeIntent`, `wantsDash`, `jumpKind`, `stanceChange`, `altitude`) or `creativeTraversal` adjudication proposals; narrates engine-resolved outcomes faithfully. | Never invents openings through solid unbreakable walls, overrides movement budgets, or grants unowned gear/spells. |
| **3D Stage & UI** (`packages/stage/src/stage.ts`, `apps/desktop/src/stage-choreographer.ts`, `components/floorplan/`) | Follows the engine's exact 3D `MoveBeat.path` and `segments` (with intentional elevation arcs, climb/vault/jump/drop/swim/crawl transitions, camera coherence, and accurate replay/rewind) and renders `TraversalLink`s & `TraversalPreview` cleanly. | Never discards engine waypoints or re-routes actors through walls/doors the engine did not take. |

### 2.2 Unified Data Model: `TraversalLink`

Every traversable environmental feature (door, gate, window, railing, barricade, ladder, rope, stairs, ramp, furniture, crawlspace, ledge, gap, water-edge, secret passage, or GM-adjudicated improvised crossing) is represented by a `TraversalLink` connecting valid standable 3D points `from` and `to`:

- **Identity & Semantics**: `id`, `label`, `kind`, `source` (`geometry | authored | adjudicated`), `note`
- **Geometry (ft in `gm-core`, m in `SetPlan`)**: `from`, `to` (3D), `bidirectional` (default `true`), `height`, `width`, `depth`, `clearance`, `maxSize`
- **Mechanics**: `methods[]`, `cost` (`distance | climb | swim | difficult | crawl | jump | flat | all-movement | half-movement`), `actionCost` (`none | action | bonus | free-object`), `requiresAbility[]`, `requiresItem`, `check` (`skill`, `dc`, `onlyWhen`), `onFail` (`stopBefore`, `prone`, `fallFeet`, `intoWater`, `harmDice`, `harmType`, `note`)
- **Dynamic State & Bindings**: `state` (`open | closed | locked | barred | blocked | broken | hidden | removed`), `lockId`, `propId`, `secretId`, `flag`, `absentWhenFlag`, `guardBlockable`
- **Visibility, Cover & Presentation**: `cover`, `blocksSightWhenClosed`, `animation`

Dynamic GM-adjudicated environmental creations/changes (stacked crates, swung rope, broken floorboards, frozen water bridge, Passwall) persist in existing cross-host `WorldObjectsState` (`kind: "traversal"`) and `HazardRuntimeState` (`props`/`locks`/`surfaces`), requiring zero new DB tables while automatically surviving turns, encounter revisits, hosted sync, and save/reload.

---

## 3. Multi-Session Implementation Plan

### Milestone M1: Shared Traversal Model, Effective Floor & Unified SRD Solver (Phases 2 & 5)
- [x] Extend `packages/stage/src/spec/plan.ts` (`SetPlan`, `FloorPlan`, `PartySlot.raised`) with optional `links`, `drops`, `solid.id`/`illusory`/`climbable`, `door` metadata compatibility, and `waterDepth`.
- [x] Update `packages/gm-core/src/sheet/placement.ts` (`FloorPlanInMetres`, `floorFromMetres`, `sameFloor`, `standingWords`) to preserve 3D `links`, `drops`, `party[].raised`, `levels` in `coverBetween`, and routed distance annotations.
- [x] Create `packages/gm-core/src/sheet/traversal.ts`: canonical `TraversalLink` types, Zod schemas (Convex-safe), `normalizeFloorLinks()` (auto-lifting legacy `doors` & `connectors`), and `effectiveFloor()` (projecting encounter traversal overrides + `hazards` locks/props/secrets/surfaces + `worldObjects` Arcane Lock/Passwall/improvised traversals + `worldState` flags + `floorInPlay`).
- [x] Create `packages/gm-core/src/sheet/traversal-solver.ts`: unified 3D + link-graph + continuous routing solver shared by both preview and execution, implementing:
  - Distinct SRD 5.2.1 `speedsOf()` (`walk`, `climb`, `swim`, `fly`) & mid-turn speed switching (p. 188)
  - Climb, swim, difficult terrain stacking, crawling while Prone, voluntary Drop/Stay/Stand Prone, squeezing (1 size smaller: +1 ft/ft + squeeze state), jumping (`jump.ts`), flying (`flight.ts`), falling (`falling.ts` + `dropEdge` + `drops`)
  - `guardBlockable` doorway enforcement (blocks even Halfling Nimbleness until shoved/moved/downed)
  - Small-creature low-obstacle climb fix (waist-high rails climbable by Small heroes)
  - `RouteConstraint` (`viaLinkId`, `viaKind`, `method`, `routeMode: explicit | conditional | flexible`, `allowDash`) — **never silently drops explicit constraints**
  - Compound action awareness (remaining movement vs Action/Bonus Action availability, `all-movement` leaving Action intact!)
- [x] Wire `solveTraversal()` into `packages/gm-core/src/sheet/moves.ts` (`takeMove`) and `packages/gm-core/src/sheet/floor-move.ts` (`movementPreview`, `reachableArea`) so preview and execution use identical math.
- [x] Wire missing SRD movement traits into engine services: Orc `Adrenaline Rush` (`bonusActionsOf`), `dazedBlocks`, `jump`, `flight` (`flyMove` + `settleFlight`), `Freedom of Movement` 5-ft escape.
- [x] Unit test suite (`packages/gm-core/test/sheet/traversal.test.ts` + existing `sheet` tests passing).

### Milestone M2: Route Preservation, Non-Destructive Revision & Creative GM Adjudication (Phases 3 & 4)
- [x] Extend `WorldObjectsState` (`packages/gm-core/src/sheet/world-objects.ts`) & `convex/schema.ts` / `convex/story.ts` with `kind: "traversal"` + `traversal` payload (for persistent GM-adjudicated links/changes) and 3D `z` + `segments` on `MoveBeat`, `FeatureBeat.private`, `FeatureBeat.point`, and `SurfaceRegion`.
- [x] Create `packages/gm-core/src/sheet/traversal-adjudication.ts`: deterministic engine validator for GM-proposed `creativeTraversal` (validates inventory/pack items, known spells & slots, nearby ally boost, wall solidity vs destructibility, legal landing spot, movement/action economy, and builds persistent `WorldObject` / `HazardRuntimeState` mutations).
- [x] Extend `rollPickSchema` and `readPicked` in `packages/gm-core/src/services/roll-requirement-service.ts` (zero new regex!):
  - Structured fields: `moveMethod`, `moveVia`, `routeIntent`, `wantsDash`, `stanceChange`, `jumpKind`, `jumpRunning`, `altitude`, `creativeTraversal`.
  - Preserve explicit route constraints on melee attack/cast/move; distinguish `explicit` vs `conditional` vs `flexible`.
  - Support compound actions (`climb through window + attack`) when Action remains available and target is in reach after traversal.
  - Pre-attempt refusals return `ruling: { name, text, revise: true, alternatives }` with zero movement/action spent; risky attempted checks (e.g., jump/climb roll) keep partial execution and failure consequences on `adventure-roll-result-service.ts`!
- [x] Update `packages/gm-core/src/orchestration/adventure.ts` (`processTurnReply`) so `ruling.revise === true` appends a private advisory `FeatureBeat` (`private: true`) and leaves the hero's `TurnSlot` `pending` (allowing immediate revision without losing their turn on Solo Desktop, Hosted Multiplayer, and Web Demo; AI companions retry cleanly).
- [x] Wire `NPC` and `AI companion` services (`npc-turn-generation-service.ts`, `npc-turn-service.ts`, `npc-turn-branch-service.ts`, `ai-pc-turn-service.ts`) to use routed distances and `TraversalLink`s (so NPCs can also climb windows, take stairs/ladders, and avoid futile wall-charges).
- [x] Run `pnpm test:gm-core` (including `regex-check.ts` and `convex/` typecheck).

### Milestone M3: Reusable Movement Preview & Player Feedback (Phase 6)
- [x] Create `packages/gm-core/src/sheet/traversal-preview.ts`: `previewMovementAction()` + `tacticalMovementSummary()` — read-only, uses `solveTraversal()`, strictly strips hidden enemies/traps/secrets/unknown hazards for `viewerId`, produces clear concise summaries and route alternatives.
- [x] Upgrade `packages/gm-core/src/services/ask-gm.ts` and its 3 host callers (`apps/desktop/runtime/main.ts`, `apps/desktop/runtime/host.ts`, `app/_actions/site-play.ts`) to supply `effectiveFloor` + `tacticalMovementSummary()` so players asking tactical reach/route questions get exact, engine-verified answers with zero hidden-info leakage (verified in `packages/gm-core/test/host/ask.test.ts`).
- [x] Upgrade `components/floorplan/` (`load-floor.ts`, `view.ts`, `floor-plan.tsx`) to pass/render `links` (doors, open windows, stairs, ladders, ropes, crawlspaces), `levels`, traversal leg styling (`climb`/`swim`/`jump`/`door`), and richer `TraversalPreview` feedback (Dash/Action status). (Note: `components/floorplan` currently depends on Next `@/` helpers and `"use server"` actions; SitePlay, HostedPlay, and `/dev/combat-awareness` all consume the unified `solveTraversal`-backed `floor-move` preview engine directly, while native Desktop's `StagePlay` keeps `renderFloorPlan` ready for a future `@d20/ui` FloorPlan port.)

### Milestone M4: 3D Stage Path Fidelity, Elevation & Traversal Choreography (Phase 7)
- [x] Preserve full 3D `path` (`{ x, y, z? }[]`) and `segments` (`{ fromIndex, toIndex, method, linkId?, animation?, peakZ? }[]`) in `MoveBeat` (`beats.ts`, `convex/story.ts`, `hero-move.ts`, `npc-turn-branch-service.ts`).
- [x] Update `apps/desktop/src/stage-choreographer.ts` & `apps/desktop/src/stage-play.tsx`:
  - Follow the engine's resolved 3D `path` & `segments` directly instead of dropping waypoints and re-routing through `Stage.route()`.
  - Propagate `z` elevation to `stage.placeCast` / `stage.moveCast` (including pure vertical ladder/flight climbs).
  - Keep interrupted moves ending at the exact interrupted point and preserve accurate 3D replay/rewind (`stage-choreographer.test.ts`).
- [x] Update `packages/stage/src/stage.ts`, `packages/stage/src/traversal-motion.ts`, `packages/stage/src/figures/standees.ts`, and `packages/stage/src/figures/models.ts`:
  - Support explicit elevation & traversal transitions (`climb`/`vault`/`window` parabolic arc clearing sill/rail, steady vertical ladder climb, `jump` arc, `drop` gravity descent, `swim` waterline immersion, `crawl`/`squeeze` maintaining crouched posture while moving via `lowMove`, `fly` elevation).
  - Fix dead camera `collide()` condition (`stage.ts`: call `collide()` when `this.cam.driving`) and keep camera framing coherent across traversal transitions.
  - Local CC0 animation clips already exist in `asset-library/moves/m2m/` (`ual1.glb`, `ual2.glb`) for optional future zero-cost retargeting into baked figures (no paid asset generation started).
  - The 23 stock heroes climb through windows, vault rails, jump, swim, crawl and climb ladders, ropes and ledges with clips of their own (`packages/stage/src/figures/crossings.ts` and `travel.ts`, 2027-01-01). Water is drawn at its own level, and whoever rests in it treads water (`packages/stage/src/water.ts`). NPCs without a `moves.glb` still use the walk.

### Milestone M5: Existing Adventures Audit, Remediation & Automated Authoring Validation (Phase 8)
- [x] Update `packages/stage/src/builders/river.ts` (emit paired `"window"` anchors with sill height, opening width/clearance, and clear side-deck/foredeck endpoints), `packages/stage/src/builders/types.ts` (`AnchorMeta`), `packages/stage/src/spec/set.ts` (optional `SetSpec.traversal`), and `scripts/stage-plans.ts` (extract window links, merge authored `SetSpec.traversal`, preserve `raised` on `party` slots). Add `lib/gm-server/floor-plan.ts` fallback so v2 adventure-local plans (`rules-lab`, `the-road-to-kordavos`, future custom adventures) work identically on web and desktop.
- [x] Add optional `traversal` encounter frontmatter schema & compile-time cross-reference validation (`traversal.invalid`) in `packages/gm-core/src/wiki-adventures/types.ts` & `lib/wiki-adventures/compiler.ts`.
- [x] Optimize `routeThrough` (`space.ts`) and `findShortestGraphRoute` / constrained link solver (`traversal-solver.ts`) with admissible A* upper-bound pruning, fast direct-leg pass, and `round1` `all-movement` tolerance so 700-solid maps with 16+ open windows solve in < 20 ms.
- [x] Remediate audited adventure & set mismatches across all adventures:
  - **Covert Cargo**: `mordava-river-pier` (16 open unglazed cabin windows auto-extracted + `waterDepth: 2.5` + pier/gunwale water drops), `battle-on-the-boat.md` (`matchKind: window` `all-movement` no-check rule + `door-1` `guardBlockable: true`), `the-disturbance.md` (Small `pier-undercrawl` crawlspace), Poppen level-1 character JSONs (removed contradictory level-2 Cunning Action prose across `covert-cargo`, `the-road-to-kordavos`, and `welcome-to-kordavos`).
  - **Welcome to Kordavos**: `kordavos-watchhouse-cell` (`iron-cell-door` bound to `cell-door-lock` + `sewer-drain-grate` bound to `loose-drain-grate`), `dragonbone-inn` / `-morning` (`upper-landing` level @ 3.5m fixing orphaned stairs), `kordavos-docks` / `-wrecked` (`warehouse-14-roof` + crate Athletics DC 10 climb + cargo hatch drop + `waterDepth: 3.0`), `kordavos-ambush-lanes` (east/west 12m rooftop levels + climbable drainpipe links), `blackthorn-grounds` (`the-chase` `raised: 5.4` party slots + `balcony-rope` + `balcony-drop` + `catacomb-grate`), `blackthorn-ballroom` / `-drake` (0.9m raised dais + steps), `blackthorn-wine-cellar` (`sliding-wine-rack` bound to `hidden-alcove-latch` + `drakovan-vault-door` + `vault-lock`), `blackthorn-study` (`tapestry-secret-door` bound to `tapestry-hidden-door` + `private-study-door`), `black-market-auction` / `-relic` / `-sold` (east & west gallery stairs to 4.3m), `catacombs-sealed-door` (`warded-black-iron-door`), `kordavos-square-dawn` (4.24m `hall-balcony` + grand steps).
  - **Rules Lab**: fixed `courtyard-hub.md` (`ac`/`hp` → `armorClass`/`hitPoints`), verified all v2 adventure plans validate cleanly.
- [x] Regenerated all plans (`pnpm stage:plans`) and built automated traversal validator (`scripts/traversal-check.ts`, wired into `pnpm traversal:check` and `pnpm stage:plans:check`): 42 built-in sets + 80 total encounter floor plans validated with 0 errors and 0 warnings.
- [x] Wrote authoring guide (`docs/environmental-traversal.md`) for future built-in and custom adventure creators.

### Milestone M6: Comprehensive Regression Tests & Verification (Phase 9)
- [x] Primary regression suite on `Battle on the Boat` (`packages/gm-core/test/sheet/battle-on-the-boat-traversal.test.ts`, 14 tests):
  - Climb through open cabin window (all movement, no check, Action stays available -> attack Silas if in reach; preview and execution agree)
  - Approach window from treeline (explains Dash tradeoff, detects Sling ranged attack through open window, never advertises level-2 Cunning Action for level-1 Poppen)
  - Shoot through open window with half cover from sill vs total cover behind solid aft bulkhead
  - Attack after climbing through when Action is already spent (reports Action unavailable cleanly)
  - Insufficient movement (< half speed) rejects explicit window climb without silently detouring through cabin door
  - Explicit cabin door route barred by Silas (`guardBlockable: true`, even against Halfling Nimbleness) until Silas is moved/downed
  - Closed/barred window rejects explicit climb cleanly without detouring
  - Creature sizes (Small crawls freely under pier planks in `The Disturbance`, Medium squeezes at +1 ft/ft, Large rejected)
  - Enemies threatening route (OA flagged when leaving reach, suppressed by Disengage)
  - NPCs (`Reinhard`) using the same window traversal solver
  - Grappled hero (`Lyra`) blocked at Speed 0 while Grappled, able to climb window once freed
  - Revising an impossible action end-to-end through `createAdventure(...).processTurnReply` leaves `TurnSlot` `pending`, appends private advisory `FeatureBeat` (`private: true`), and spends zero resources
  - Hidden information protection (unseen hidden enemies and `state: "hidden"` secret links never leak in previews, `tacticalMovementSummary`, or `askGM`)
  - Creative GM adjudication (`validateCreativeTraversal` for `Ray of Frost` ice crossing + crate boarding plank, anti-unowned-gear rejection, persisting across JSON save/reload into `effectiveFloor` and `movementPreview`)
- [x] Multi-adventure regression suite (`packages/gm-core/test/sheet/adventure-traversal-regression.test.ts`, 5 tests): Watchhouse Cell lock + hidden drain grate, The Chase 5.4m balcony rope vs drop, Docks Wrecked crate Athletics DC 10 climb (bypassed by Climb Speed), Wine Cellar hidden secret + lock precedence, and Rules Lab v2 `resolveFloorPlan` + `courtyard-hub` crate AC/HP.
- [x] Full zero-model-call verification suite across `@d20/gm-core`, `@d20/stage`, `@d20/desktop`, `convex/`, `stage:plans:check` + `traversal:check`, `stage:director`, `packages:check`, `regex-check`, `test:store`, `eval:check`, and root `tsc`. Live paid Claude GM probes remain gated pending user approval of projected usage.
