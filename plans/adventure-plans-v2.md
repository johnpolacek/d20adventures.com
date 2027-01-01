# Adventure Plans v2 & Local Adventure Studio

Goal: rethink how adventures are structured, compiled, viewed, and built in D20 Adventures — moving from legacy-migrated flat encounters and S3 web-chat forms to a **zero-code-edit v2 format** paired with a **comprehensive local Adventure Studio** designed for human + agent authoring. Proven first on the existing adventures (*Welcome to Kordavos*, *Covert Cargo*, *The Road to Kordavos*, *The Midnight Summons*), then used to build *The Kingsgrave Siege* from scratch. Opened 2026-11-29.

## Owner Decisions (2026-11-29)

- **Format & Compiler first, Studio proven on existing adventures:** Before authoring *The Kingsgrave Siege*, build the v2 format/compiler and replace `/admin/adventure-plans` with a comprehensive local Adventure Studio tested against *Welcome to Kordavos* and the other current adventures.
- **Agent-in-repo creation + human inspection loop:** Creation is primarily a conversation with an agent editing files on local disk; the Studio is the human's comprehensive cockpit to inspect the entire adventure, spot structural or visual gaps, make light inline edits, and hand review notes straight back to the agent.
- **Replace `/admin/adventure-plans` in place:** Local-first Ledger Studio reading repo disk directly on localhost (like `/admin/content`), retiring the old S3 web-chat CMS flow.
- **Stateful Locations + Scenes (backwards-compatible with v1):** Locations own the 3D set, map pin, permanent fixtures, doors, objects, and traps; Scenes/Encounters play at a Location and read/mutate `WorldState`.
- **Single self-contained adventure folder:** Story, locations, encounters, local NPCs, stage sets/stagings/looks/figures, map, and playtest probes live in one folder per adventure with auto-discovery and zero TypeScript edits — directly aligning with the creator workspace in `plans/adventure-packages.md`.
- **Engine primitives driven by *The Kingsgrave Siege*:** Clocks & multi-wave sieges, wilderness/hub map travel, stateful interactive objects/traps/clues, and a typed GM contract (approaches, secrets/clues, NPC knowledge bounds, Speak with Dead/Animals).

## Vision Milestones Addressed (`lib/vision.ts`)

- **Create Your Own — Write Your Own Adventures:**
  - A new adventure needs no code edits (size 3)
  - A published guide to writing an adventure (size 3)
  - Playtest any encounter straight from the editor (size 3)
- **Epic Setting — Written Adventures / Places to Explore / Secrets:**
  - No leftovers from the old adventure format (size 1)
  - A second full-length adventure, 40 encounters or more (*The Kingsgrave Siege*, size 8)
  - Travel to any discovered place by picking it on the map (size 3)
  - Optional places off the main path in every adventure (size 3)
  - Doors, chests, levers and books the engine tracks: open, loot, lock, read (size 8)
  - Traps the engine can detect, disarm and spring (size 3)
  - Passive Perception notices hidden objects and secrets (size 3)
  - A secret that opens a new route / loot found only by uncovering a secret
- **Meaningful Roleplaying — Many Ways Through a Scene:**
  - Every encounter's GM notes say what talking, sneaking and fighting each do (size 3)
  - Every fight has a written way to avoid it (size 3)
  - Half of all encounters have 2 or more exits (size 3)
  - Options only a hero's class, species or background opens (size 3)
- **Faithful 5E Rules:**
  - Played above level 5 in an adventure (*The Kingsgrave Siege* levels 5–7, size 8)

## Composes With Existing Plans (Never Duplicates)

- **Deterministic World State (`plans/world-state.md`):** Dead NPCs, declared `worldFlags`, `factions`, `attitudes`, `WorldCondition` predicates, `variants`, and cross-adventure carryover (`kordavos.ending` → *The Kingsgrave Siege*).
- **Inventory, Gear & Merchants (`plans/inventory-and-merchants.md`):** Coin, `PartyPack`, authored `merchants`, SRD auto-pricing, scrolls, and weapon poisons.
- **Judged Encounters (`plans/judged-encounters.md`):** A drafting step that adds judge questions and outcomes to an encounter’s prose, and a judge that decides its ways out. On trial with *Covert Cargo*.
- **Exploration (`plans/exploration.md`):** Explicit `exploration` vs. `combat` mode, Open Spotlight, clickable stage `hotspots`, and geometry-in-set / meaning-in-encounter split.
- **Adventure Packages (`plans/adventure-packages.md`):** `owner/name` figure refs, package assembly, `packages:check`, and creator workspace decoupling.
- **[The Saga of the Oath](saga-of-the-oath.md)** covers *The Kingsgrave Siege* and the full eleven-adventure campaign.

## Architectural Constraints

1. **Pure engine logic in `packages/gm-core`:** Zero imports from Next, Clerk, or Convex; ES2021-safe for Convex bundling.
2. **Zero regex on player or model prose** (`AGENTS.md`, `scripts/regex-check.ts`): All state, clock ticks, object interactions, trap triggers, and clue discoveries come from structured schema fields or engine checks.
3. **100% backwards-compatible with v1 adventures & saves:** Existing adventures (`the-midnight-summons`, `covert-cargo`, `the-road-to-kordavos`, `welcome-to-kordavos`) compile cleanly without immediate migration, and desktop SQLite `Save.version` remains `1`.
4. **Zero extra LLM calls:** Clocks, wave spawns, Passive Perception checks, object/trap state, and map travel execute deterministically in `packages/gm-core` or ride inside the existing round-end `AdventurePatch`.

---

## Part 1: Unified Zero-Code-Edit Adventure Source Layout

Today, adding an adventure requires hand-editing `LOCAL_WIKI_ADVENTURES` (`lib/wiki-adventures/local-runtime.ts`), `SETS` / `STAGINGS` / `FIGURES` / `SCENE_FILES` / `CARD_PORTRAITS` (`packages/stage/src/sets/index.ts`), `asset-library/looks.ts`, `lib/store/catalog.ts`, and `listAdminWikiAdventures()` (`lib/wiki-adventures/admin-authoring.ts`).

### Self-Contained v2 Folder Layout

Every new adventure lives in one self-contained folder under `content/settings/<settingId>/adventures/<adventureId>/` (and matches the standalone creator folder that `d20 publish` will consume in `plans/adventure-packages.md`):

```text
content/settings/<settingId>/adventures/<adventureId>/
  adventure.md              # Manifest: metadata, worldFlags, factions, clocks, map ref, hooks, owner/license
  map.json                  # Optional regional/hub map (image, regions, nodes, travel edges)
  locations/                # First-class stateful places
    kalev-steading.md
    margrave-fort.md
    kingsgrave-tomb-door.md
  encounters/               # Narrative & tactical scenes played at a location
    night-one-siege.md
    council-with-the-margrave.md
  npcs/                     # Adventure-local NPCs (setting-shared NPCs auto-resolved from ../../npcs/)
    margrave-aeron.md
    margrave-aeron.json
  characters/               # Premade heroes (.md + .json)
  stage/                    # Self-contained 3D stage & floorplan assets
    sets/*.json
    stagings/*.json
    plans/sets/*.json
    plans/encounters/*.json
    scenes.json
    figures.json
    looks.json
    portraits.json
  playtest/                 # Adventure-scoped automated verification
    probes.json             # Check & scene probe cases
    plans.json              # Scripted playtest paths
```

### Auto-Discovery & Coexistence With v1

- **Story discovery:** Scan `content/settings/*/adventures/*/adventure.md` automatically instead of maintaining `LOCAL_WIKI_ADVENTURES`. Setting-level shared NPCs (`content/settings/<settingId>/npcs/<id>.{md,json}`) resolve automatically by `id` whenever referenced in an encounter's `npcs` list — eliminating manual per-NPC `sourceRoots` arrays and `migration-report.json` dependencies.
- **Stage discovery:** Generate or resolve stage indices dynamically across both the legacy `packages/stage/src/{sets,stagings}/` layout (for v1 adventures) and any adventure's `stage/` subfolder (for v2 adventures). `scripts/adventure-packages.ts` and `pnpm stage:plans` / `pnpm stage:check` read from the same unified discovery resolver.
- **Legacy retirement:** No `Migration Context`, `moduleOrder`, `sectionTitle`, or `sceneTitle` required in v2. Adventures organize scenes by `act` / `chapter` / `location` frontmatter instead.

---

## Part 2: Adventure Plan v2 Data Model & Engine Primitives

### 1. Stateful Locations (`locations/*.md`)

A `Location` models a physical place once, eliminating set/encounter duplication across visits or story states:

```yaml
---
id: "kalev-steading"
type: "location"
title: "The Kalev Steading"
settingId: "realm-of-myr"
adventureId: "the-kingsgrave-siege"
set: "the-kingsgrave-siege/kalev-steading"
looks:
  default: "dusk"
  night-siege: "night-torches"
  dawn-aftermath: "dawn-smoke"
landmark: "northern-wilds/kalev-steading"
visibility: "discovered" # discovered | rumored | hidden
objects:
  - id: "barn-gate"
    kind: "door"          # door | container | lever | trap | lore | fixture
    label: "Timber Barn Gate"
    at: "northGate"       # references a SetPlan place/door id or [x, z]
    initialState: "barred" # open | closed | locked | barred | hidden | armed | disarmed | looted | read
    lockDc: 15
    breakDc: 18
    hp: 30
    ac: 15
  - id: "cellar-hatch"
    kind: "container"
    label: "Root Cellar Bolt-Hole"
    at: "cellarHatch"
    initialState: "hidden"
    perceptionDc: 14
    loot:
      - kind: "magic"
        id: "potions-of-healing"
        variant: "Potion of Healing"
        qty: 2
---
## Description
A timber-palisaded horse farm on the wild edge between the Valkarr Forest and the Northern Wilds.
```

- **Runtime state:** Extend `WorldState` (`plans/world-state.md`) with `objects: Record<string, ObjectState>` (keyed `<locationId>/<objectId>`, storing `status`, `discovered`, `looted`, `triggered`, `hp`). Once the party bars a door, disarms a tomb trap, loots a chest, or reads a Verodyn carving, every future scene at that location inherits the exact state.
- **v1 fallback:** For v1 adventures without `locations/`, the compiler synthesizes virtual locations from `scenes.json` (`set`) + `landmark` so the Studio's Locations & Map view works immediately on *Welcome to Kordavos*.

### 2. Clocks & Multi-Wave Siege Encounters

Built directly for *The Kingsgrave Siege*'s opening steading defense and final tomb-door stand:

```yaml
clocks:
  - id: "night-one-dawn"
    label: "Until Dawn Breaks"
    segments: 6
    initial: 0
    tickOn: "roundEnd"    # roundEnd | action | manual
    onFull:
      setFlags: { "kalev.heldUntilDawn": true }
      transitionTo: "dawn-after-the-raid"
  - id: "palisade-breach"
    label: "Palisade Integrity"
    segments: 4
    initial: 4
    direction: "down"
    onZero:
      setFlags: { "kalev.gateBreached": true }
waves:
  - id: "wave-2-sappers"
    trigger: { clockAt: { id: "night-one-dawn", min: 3 } }
    spawnAt: "southFence"
    npcs:
      - { id: "orc-sapper-1", side: "foe" }
      - { id: "orc-sapper-2", side: "foe" }
    intro: "Horns sound from the treeline. Two orcs hauling pitch-soaked faggots sprint toward the southern palisade."
```

- **Engine-owned:** `advance-turn.ts` ticks clocks deterministically, evaluates wave triggers, injects newly arrived NPCs into initiative + staging, and exposes active clock bars in `@d20/ui` HUD (zero extra LLM calls).

### 3. Wilderness & Hub Map Travel (`map.json`)

Supports both hub exploration (the Margrave's border fort) and wilderness hex/trail chases (the Northern Wilds):

```json
{
  "id": "northern-wilds",
  "title": "The Northern Wilds & Kingsgrave",
  "image": "/stage/maps/northern-wilds.webp",
  "nodes": [
    { "id": "kalev-steading", "locationId": "kalev-steading", "x": 0.24, "y": 0.78, "encounterId": "kalev-aftermath", "visibility": "discovered" },
    { "id": "margrave-fort", "locationId": "margrave-fort", "x": 0.42, "y": 0.65, "encounterId": "margrave-fort-hub", "visibility": "discovered" },
    { "id": "burned-village", "locationId": "burned-village", "x": 0.56, "y": 0.48, "encounterId": "the-burned-village", "visibility": "rumored", "optional": true },
    { "id": "hermit-ridge", "locationId": "hermit-ridge", "x": 0.68, "y": 0.44, "encounterId": "the-old-road-hermit", "visibility": "hidden", "optional": true },
    { "id": "kingsgrave-valley", "locationId": "kingsgrave-valley", "x": 0.76, "y": 0.20, "encounterId": "the-hidden-valley", "visibility": "hidden", "requires": { "flag": "verodyn.pathFound" } }
  ],
  "routes": [
    { "from": "kalev-steading", "to": "margrave-fort", "hours": 4 },
    { "from": "margrave-fort", "to": "burned-village", "hours": 6, "encounterChance": { "encounterId": "ashen-chain-ambush", "once": true } }
  ]
}
```

- **Engine-owned:** Discovered/rumored nodes update via `WorldState` flags; in `exploration` mode at a hub or camp, players pick any reachable discovered node on the map to transition (with optional travel-leg ambushes triggered deterministically).

### 4. Stateful Interactive Objects, Traps & Passive Perception

- `objects` on a Location (or scene-local `hotspots` bound to an object) support typed interactions:
  - **Doors & Containers:** `open`, `close`, `lock`/`unlock` (Thieves' Tools / Sleight of Hand vs `lockDc`, or key item), `force` (Athletics vs `breakDc`), `loot` (deposits into hero or `PartyPack`).
  - **Traps:** `perceptionDc` (auto-checked against party Passive Perception on room entry — revealing the hotspot and injecting a concise engine fact to the GM!), `disarmDc`, `trigger` (entering zone / opening linked chest or door), and SRD save/damage effect.
  - **Lore / Carvings:** Reading a Verodyn tomb carving flips `read`, adds a discovery to the journal, and optionally sets a `WorldState` flag (e.g., `oath.learnedKostravaTruth`).

### 5. Typed GM Contract (Replacing Prose `## GM Notes` Blobs)

Encounter frontmatter/sections split hard structure from creative guidance so the compiler validates completeness and `runtime-context.ts` feeds lean, high-signal prompts:

```yaml
act: "Act 4: The Royal Tombs"
location: "verodyn-crypt-hall"
look: "torchlit-dust"
mode: "exploration"
approaches:
  talk: "Parley with the bound royal sentinel using old Valkaran vows (Persuasion or Religion DC 15) to pass without combat."
  sneak: "Slip along the collapsed colonnade past the sentinel's sight line (Group Stealth DC 14)."
  fight: "Engage the sentinel and two royal wights; breaking the hearth-brazier ends their necrotic aura."
  special:
    - requires: { class: "Cleric" }
      note: "Recognizes Dmitriev's ward-script on the sarcophagus; gains Advantage on Religion checks here."
    - requires: { species: "Elf" }
      note: "Spots Faelendar chisel marks showing the elves helped seal this doorway."
secrets:
  - id: "kostrava-true-mural"
    label: "Defaced Wall Carving"
    passivePerception: 15
    check: { skill: "Investigation", dc: 13 }
    revealsText: "Chiseled-out lines show Kostrava fell defending the First Clans before they struck her name."
    setsFlag: "lore.kostravaTrueHistory"
  - id: "sunken-reliquary"
    label: "Loose Flagstone Behind the Throne"
    check: { skill: "Investigation", dc: 16 }
    unlocksHotspot: "hidden-reliquary"
    loot: [{ kind: "magic", id: "ring-of-protection", qty: 1 }]
```

- **NPCs keep explicit bounds & spell hooks:** `side`, `waits` / `proactive` / `silent`, `limits`, `knowledge` (what they know vs. will never reveal), `speakWithAnimals`, and `speakWithDead` — validated at compile time so no secret leaks early and no encounter silently lacks non-combat options.

#### GM Improvisation (future setting)

**Guided is the design target today.** The setting and the two broader modes below are proposals. Keep the current adventure format and save files working without a setting. Fix restrictions that undermine player choice in Guided before considering a wider scope for the GM.

| Mode | What the GM can improvise | What the author supplies |
| --- | --- | --- |
| **Guided** (default) | Plausible ways to achieve an objective, dialogue and consequences within the scene. | Encounters, locations, available transitions and endings. |
| **Flexible** | Additional NPCs, intermediate encounters and alternate routes using existing environments. | The destinations and endings those detours can reach. |
| **Open** | Independent storylines, including the choice to leave the authored adventure entirely. | A starting world, its established facts and any continuing consequences. |

In Guided, write the situation, stakes and real constraints. Treat `approaches` as examples. The [exit check](../packages/gm-core/src/services/exit-check-service.ts) already supports a creative solution backed by settled evidence and an open authored destination. Meeting the objective leaves any separate player decision to the player. Give parties an ending they can accept without committing to the sequel.

For example, the weight of the Oath Stone makes moving it difficult. If the party secures a cart, resolve the loading attempt and preserve custody. Fetching a cart alone commits nobody to travel to Kordavos. If the adventure lacks an outcome for that choice, flag the gap for the author. See [the Covert Cargo revision](saga-of-the-oath.md#1-to-3-from-the-standing-stones-to-the-south-gate).

#### Guided Authoring Rules

Apply these rules when authoring or revising any adventure under Guided mode (enforced where automatable by [compiler.ts](../lib/wiki-adventures/compiler.ts)):

1. **Situations, stakes, and real constraints — never pre-written outcomes:** Never write `"X always wins"`, `"Nothing saves X"`, `"The item stays here whatever they plan"`, or `"The deal does not fall through"`. State what each NPC wants, what resources they hold, and what happens on both success and failure.
2. **Never script unrolled combat defeats or forced PC actions:** Never write `"guards beat them down with clubs"`, `"the case goes back on the table"`, `"a hero snatches it up"`, or `"the party hurries back down"`. If a scene can come to blows, put real NPCs on 5e turns (or provide arrest/flee exits); never narrate voluntary PC choices in GM notes or intros.
3. **Separate world clocks from player-decision exits:** Never put `"or when round N ends"` on a transition that chooses a destination, accepts/refuses a job, or cuts off an exploration hub. Reserve `roundBudget` and shared `roundClock` for genuine external world events (a burning fuse, approaching watch, Aelindor's song), and let the event change the situation rather than teleporting the party.
4. **Honest cutscene vs. interactive framing:** Complete irreversible plot pillars (such as Thaddeus's assassination) in the intro so players never burn spell slots or checks against a rigged outcome. Whenever an NPC is alive and standing in the scene, respect SRD spells (*Healing Word*, *Charm Person*, *Speak with Animals*, *Dispel Magic*, *Knock*, *Misty Step*).
5. **Wire every visible heistable object and declared enum:** Any visible item an NPC wears or carries (scrollcase, belt key) needs a `pockets` entry in every scene where they carry it (plus corpse loot if killable). Compiler lint checks flag unreachable `worldFlags` enum values (`agency.unusedEnumFlagValue`), `retreatOnDefeat` blocking authored `dead:` branches (`agency.retreatBlocksDeadVariant`), and `Avoid Fight` approaches on encounters with default-foe NPCs missing an explicit `mode` (`agency.avoidFightCombatMode`).
6. **Non-coercive endings:** Every adventure must include at least one ending players can accept without committing to the sequel, and refusal/walk-away endings must never reverse the player's decision in closing prose or `epilogue.ts`. Leave sequel continuation to the optional UI prompt (never write `"The story continues in..."` in ending prose).
7. **Custody over assumptions:** Track actual object custody (`oathStone.custody`, `drakovanSignet.holder`, `ilmarin.bearer`) instead of assuming a single downstream location, and re-declare carried flags across chained `adventure.md` files so `carryWorldState()` never silently drops a campaign flag mid-chain.

If broader modes are added, choose one scope for the table and persist it with the game. Treat a missing value as Guided. Keep newly invented people, scenes and consequences in the save, separate from the adventure package. Across modes, the engine validates rules and state changes. Preserve character knowledge, hidden routes, prior choices and actual item custody through replay, reload and chapter changes.

### 6. Compiler Cross-Checks (`lib/wiki-adventures/compiler.ts`)

Extend validation findings with structural adventure checks (surfaced in CLI and in the Studio's Health view):
- **Graph integrity:** Unreachable encounters from `startEncounter`, unintended dead ends (non-ending encounters with zero outgoing transitions), broken `[[encounter:...]]` targets.
- **World-state integrity:** Undeclared flags, write-only flags (set somewhere, never read in a `variant`/`requires`), read-only flags (tested somewhere, never set or carried from a prior adventure), invalid faction IDs.
- **Location/Stage integrity:** Missing `location` target, missing 3D set/staging/floorplan, hotspots referencing unknown `SetPlan` marks or objects, cast NPCs missing from staging or lacking portraits/3D figures.
- **Authoring completeness (warnings/suggestions):** Missing `approaches`, fights without a written avoidance path, encounters without GM notes or playtest probe coverage.

---

## Part 3: The Comprehensive Adventure Studio (`/admin/adventure-plans`)

Replace the current S3 chat editor ([admin-wiki-adventure-editor.tsx](file:///Users/johnpolacek/Projects/d20adventures.com/components/wiki-adventures/admin-wiki-adventure-editor.tsx)) in place with a **local-first Ledger Studio** designed for reviewing and refining agent-built adventures.

### Core Interaction Model

1. **Local-first disk source (no S3 CMS):** On localhost (`NODE_ENV === "development"`), the Studio reads directly from the repo filesystem via a unified adventure loader, auto-discovering every v1 and v2 adventure. A lightweight file-mtime watcher / Refresh button reloads the compiled model immediately whenever an agent edits files on disk. (Outside development, the route renders read-only or gates write actions, matching `/admin/content`.)
2. **Read-first inspection + light inline edits:** Clicking an encounter's title, frontmatter fields, intro, or GM contract sections allows fast inline edits that validate through `compileAdventureSourceTree()` and save straight back to the local file on disk (blocking saves only on hard schema errors). Heavy structural edits stay with the agent.
3. **Review Notes Pinboard → Agent Handoff:**
   - Pin a note onto any target: an encounter (`encounter:the-harvest-festival`), a transition edge (`edge:clan-conflict->the-dragonbone-inn`), a location (`location:kalev-steading`), an NPC (`npc:karim-the-jewel-merchant`), or a compiler finding.
   - Stored locally (e.g., `.d20-review/<adventureId>.json`, gitignored) so notes survive reloads across sessions.
   - One-click **"Copy Agent Prompt"** formats all open notes into a structured markdown brief referencing exact file paths, IDs, and line/section context ready to paste straight to Claude / Codex / Antigravity, with a button to mark notes resolved once the agent's edits land.

### Five Studio Views (Unified Top Tab Bar in Ledger Desk)

| View | Purpose | Key Visuals & Existing Code Reused |
| :--- | :--- | :--- |
| **1. Flow Graph** | See the entire story structure, branching, pacing, and endings at a glance | Interactive pan/zoom DAG (grouped by act/hub); nodes show title, `mode` badge (`exploration`/`combat`), `roundBudget`, `rest`/`level` icons, ending star, and health dot; edges show transition conditions & `WorldCondition` pills; filters to highlight path-to-ending, dead ends, or flag dependencies. Clicking any node opens it in Scene Inspector. |
| **2. Scene Inspector** | Deep-dive any encounter: prose, mechanics, cast, and physical stage side-by-side | Split pane: **Left** = Intro with highlighted `{actor}`/`{speaker}`/`{place}` cue chips, structured GM Contract (`approaches`, `secrets`, `clocks`/`waves`, `variants`, `limits`, raw GM notes), Cast cards (portrait, 3D figure badge, side, behavior, AC/HP/CR), Loot/Merchants, Incoming/Outgoing Transitions. **Right** = **Stage & Floorplan Panel** toggling between interactive 2D Floorplan (`components/floorplan`, showing cast & hotspots) and embedded 3D Stage preview (or jump link to `/dev/stage?scene=...`), plus inline raw-file drawer & Pin Note action. |
| **3. Locations & Map** | Inspect geography, set reuse, persistent objects, and exploration hubs | Interactive painted map (`content/settings/<setting>/maps/*.json` or adventure `map.json`) with clickable pins (`discovered`/`rumored`/`hidden`); sidebar lists every Location/Set, which encounters play there, lighting/look status (`blockout` vs `play`), permanent doors/traps/objects, and travel routes. |
| **4. Cast, World State & Economy** | Verify continuity, factions, gear balance, and asset readiness across the whole adventure | Three sub-tabs: **(a) Cast Matrix** — every NPC, portrait + 3D figure status, stat block summary, appearances across encounters, `Speak with Dead`/`Animals` coverage; **(b) World State** — every `worldFlag`, `faction`, `attitude`, and `clock` with a writer → reader table flagging orphan/unread flags; **(c) Economy & Loot** — every merchant stock/price table and all encounter/secret loot & milestones. |
| **5. Health & Playtest** | Catch bugs and track readiness before shipping | Compiler `ValidationReport` (errors/warnings/suggestions with jump-to-target links), stage & package audit (missing stagings, sets, floorplans, portraits, 3D figures, cast-vs-staging mismatches), and **Playtest Coverage** matching encounters against `apps/desktop/scripts/check-probes.json`, `scene-probes.json`, and `playtest-plans.json` (plus adventure-local `playtest/` files) with copyable CLI run commands. |

---

## Part 4: Building *The Kingsgrave Siege* on Adventure Plans v2

**Set aside January 1, 2027.** Adventure 4 is now *The Vaults of Faelendar* (`plans/saga-of-the-oath.md`). The authoring loop below still holds. The table of acts is Kingsgrave's, and Faelendar needs its own.

Once the Format, Compiler, and Studio are proven on *Welcome to Kordavos* and *Covert Cargo*, *The Kingsgrave Siege* becomes the first pure v2 adventure — exercising every single new primitive:

| Act | Story Beat (`plans/saga-of-the-oath.md`) | v2 Primitives Exercised |
| :--- | :--- | :--- |
| **Opening** | Five openings branching on `kordavos.ending` (`the-new-dawn`, `vengeance-of-the-blackthorn`, `the-dust-settles`, `the-fugitives` seeking sanctuary, or standalone hired wagon guard) | Cross-adventure `WorldState` carryover + `variants` (zero prose conditionals) |
| **Act 1: Night One** | Multi-wave orc siege at the Kalev horse steading; eldest daughter & two farmhands dragged away alive | **Stateful Location** (`kalev-steading` dusk → night siege → dawn aftermath), **Clocks** (`night-one-dawn`, `palisade-breach`), **Waves**, destructible/barrable doors |
| **Act 2: The Border Fort** | Meeting Margrave Aeron Davos; his attitude depends on `kordavos.ending`; resupplying & gathering border intelligence | **Hub Location** (`margrave-fort`), **Faction Standing & NPC Attitudes**, **Merchants** (quartermaster/smith), branching social **Approaches** |
| **Act 3: The Northern Chase** | Tracking slavers (the Ashen Chain) into unmapped hills: river crossings, burned village, ambushes, and the old-road hermit | **Wilderness Map Travel** (`map.json`), optional off-path locations, `rumored` → `discovered` unlocking, Speak with Animals/Dead clues |
| **Act 4: Kingsgrave & Verodyn** | Entering the mist-warded hidden valley, freeing captives, delving the royal tombs for the royal seal by royal blood or the carried Key of Ilmarin | **Stateful Objects & Traps** (Passive Perception, disarm, spring), **Secrets & Lore Carvings** revealing Kostrava's true history, class/species `special` approaches, Level 6 milestone |
| **Act 5: The Last Siege** | Holding or sealing the tomb doors with freed captives against the Ashen Chain; two outcomes (seal won or lost), leading into *Terror on Darkcairn Tor* | Second **Wave/Clock Siege** with ally NPCs, stateful door defense, branching endings setting `kingsgrave.sealHolder` + `ithrandel.revealed` (`carryToNext: true`), Level 7 milestone |

### Repeatable Agent + Studio Authoring Loop

1. **Stage 1 — Adventure Bible & Skeleton:** Agent writes `adventure.md` (flags, factions, clocks, hooks), `map.json`, and `locations/*.md` stubs. Human reviews topology & state wiring in **Locations & Map** + **World State**.
2. **Stage 2 — Text & Rules Playable Prototype:** Agent authors all `encounters/*.md` (with typed `approaches`, `secrets`, `variants`, `clocks`/`waves`, `merchants`/`loot`), `npcs/`, and `playtest/{probes,plans}.json`. Human inspects the **Flow Graph**, **Scene Inspector**, **Cast Matrix**, and **Health** view, pins Review Notes, and runs headless `eval:check` + `playtest` *before* building any 3D sets.
3. **Stage 3 — 3D Sets, Stagings & Figures:** Agent builds `stage/sets/*.json`, `stage/stagings/*.json`, `scenes.json`, `figures.json`, runs `pnpm stage:plans` & `pnpm stage:check`, and puts hero sets through the dream loop. Human verifies floorplans, hotspots, and 3D framing directly inside the Studio's **Scene Inspector**.
4. **Stage 4 — Full Playthrough & Package:** Run `pnpm packages:check`, `pnpm stage:director`, targeted probes/playtests, and an authenticated playthrough; pin final polish notes until Health is green.

---

## Part 5: Adventure Studio MCP Server (`pnpm studio:mcp`)

A local, zero-dependency JSON-RPC 2.0 stdio MCP server (`scripts/studio-mcp-server.ts`, backed by `lib/wiki-adventures/mcp-tools.ts`) so Claude Code, Codex, Antigravity, VS Code, and future creator agents can inspect, validate, edit, and visually check adventures through structured tools instead of grepping raw files.

### Patterns Borrowed From `djkotori/rpgcobo-tool` (and What We Skip)

Reviewed `djkotori/rpgcobo-tool` (`project/plugin/rpgtools/mcp/{MCPServer,MCPServerTools,MCPServerRenderTools}.sk`) on 2026-11-29:

- **Zero-dependency JSON-RPC 2.0 stdio server (`MCPServer.sk`):** Clean stdio transport implementing `initialize`, `notifications/initialized`, `ping`, `tools/list`, and `tools/call` with no heavy SDK dependency.
- **Scoped change transactions + rollback (`processChange` / `rollbackChange`):** Every mutating tool records a `changeId` holding the prior disk state, validates through `compileAdventureSourceTree()` before writing, and supports one-call rollback (`d20_file_rollback`).
- **Validate-without-writing (`rpgcobo_project_validate_artifact`):** Dry-run `d20_file_validate` checks proposed markdown/JSON edits against the compiler before anything touches disk.
- **Strict workspace path guard (`checkProjectPath`):** Rejects `..` and writes outside `content/settings/<setting>/adventures/<planId>/` (or resolved setting NPC paths).
- **Domain-grouped tool naming & multimodal `type: "image"` responses (`MCPPreview.imageContent`):** Consistent `d20_<domain>_<action>` naming plus `d20_asset_preview` returning both JSON metadata and base64 image content (3D figure `thumb.webp`, NPC portraits, stage scene art) so multimodal agents can inspect assets directly. Future extension: deterministic headless 3D stage/turntable contact sheets mirroring `rpgcobo_preview_render`.
- **Intentionally skipped:** Arbitrary script execution (`rpgcobo_runtime_execute`, conflicts with our data-only security boundary) and blocking `elicitation/create` prompts on every write (unsupported by several CLI MCP clients; client-side tool approval + pre-write validation + `d20_file_rollback` work universally).

### Tool Surface

- **Adventure & Graph Reads:** `d20_adventure_list`, `d20_adventure_overview`, `d20_adventure_encounter`, `d20_adventure_locations`, `d20_adventure_cast`, `d20_adventure_audit`
- **Review Notes Loop (`.d20-review/`):** `d20_review_list_notes`, `d20_review_add_note`, `d20_review_resolve_note` (closes the human-in-Studio ↔ agent loop with zero copy-paste)
- **Validated Authoring & Rollback:** `d20_file_read`, `d20_file_validate`, `d20_file_save`, `d20_file_rollback`, `d20_adventure_scaffold`
- **SRD 5.2.1 & Assets (Multimodal):** `d20_srd_search` (monsters, spells, equipment, magic-items, poisons), `d20_asset_list_figures`, `d20_asset_list_sets`, `d20_asset_preview`

---

## Phased Rollout

Land small, independently verified commits on `main`:

1. **Phase 1 — Unified Discovery & Zero-Code-Edit Loader:**
   - Replace hardcoded adventure lists (`LOCAL_WIKI_ADVENTURES`, `listAdminWikiAdventures`, and stage registry lookups) with a unified auto-discovery module that supports both v1 layout and v2 self-contained `stage/` folders, auto-resolving shared setting NPCs.
   - Add a `lib/wiki-adventures/studio-loader.ts` service returning a single normalized `StudioAdventureModel` (story artifacts, graph metrics, synthesized/authored locations, floorplan/stage refs, figures/portraits, map data, and probe/playtest coverage) from local disk.
   - Verify: all 4 existing adventures load identically; `pnpm test:gm-core`, `pnpm packages:check`, `pnpm stage:plans:check`.
2. **Phase 2 — Adventure Studio at `/admin/adventure-plans` (Proven on *Welcome to Kordavos* & *Covert Cargo*):**
   - Replace `admin-wiki-adventure-editor.tsx` in place with the local-first Ledger Studio:
     - Adventure index (`/admin/adventure-plans`) showing auto-discovered adventures, health badges, encounter/location/NPC/stage counts.
     - Five views: **Flow Graph**, **Scene Inspector** (with embedded 2D floorplan + 3D stage toggle/preview & hotspot inspector), **Locations & Map**, **Cast / World State / Economy**, and **Health & Playtest**.
     - Live disk refresh, light inline file saving (localhost only, schema-validated), and **Review Notes Pinboard** with one-click **"Copy Agent Prompt"**.
   - Retire the unused S3 web-chat editing flow cleanly (keeping S3 read fallback only if production runtime still needs published artifacts).
   - Verify: inspect all 4 existing adventures end-to-end in the browser, verify zero regressions on site build (`pnpm build` / `tsc`).
3. **Phase 3 — Adventure Plan v2 Format & Compiler Extensions:**
   - Add `locations/*.md` parsing, typed GM contract fields (`approaches`, `secrets`, `clocks`, `waves`, `map.json`), and v2 cross-checks (graph reachability, flag writer/reader audit, location/object/hotspot checks) to `lib/wiki-adventures/compiler.ts` and `packages/gm-core/src/wiki-adventures/types.ts`.
   - Integrate with `plans/world-state.md` (Phases 1–2) and `plans/inventory-and-merchants.md` compiler schemas so flags, variants, factions, and merchants appear live in the Studio.
   - Wire `runtime-context.ts` to format typed `approaches`, `secrets`, and active location `objects` cleanly into lean GM prompts.
   - Verify: `pnpm test:gm-core`, `pnpm --filter @d20/gm-core test`, `pnpm --filter @d20/gm-core check`, plus unit tests on a minimal v2 fixture proving zero TypeScript edits are needed to register a new adventure.
4. **Phase 4 — v2 Runtime Primitives (Clocks/Waves, Stateful Objects/Traps, Map Travel):**
   - Implement pure engine modules in `packages/gm-core`:
     - `sheet/clocks.ts` & wave spawning in `orchestration/advance-turn.ts` + compact clock HUD in `@d20/ui`.
     - `story/objects.ts` (doors, locks, containers, traps, Passive Perception reveal, readable lore) persisted in `WorldState.objects`.
     - Map travel transitions in `exploration` mode (`map.json` node discovery & travel-leg triggers).
   - Verify: deterministic unit tests in `packages/gm-core/test/sheet/` for clock ticks, wave spawns, Passive Perception trap detection, door/container state persistence, and map travel gating.
5. **Phase 5 — Build *The Kingsgrave Siege* End-to-End:**
   - Execute the 4-stage Agent + Studio loop for *The Kingsgrave Siege* (`content/settings/realm-of-myr/adventures/the-kingsgrave-siege/`), landing Act 1 (Kalev Steading) as the first playable vertical slice, then Acts 2–5, playtesting each act in the Studio + desktop runtime before polishing 3D sets and figures.

## Verification

- `pnpm test:gm-core && pnpm --filter @d20/gm-core test && pnpm --filter @d20/gm-core check`
- `pnpm --filter @d20/desktop test && pnpm --filter @d20/desktop check`
- `pnpm --filter @d20/ui check && pnpm --filter @d20/stage check`
- `pnpm stage:plans:check && pnpm stage:director && pnpm packages:check`
- `pnpm --dir apps/desktop eval:check`
- Visual verification of `/admin/adventure-plans` across all 4 existing adventures (especially *Welcome to Kordavos*'s 52-encounter graph, Harvest Square/Dragonbone Inn floorplans & hotspots, and cast/figure matrix) before beginning *The Kingsgrave Siege*.
