# Exploration

Owner decision, 2026-11-28: no real-time free roam. Play stays scene by scene, as at the table. From BG3 we take the feel of a place you can poke at, not its walking. Combat keeps strict initiative. Outside a fight, play should feel free.

Changed by the owner, 2026-12-29: a hero may now move, jump and sneak by pointing at the ground, in a fight and out of one. Only on that player's turn, in the scene as staged, and only as far as the rules allow. The rest stands: no real-time roaming, no walking between scenes, and anything but a move is still typed. See “Moving by Pointing” below.

## Why Not Free Roam

- BG3 is turn-based in combat too. Its free roam is exploration, and it has no game master, so walking and clicking is the only way to explore.
- At the table, the DM frames a scene, the player says what they do, and the DM cuts to what happens. Nobody steers a hero down a hallway.
- Walking answers at once, and the GM takes seconds. Mixed, play would stop and start.
- Free roam wants large joined maps, pathfinding and collision everywhere. Our sets are small, lit vignettes with known sight lines.
- A hosted party stays together scene by scene. In BG3's multiplayer, one player springs an ambush while another loots a cellar.
- Our edge is the GM. “I pry the loose stone and hide the map behind it” needs no script.

## How It Works Today

- Every encounter plays in rounds, talk scenes too. NPCs carry `initialInitiative` in the encounter's front matter (`meeting-at-the-stones.md`).
- The model reads whether a fight is on for each action (`fight` in `roll-requirement-service.ts`). Out of a fight a move walks up to `OUT_OF_FIGHT_FEET` (500) and draws no Opportunity Attack.
- `inFight()` (`sheet/level-owed.ts`) says a fight is on from the round's attacks and the foes left standing.
- A scene ends mid-round once its way out is met (`exit-check-service.ts`).
- The player can drag to orbit the camera. A drag cancels the director's move (`camera-controller.ts`).
- A set's plan has `places` (labelled marks), `doors` and `solids` (`packages/stage/src/spec/plan.ts`).

## Moving by Pointing

- Why: a player saw a way along the bank and through a middle window of the tug, and no words would take the hero there.
- Move (V), Jump (F) and Sneak (G) stand over the reply box on a hero's turn. Each lifts the camera over the hero's shoulder. Hovering shows the way, its feet and its dangers, and a click takes it. On a touch screen the first tap shows and the second goes.
- Jump marks every open window near the hero. One out of reach is dim and says why.
- A step costs no GM call. In a fight it spends movement and leaves the Action. The turn stays the player's, and the GM reads where the hero now stands with their next words.
- One function decides a step, `stepOf` in `packages/gm-core/src/sheet/step.ts`. The screen previews with it and the server moves with it (`services/hero-step.ts`), so nothing can be clicked that the rules refuse.
- Drawn by `apps/desktop/src/step-layer.tsx` and `packages/ui/src/stage/steps.tsx`. Try it with no GM at `/dev/pointing`, and `?mode=free` out of a fight.

## The Parts

1. **Two modes: `exploration` vs. `combat`.** Replace ad-hoc `inFight()` checks with an explicit mode on the encounter state. An ambush starts in `combat`; social and exploration scenes start in `exploration`. The moment blades come out, a hostile spell is cast, or an ambush springs, the game rolls initiative and switches to `combat` (turn order UI, 6-second turns, movement budget, Opportunity Attacks). When no active foes remain, the scene drops back to `exploration`.
2. **Exploration pacing and Open Spotlight.** Out of combat, there are no rounds, no initiative tracker, and no empty bystander NPC turns.
   - *Solo:* Direct back-and-forth—player acts, GM resolves, and any addressed or affected NPC replies in the same beat.
   - *Hosted multiplayer (Open Spotlight):* The floor is open and whoever submits first claims the beat. While that beat resolves, other players keep their drafts. If two players hit Send at once, the server accepts the first against the current beat version and leaves the second player's draft intact in their input box (*“Lyra acted first — edit or send when ready”*). A host toggle can optionally switch exploration to fixed party order.
   - *Reactive NPCs by default:* Out of combat, non-hostile NPCs reply only when addressed, provoked, or affected—flipping the current opt-in `waits` flag into the default. Encounters can mark an NPC `proactive` (or keep opening-beat triggers) when an NPC should act on its own (a sentry watching the bank, Silas losing patience, or an opening briefing).
3. **Clickable stage and target chip.** Hovering and clicking an object, exit, or NPC on the stage attaches a removable target chip beside the reply box (e.g. `[Crate ×]`) and pre-fills editable text (*“Inspect the crate”*, *“Speak with Silas”*). It never sends on its own. Removing the chip or clearing the box drops the attached `targetId`, so editing away never sends a stale target. The GM schema also receives the scene's clickable IDs, so typing *“I check the crate”* without clicking resolves the same way—structured IDs throughout, never regex guessing (the rule in `AGENTS.md`). The hero walks there as the action plays, and the director frames it.
4. **Authoring split: geometry in the set, meaning in the encounter.** Matches how `packages/stage/src/spec/plan.ts` already splits `SetPlan` and `EncounterPlan` (`joinPlan()`), since sets like `mordava-river-pier` are reused across many encounters.
   - *In the set (`SetPlan`):* Permanent physical things and their coordinates—`places`, named `doors` (upgrading `[Point, Point]` tuples to carry an `id` and `label`), and permanent fixtures with default labels.
   - *In the encounter (markdown front matter / `EncounterPlan`):* Scene-specific interactivity—which set doors bind to `## Transitions`, encounter-only props anchored to a place or point, short GM notes on what is there, and an optional `hidden` flag so secrets (like a loose stone) are not clickable or revealed before discovery. NPCs come automatically from the encounter's `cast`.
5. **Stage look.** Clean idle stage—no permanent outlines, rings, or floating pins. On hover: pointer cursor, a subtle warm rim highlight on the mesh (like candlelight, not a cartoon outline), and a minimal floating label. Holding `Alt` (or tapping a small HUD reveal button for touch/discoverability) shows labels for every active clickable thing at once.
6. **Exits.** A named door or path shows where it leads when the encounter binds it to a currently allowed transition. Clicking it fills in the move with its target chip; the encounter's transition check still decides whether it is taken. Story-only transitions (no physical door) stay unaffected.
7. **Free look between beats.** Orbit works today. Check it feels good while the game waits on the player, and that the director picks up cleanly after.

## Order (Pilot: The Road to Kordavos → Welcome to Kordavos)

Skip Midnight Summons, and keep Covert Cargo's tense opening turn-based (`mode: "combat"`). Introduce exploration pacing and the clickable stage in **The Road to Kordavos** (`well-met` + `the-fortune-teller` on `marquis-road` / `marquis-road-fortune`), where players meet friendly travellers with zero combat pressure and learn clicking NPCs, props, and exits right before reaching the city. Then roll out to **Welcome to Kordavos** (`dragonbone-inn` + `kordavos-harvest-square`) to stress-test interior doors and reused sets.

1. **Phase 1 — Exploration pacing & Open Spotlight (done):** Explicit `exploration` / `combat` mode, reactive-by-default NPCs out of combat, Open Spotlight with beat-version locking in `packages/gm-core`, Convex, desktop runtime, and `StagePlay`.
2. **Phase 2 — Clickable stage & target chip on `the-road-to-kordavos` (done):** Encounter `hotspots` (with `kind`, `label`, `prompt`, `note`, `to`, `hidden`) and optional encounter `mode`, 3D hotspot raycast picking + warm hover highlight + `Alt`/HUD reveal labels in `packages/stage` and `@d20/ui`, removable target chip in `PromptCard`, and structured target IDs wired into `gm-core` so clicked targets walk the hero and route to the right NPC/prop/exit.
3. **Phase 3 — City rollout, free-look polish & 2D floorplan parity (authoring done, UI/stage parity open):**
   - *Done (authoring):* Authored `mode: "exploration"`, clickable props, named doors (`frontDoor`, `backroomDoor`, `kitchen`, `stairs`), exit bindings, non-hostile NPC sides, and enriched GM notes across all five Harvest Square and Dragonbone Inn encounters (`the-harvest-festival`, `clan-conflict`, `the-dragonbone-inn`, `an-unsolicited-opportunity`, `morning-at-the-dragonbone`), verified against `SetPlan.places` in `welcome-to-kordavos-bridge-check.ts`.
   - *Open (UI/stage parity):* Verify orbit/director handoff between beats in the desktop app, and share target IDs / clickable hotspots with `components/floorplan` on the site.

## Checking It

- `pnpm --dir apps/desktop playtest` on Covert Cargo (`the-shipment` talk/exploration flow and `battle-on-the-boat` combat transition), before and after Phase 1: time to each reply, empty NPC turns eliminated, and clean initiative lock-in when fighting starts.
- Unit tests in `packages/gm-core` for `exploration` ↔ `combat` transitions, reactive vs. `proactive` NPCs, and Open Spotlight beat-version races.
- `/dev/stage` and a live playthrough in the desktop app for hover, `Alt`/HUD reveal, target chip editing/clearing, hero walk, and director framing.
