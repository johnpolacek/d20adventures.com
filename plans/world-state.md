# Deterministic World State & Consequences

Goal: replace prose-only continuity with typed, engine-enforced world state — dead NPCs stay dead, named flags gate transitions and scene variants, faction standing and 5e NPC attitudes shift mechanically, and settled facts carry across adventures in a campaign. Opened 2026-11-29.

**Status:** Phases 1–4 implemented and verified across `gm-core`, desktop SQLite, Convex, `@d20/ui`, Adventure Studio, and piloted on *Covert Cargo* → *The Road to Kordavos* → *Welcome to Kordavos*.

## Vision Milestones Addressed

- **Consequences That Carry On** (`lib/vision.ts`):
  - A dead NPC stays dead for the rest of the adventure (size 3)
  - Named flags an encounter can test, not the model's memory (size 3)
  - Standing with a faction that opens or closes scenes (size 3)
  - NPC attitudes that change with the party's choices (size 8)
- **A Campaign Across Adventures** (`lib/vision.ts`):
  - World state (who lived, what was delivered) carries over as facts (size 3)
- **Multiple Endings** (`lib/vision.ts`):
  - Each ending opens the next adventure differently (size 3) — directly powers *The Kingsgrave Siege* branching on *Welcome to Kordavos*'s four endings (`plans/terror-on-blackcairn-tor.md`).

## Architectural Constraints & Principles

1. **Engine owns the truth; GM never invents schema.** Pure logic lives in `packages/gm-core/src/story/world-state.ts` (ES2021, zero SRD/Next/Clerk imports so Convex bundles it cleanly, matching `story/knowledge.ts` and `sheet/encounter-mode.ts`).
2. **Zero regex on player or model prose** (`AGENTS.md`, `scripts/regex-check.ts`). Every death, flag, faction delta, and attitude change comes from engine observation (`isDead()`) or closed, author-declared allowlists in structured tool/schema output.
3. **Zero extra LLM calls.** World-state mutations ride inside the existing round-end `AdventurePatch` (`packages/gm-core/src/wiki-adventures/adventure-patch.ts`) or fire deterministically on encounter transitions.
4. **Backwards-compatible persistence.** Never bump desktop SQLite `Save.version` from `1` (`apps/desktop/runtime/store.ts`). Add `worldState` as an optional field on `AdventureRecord`, `SavedAdventure`, `Chapter`, and Convex `adventures`; older saves normalize to `emptyWorldState()` on read.
5. **Both hosts stay in lockstep.** Convex (`convex/schema.ts`, `convex/adventure.ts`, `convex/turns.ts`) and desktop SQLite (`apps/desktop/runtime/store.ts`, `apps/desktop/runtime/story.ts`) persist the exact same shape through `GmPorts.store`.

## Current Gaps in the Codebase

- **Dead NPCs can respawn:** `buildLocalWikiTurnCharacters()` (`packages/gm-core/src/wiki-adventures/characters.ts:99-100`) only checks `existingNpcs` from the immediately preceding encounter. An NPC killed in Encounter A who is absent in Encounter B respawns alive at full HP in Encounter C.
- **No testable flags:** `AdventurePatch` (`adventure-patch.ts`) only writes free-text `discoveries`, `entityUpdates`, and `openThreads`. Neither transitions (`transition-validator.ts`) nor `activeHotspots()` (`sheet/encounter-mode.ts`) can gate on structured state.
- **Cross-adventure branching relies on prose summaries:** `Chapter` (`apps/desktop/runtime/story.ts:8-20`) carries `ending`, `summary`, `open`, and `known`, forcing later encounters (*Welcome to Kordavos* reading *Covert Cargo*, or *The Kingsgrave Siege* reading *Welcome to Kordavos*) to rely on GM prose instructions like *"If the story so far says the crate never reached Kordavos..."*.
- **No faction standing or 5e NPC attitudes:** Encounters like `clan-conflict.md` describe gaining Blackthorn or Valtor favor in prose, with no numeric standing or SRD Influence attitude persisted for later scenes.

## Data Model

### 1. Runtime `WorldState` (`packages/gm-core/src/story/world-state.ts`)

```ts
export type FlagValue = true | string | number

export type NpcAttitude = "hostile" | "unfriendly" | "indifferent" | "friendly" | "helpful"

export type DeadNpcRecord = {
  atEncounterId: string
  round: number
  name?: string
}

export type WorldState = {
  /** Engine-observed NPC deaths keyed by canonical NPC sheet id (e.g. "silas", "thaddeus-blackthorn"). */
  deadNpcs: Record<string, DeadNpcRecord>
  /** Author-declared flags keyed by namespaced id (e.g. "oathStone.reachedKordavos", "kordavos.ending"). */
  flags: Record<string, FlagValue>
  /** Faction standing keyed by faction id (e.g. "house-blackthorn", "house-valtor"), clamped to -100..100. */
  factions: Record<string, number>
  /** 5e 2024 SRD NPC attitudes keyed by canonical NPC id. Absent means the NPC/encounter default ("indifferent"). */
  attitudes: Record<string, NpcAttitude>
}
```

Faction standing tiers (derived, never stored):
- `-100 .. -50`: `hostile`
- `-49 .. -15`: `wary`
- `-14 .. 14`: `neutral`
- `15 .. 49`: `friendly`
- `50 .. 100`: `allied`

### 2. Authoring Contract (`adventure.md` & encounter frontmatter)

Validated at compile time by `lib/wiki-adventures/compiler.ts` (rejecting undeclared flag ids, invalid enum values, or unknown faction ids):

**In `adventure.md` frontmatter (registry):**

```yaml
worldFlags:
  oathStone.reachedKordavos:
    type: "boolean"
    carryToNext: true
  kordavos.ending:
    type: "enum"
    values: ["the-new-dawn", "vengeance-of-the-blackthorn", "the-dust-settles", "the-fugitives"]
    carryToNext: true
  clanConflict.outcome:
    type: "enum"
    values: ["compromise", "backed-blackthorn", "backed-valtor", "watch-intervened", "walked-away"]
factions:
  - id: "house-blackthorn"
    name: "House Blackthorn"
  - id: "house-valtor"
    name: "House Valtor"
  - id: "house-raskov"
    name: "House Raskov"
  - id: "city-watch"
    name: "Kordavos City Watch"
```

**In encounter markdown frontmatter:**

```yaml
# Deterministic effects when entering or leaving this encounter (0 model calls).
onEnter:
  setFlags:
    kordavos.ending: "the-new-dawn"
onLeave:
  - to: "the-crate"
    setFlags:
      oathStone.reachedKordavos: false

# Closed allowlist the round-end GM may emit in adventurePatch (nothing outside this list is accepted).
settableFlags: ["clanConflict.outcome"]
factionEffects: ["house-blackthorn", "house-valtor"]

# Structured conditions gating transitions or scene variants.
variants:
  - when:
      flag: { id: "oathStone.reachedKordavos", equals: false }
    gmNotes: "The river tug never reached Kordavos. Beric says the tug never came in and hires the party to learn what became of it upriver."
  - when:
      dead: "silas"
    skipNpcs: ["silas"]
    gmNotes: "Silas died at the Mordava pier; another Blackthorn runner stands in his place by the warehouse."
```

**Condition predicate AST (`WorldCondition`):**

```ts
export type WorldCondition =
  | { flag: string | { id: string; equals: FlagValue } }
  | { notFlag: string }
  | { alive: string }
  | { dead: string }
  | { factionMin: { id: string; min: number } }
  | { factionMax: { id: string; max: number } }
  | { attitudeMin: { npcId: string; min: NpcAttitude } }
  | { all: WorldCondition[] }
  | { any: WorldCondition[] }
```

### 3. Transition & Hotspot Gating

- Extend `RuntimeTransition` (`packages/gm-core/src/wiki-adventures/types.ts`) with optional `requires?: WorldCondition` and `sets?: { flags?: Record<string, FlagValue>; factions?: Record<string, number> }`.
- In `assembleGameplayContextPacket()` (`runtime-context.ts:124`), filter `legalTransitions` through `evaluateCondition(worldState, t.requires)` before building `allowedNextEncounterIds` and `nextEncounterIntros`.
- Because `activeHotspots()` (`sheet/encounter-mode.ts:31`) already filters `kind: "exit"` hotspots against `legalTransitions`, faction-locked doors and closed paths vanish from the 3D stage automatically!
- Extend `RuntimeHotspot` with optional `requires?: WorldCondition` so secret props or faction-gated clues appear/disappear deterministically as flags flip.

## Runtime Data Flow

### A. Automatic Death Recording (Engine-Owned)
1. During `advance-turn.ts` (before spawning the next turn's characters), run `recordDeaths(worldState, turn.characters, turn.encounterId, turn.order)`:
   - For every NPC `c` with `isDead(c)` (excluding summoned creatures `c.master?.summoned`), record `deadNpcs[c.id]`.
2. In `buildLocalWikiTurnCharacters()` (`wiki-adventures/characters.ts:94`), pass `worldState?: WorldState`:
   - Skip any `npcRef` whose `sheet.id` is in `worldState.deadNpcs` (in addition to `was && isDead(was)`).
   - Also honor `variant.skipNpcs` from active `variants`.
3. In `assembleGameplayContextPacket()` (`runtime-context.ts`), inject a concise engine-fact block into the GM prompt:
   - **Dead NPCs:** `"Dead earlier in this adventure (never depict them alive): Silas, Alaric."` (only listing dead NPCs referenced by the current adventure or encounter).
   - **Settled World Flags:** human-readable lines for active flags relevant to the current encounter.
   - **Faction Standing & NPC Attitudes:** only for factions/NPCs present or referenced in the current scene (keeping prompt tokens lean!).

### B. Bounded Model Emissions (`AdventurePatch`)
Extend `adventurePatchSchema` (`packages/gm-core/src/wiki-adventures/adventure-patch.ts`) with three independently `.catch(undefined)`-protected optional fields:

```ts
flagChanges: z.record(z.string(), z.union([z.literal(true), z.string(), z.number()])).optional().catch(undefined),
factionDeltas: z.array(z.object({ factionId: z.string(), delta: z.number().int().min(-15).max(15), reason: z.string() })).optional().catch(undefined),
attitudeChanges: z.array(z.object({ npcId: z.string(), shift: z.enum(["up", "down"]), reason: z.string() })).optional().catch(undefined),
```

`applyWorldStatePatch(current, patch, encounter, manifest)`:
- Drops any `flagChanges` key not in `encounter.settableFlags` or whose value violates `manifest.worldFlags[key]`.
- Drops any `factionDeltas` entry not in `encounter.factionEffects` and clamps standing to `[-100, 100]`.
- Shifts `attitudes[npcId]` by at most one step per turn (`hostile ↔ unfriendly ↔ indifferent ↔ friendly ↔ helpful`) and only for NPCs present in the turn.
- Applies deterministic `onLeave` / `transition.sets` / `onEnter` mutations after patch filtering, so authored guarantees always win.

### C. Influence Check Integration (5e 2024 SRD)
In `packages/gm-core/src/services/roll-requirement-service.ts`:
- When reading a social action targeting an NPC whose attitude is tracked in `worldState.attitudes`, pass the NPC's current attitude to the prompt and apply SRD 5.2.1 Influence rules:
  - `friendly` / `helpful` → Advantage on Charisma (Persuasion) checks.
  - `unfriendly` / `hostile` → Disadvantage on Charisma (Persuasion) checks (or automatic refusal of favors when `hostile`).

### D. Persistence & Cross-Adventure Carryover
- **Store Port (`packages/gm-core/src/ports.ts`):**
  - Add `worldState?: WorldState` to `AdventureRecord` and `WikiTurnCommit`.
  - Both `LocalStore.commitWikiTurnAdvance()` (`apps/desktop/runtime/store.ts`) and Convex `commitWikiTurnAdvance` (`convex/turns.ts`) persist the merged `worldState` atomically alongside the new turn.
- **Convex (`convex/schema.ts`):**
  - Add optional `worldState` validator to `adventures` (strict object with `deadNpcs`, `flags`, `factions`, `attitudes`). Deploy via `! pnpm convex:deploy --yes`.
- **Campaign Carryover (`apps/desktop/runtime/story.ts`):**
  - Extend `Chapter` with `worldState?: CarriedWorldState` (copies `deadNpcs`, flags whose `manifest.worldFlags[id].carryToNext === true`, `factions`, and `attitudes`).
  - When `storyInto()` creates a chained adventure, `seedWorldStateFromChapters(story)` populates the new adventure's initial `worldState`, and `storyNote()` renders settled facts cleanly without duplicating prose.

## Phased Rollout

Land one small, independently tested commit per phase:

1. **Phase 1 — Engine Core & Dead NPCs Stay Dead:**
   - Add `packages/gm-core/src/story/world-state.ts` + unit tests (`packages/gm-core/test/sheet/world-state.test.ts`).
   - Persist `worldState` in `ports.ts`, `LocalStore`, and `convex/schema.ts` / `convex/turns.ts`.
   - Record deaths in `advance-turn.ts`, filter `deadNpcs` in `buildLocalWikiTurnCharacters()`, and inject dead-NPC facts in `runtime-context.ts`.
   - Desktop stage (`apps/desktop/src/stage-play.tsx`): hide any staging cast member whose NPC id is in `deadNpcs` (so slain recurring NPCs don't appear as background figures either).
2. **Phase 2 — Declared Flags, Predicates & Gated Transitions:**
   - Add `worldFlags`, `onEnter`, `onLeave`, `settableFlags`, `variants`, and `requires` to `lib/wiki-adventures/compiler.ts` and `types.ts`.
   - Enforce `requires` in `assembleGameplayContextPacket()` and `activeHotspots()`, and apply `flagChanges` in `advance-turn.ts`.
   - Pilot on *Covert Cargo* (`oathStone.reachedKordavos`) and *Welcome to Kordavos* (`clanConflict.outcome`, `kordavos.ending`).
3. **Phase 3 — Faction Standing & 5e NPC Attitudes:**
   - Add `factions`, `factionEffects`, `factionDeltas`, and `attitudeChanges`.
   - Wire NPC attitude Advantage/Disadvantage into `roll-requirement-service.ts`.
   - Display faction standings in `@d20/ui` `Journal` (`packages/ui/src/stage/journal.tsx`) and current attitude pill on NPC `CharacterCard`.
4. **Phase 4 — Cross-Adventure Carryover:**
   - Add `Chapter.worldState` in `apps/desktop/runtime/story.ts` and Convex `parentAdventureId` seeding.
   - Replace prose-conditional workarounds in *Welcome to Kordavos* (`an-unsolicited-opportunity`, `arrival-at-the-docks`, `mystery-cargo`) with deterministic `variants`, and use `kordavos.ending` to open *The Kingsgrave Siege*.

## Verification

- `pnpm test:gm-core && pnpm --filter @d20/gm-core test && pnpm --filter @d20/gm-core check`
- `pnpm --filter @d20/desktop test && pnpm --filter @d20/desktop check`
- `pnpm test:wiki-adventures:welcome-to-kordavos-bridge && pnpm packages:check`
- Deterministic unit tests covering: dead NPC omitted two encounters later; undeclared flag rejected by `applyWorldStatePatch`; `requires` blocking both `allowedNextEncounterIds` and exit hotspots; faction clamping; attitude Influence Advantage/Disadvantage; and multi-chapter campaign seeding.
