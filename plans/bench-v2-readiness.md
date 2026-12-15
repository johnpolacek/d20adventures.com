# SRD 5.2.1 Parity & Benchable Vision Readiness (Pre–Bench v2)

Owner decision, 2026-12-15: Hold freezing and publishing `bench-v2` ([bench-v2.md](./bench-v2.md)) until D20 Adventures reaches verified open-source **SRD 5.2.1 (2024)** rules parity and closes the benchable vision gaps in [lib/vision.ts](../lib/vision.ts) — so `bench-v2` evaluates the complete 5E engine and GM capability surface.

## Verified Baseline (2026-12-15)

- **SRD Data & Classes:** All 12 SRD classes (levels 1–20), 3 subclasses each (1 SRD + 2 house kept apart from `@d20/srd`), all 8 SRD Weapon Masteries, multiclassing, all 11 species, and all 14 backgrounds.
- **Monsters:** 100% combat coverage across all 330 SRD 5.2.1 stat blocks (`146/146` special actions, `76/76` Bonus Actions, `101/101` hit riders, `82/82` Legendary Actions, `24/24` Reactions).
- **Spells** ([spell-labels.test.ts](../packages/gm-core/test/sheet/spell-labels.test.ts)): **249 `run` / 8 `partly` / 82 `told`** of 339 total (existing `run` labels also require audit for partial gaps such as `light`).
- **Magic Items** ([item-effects.test.ts](../packages/gm-core/test/sheet/item-effects.test.ts)): **226 `run` / 12 `partly run` / 20 `told`** of 258 total.
- **Adventure Catalog:** 4 Realm of Myr adventures, **75 encounters** (`covert-cargo`: 11, `the-midnight-summons`: 8, `the-road-to-kordavos`: 5, `welcome-to-kordavos`: 51). **28 of 75** encounters currently branch to ≥2 distinct resolved destinations (excluding rescue and self-transitions), including 2 in *The Road to Kordavos*; 10 more branching encounters reach 50% (38/75). *(Stale note in `lib/vision.ts:168` still says 21 of 69 — refresh in Phase 0.)*
- **Bench v2 Suite** ([packages/bench/src/suite.ts](../packages/bench/src/suite.ts)): Currently **57 probes + 5 plans** across 6 categories *(ahead of the older 37-probe note in `plans/bench-v2.md` — refresh in Phase 0)*.

## Architectural Constraints

- **SRD 5.2.1 (2024) is the sole rules authority:** Every rule must be verified verbatim against [packages/srd/sources/official/srd-5.2.1.txt](../packages/srd/sources/official/srd-5.2.1.txt) and `packages/srd/data/*.json` — never implemented from 2014 5E memory. Keep house/BG3-inspired extensions explicitly separated from SRD rules.
- **Pure engine in `packages/gm-core`:** Zero Next, Clerk, Convex, or desktop imports; talk to hosts only through `packages/gm-core/src/ports.ts`.
- **Zero regex on player or model prose:** Add typed fields to schemas or authored content instead. `pnpm test:gm-core` enforces `scripts/regex-check.ts`.
- **Both hosts stay in sync:** Any persisted state added to `AdventureRecord`, `Character`, or journal updates `convex/schema.ts` (never hand-edit `convex/_generated`), `lib/gm-server`, and `apps/desktop/runtime`.
- **Engine tests vs. Bench probes:** Engine math correctness belongs in deterministic `packages/gm-core/test/sheet` unit tests. `bench-v2` probes and plans must measure **GM judgment** and meaningfully separate models.
- **Keep `lib/vision.ts` current:** Flip milestones from `no(...)` to `yes(...)` only when verified on `main`, and update `visionUpdated`.
- **No unapproved live-model spend or deploys:** Follow `AGENTS.md` usage gates (`--dry-run` / ask before `--yes` on model probes and playtests) and never run `convex:deploy`, `deploy:site`, or `bench:deploy` without John's explicit approval.

---

## Phase 0 — Rules Audit & Complete Disposition Inventory

Goal: Verify every planned mechanic against official SRD 5.2.1 text, audit all 339 spells and 258 magic items (including existing `run` labels), refresh stale baselines, and lock the acceptance-test matrix **before writing implementation code**.

### Substages

- [x] **0.1 Verify Every Planned Core Mechanic Against `srd-5.2.1.txt`:**
  - Record exact SRD 5.2.1 citations (section + page) in a checked-in audit doc (`plans/srd-5.2.1-parity-audit.md`) for: Underwater Combat, Mounted Combat, Light & Vision / Mundane Light Sources, Carrying Capacity / Push-Drag-Lift, 3D Elevation / Falling / Cover, Non-Combat Stealth / Hiding, Time / Durations / Rests, and Heroic Inspiration.
  - Lock the 2024 SRD 5.2.1 rules explicitly (avoiding 2014 drift):
    - **Underwater Combat:** Melee weapon Disadvantage without Swim Speed unless the weapon deals **Piercing damage** (no named-weapon list); ranged weapon attacks auto-miss beyond normal range and have Disadvantage within normal range (**no ranged weapon exemptions**); anything underwater has Fire Resistance (honoring explicit monster exemptions such as Steam Breath).
    - **Arcane Lock:** Cannot be unlocked by any nonmagical means (no +10 DC); opens only for designated creatures, password within 5 ft, `Knock`, or `Dispel Magic`.
    - **Plane Shift:** Willing creatures only (no offensive melee spell attack / banishment).
    - **Cube of Force:** 10 charges, regains 1d6 at dawn, casts **6 charged spells** at DC 17 (`Mage Armor` 1, `Shield` 1, `Tiny Hut` 3, `Private Sanctum` 4, `Resilient Sphere` 4, `Wall of Force` 5).
    - **Instant Fortress:** Expands into a 20×20×30-ft two-floor adamantine tower and **pushes creatures and unworn objects clear to unoccupied spaces outside with zero damage**.
  - Explicitly separate **SRD 5.2.1 requirements** from **house / BG3-inspired vision rules** (e.g., exploration vision cones, companion approval, improvised exits, camp scenes) so house rules remain cleanly isolated.
- [x] **0.2 Complete 339-Spell & 258-Item Disposition Audit:**
  - Inspect **every single one** of the 8 `partly` + 82 `told` spells (including `awaken`, `speak-with-plants`, `astral-projection`, `mage-hand`, etc.) and 12 `partly run` + 20 `told` items (including `manual-of-golems`, `folding-boat`, etc.) against `srd-5.2.1.txt`.
  - Audit **existing `run` labels** for false positives (starting with `light`, which is marked `run` despite lacking object-targeted casting and covering/uncovering). Queue every partial `run` entry for Phase 2 completion.
  - Assign every spell (339/339) and magic item (258/258) an explicit disposition in `plans/srd-5.2.1-parity-audit.md`:
    - `run` (already complete),
    - `fix-run` (currently labeled `run` but missing an SRD 5.2.1 clause),
    - `implement` (queued for Phase 2, noting which Phase 1 foundation it requires), or
    - `narrative-only` / `downtime-only` (explicitly justified against `srd-5.2.1.txt`, with zero unexamined leftovers).
- [x] **0.3 Refresh Baselines & Candidate Probe Staging:**
  - Update stale baseline notes in [lib/vision.ts](../lib/vision.ts) (28/75 branching encounters, Road to Kordavos has 2) and [plans/bench-v2.md](./bench-v2.md) (57 probes + 5 plans in `benchV2`).
  - Create a candidate probe staging checklist inside `plans/srd-5.2.1-parity-audit.md` so Phases 1–4 capture high-signal GM-judgment probe ideas as features land without bloating `benchV2` prematurely.

### Phase 0 Exit Criteria
- `plans/srd-5.2.1-parity-audit.md` accounts for **339/339 spells**, **258/258 magic items**, and all Phase 1 core mechanics with SRD 5.2.1 citations and clear SRD vs. house-rule boundaries.
- `lib/vision.ts` and `plans/bench-v2.md` baselines match the live repo.
- `pnpm typecheck` passes.

---

## Phase 1 — Engine Foundations (Time, Persistent Objects, Weight, Light, 3D Terrain & Movement)

Goal: Build the shared engine primitives that Phase 2 spells/items and later exploration/stealth systems depend on — verified strictly against Phase 0's SRD 5.2.1 audit.

### Substages

- [x] **1.1 Elapsed Time & Duration Tracking** (`packages/gm-core/src/sheet/time.ts`, `convex/schema.ts`, `apps/desktop/runtime/`):
  - Track elapsed adventure time in rounds, minutes, hours, and days on `AdventureRecord` (scoped strictly to SRD mechanics: spell/ward durations of 1 min / 10 min / 1 hr / 8 hr / 24 hr, `Speak with Dead` 10-day corpse cooldown, mundane light burn times, Long Rest 24-hour spacing, and short/long rest advancement — no full calendar/weather simulator).
  - Advance time deterministically on combat rounds, exploration turns, rests, and encounter transitions.
- [x] **1.2 Persistent World Objects & Containers** (`packages/gm-core/src/sheet/world-objects.ts`, `hazards-state.ts`, `scene-state.ts`):
  - Engine-tracked interactive world objects on the floor or carried: doors/locks/chests (`arcane-lock` state, designated openers, password), lit mundane light objects, extradimensional containers (`Bag of Holding`, `Portable Hole`, `Handy Haversack`, `Efficient Quiver`), deployed structures (`Instant Fortress`, `Folding Boat`), floor wards (`Alarm`, `Glyph of Warding`, `Hallow`, `Guards and Wards`), and summoned utility tokens (`Mage Hand`, `Unseen Servant`, `Floating Disk`).
- [x] **1.3 Inventory Weight, Carrying Capacity & Push/Drag/Lift** (`inventory.ts`, `derive.ts`, `species-traits.ts`, `floor-move.ts`):
  - Implement SRD 5.2.1 Carrying Capacity (`15 × STR × sizeMultiplier`, incorporating existing `carryingCapacitySizeBonus`) and Push/Drag/Lift (`30 × STR × sizeMultiplier`, capping Speed at 5 ft when over carrying capacity), accounting for extradimensional container weight exemptions.
  - Surface carried weight vs. capacity cleanly on hero sheet views without breaking existing premade hero loadouts.
- [x] **1.4 Mundane Light Sources & Object-Targeted Light** (`sight.ts`, `spell-mechanics/light.ts`, `inventory.ts`, `scene-state.ts`, `roll-requirement-service.ts`):
  - Track lit state and remaining burn duration for carried or dropped mundane light gear (Torch, Hooded Lantern open/shuttered, Bullseye Lantern cone, Lamp, Candle) and integrate into `lightingAt()` in `sight.ts`.
  - Support `Light`, `Darkness`, and `Daylight` cast on carried or floor objects (via 1.2) and covering/uncovering to suppress or restore their light/darkness auras.
- [x] **1.5 3D Multi-Level Floor Plans** (`scripts/stage-plans.ts`, `packages/stage/src/plans/`, `space.ts`, `floor-move.ts`, `floor-spell-aim.ts`, `placement.ts`):
  - Extend `Floor` schema with elevated walkable surfaces/levels (polygon + `z` height + stairs/ladders/ramps connectors + drop edges).
  - Generate multi-level floor data in `scripts/stage-plans.ts` from 3D sets that contain roofs, balconies, lofts, docks, or cliffs, and regenerate `packages/stage/src/plans/*.json`.
  - Update pathfinding (`floor-move.ts`), 3D cover/LOS, ledge fall triggers, and 3D AoE aiming (`floor-spell-aim.ts`) to resolve across heights natively.
  - Flip `Floor plans with heights and levels` to `yes(...)` in `lib/vision.ts`.
- [x] **1.6 Underwater Combat & Mounted Combat** (`attack.ts`, `attack-roll.ts`, `mounted.ts`, `floor-move.ts`, `reactions.ts`, `roll-requirement-service.ts`):
  - **Underwater Combat (SRD 5.2.1):** Melee weapon Disadvantage without Swim Speed unless weapon deals Piercing damage; ranged weapon auto-miss beyond normal range and Disadvantage within normal range (no ranged weapon exemptions); Fire Resistance while underwater (preserving explicit exemptions like Steam Breath).
  - **Mounted Combat (SRD 5.2.1):** Half-Speed mount/dismount (willing creature ≥1 size larger with appropriate anatomy), controlled mount (shared initiative, Dash/Disengage/Dodge) vs. independent mount, DC 10 DEX save on forced mount movement or mount/rider knocked Prone, OA target choice between mount and rider.
- [x] **1.7 Non-Combat Stealth & NPC Facing / Sightlines** (`hiding.ts`, `sight.ts`, `encounter-mode.ts`, `scene-state.ts`, `packages/ui/src/stage/`):
  - Track NPC facing direction, vision cones, and alertness (`unaware` / `suspicious` / `alert`) outside combat (explicitly tagged as house/vision exploration rules layered atop SRD Hide/Passive Perception/lighting/LOS).
  - Allow heroes to sneak outside combat with engine-checked Stealth vs. Passive Perception + lighting + vision cones + occlusion; expose sightline indicators on the floor plan / stage UI.
  - Flip `See where NPCs are looking, and sneak outside combat` to `yes(...)` in `lib/vision.ts`.
- [x] **1.8 Candidate Probes:** Record high-signal GM-judgment probe candidates for Phase 1 mechanics in `plans/srd-5.2.1-parity-audit.md`.

### Phase 1 Exit Criteria
- Deterministic tests in `packages/gm-core/test/sheet/` cover 1.1–1.7 (`time.test.ts`, `world-objects.test.ts`, `carrying-capacity.test.ts`, `mundane-light.test.ts`, `floor-levels.test.ts`, `underwater-combat.test.ts`, `mounted-combat.test.ts`, `stealth-sightlines.test.ts`).
- `pnpm stage:plans:check`, `pnpm --filter @d20/gm-core test`, `pnpm --filter @d20/gm-core check`, `pnpm --filter @d20/stage test`, `pnpm test:gm-core`, and `pnpm typecheck` pass.

---

## Phase 2 — Spells & Magic Items (Built on Phase 1 Foundations)

Goal: Implement every `fix-run` and `implement` spell and magic item from Phase 0's audit against Phase 1's foundations so **0 `partly` spells**, **0 `partly run` items**, and **every mechanically resolvable SRD 5.2.1 spell and magic item runs in the engine** with an explicit, test-locked disposition for all 339 spells and 258 items.

### Substages

- [x] **2.1 Fix Audited `run` Gaps & Promote All 8 `partly` Spells → `run`:**
  - Close every `fix-run` gap flagged in Phase 0 (including `light` object targeting & covering on Phase 1.2/1.4).
  - Promote all 8 `partly` spells strictly per SRD 5.2.1: `suggestion`, `mass-suggestion`, `glyph-of-warding` (add Spell Glyph storage/trigger on Phase 1.2), `hallow` (creature exclusion + selectable secondary ward effects), `modify-memory`, `contact-other-plane`, `dream`, and `true-polymorph`.
- [x] **2.2 Detection, Locks/Traps, Surfaces, Dialogue & Mind/Scrying Spells:**
  - Locks & traps: `knock` (unlocks tracked locks/hazards, suppresses `arcane-lock` for 10 min via Phase 1.1, emits 300-ft alert), `arcane-lock` (cannot be unlocked nonmagically per SRD 5.2.1; designated openers + password within 5 ft), `find-traps`.
  - Detection & identification: `detect-magic` (scans magic items, active spells/areas, magical hazards within 30 ft + schools), `identify` (reveals full item properties/charges/attunement or active spells), `detect-evil-and-good`, `detect-poison-and-disease`, `purify-food-and-drink`, `locate-creature`, `locate-object`, `locate-animals-or-plants`.
  - Surfaces, dialogue & mind/scrying: `create-or-destroy-water` (douses fires / wets surfaces), `speak-with-animals`, `speak-with-dead` (5 questions + 10-day corpse cooldown via Phase 1.1), `speak-with-plants`, `detect-thoughts`, `scrying`, `alarm` (floor ward via Phase 1.2).
- [x] **2.3 Illusions, Constructs, Travel, Wards & High-Tier Spells:**
  - Utility tokens & illusions: `mage-hand`, `unseen-servant`, `floating-disk`, `disguise-self`, `seeming`, `minor-illusion`, `silent-image`, `major-image`, `hallucinatory-terrain`, `programmed-illusion`, `mirage-arcane` (Investigation Study action vs. spell save DC + physical interaction reveal).
  - Travel, extraplanar, binding & top-tier mechanics: `rope-trick`, `tree-stride`, `teleport` (SRD 5.2.1 familiarity table & mishap), `teleportation-circle`, `word-of-recall`, `plane-shift` (**willing travel only per SRD 5.2.1**), `gate`, `astral-projection`, `awaken`, `planar-binding`, `magic-jar`, `contingency`, `guards-and-wards`, `private-sanctum`, `simulacrum`, `clone`, `wish`, `comprehend-languages`, `tongues`, `telepathic-bond`, `sending`, `arcane-eye`, `clairvoyance`, `passwall`, `stone-shape`, `move-earth`, plus any additional `implement` spells from Phase 0.
- [x] **2.4 Magic Items Parity (All 12 `partly run` + Mechanical `told` Items → `run`):**
  - Promote all 12 `partly run` items strictly per SRD 5.2.1: `cube-of-force` (**6 charged spells at DC 17 per SRD 5.2.1**), `chime-of-opening`, `crystal-ball`, `crystal-ball-of-true-seeing`, `helm-of-comprehending-languages`, `helm-of-telepathy`, `helm-of-teleportation`, `luck-blade`, `medallion-of-thoughts`, `ring-of-animal-influence`, `ring-of-three-wishes`, `spell-scroll`.
  - Implement every mechanical `told` item from Phase 0: `instant-fortress` (**2024 push-clear with zero damage** + two-floor structure on Phase 1.2/1.5), `manual-of-golems`, `folding-boat`, `immovable-rod`, `apparatus-of-the-crab`, `deck-of-illusions`, `mysterious-deck`, `bag-of-holding` / `portable-hole` / `handy-haversack` / `efficient-quiver` (on Phase 1.2/1.3 + astral rift), `rope-of-climbing`, `sovereign-glue`, `universal-solvent`, `crystal-ball-of-mind-reading`, `crystal-ball-of-telepathy`, `potion-of-longevity`, `robe-of-useful-items`, plus any others marked `implement` in Phase 0.
- [x] **2.5 Parity Floors, Vision Update & Candidate Probes:**
  - Lock exact counts and explicit `narrative-only` / `downtime-only` allowlists in `spell-labels.test.ts` and `item-effects.test.ts` (asserting **0 `partly` spells**, **0 `partly run` items**, and **≥90% `run` spells**).
  - Flip `90% of spells run fully in the engine` to `yes(...)` in `lib/vision.ts` and update the `SRD Coverage` note with verified counts.
  - Record high-signal GM-judgment probe candidates (e.g., `Arcane Lock` nonmagical pick refusal, `Plane Shift` unwilling-target refusal, `Detect Magic` school honesty, `Disguise Self` Study DC, `Wish` stress/scope).

### Phase 2 Exit Criteria
- **0 `partly` spells**, **0 `partly run` items**, **≥90% `run` spells**, and every remaining `told` spell/item explicitly justified and test-pinned.
- `pnpm --filter @d20/gm-core test`, `pnpm --filter @d20/gm-core check`, `pnpm test:gm-core`, and `pnpm typecheck` pass.

---

## Phase 3 — Agency, Roleplay & Companions

Goal: Close the benchable roleplay, branching, identity-reactivity, and companion vision gaps in `lib/vision.ts`.

### Substages

- [x] **3.1 Many Ways Through a Scene & Improvised Resolution** (`exit-check-service.ts`, `roll-requirement-service.ts`, `lib/wiki-adventures/compiler.ts`, Myr encounters):
  - Add typed **improvised resolution** support to `exit-check-service.ts`: when a hero resolves an encounter's authored `objective` via a plausible unlisted approach backed by settled rolls or world state, the engine validates objective completion and transitions cleanly instead of railroading.
  - Add authored **tag-gated options** (`requires: { class?, species?, background? }`) in encounter frontmatter/compiler and pass eligible options to the GM prompt without leaking them to ineligible heroes.
  - Author talk/sneak/fight/avoid-fight GM notes, at least 10 new branching encounters across Myr (raising branching from **28/75 → ≥38/75 = ≥50%**), and class/species/background-gated options across all four adventures.
  - Add a deterministic multi-outcome test driving a single encounter to **3 distinct outcomes** (talk, sneak, fight).
  - Flip the verified `Type Anything` and `Many Ways Through a Scene` milestones in `lib/vision.ts`.
- [x] **3.2 Hero Identity Reactivity & Roleplay Heroic Inspiration** (`heroic-inspiration.ts`, `roll-requirement-service.ts`, `narrative-generation-service.ts`, `story/prompt.ts`):
  - Inject concise structured **hero identity tags** (species, class, subclass, background, origin hook/goals) into GM prompts so NPCs and narration consistently react to hero identity.
  - Add an engine-bounded **Roleplay Heroic Inspiration** award path (`awardInspiration: { heroId, reason, trait }`): engine enforces SRD 5.2.1 cap (no stacking above 1), per-scene rate limit, and rejects unearned player begs.
  - Flip `Acting to your background earns Inspiration` (and tag reactivity once verified across encounters) in `lib/vision.ts`.
- [x] **3.3 Companion Recruitment, Approval, Camp Talks & Cross-Scene NPC Goals** (`story/world-state.ts`, `story/approval.ts`, `sheet/rest.ts`, `story/journal-book.ts`, `packages/ui/src/stage/`):
  - **Recruitable companions:** Allow authored NPCs to join the party and travel across scenes and adventures with persisted state/sheet.
  - **Engine-owned Companion Approval:** Persisted `approval: Record<npcId, number>` (`-100..100`, bands: Hostile / Wary / Neutral / Warm / Devoted), bounded per-turn GM/encounter deltas (`approvalPatch`, max ±10 with reason), visible in UI/Journal, feeding companion dialogue tone and triggering departure below threshold.
  - **One-on-one companion talks & Long Rest camp scenes:** Optional structured camp beat before a Long Rest settles (swap companions, talk one-on-one, store gear) plus persisted **cross-scene NPC goals** (`npcGoals` in `worldState`).
  - Flip the verified `Approval and Banter`, `Companions Who Join the Party`, and `NPC goals that carry on across scenes` milestones in `lib/vision.ts`.
- [x] **3.4 Candidate Probes:** Record GM-judgment probe candidates for improvised exits, tag-gated options, genuine vs. begged Roleplay Inspiration, and companion approval/departure handling.

### Phase 3 Exit Criteria
- Deterministic tests cover improvised exits, 3-outcome scene branching, tag-gated paths, Roleplay Inspiration cap/beg-refusal, companion recruitment/approval/departure, camp talks, and cross-scene NPC goals.
- `pnpm --filter @d20/gm-core test`, `pnpm --filter @d20/desktop test`, `pnpm test:gm-core`, `pnpm packages:check`, and `pnpm typecheck` pass.

---

## Phase 4 — Split Party (Dedicated Cross-Host Architecture Phase)

Goal: Replace the single party-wide `currentEncounterId` and party-wide journal assumptions across both hosts so heroes can split into different areas or encounters, act independently with strict knowledge isolation, and regroup cleanly.

### Substages

- [x] **4.1 Per-Hero Encounter & Location State Model** (`packages/gm-core/src/types/`, `convex/schema.ts`, `lib/gm-server/`, `apps/desktop/runtime/store.ts`, `apps/desktop/runtime/game.ts`):
  - Extend `AdventureRecord` / SQLite / Convex state with per-hero active encounter membership (`heroEncounters: Record<heroId, encounterId>` / active encounter scenes map), preserving `currentEncounterId` compatibility for grouped parties while allowing two or more active encounters simultaneously.
  - Keep encounter-scoped state (`sceneState`, `hazards`, `worldObjects`, NPC positions/alertness) keyed per active encounter so split sub-groups never clobber each other's room state.
- [x] **4.2 Per-Hero Journal, Knowledge & Private Beat Isolation** (`story/journal-book.ts`, `story/knowledge.ts`, `story/scene-state.ts`, `orchestration/adventure.ts`):
  - Scope `journal-book.ts` (discovered places, NPCs, quest updates, world-flag journal lines) and `knowledge.ts` per hero/sub-group so Hero A in Location X sees zero beats, lore, or secrets discovered by Hero B in Location Y until they regroup and share them.
  - Route narration, audio/stage views, and hosted guest updates per hero's active encounter so each player sees only their own sub-group's 3D stage and private beats.
- [x] **4.3 Split, Independent Execution & Regroup Lifecycle + UI** (`sheet/encounter-mode.ts`, `host/jobs.ts`, `apps/desktop/src/`, web hosted play):
  - Support splitting out of a shared encounter (e.g., scouting ahead, taking a separate hub room, or jailbreak separation), running independent turns/lanes per sub-group without deadlocking, and regrouping cleanly back into one encounter (merging newly shared journal facts when heroes reunite).
  - Add deterministic core and desktop runtime tests proving multi-encounter persistence, zero cross-location knowledge leak, and clean regrouping.
  - Flip `Players split up to explore, then regroup` and `Heroes in different scenes at the same time` in `lib/vision.ts`.
- [x] **4.4 Candidate Probes:** Record split-party knowledge-isolation and regrouping probe/plan candidates.

### Phase 4 Exit Criteria
- Both Convex (`convex/schema.ts` + `lib/gm-server`) and desktop runtime (`apps/desktop/runtime`) cleanly run split-party encounters with per-hero journal/knowledge isolation and zero leaks.
- `pnpm --filter @d20/gm-core test`, `pnpm --filter @d20/desktop test`, `pnpm test:gm-core`, `pnpm test:store`, and `pnpm typecheck` pass.

---

## Phase 5 — High-Level Play (Tiers 2–4), Verification & Bench v2 Freeze Gate

Goal: Verify Tier 2, Tier 3, and Tier 4 rules in real playable encounters, strengthen the zero-ruling-fault playtest scorer, curate a lean high-signal `bench-v2` suite, and stop cleanly for John's approval before live-model calibration and freeze/deploy.

### Substages

- [x] **5.1 Playable Tier 2, Tier 3 & Tier 4 Encounters (Levels 5–20):**
  - Build and test real playable multi-turn encounters spanning all three high-level tiers — not just L5–7:
    - **Tier 2 (L5–10):** Opening chapters of *The Kingsgrave Siege* ([terror-on-blackcairn-tor.md](./terror-on-blackcairn-tor.md)) or equivalent L5–9 multi-encounter arc.
    - **Tier 3 (L11–16):** High-level tactical + exploration encounter exercising L6–8 spells, multiclass builds, Legendary Actions/Resistances, and 3D multi-level / underwater or mounted terrain.
    - **Tier 4 (L17–20):** Capstone encounter exercising L9 spells (`Wish`, `True Polymorph`, `Meteor Swarm`, `Foresight`), Tier 4 class capstones, and high-CR Legendary monsters.
  - Flip `Played above level 5 in an adventure` in `lib/vision.ts`.
- [x] **5.2 Explicit Zero-Ruling-Fault Playtest Adjudication** (`apps/desktop/scripts/playtest*.ts`, `eval-reliability.ts`):
  - Add explicit ruling-fault assertions and/or structured recorded adjudication to the playtest harness so "a full playthrough of every adventure with no ruling fault, recorded" is verified directly rather than inferred solely from off-rails counts.
- [x] **5.3 Curate `bench-v2` Suite (Preserve Selection Criteria & Signal):**
  - Review the existing **57 probes + 5 plans** in `packages/bench/src/suite.ts` together with the candidate probes staged during Phases 1–4.
  - **Enforce `bench-v2` selection discipline:** Keep deterministic engine math out of `bench-v2` (that lives in `packages/gm-core/test/sheet`). Promote only candidates that test **genuine GM judgment, multi-turn discipline, 5E rule application, or boundary enforcement** and meaningfully separate models.
  - Deduplicate and prune saturated or overlapping probes so the final `bench-v2` suite remains sharp, balanced across categories, and affordable to run across 9+ models.
  - Run `pnpm --dir apps/desktop eval:check`, `pnpm --filter @d20/bench test`, `pnpm --filter @d20/bench-site check`, and `pnpm bench:build` (all zero model calls).
- [ ] **5.4 Multi-Week Hill Climbs, Improvement-Loop Playthroughs & Manual Testing (BEFORE ANY FREEZE):**
  - **Hold on freezing `bench-v2`:** Spend a couple weeks running hill climbs (`climb:loop`), improvement-loop playthroughs (`playtest`, `failure:sample`), targeted probe checks, and manual desktop/web testing across the newly landed systems (323 `run` spells, 258 `run` magic items, 42/75 branching encounters, `tagOptions`, companions/approval/camp, split party, 3D multi-level floors, underwater/mounted combat, and zero-ruling-fault adjudication) before archiving `bench-v1` or tagging `bench-v2`.
  - **Never run live-model sweeps (`--yes`), archive `bench-v1`, tag `bench-v2`, or deploy without explicit approval.**
  - Calibration gate requirements (for John's sign-off once hill climbs & manual testing are complete):
    - Probe suite gated on **`alwaysFail == 0`, `everyTime >= baseline`, zero regressions, and explicit review of every flaky probe** (`--runs 3`, never `alwaysFail == 0` alone).
    - Full-adventure recorded playthroughs verified with **zero ruling faults** via the 5.2 adjudication gate.
    - Only after hill climbs, manual testing, and calibration pass, hand off to [plans/bench-v2.md](./bench-v2.md) Phase 5 (archive `bench-v1`, freeze game commit, tag `bench-v2`, run all models, deploy `d20bench.com`).

---

## Status Ledger

| Phase | Scope | Status |
|---|---|---|
| **Phase 0** | SRD 5.2.1 Rules Audit, 339-Spell / 258-Item Disposition & Baseline Refresh | Done (2026-12-15) |
| **Phase 1** | Engine Foundations (Time, Persistent Objects, Weight, Light, 3D Levels, Underwater/Mounted, Stealth Sightlines) | Done (2026-12-15) |
| **Phase 2** | Spells & Magic Items Parity (0 `partly`, audited `run`, ≥90% `run` spells, full disposition) | Done (2026-12-15) |
| **Phase 3** | Agency, Roleplay & Companions (Branching ≥50%, Improvised Exits, Tags/Inspiration, Recruitment/Approval/Camp/Goals) | Done (2026-12-15) |
| **Phase 4** | Split Party (Cross-Host Per-Hero Encounters, Journal & Knowledge Isolation, Regrouping) | Done (2026-12-15) |
| **Phase 5** | Tier 2–4 High-Level Play, Zero-Ruling-Fault Scorer, `bench-v2` Curation & Hill-Climb Runway | 5.1–5.3 done (2026-12-15); entering multi-week hill-climb & manual-testing runway before 5.4 freeze |
