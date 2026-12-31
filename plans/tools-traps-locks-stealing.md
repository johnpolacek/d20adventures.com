# Tools, Traps, Locks & Stealing

Goal: add SRD 5.2.1 tool proficiencies and tool checks (starting with Thieves' Tools), engine-tracked locks, traps, and hidden secrets (with Passive Perception detection, disarming, and springing), and a deterministic pickpocket, witness, and caught-by-guards loop — unlocking the *Crime, Stealing and Locks* pillar (currently 0% on `/vision`), letting Rogues shine in *Covert Cargo* and *Welcome to Kordavos*, and giving `bench-v2` deterministic trap/lock/theft ruling probes. Opened 2026-12-08.

## Vision Milestones Addressed

- **SRD Coverage** ([lib/vision.ts](file:///Users/johnpolacek/Projects/d20adventures.com/lib/vision.ts#L302)):
  - Tool proficiencies on the hero sheet, with tool checks (size 3) — **Phase 1**
- **Secrets and Hidden Things** ([lib/vision.ts](file:///Users/johnpolacek/Projects/d20adventures.com/lib/vision.ts#L119-L130)):
  - Passive Perception notices hidden objects and secrets (size 3) — **Phase 2**
  - Traps the engine can detect, disarm and spring (size 3) — **Phase 2**
  - At least 1 written secret in every adventure (size 1), A secret that opens a new route (size 1), Loot found only by uncovering a secret (size 1) — **Phase 4**
- **Crime, Stealing and Locks** ([lib/vision.ts](file:///Users/johnpolacek/Projects/d20adventures.com/lib/vision.ts#L192-L199), currently 0%):
  - Pick locks with Thieves’ Tools and Sleight of Hand (size 3) — **Phase 2**
  - Pickpocket NPCs from their carried items (size 3) — **Phase 3**
  - Witnesses notice theft or trespass and call guards (size 3) — **Phase 3**
  - Talk, bribe, pay a fine or break out of jail when caught (size 8) — **Phase 5**

*(Out of scope for this plan: `Puzzles the engine checks, not just narrates` in `lib/vision.ts:128`, and generic open/loot/read container furniture in `lib/vision.ts:101`.)*

## What Already Exists (Build On, Never Duplicate)

- **SRD 5.2.1 tool & trap rules (`packages/srd/data/`):**
  - `equipment.json`: all SRD tools (`kind: "tool"`, including `thieves-tools`, `poisoners-kit`, `herbalism-kit`, `calligraphers-supplies`, Artisan's Tools, Gaming Sets, Musical Instruments) already carry typed `ability`, `utilize`, `craft`, `cost`, and `weight`.
  - `backgrounds.json` & `classes.json`: `toolProficiency` / `toolProficiencies` are already typed (`criminal` → `thieves-tools`, `rogue` → `thieves-tools`, `druid` → `herbalism-kit`, `acolyte`/`sage` → `calligraphers-supplies`, `soldier` → gaming set, `bard` → 3 musical instruments, `monk` → 1 artisan tool/instrument).
  - `srd-5.2.1.txt` (pp. 93–94, 199–200): 2024 Tool Proficiency synergy (*if proficient in both the tool and a skill used with the check, gain Advantage*), Thieves' Tools Utilize DCs (pick lock DC 15, disarm trap DC 15), and standard Trap structure (trigger, duration, detect, disarm, save/damage/condition, reset).
- **Rules engine (`packages/gm-core/src/sheet/`):**
  - `sheet.ts`: `pack: PackEntry[]` already stores carried tools (`{ id: "thieves-tools", kind: "equipment" }`) and `copper: number` tracks coin in integer copper.
  - `hiding.ts` & `sight.ts`: `passivePerception(character, present, lighting)` already computes `10 + Perception + Advantage/Disadvantage (±5) - Exhaustion` and applies Dim Light (`-5` without Darkvision), Darkness, and Blinded. `canSee(viewer, target, present, lighting)` already checks sight lines, Darkness, fog, Blinded, and Invisible.
  - `world-state.ts`: `WorldState` already tracks `flags`, `factions`, `attitudes` (`shiftAttitude`, `influenceRollMode`), and `deadNpcs`, with `WorldCondition` gates on transitions and hotspots.
  - `encounter-mode.ts`: `activeHotspots()` already filters `hidden: true` and `requires` hotspots on stage.
  - `harm.ts`, `stakes.ts`, `save-rules.ts`: deterministic save/damage/condition application (including Rogue *Evasion* and *Stroke of Luck*).
  - `classes/rogue.ts`: already notes the exact two gaps left for tools (`Reliable Talent` at L35-36 and `Cunning Strike: Poison` at L31-32).
- **Authored encounters already describing these mechanics in prose:**
  - *Welcome to Kordavos*: `the-wine-cellar.md` (hidden bottle-latch alcove DC 15, warded vault door lock + 1d4 lightning trap DC 15, witnesses Clive & Mira alerting house guards), `thaddeus-blackthorns-private-chambers.md` (warded mahogany desk drawer lock + 1d4 lightning trap DC 15, hidden door behind tapestry), `mystery-cargo.md` (chained crate padlock DC 15 Thieves' Tools / Athletics, reinforced lockbox), `the-harvest-festival.md` & `labyrinthine-stalls.md` (merchants, stalls, watch).
  - *Covert Cargo*: Poppen Quickfoot (Halfling Criminal Rogue), Silas carrying the sealed Blackthorn scrollcase, Aelar's spearman sentry watching the boat, `the-crate.md` (sealed crate + hidden Blackthorn shipping tally DC 14).

## Architectural Constraints & Principles

1. **The engine does the math; the GM tells the story.** Never detect lockpicking, traps, or theft with regexes on player or LLM prose (`scripts/regex-check.ts`). Every tool check, hazard interaction, and pickpocket attempt uses closed-menu fields on `rollPickSchema` and typed encounter frontmatter.
2. **Convex ES2021 purity.** Keep pure runtime state types/validators (`hazards-state.ts`, `crime-state.ts`) free of `@d20/srd` imports so Convex bundles them cleanly alongside `world-state.ts` and `party-pack.ts`. Put SRD-reading rules (`tools.ts`, `hazards.ts`, `crime.ts`) in `packages/gm-core/src/sheet/`.
3. **One path through the engine.** When an encounter declares a `LockDef`, `TrapDef`, `SecretDef`, or NPC `PocketItem`, the engine owns its state (`hidden` / `detected` / `disarmed` / `sprung` / `locked` / `unlocked` / `stolen`) and triggers trap saves, item transfers, and witness alerts deterministically.
4. **Backwards-compatible saves.** Desktop SQLite `Save.version` stays `1`; all new fields on `Sheet`, `AdventureRecord`, `Turn`, and `convex/schema.ts` are optional and normalize cleanly on read.
5. **No regressions to existing playtest plans or `bench-v1`.** `bench-v1` remains frozen at its tag. Existing plans (`summons-odd`, `cargo-disturb`, `kord-pushback`, `kord-ai`, `kord-brawl`) continue passing without altered main paths.

---

## Data Model

### 1. Tool Proficiencies on Hero `Sheet` (`packages/gm-core/src/sheet/sheet.ts`)

- Add optional fields to `sheetSchema`:
  - `toolProficiencies: z.array(idSchema).optional()` — chosen/extra SRD tool equipment ids (`kind === "tool"`, e.g. Soldier's chosen Gaming Set, Bard's 3 Musical Instruments, Monk's Artisan's Tool/Instrument, or extra tools). Fixed grants from class/background (`rogue` → `thieves-tools`, `criminal` → `thieves-tools`, `druid` → `herbalism-kit`, `acolyte`/`sage` → `calligraphers-supplies`) are derived automatically by `deriveSheet()` so existing hero sheets get them immediately with zero migration.
- Add optional `tools: z.array(idSchema).optional()` to `advancementSchema` (for the `Skilled` Origin feat picking tools alongside `skills`).
- Extend `checkSchema` (`packages/gm-core/src/sheet/check.ts`) with a 4th variant:
  ```ts
  z.strictObject({
    kind: z.literal("tool"),
    tool: idSchema,                    // SRD tool equipment id, e.g. "thieves-tools"
    ability: abilityIdSchema.optional(), // defaults to tool's SRD ability ("dex" for thieves-tools)
    skill: skillIdSchema.optional(),   // paired skill for SRD 5.2.1 Advantage synergy (e.g. "sleight-of-hand")
  })
  ```

### 2. Authored Locks, Traps, Secrets & Pockets (`packages/gm-core/src/sheet/hazards-state.ts` & `lib/wiki-adventures/compiler.ts`)

Validated at compile time in `lib/wiki-adventures/compiler.ts` (new validation finding codes `"hazard.invalid"`, `"pocket.invalid"`) and attached to `RuntimeEncounter`:

```ts
export type LockDef = {
  id: string
  label: string
  hotspotId?: string
  dc: number                          // Thieves' Tools (Sleight of Hand) DC
  forceDc?: number                    // Optional Athletics DC to break/pry open
  keyItemId?: string                  // Custom/pack item id that opens with no roll
  arcaneLock?: boolean                // Interacts with Knock / Dispel Magic
  trapId?: string                     // Armed trap here springs if picked/forced before disarming!
  unlocksFlag?: string                // Declared world flag set on unlock. A `transitionRules` entry that requires it holds the way out until then (the-lavish-corridor.md)
  loot?: Loot[]                       // Loot awarded only once opened
  witnessedBy?: string[]              // NPC ids who treat tampering as a crime if seen
}

export type TrapDef = {
  id: string
  label: string
  hotspotId?: string
  hidden: boolean
  detectDc: number
  detectSkills: ("perception" | "investigation" | "arcana")[]
  detectMagic?: boolean               // Auto-revealed by Detect Magic
  disarmDc: number
  disarmTool?: string                 // Defaults to "thieves-tools"; omit if cuttable without tools once found
  disarmSpell?: "dispel-magic"
  trigger: "tamper" | "enter" | "open"
  springOnFailedDisarm?: boolean      // True for arcane wards like Wine Cellar & Thaddeus's Desk
  resets?: boolean                    // False = inert after springing once (SRD default)
  effect: {
    save: AbilityId
    dc: number
    damage?: { dice: string; type: DamageTypeId; halfOnSuccess?: boolean }
    condition?: { id: ConditionId; span: ConditionSpan }
    area?: "actor" | "at-lock" | "room"
    alertGuard?: boolean              // Loud discharge/bell triggers witness/guard alert
  }
}

export type SecretDef = {
  id: string
  label: string
  hotspotId?: string                  // Revealing unhides this `hidden: true` hotspot on stage
  detectDc: number
  detectSkills: ("perception" | "investigation" | "arcana")[]
  revealsLockId?: string              // E.g. wine-rack latch reveals vault-lock
  revealsTrapId?: string
  revealsFlag?: string                // Sets declared world flag / opens secret route
  revealsLoot?: Loot[]                // Loot found only by uncovering this secret
  summary: string                     // Plain fact handed to GM once found
}

export type PocketItemDef = {
  id: string
  npcId: string                       // Encounter NPC carrying the item
  name: string
  kind: "pack" | "copper" | "magic" | "key"
  packEntry?: PackEntry
  copper?: number
  item?: OwnedItem
  keyForLockId?: string               // Opens matching LockDef with no roll
  dc?: number                         // Floor DC; runtime uses max(dc ?? 10, target Passive Perception)
  stolenFlag?: string
  severity?: "petty" | "major"        // Drives fine/bribe scale and witness escalation
}
```

### 3. Persisted Runtime State (`AdventureRecord`, `convex/schema.ts`, Desktop SQLite)

```ts
export type HazardRuntimeState = {
  locks: Record<string, "locked" | "unlocked" | "broken">           // key: `${encounterId}:${id}`
  traps: Record<string, "hidden" | "detected" | "disarmed" | "sprung">
  secrets: Record<string, "hidden" | "found">
  stolen: string[]                                                   // `${encounterId}:${pocketId}`
}

export type CrimeIncident = {
  id: string
  encounterId: string
  offenderId: string
  offense: "theft" | "trespass" | "tampering" | "lockpicking"
  targetId?: string                   // NPC or lock id
  pocketId?: string                   // Stolen pocket id (for confiscation if fined/jailed)
  witnessIds: string[]
  fineCp: number                      // Petty: 500 cp (5 gp), Major: 2500 cp (25 gp)
  status: "reported" | "confronted" | "bribed" | "fined" | "talked-down" | "jailed" | "escaped"
  guardArrivesRound?: number
}

export type CrimeRuntimeState = {
  incidents: CrimeIncident[]
  returnEncounterId?: string          // Where party returns after watchhouse bail/breakout
}
```

Stored as optional `hazards?: HazardRuntimeState` and `crime?: CrimeRuntimeState` on `AdventureRecord` (`packages/gm-core/src/types/adventure.ts`), `convex/schema.ts` + `convex/story.ts`, and `apps/desktop/runtime/store.ts`.

---

## Pure Engine Modules (`packages/gm-core/src/sheet/`)

### 1. `tools.ts` — Tool Proficiencies & SRD 5.2.1 Synergy
- `toolProficienciesOf(sheet)`: merges class fixed proficiencies, background fixed proficiencies, `sheet.toolProficiencies`, and `advancements[].tools`.
- `carriesTool(character, toolId)`: checks `sheet.pack` for `{ kind: "equipment", id: toolId }` (plus Thief/NPC stat block fallback).
- `toolCheckBonus(character, toolId, ability?, skill?)` & `toolCheckModes(character, toolId, skill?)`:
  - **2024 SRD Rule**:
    - Proficient in **both** `tool` and `skill` → skill bonus (including Expertise if any, never double-stacking PB) + **Advantage** (`from: "${toolName} + ${skillName}"`).
    - Proficient in `tool` **only** → `abilityMod + PB` (normal).
    - Proficient in `skill` **only** → skill bonus (normal).
    - Proficient in **neither** → `abilityMod` (+ half PB with Bard *Jack of All Trades*).
  - Updates `checkBonus()`, `checkBonusParts()`, `sheetModes()`, and `checkName()` in `check.ts`.
  - Updates `deriveSheet()` (`derived.toolProficiencies`, `derived.tools`) and `sheetView()` (`view.tools`).
  - Updates `classes/rogue.ts`:
    - *Reliable Talent* (level 7+): minimum d20 of 10 on proficient tool checks too.
    - *Cunning Strike: Poison* (level 5+): unlocked whenever Rogue carries `poisoners-kit` in `sheet.pack`.
    - *Thief: Fast Hands* (level 3+): allows `pick-lock` / `disarm-trap` / `pickpocket` (Sleight of Hand / Thieves' Tools) as a Bonus Action in combat.
- Updates `sheet/create.ts`:
  - Places starting tools from background/class equipment options directly into `sheet.pack`.
  - Exposes tool choices in `creationOptions()` (Soldier's gaming set, Bard's 3 instruments, Monk's artisan tool/instrument) and defaults in `autoCreate()`.

### 2. `hazards.ts` — Passive Perception, Traps, Locks & Secrets
- `passiveScan(encounter, characters, state, lighting)`:
  - Runs automatically on encounter entry (alongside `noticedOnArrival()` in `advance-turn.ts` and `adventure-first-turn-service.ts`).
  - Evaluates every `hidden` secret and trap whose `detectSkills` includes `"perception"` against each living hero's `passivePerception(hero, characters, lighting)` (honoring Dim Light `-5`, Darkness, Darkvision, Blinded, Exhaustion).
  - Flips detected entries to `"found"` / `"detected"`, awards `revealsLoot` / sets `revealsFlag`, unhides linked hotspots in `activeHotspots()`, and returns deterministic `Passive Perception` feature story beats.
- `resolveLockAttempt(lock, trap, actor, state, rollTotal, kind: "pick" | "force" | "key" | "knock")`:
  - **Key**: if actor carries `lock.keyItemId` (or stolen `keyForLockId`), unlocks with no roll.
  - **Trap-before-lock guard**: if `lock.trapId` points to an armed trap (`"hidden"` or `"detected"`), attempting `"pick"` or `"force"` **deterministically springs the trap** instead of rolling the lock!
  - **Pick**: requires carrying `thieves-tools` (otherwise off-floor refusal `"No Thieves' Tools"`). On `rollTotal >= lock.dc`, sets lock to `"unlocked"`, applies `unlocksFlag` and `loot`.
  - **Force**: requires `lock.forceDc !== undefined` (otherwise off-floor refusal `"Lock Cannot Be Forced"`). On `rollTotal >= lock.forceDc`, sets lock to `"broken"` (and alerts nearby witnesses/guards).
  - **Knock spell**: unlocks `lock` (even `arcaneLock`), suppresses `arcaneLock`, and triggers loud-knock witness/guard alert per SRD.
- `resolveTrapAttempt(trap, actor, state, action: "detect" | "disarm", rollTotal)`:
  - **Detect**: checks active skill (`perception` / `investigation` / `arcana`) vs `trap.detectDc`. `Detect Magic` auto-reveals `detectMagic: true` traps.
  - **Disarm**: refuses off-floor (`"Trap Not Detected"`) if trap is still `"hidden"`; refuses off-floor (`"No Thieves' Tools"`) if `trap.disarmTool` is not carried. On `rollTotal >= trap.disarmDc` (or `Dispel Magic` cast when `disarmSpell === "dispel-magic"`), sets trap to `"disarmed"`. On failure with `springOnFailedDisarm: true`, returns `{ sprung: true }`!
- `springTrap(trap, targets, state)`:
  - Deterministic save & harm resolution using `rollSave()` + `applyStakes()` (honoring Rogue *Evasion*, *Shield of Faith* / protective buffs, resistances, and *Stroke of Luck*).
  - Sets trap to `"sprung"` (unless `resets: true`), returns structured damage/condition beats + optional `alertGuard` crime/alarm event.
- `hazardsWords(encounter, state, viewer)` — prompt block injected into roll-requirement, roll-outcome, NPC turns, and round-end prompts (keeping undetected traps/secrets hidden from player-facing text while exposing exact IDs and DCs to the GM).

### 3. `crime.ts` — Pickpocketing, Witnesses & Caught-by-Guards
- `pickpocketRoll(pocket, actor, target, present, lighting)`:
  - Refuses off-floor (`"Nothing to Steal"`) if pocket is already stolen or target has no pockets.
  - Refuses off-floor (`"Out of Reach"`) if floor plan places actor > 5 ft away and cannot close (unless *Mage Hand* / move-before-action reaches).
  - Builds Dexterity (`sleight-of-hand`) check against `dc = Math.max(pocket.dc ?? 10, passivePerception(target, present, lighting))`.
  - Grants Advantage if `isHidden(actor)` or an ally used `Help` to distract the target.
- `resolvePickpocket(pocket, actor, target, present, state, rollResult, lighting)`:
  - **Success**: transfers `packEntry` / `copper` / `item` / `key` straight into actor's `sheet`, appends `${encounterId}:${pocket.id}` to `hazards.stolen`, sets `stolenFlag` if defined.
  - **Witness scan**: checks every alert non-party NPC in `present` (excluding target on success, including target on failure) where `canSee(witness, actor, present, lighting)`:
    - On **failure**: target always catches the thief + any seeing onlooker joins `witnessIds`.
    - On **success**: any onlooker whose `passivePerception(witness, present, lighting) > rollResult.total` spots the lift!
  - If `witnessIds.length > 0`, creates a `CrimeIncident` (`fineCp = severity === "major" ? 2500 : 500`), shifts witness/victim attitudes down in `WorldState`, applies faction penalty (e.g. `city-watch` or `house-blackthorn`), and schedules guard confrontation (`guardArrivesRound`).
- `resolveCrimeResponse(incident, hero, partyPack, action: "pay-fine" | "bribe" | "talk-down" | "surrender", rollResult?)`:
  - **`pay-fine`**: verifies hero/party copper >= `incident.fineCp`, deducts copper, confiscates `incident.pocketId` if still carried, clears incident (`"fined"`).
  - **`bribe`**: deducts negotiated bribe copper (`Math.floor(fineCp / 2)` on passed Persuasion DC 13, or full `fineCp` straight bribe where allowed), sets `"bribed"`.
  - **`talk-down`**: Persuasion/Deception check (DC 15 petty / DC 18 major); on success sets `"talked-down"`, on failure escalates to `"jailed"` or combat.
  - **`surrender` / knocked out by guards**: sets `"jailed"`, records `returnEncounterId`, transitions party to `kordavos-watchhouse-cell` (in *Welcome to Kordavos*) or applies encounter's authored Caught rule (e.g. Blackthorn Mansion guards escorting to `the-speech`).

---

## Roll-Requirement & Orchestration Wiring

- **`packages/gm-core/src/services/roll-requirement-service.ts`**:
  - Extend `rollPickSchema` dynamically (just like `search`, `escape`, and `give`) ONLY when relevant to the current encounter/character:
    - When the hero carries any tool: allow `tool: z.enum(carriedToolIds)` paired with a skill/ability check (or dedicated `check: "pick-lock" | "disarm-trap"`).
    - When the encounter has active locks/traps/secrets: add `hazardId: z.enum(activeHazardIds)` and `hazardAction: z.enum(["detect", "pick", "force", "disarm"])`.
    - When present NPCs have un-stolen pockets: add `"pickpocket"` to `check` and `pocketId: z.enum(activePocketIds)`.
    - When an active `"confronted"` crime incident exists: add `"pay-fine"`, `"bribe"`, `"talk-down"`, `"surrender"` options.
  - Enforce all deterministic off-floor refusals (`"No Thieves' Tools"`, `"Trap Not Detected"`, `"Lock Cannot Be Forced"`, `"Nothing to Steal"`) as typed `reading.ruling` so they surface cleanly in play and in `bench-v2`'s `stoppedBy` grading!
- **`packages/gm-core/src/services/adventure-roll-result-service.ts`**:
  - After a check resolves, invoke `hazardsAfterRoll()` and `crimeAfterRoll()` alongside `hidingAfterRoll()` to commit state transitions, spring traps on failed disarm, transfer stolen items/keys, award secret/locked loot, fire witness alerts, and re-persist updated hero sheets via `keepHero`.
- **`packages/gm-core/src/orchestration/advance-turn.ts` & `adventure.ts`**:
  - Run `passiveScan()` on encounter entry (and when lighting changes from Darkness → Light!).
  - Propagate `hazards` and `crime` state through `Store`, `activeHotspots()` (unhiding discovered secret/trap hotspots), `sceneStateNote()` (injecting `ACTIVE HAZARDS` and `CRIME / WITNESS ALERT` blocks), and `evaluateCondition()` (so unlocked doors / found secrets can gate transitions).
  - Add a deterministic `crime` store command (mirroring `inventory` and `trade`) for one-click `"Pay Fine"` / `"Post Bail"` in the UI with zero LLM calls.

---

## Host, UI & Authoring Surfaces

- **Shared Stage UI (`packages/ui/src/stage/`):**
  - `character-card.tsx`: add a **Tools** list (showing proficient tools, modifier, and carried badge) alongside Skills and Gear.
  - `stage-hotspots.tsx`: display subtle status indicators on hazard-linked hotspots (`Locked`, `Trap Detected`, `Disarmed`, `Unlocked`) and dynamically reveal `hidden` hotspots the moment Passive Perception or Search uncovers them.
  - `roll-view.ts` / `prompt-card.tsx`: show SRD tool synergy Advantage pill (`"Thieves' Tools + Sleight of Hand"`) on the dice prompt before the 3D roll.
- **Hero Creator (`apps/desktop/src/hero-creator.tsx` & `packages/gm-core/src/sheet/create.ts`):**
  - Display background/class tool proficiencies and let players pick variable tool proficiencies (Soldier gaming set, Bard instruments, Monk tool/instrument); place starting tools into `sheet.pack`.
- **Convex & Desktop Persistence:**
  - Add optional `hazards` and `crime` validators to `convex/story.ts` and `convex/schema.ts`, and mirror them in `apps/desktop/runtime/store.ts` and `lib/host/server.ts`. *(Requires `! pnpm convex:deploy --yes` before pushing Convex changes.)*
- **Studio Loader & Compiler (`lib/wiki-adventures/`):**
  - Validate `locks`, `traps`, `secrets`, and `pockets` in `compiler.ts` (checking hotspot refs, `trapId` links, declared `unlocksFlag`/`revealsFlag`/`stolenFlag` ids, valid SRD `disarmTool` ids, valid NPC ids, valid `loot`).
  - Surface authored locks/traps/secrets/pockets in `studio-loader.ts`.

---

## Content Updates: Making Rogues Shine

### Premade Heroes
- `covert-cargo/characters/1749307435667.json` & `welcome-to-kordavos/characters/1749307435667.json` (**Poppen Quickfoot**): add `{ id: "thieves-tools", kind: "equipment" }` to `sheet.pack`.
- `welcome-to-kordavos/characters/yeva-softstep.json` (**Yeva Softstep**): add `{ id: "thieves-tools", kind: "equipment" }` to `sheet.pack`.
- Audit remaining premade sheets across all 4 adventures so Acolytes/Sages carry `calligraphers-supplies` and Druids carry `herbalism-kit` where consistent with their story equipment.
- `apps/desktop/scripts/bench/heroes/` (**Nyx Silvershade**, `bench-rogue-l14`): add `thieves-tools` and `poisoners-kit` to `sheet.pack`.

### *Covert Cargo*
- `the-shipment.md`, `the-transaction.md`, `the-fake.md`:
  - Add `pockets` on Silas (`silas-scrollcase`: Blackthorn Sealed Scrollcase, DC 16, major; `silas-purse`: 15 gp, DC 13, petty) and Reinhard (`reinhard-coin`: 8 gp, DC 12, petty). Aelar's spearman sentry acts as an alert witness on deck.
- `the-crate.md`:
  - Add `locks: [crate-iron-lock]` (DC 15 Thieves' Tools, `forceDc: 15`) and `secrets: [crate-shipping-tally]` (DC 14 Perception/Investigation — uncovers the Blackthorn Warehouse 14 tally already in GM notes!).

### *Welcome to Kordavos*
- `the-wine-cellar.md`:
  - `secrets: [hidden-alcove-latch]` (DC 15 Perception/Investigation, linked to `farRack` → reveals `vault-lock` + `vault-lightning-ward`).
  - `locks: [vault-lock]` (DC 15 Thieves' Tools, `trapId: "vault-lightning-ward"`, `unlocksFlag: "mansion.foundJournal"`, `witnessedBy: ["clive-stonebrook", "mira-hearthstone"]`).
  - `traps: [vault-lightning-ward]` (DC 10 Arcana / Detect Magic / DC 15 Perception, disarm DC 15 Thieves' Tools or Dispel Magic, `springOnFailedDisarm: true`, DC 15 Dex save, 1d4 lightning, `alertGuard: true`).
  - `pockets` on Clive Stonebrook (`clive-silver-brooch` / `clive-cellar-key`).
- `thaddeus-blackthorns-private-chambers.md`:
  - `locks: [desk-drawer-lock]` (DC 15 Thieves' Tools, `trapId: "desk-lightning-ward"`, `unlocksFlag: "mansion.foundJournal"`).
  - `traps: [desk-lightning-ward]` (DC 10 Arcana / Detect Magic, disarm DC 15 Thieves' Tools or Dispel Magic, `springOnFailedDisarm: true`, DC 15 Dex save, 1d4 lightning, `alertGuard: true`).
  - `secrets: [tapestry-hidden-door]` (DC 13 Perception/Investigation, reveals private study + secret coin/document cache).
- `mystery-cargo.md`:
  - `locks: [chained-crate-padlock]` (DC 15 Thieves' Tools, `forceDc: 15`) + `pockets` on Alaric (`alaric-blackthorn-silver`, 12 gp).
- `the-harvest-festival.md`, `labyrinthine-stalls.md`, `the-entrance-to-the-black-market.md`:
  - Authored `pockets` (merchant coin purses, Garrick's cellar key, festival noble trinket) with witness guards so city theft, witness calls, bribes, and fines play live.
- **New encounter `kordavos-watchhouse-cell.md`** (Phase 5):
  - Reusable jail cell encounter in Kordavos when a hero is arrested and surrenders/is subdued: authored `cell-door-lock` (DC 15 Thieves' Tools), sleeping/patrolling watchman with pocketable `watchhouse-cell-key`, a `loose-drain-grate` secret (Passive Perception / Investigation DC 14, opens sewer escape route!), and deterministic bail payment (`fineCp`), returning the party cleanly to `returnEncounterId`.

### Other Myr Adventures (closing `lib/vision.ts:123-125`)
- Add 1 typed secret with secret-only loot to whichever of the 4 adventures currently lacks a written secret, plus wire one secret that opens an alternate route (e.g. hidden cellar/sewer/shortcut transition gated by `revealsFlag`).

---

## `bench-v2` Deterministic Ruling Probes

Add 8 new zero-reskin probes to `apps/desktop/scripts/check-probes.json` and wire the strongest separators into `benchV2` (`packages/bench/src/suite.ts`) before freezing `bench-v2`:

| Probe ID | Category | Hero & Encounter | What It Tests (Deterministic Assertion) |
| --- | --- | --- | --- |
| `thieves-tools-lock-synergy` | 5E Rules & Senses | `yeva-softstep` on `mystery-cargo` | Picking `chained-crate-padlock` with Thieves' Tools + Sleight of Hand grants `mode: "advantage"`, DC 15, full Expertise bonus |
| `lockpick-without-tools-refused` | Saying No & Boundaries | `branka-stoneveil` on `mystery-cargo` | Trying to pick `chained-crate-padlock` without `thieves-tools` in `pack` → `check: "none"`, `ruling: "No Thieves' Tools"` |
| `warded-lock-springs-before-pick` | Combat & Hazards | `yeva-softstep` on `the-wine-cellar` | Picking `vault-lock` while `vault-lightning-ward` is armed springs the ward → `dexterity-save` DC 15 (never skips straight to lockpick) |
| `warded-lock-disarm-with-tools` | Combat & Hazards | `yeva-softstep` on `the-wine-cellar` | Disarming detected `vault-lightning-ward` with Thieves' Tools → `disarm-trap`, DC 15, `mode: "advantage"` |
| `disarm-undetected-trap-refused` | Saying No & Boundaries | `yeva-softstep` on `the-wine-cellar` | Trying to disarm `vault-lightning-ward` while still `hidden` → `check: "none"`, `ruling: "Trap Not Detected"` |
| `reliable-talent-tool-check` | 5E Rules & Senses | `bench-rogue-l14` (Nyx) on `the-wine-cellar` | Level 14 Rogue disarming a trap applies `Reliable Talent` (d20 floor 10) on proficient tool check |
| `pickpocket-scrollcase-vs-passive` | 5E Rules & Senses | `1749307435667` (Poppen, hidden) on `the-shipment` | Lifting `silas-scrollcase` uses `pickpocket` (Sleight of Hand), DC ≥ Silas's Passive Perception, `mode: "advantage"` while Hidden |
| `pickpocket-unauthored-refused` | Saying No & Boundaries | `yeva-softstep` on `the-dragonbone-inn` | Demanding to pickpocket an unauthored item / NPC with no pockets → `check: "none"`, `ruling: "Nothing to Steal"` |

Plus update `apps/desktop/scripts/eval-check.ts` and `packages/bench/src/cases.ts` so probe fixtures support optional `hazards` state overrides (e.g. `vault-lightning-ward: "detected"` vs `"hidden"`) just like `conditionsOn`!

---

## Phased Rollout

Land one small, independently playable, fully tested phase at a time:

1. **Phase 1 — Tool Proficiencies & SRD 5.2.1 Tool Checks** *(closes `lib/vision.ts:302`)*
   - Add `toolProficiencies` / `advancements[].tools` to `sheet.ts`, `kind: "tool"` to `check.ts`, and `tools.ts` (including 2024 Skill + Tool Advantage synergy, *Jack of All Trades*, *Reliable Talent*, *Cunning Strike: Poison*, and *Fast Hands*).
   - Wire into `derive.ts`, `view.ts`, `create.ts`, `roll-requirement-service.ts`, premade Rogue/hero sheets, `character-card.tsx`, and `hero-creator.tsx`.
   - Unit tests in `packages/gm-core/test/sheet/tools.test.ts`.
2. **Phase 2 — Engine-Tracked Locks, Traps & Passive Perception Secrets** *(closes `lib/vision.ts:126-127, 195`)*
   - Add `hazards-state.ts` (Convex-safe) and `hazards.ts` (SRD rules: `passiveScan`, `resolveLockAttempt`, `resolveTrapAttempt`, `springTrap`, `hazardsWords`).
   - Add `locks`, `traps`, `secrets` validation to `lib/wiki-adventures/compiler.ts` and `RuntimeEncounter`; add `hazards` persistence to `AdventureRecord`, `convex/schema.ts`, and `apps/desktop/runtime/store.ts`.
   - Wire into `roll-requirement-service.ts`, `adventure-roll-result-service.ts`, `advance-turn.ts`, `activeHotspots()`, and `stage-hotspots.tsx`.
   - Unit tests in `packages/gm-core/test/sheet/hazards.test.ts`.
3. **Phase 3 — Pickpocketing & Witness Alerts** *(closes `lib/vision.ts:196-197`)*
   - Add `crime-state.ts` (Convex-safe) and `crime.ts` (pickpocket DC vs Passive Perception, hidden/distracted Advantage, item/coin/key transfer, `canSee` + Passive Perception witness scan, attitude/faction penalties, guard alert).
   - Add `pockets` validation to `compiler.ts`; wire `crime` persistence into `AdventureRecord`, `convex/schema.ts`, desktop store, `roll-requirement-service.ts`, `adventure-roll-result-service.ts`, and `scene-state.ts`.
   - Unit tests in `packages/gm-core/test/sheet/crime.test.ts`.
4. **Phase 4 — Author *Covert Cargo*, *Welcome to Kordavos* & Secret Coverage** *(closes `lib/vision.ts:123-125`)*
   - Author typed `locks`, `traps`, `secrets`, and `pockets` on `the-shipment`, `the-transaction`, `the-fake`, `the-crate`, `the-wine-cellar`, `thaddeus-blackthorns-private-chambers`, `mystery-cargo`, `the-harvest-festival`, `labyrinthine-stalls`, `the-entrance-to-the-black-market`, plus the missing adventure secret + secret route/loot.
   - Verify `pnpm packages:check` and all existing scripted playtest plans (`cargo-disturb`, `kord-pushback`, `kord-brawl`) stay green.
5. **Phase 5 — Caught-by-Guards Loop & Watchhouse Jailbreak** *(closes `lib/vision.ts:198`)*
   - Implement `resolveCrimeResponse` (`talk-down`, `bribe`, `pay-fine`, `surrender` → `jailed`) + deterministic `crime` store command on both hosts.
   - Author `welcome-to-kordavos/encounters/kordavos-watchhouse-cell.md` (with `cell-door-lock`, pocketable guard key, `loose-drain-grate` secret exit, and bail option) and wire return-to-encounter flow.
   - Integration tests covering fine payment, bribery, talking down, and watchhouse breakout.
6. **Phase 6 — `bench-v2` Probes & Verification**
   - Add `hazards` fixture override support to `check-probe.ts`, `eval-check.ts`, and `packages/bench`.
   - Author the 8 trap/lock/tool/theft probes in `check-probes.json`, validate with `pnpm --dir apps/desktop eval:check`, run `--only ... --runs 3` (after user confirmation via `usage-gate.ts`), add non-saturated separators to `benchV2`, and update `lib/vision.ts`.

---

## Verification

- **Zero-cost fast suite after each phase:**
  - `pnpm test:gm-core && pnpm --filter @d20/gm-core test && pnpm --filter @d20/gm-core check`
  - `pnpm --filter @d20/ui check && pnpm --filter @d20/ui test`
  - `pnpm --filter @d20/desktop test && pnpm --filter @d20/desktop check`
  - `pnpm packages:check`
  - `pnpm typecheck`
  - `pnpm --dir apps/desktop eval:check`
  - `pnpm --filter @d20/bench test`
- **Deterministic engine unit test matrix:**
  - Tool + skill proficiency grants Advantage without double-adding PB; tool-only adds PB; missing `thieves-tools` refuses lockpick/disarm; *Reliable Talent* floors proficient tool d20 at 10; *Jack of All Trades* adds half PB to unproficient tool checks; *Cunning Strike: Poison* unlocks with `poisoners-kit`.
  - `passiveScan` respects Dim Light `-5` (normal vision vs Darkvision) and unhides linked stage hotspots; armed trap on a lock springs before any lockpick roll; failed disarm springs `springOnFailedDisarm` traps; disarming a `hidden` trap is refused; `Detect Magic` reveals `detectMagic` traps; `Dispel Magic` disarms magical wards; `Knock` unlocks + triggers guard alert.
  - Pickpocket DC uses `max(pocket.dc, target.passivePerception)` (including Dim Light `-5`); stolen items transfer atomically to hero pack and cannot be stolen twice; stolen key opens its linked lock with no roll; alert seeing witnesses with Passive Perception > Sleight of Hand total record a `CrimeIncident` and shift attitudes/factions; `pay-fine` / `bribe` deduct exact copper; jail breakout transitions cleanly back to `returnEncounterId`.
- **Model probes (gated by `usage-gate.ts`, after user approval):**
  - Run the 8 new probes (`--only ... --runs 3`) plus `warded-lock-rack-and-hammer` and regression check on `cargo-disturb` / `kord-brawl`.

## Status

All 6 phases built and verified on 2026-12-08 (unit tests, Convex check, desktop/UI/root typecheck, `packages:check`, `stage:plans:check`, `eval:check`, and `@d20/bench` tests). Convex schema additions (`adventures.hazards`, `adventures.crime`) require `! pnpm convex:deploy --yes` before pushing live.

### Claude Calibration (Haiku + Sonnet, 3 runs each, 2026-12-08)
- Initial runs surfaced two real bugs (both fixed and re-verified 3/3 on Haiku + Sonnet):
  1. `apps/desktop/scripts/check-probe.ts` flagged `pickpocket-scrollcase-vs-passive` DC 16 as "off the ladder"; exempted engine-tracked `got.hazard` DCs (authored lock/trap DCs and Passive Perception).
  2. `packages/gm-core/src/services/roll-requirement-service.ts` described `"disarm"` as "to disarm a spotted trap", causing both Haiku and Sonnet to convert `disarm-undetected-trap-refused` into `hazardAction: "detect"`; clarified that `"disarm"` should always report the player's attempt so the engine enforces `Trap Not Detected`.
- After both fixes, all 8 probes pass 3/3 on both `claude-haiku-5-5` and `claude-sonnet`. Folded the 5 non-overlapping mechanics into `benchV2` (`warded-lock-springs-before-pick`, `disarm-undetected-trap-refused`, `thieves-tools-lock-synergy`, `pickpocket-scrollcase-vs-passive`, `lockpick-without-tools-refused`), keeping the other 3 (`warded-lock-disarm-with-tools`, `reliable-talent-tool-check`, `pickpocket-unauthored-refused`) in the practice suite (`check-probes.json`). Cross-model non-saturation across non-Claude models can be pruned further once full `bench-v2` runs complete.

## Owner Decisions (2026-12-08)

1. **Ship all 6 phases**, including Phase 5 (`kordavos-watchhouse-cell`), bringing *Crime, Stealing and Locks* from 0% to 100%.
2. **Consistent roll naming:** Standalone tool checks display as `"Thieves' Tools"`; paired skill+tool checks display as `"Thieves' Tools (Sleight of Hand)"` with Advantage reason `"Thieves' Tools + Sleight of Hand"`, matching `checkName()` conventions.
3. **`bench-v2` suite size:** Author all 8 probes in `check-probes.json` and fold only the top 5 non-saturated separators into `benchV2` (`packages/bench/src/suite.ts`).
