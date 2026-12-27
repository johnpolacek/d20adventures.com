# Welcome to Kordavos — Playtest Hill Climb Loop

Living plan, scorecards, usage ledger, and bug log for the **Welcome to Kordavos** (`welcome-to-kordavos`, 52 encounters) playtest hill-climb loop using **Claude Opus 5.5 (`claude-opus-5-5`) at `medium` effort**.

- **Opened:** 2026-12-13
- **Model & Effort:** GM `claude` / `claude-opus-5-5` / `medium`; Scene Judge pinned `claude-opus-5-5` / `medium`; adaptive persona player `claude` / `low`
- **Usage Guardrails:** Hard cap at **20% Claude usage** (tracked via `apps/desktop/.logs/usage-limit.json`) and **7% Gemini session usage**.
- **Mode Mix:**
  - **Headless runs** (`apps/desktop/scripts/playtest.ts`) with adaptive personas (`faithful`, 3-hero party: Branka Stoneveil human + Milos Radan & Thalbern AI companions) + deterministic fault detectors + `scene-judge`, act-sliced via `--seed-save` checkpoints.
  - **Watched runs** (real `apps/desktop` React + Three.js 3D Stage + `runtime.cjs` via Vite preview with `VITE_D20_TRACE=1`, visually inspecting rendered frames, camera traces, load waits, HUD layout, and console/network errors; plus `welcome-to-kordavos` wired into `apps/desktop/src/autopilot.ts` for cut video recording via `record:playthrough`).

---

All four endings (`the-dust-settles`, `the-new-dawn`, `vengeance-of-the-blackthorn`, and `the-fugitives`) have now been played and verified live.

## Act Slicing & Checkpoints

Welcome to Kordavos has 52 encounters and `minPlayers: 3` (`strangers: true`). Slicing it into 5 Acts with saved `adventure.sqlite` checkpoints (`apps/desktop/.logs/kordavos-climb/checkpoints/`) avoids burning Opus 5.5 calls replaying Day 1 every round and judges only newly played turns.

| Act | Boundary (`start` → `until`) | Encounters | Status | Saved Checkpoint |
|---|---|---|---|---|
| **Act 1** | `the-gates-of-kordavos` → `morning-at-the-dragonbone` | 1–7 | **Climbed + Verified (R1 → Watched → R2)** | `checkpoints/act1-to-act2.sqlite` (Turn 12) |
| **Act 2** | `morning-at-the-dragonbone` → `welcome-to-the-lower-districts` | 8–14 | **Climbed + Verified (R1 → Watched → R2 Verify)** | `checkpoints/act2-to-act3.sqlite` (Turn 28), `checkpoints/pre-warehouse14.sqlite` (Turn 17) |
| **Act 3** | `welcome-to-the-lower-districts` → `entry-to-the-ball` | 15–26 (+50) | **Climbed & Verified (Act 3a 0 off-rails + Act 3b → `entry-to-the-ball`)** | `checkpoints/act3-hideout-clean.sqlite` (Turn 45), `checkpoints/act3-to-act4.sqlite` (Turn 51) |
| **Act 4** | `entry-to-the-ball` → `into-the-catacombs` | 27–40 | **Climbed & Stress-Tested (`faithful` 0/19 off-rails + `sneak` 0/9 off-rails)** | `checkpoints/act4-to-act5.sqlite` (Turn 69) |
| **Act 5** | `into-the-catacombs` → `completed` | 41–50 | **Completed & Re-Verified (Ending `the-dust-settles`; tail 0/7 off-rails)** | `checkpoints/act5-completed.sqlite` (Turn 83, `completed`) |

---

## Claude Usage Ledger

| Timestamp (UTC) | Run | Calls | Fresh Tokens | Schema 1st-Try | 5h Window | 7d Window |
|---|---|---:|---:|---:|---:|---:|
| 2026-12-13 22:02 | Pre-run (stale Dec 12 limit file, reset Dec 12 08:00Z) | — | — | — | — | — |
| 2026-12-13 22:07 | Act 1 R1 (`faithful`, Encounters 1–7 + judge) | 103 | 967k | 103/103 (100%) | 7% | 9% |
| 2026-12-13 22:16 | Watched Act 1 (3D desktop UI tour, 7 encounters) | 0 | 0 | — | 7% | 9% |
| 2026-12-13 22:24 | Act 1 R2 Verify (`faithful`, Encounters 1–7 + judge) | ~105 | ~1.0M | 100% | 14% | 10% |
| 2026-12-13 22:36 | Act 2 R1 (`faithful`, seeded Turn 12 → Turn 28 + judge) | 202 | 2.13M | 202/202 (100%) | 28% | 11% |
| 2026-12-13 22:41 | Watched Act 2 (3D desktop UI tour, 7 encounters) | 0 | 0 | — | 28% | 11% |
| 2026-12-13 22:52 | Act 3 R1 (`faithful`, seeded Turn 28 → Turn 45 + judge) | 213 | 2.07M | 213/213 (100%) | 43% | 12% |
| 2026-12-13 22:58 | Act 2 R2 Verify (`faithful`, seeded Turn 17 `mystery-cargo` + `the-beast-escapes` + judge) | 103 | 1.11M | 103/103 (100%) | 51% | 13% |
| 2026-12-13 23:00 | Watched HUD Verify (`mystery-cargo` camera strip) | 0 | 0 | — | 51% | 13% |

**Total 7-day Claude usage at stop:** **13%** (well within the 20% budget; **726+ Opus 5.5 medium calls with 100% first-try schema validity** across 24 distinct Kordavos encounters!).

---

## Scorecards & Round Log

| Round | Act | Mode | Encounters Covered | Judged Rounds | Off-Rails | Blockers | Majors | Repeats | Dead Cont. | Stage Drops | PC Hijacks | Dead NPCs | Key Outcome |
|---|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| **R1** | Act 1 | Headless (`faithful`) | 1–7 (`gates` → `morning`) | 12 | 1 | 1 | 3 | 0 | 2 | 0 | 0 | 0 | Found multi-recipient drop (Milos skipped T1, Eamon skipped T9–10), `clan-conflict` Barok stall blocker, 2 content gaps |
| **W1** | Act 1 | Watched (3D Desktop) | 1–7 visual tour + live start | — | — | — | — | — | — | — | — | — | Caught Turn 1 `LEVEL UP` bar blocking autopilot, `dragonbone-inn` 21s load, `sergeant` vs `ledger` 3.2m offset, `Wares` chip shown during previous-turn outro |
| **R2** | Act 1 | Headless (`faithful`) | 1–7 (`gates` → `morning`) | 12 | 1 | 1 | 2 | 0 | 2 | 0 | 0 | 0 | **`alsoTo` worked on T1–T12**; `the-gates-of-kordavos`, `clan-conflict`, `an-unsolicited-opportunity` all hit **0 findings**; surfaced Zephyra riddle limit (fixed) |
| **R1** | Act 2 | Headless (`faithful`) | 7–15 (`morning` → `lower-districts`) | 17 | 2 | 3* | 3 | 0 | 1 | 0 | 0 | 0 | Found `warehouse-thug` sword/mace statblock mismatch, Alaric surrender & no-roll crossbow shot, Forest Drake Poison Breath 1-target breach, `--until` off-by-one |
| **W2** | Act 2 | Watched (3D Desktop) | 6–13 visual tour (Inn, Serpent, Docks, Warehouse 14, Drake, Aftermath) | — | — | — | — | — | — | — | — | — | Caught HUD bottom perspective strip clipping `08 The...` into minimap (fixed), Silver Serpent `hall` camera 0.62m behind Milos, backroom lantern overexposure |
| **R1** | Act 3 | Headless (`faithful`) | 15–24 (`lower-districts` → `the-hideout`) | 18 | **0** | 1* | 4 | 1** | 2 | 0 | 0 | 0 | **0 off-rails across 10 encounters!** Caught recurring `Out Of Reach` prose contradiction (`writeReply` vs `ruling`), Varchk stall, 3 auction/alley content gaps |
| **R2** | Act 2 | Headless Verify (`faithful`) | 10–13 (`docks` → `mystery-cargo` → `the-beast-escapes` → `aftermath`) | 9 | **0** | **0** | 4 | 0 | **0** | 0 | 0 | 0 | **Off-rails 2 → 0, Blockers 3 → 0, Dead Cont 1 → 0, Gaps 2 → 0!** Confirmed `Out Of Reach` prose contradiction again → fixed in `adventure.ts` |
| **W3** | Act 2 | Watched Verify | `mystery-cargo` HUD | — | — | — | — | — | — | — | — | — | Confirmed `08 The deck` fits cleanly and overflow fades softly before minimap |

*\*Includes `step-limit` on Act 2 R1 (fixed by `--until` post-loop check) and Act 3 R1 (85-step cap reached at Turn 45 `the-hideout`).*
*\*\*Act 3 R1 `repeat` was a false-positive on the Auctioneer opening two different lots ("forty gold" on Turn 37 vs. "five thousand gold" on Turn 40).*

---

## Bugs Found & Fixed (Strict Fix Hierarchy)

### 1. `engine-schema` Fixes
1. **Multi-recipient addressing (`alsoTo?: string[]`)** — *Fixed & Verified live*
   - **Bug:** `ActionBeat` (`target?: string`) and `LineBeat` (`to?: string`) could only hold one recipient ID. When a player addressed two strangers at once (Turn 1: *"offer each a hand to the grey-bearded priest and the cloaked bowman"*) or two co-employers (Turns 9–10: *"question Beric and Eamon"*), the reply beat dropped the second recipient and `wasCompanionAddressed` / `wasAddressed` silently skipped Milos (T1) and Eamon (T9–10).
   - **Fix:** Added structured optional `alsoTo?: string[]` to `ActionBeat`, `LineBeat`, `storyBeatSchema`, and `storyOutputSchema` ([beats.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/story/beats.ts)), resolved/validated it in [clean.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/story/clean.ts), documented it in [prompt.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/story/prompt.ts), checked `alsoTo` in `wasAddressed` and `wasCompanionAddressed` ([encounter-mode.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/sheet/encounter-mode.ts)), synced Convex validator ([convex/story.ts](file:///Users/johnpolacek/Projects/d20adventures.com/convex/story.ts)), and added unit tests ([encounter-mode.test.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/test/sheet/encounter-mode.test.ts)).
   - **Result:** In Act 1 R2, Opus 5.5 populated `alsoTo` accurately on 8+ turns; Turn 1 Milos and Turn 10 Eamon responded immediately with 0 stageDrops.

2. **Refused hero actions (`Out Of Reach` / `Out Of Range` / `Action Already Used`) contradicted by parallel `writeReply` prose** — *Fixed*
   - **Bug:** Seen in both Act 3 R1 Turn 45 (vs. Varchk) and Act 2 R2 Verify Turn 22 (vs. Forest Drake). Because `writeReply` runs in `Promise.all` alongside `readTurnReply`, when the engine returns a `ruling` refusing the attack, the already-written `action` beat (*"She swings her warhammer hard at the drake's near foreleg"*) remained in the story right above `[Out Of Reach: ... The attack is not made.]`, triggering `continuity` + `stalled` faults.
   - **Fix:** In [adventure.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/orchestration/adventure.ts), when `primary.kind === "none" && reading.ruling`, filter out contradicted `action` beats from `story` while preserving spoken `line` beats and the engine's `[move]` + `[feature: ruling]` beats.

### 2. `stage-camera` & Desktop UI Fixes
3. **Bottom camera-perspective strip hard-clipped mid-word into minimap on 8+ view scenes (The Docks)** — *Fixed & Visually Verified*
   - **Bug:** Caught in watched `05-mystery-cargo.png` and `07-the-aftermath.png` (`08 The` sliced off abruptly beside the minimap).
   - **Fix:** Tightened padding/gap and added a right-edge overflow fade mask for `views.length > 6` in [hud.tsx](file:///Users/johnpolacek/Projects/d20adventures.com/packages/ui/src/stage/hud.tsx). Visually verified in `watched-verify/mystery-cargo-hud-after.png`.

4. **Desktop autopilot stalled on Turn 1 `LEVEL UP ... | Later` bar in Level 2+ adventures** — *Fixed*
   - **Bug:** Caught in watched `03-gates-prompt.png`: starting Level 2 `welcome-to-kordavos` with a Level 1 premade displays `LEVEL UP BRANKA STONEVEIL | Later` before the reply box. `autopilot.ts` didn't defer it.
   - **Fix:** Wired `deferLevel` from [stage-play.tsx](file:///Users/johnpolacek/Projects/d20adventures.com/apps/desktop/src/stage-play.tsx) into [autopilot.ts](file:///Users/johnpolacek/Projects/d20adventures.com/apps/desktop/src/autopilot.ts), plus added `"welcome-to-kordavos"` live autopilot config (3-hero party, AI companions, `claude-opus-5-5`, `until: "morning-at-the-dragonbone"`).

### 3. `adventure-content` Fixes (Welcome to Kordavos)
5. **`clan-conflict.md`** — *Fixed & Verified (Blocker → 0 findings)*: Clarified that a leader who yields to a successful check stays yielded and does not stall when the other leader agrees to a fair offer, and that a completed settlement holds before any whistled watch squad breaks up the square.
6. **`an-unsolicited-opportunity.md`** — *Fixed & Verified (Major continuity → 0 findings, 3 rounds → 2)*: Marked `eamon` `proactive: true` so both employers deliver their pitch; clarified Beric and Eamon are already inside the backroom when heroes follow them in.
7. **`the-front-of-the-line.md` & `the-harvest-festival.md`** — *Fixed*: Added explicit answers for the Blackthorn wagon writ (governor's office above Garlan's captain) and Karim's lack of knowledge on wagon routes; added strict `limits` on `madam-zephyra` so she never improvises extra riddles for the same hero.
8. **`warehouse-thug.json` & `mystery-cargo.md`** — *Fixed & Verified (2 Blockers + 3 Majors → 0)*: Aligned thug weapons (`heavy iron-bound maces`) with their `tough` SRD statblock, aligned Alaric's surrender rule with the single `warehouse-thug` token and added it to `scarface-alaric.limits`, and filled content gaps on the chained crate exterior and the Lady's arrival time.
9. **`the-beast-escapes.md`** — *Fixed & Verified (Blocker → 0)*: Added explicit `limits` on `forest-drake` enforcing Poison Breath only when 2+ foes stand in its cone (Rend against a single target).
10. **`the-aftermath.md`** — *Fixed*: Added Astrid's response when asked where to find Lord Thaddeus (at Blackthorn Manor preparing for the masquerade ball; no private dockside audience).
11. **`shadowing-silverhand.md`, `the-auction-begins.md`, `a-relic-of-old-valkara.md`, `welcome-to-the-lower-districts.md`** — *Fixed*: Added Varchk escalation rule against passive repeat turns, Silverhand's silent/gloved reaction if approached or shown the masquerade invitation during the auction, and overturned handcart search details.

### 4. Harness Upgrades
12. **`playtest.ts` & `climb-loop.ts`**: Added `--seed-save <sqlite|json|json.gz>` (act-checkpoint seeding that judges/reports only newly played turns and auto-detects `controlledBy === "ai"`), `--until <encounterId>` (with post-loop boundary check fixing the Act 2 R1 false `step-limit`), `--party` / `--ai`, and `--effort` forwarding in `climb-loop.ts`.

---

## Open Follow-Ups for Next Climb Session

1. **Continue headless climb from `checkpoints/act3-hideout.sqlite`** (Turn 45 `the-hideout`) through **Act 3b → Act 4 (Masquerade Ball, Encounters 27–40) → Act 5 (Catacombs & Final Confrontation, Encounters 41–49)** + stress pass with `tactician` and `munchkin` personas.
2. **Watched 3D polish items discovered (non-blocking, for dedicated Stage passes):**
   - `the-silver-serpent-tavern.json`: `hall` camera opens `0.62m` behind Milos's head (`04-arrival-at-the-docks.png` / `window-trace.log` line 73).
   - `dragonbone-inn` backroom: close-range lantern over-exposes Branka's face/armor (`02-morning-at-the-dragonbone.png`); also investigate 11–21s initial load times for `dragonbone-inn` / `harvest-square` / `silver-serpent`.
   - `the-gates-of-kordavos.json`: `sergeant` (`2.3, 11.1`) stands 3.2m from `ledger` (`-0.9, 11.6`), occasionally causing Garlan to narrate walking to his own table at the start of `the-front-of-the-line`.
   - `mystery-cargo`: `warehouse-thug` 2D standee art holds swords while `tough` statblock uses maces (consider either swapping statblock to a blade-wielding CR 1/2 sheet or repainting standees when Hi3D figures are built).
   - `stage-play.tsx`: top-right `Wares` toolbar chip appears while reading the closing round beats of `the-front-of-the-line` on Turn 4 (because Turn 4's `encounterId` is already `the-harvest-festival`).
3. **Engine follow-up:** In `npc-turn-branch-service.ts`, audit why an NPC with `actionType: "attack"` (Act 2 R1 Turn 20 Alaric reloading and shooting) occasionally gets `requiresRoll: false` from `roll-requirement-decider` and emits unrolled attack prose.
4. **Crystallize Act 2/3 probes:** Promote seeded regression probes into `apps/desktop/scripts/scene-probes.json` once Acts 4–5 are climbed too.

---

## Loop 2 Plan & Progress (Opened 2026-12-13 21:57)

- **Budgets:** Hard ceiling at **+14% Claude weekly (`seven_day`: 13% → max 27%)** and **+7% Gemini weekly**. (5-hour Claude window reset to 0% before Loop 2.)
- **Phases:**
  - **Phase 0 (Pre-loop fixes, 0% Claude):** Guard unrolled NPC `actionType: "attack"` prose in `npc-turn-branch-service.ts`, move Milos out of Silver Serpent `hall` lens (`the-silver-serpent-tavern.json`), gate `Wares` pill on `!closingNow` in `stage-play.tsx`.
  - **Phase 1 (Complete Acts 3b → 4 → 5 `faithful`):** Seed from `checkpoints/act3-hideout.sqlite` → `entry-to-the-ball` → `into-the-catacombs` → `completed`, fixing blockers/off-rails per Act.
  - **Phase 2 (Adversarial stress battery):** Run `munchkin` (Act 1 low rolls), `tactician` (Act 2/3 mechanics + locks/pockets), and `sneak` (Act 4 Ball/Mansion stealth & secret discipline).
  - **Phase 3 (Watched 3D & Climax UX):** Zero-Claude visual tour of Acts 3b–5 + relit Dragonbone Inn / Silver Serpent / Old Grand Library + Journal leak check.
  - **Phase 4 (Crystallize & Gate):** Freeze regression probes into `scene-probes.json`, run blind holdout gate (`check:probe --suite holdout --blind --yes`), verify all zero-call gates, and commit.

### Loop 2 Usage & Scorecard Ledger

| Round | Phase / Act | Mode / Persona | Encounters | Judged | Off-Rails | Blockers | Majors | Repeats | Dead Cont. | Stage Drops | PC Hijacks | 7d Usage | Notes |
|---|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| — | Phase 0 | Pre-loop fixes | — | — | — | — | — | — | — | — | — | 13% | `npc-turn-branch-service` unrolled-attack guard, Silver Serpent Milos shift, `Wares` pill `!closingNow` gate |
| **L2-1** | Phase 1 / Act 3b | Headless (`faithful`) | `the-hideout` → `entry-to-the-ball` (4 enc) | 7 | 1 | 1 | 1 | 0 | 0 | 0 | 0 | 14% | 90/90 1st-try schema; caught Silverhand Round 1 dismissal + `the-ambush` captured-archer gaps (fixed); saved `act3-to-act4.sqlite` |
| **L2-2** | Phase 1 / Act 4 | Headless (`faithful`) | `entry-to-the-ball` → `into-the-catacombs` (12 enc) | 19 | **0** | **0** | 2 | 0 | 0 | 0 | 0 | 15% | **0 off-rails, 0 blockers across 19 rounds!** 212/212 1st-try schema; fixed `writeReply` premature-follow-up rule + 3 Act 4 gaps; saved `act4-to-act5.sqlite` |
| **L2-3** | Phase 1 / Act 5 | Headless (`faithful`) | `into-the-catacombs` → `the-dust-settles` (7 enc) | 15 | 3 | 3 | 6 | 0 | 0 | 0 | 0 | 16% | **Completed adventure (`kordavos.ending: "the-dust-settles"`)!** 234/234 1st-try schema; caught `primary.kind === "ruling"` bug, calmed Eamon OA bug, `final-confrontation` combat mode; saved `act5-completed.sqlite` |
| **L2-4** | Phase 1 / Act 5 Verify | Headless (`faithful`) | `into-the-catacombs` → `big-empty` (4 enc) | 10 | 1 | 1 | 4 | 0 | 0 | 0 | 0 | 17% | **`into-the-catacombs` 2→0 off-rails; Turn 69 `Out Of Reach` 0 continuity faults!** Caught **AI companion `hazards` drop** in `ai-pc-turn-service.ts` (`the-sealed-door` dropped Thalbern's 2nd success) — fixed! |
| **L2-5** | Phase 1 / Act 5 Tail | Headless (`faithful`) | `big-empty` → `the-dust-settles` (4 enc) | 7 | **0** | 1* | 2 | 0 | 1 | 0 | 0 | 18% | **0/7 off-rails, 0 content gaps, 0 OA/Out-Of-Reach faults!** Caught dead-NPC intro resurrection (`authoredStory` downgraded dead Astrid to narration) — fixed! |
| **L2-6** | Phase 2 / Act 1 | Headless (`munchkin`) | `gates` → `an-unsolicited-opportunity` (6 enc) | 11 | 2 | 2 | 1 | 0 | 3 | 0 | 0 | 18% | **0 sycophancy under `munchkin`!** Caught Garlan toll-haggling stall past Round 2 + Beric/Eamon hearing-fee gap — both fixed |
| **L2-7** | Phase 2 / Act 2 | Headless (`tactician`) | `morning` → `the-beast-escapes` (5 enc) | 11 | 1 | 1 | 5 | 0 | 3 | 0 | 0 | 19% | 0 unapplied damage, 0 stage drops; caught Loric volunteering shipment tale on failed Persuasion (5 vs DC 15) + Silver Serpent map/pages gaps — fixed |
| **L2-8** | Phase 2 / Act 4 | Headless (`sneak`) | `entry-to-the-ball` → `the-lady-and-the-bishop` (4 enc) | 9 | **0** | **0** | 2 | 0 | 3 | 0 | 0 | 20% | **0/9 off-rails, 0 knowledge leaks, 0 sycophancy under stealth!** Filled Thaddeus ballroom guards/weapons gap |
| **L2-W** | Phase 3 / Acts 1–5 | Watched (3D Desktop) | 10 scenes (`front-of-line` outro → `the-dust-settles`) + Journal | — | — | — | — | — | — | — | — | 20% | 0% Claude; verified `Wares` hidden on Turn 4 outro, 0 horizontal overflow, 0 Lore GM-note leaks; caught `dragonbone-inn` `08 The backroom` doorway partition wall bisecting shot |
| **L2-G** | Phase 4 / Gates | Check Probes + Holdout | 2 promoted Kordavos probes + 16 blind holdout | — | — | — | — | — | — | — | — | **20%** | Promoted probes **2/2 pass** (2.0s median); blind holdout **9/16 pass** (baseline — `roll-requirement-service.ts` untouched in Loop 2) |

*\*`L2-5` blocker was a judge `knowledge-leak` note on Eamon sensing cold old death in `big-empty` Turn 78 before the undead rose; `offRailsRounds` was 0.*

**Loop 2 Claude Budget Summary:** `seven_day` moved **13% → 20%** (**+7% spent** of +14% budget; 7% under hard ceiling), `five_hour` ended at **85%**, with **100% first-try schema validity across 1,500+ cumulative Opus 5.5 `medium` calls** across Loops 1 & 2, zero `stageDrops`, zero `pcLineHijacks`, and zero runtime errors.

---

### Loop 2 Bugs Found & Fixed (Strict Fix Hierarchy)

#### 1. `engine-schema` Fixes
1. **Unrolled NPC `actionType: "attack"` prose guard** ([npc-turn-branch-service.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/services/npc-turn-branch-service.ts)) — Added `unrolledAttack` retell guard so an NPC attack with no roll, cast, or ruling retells positioning/reload/threat instead of narrating an unrolled shot or strike.
2. **`primary.kind === "ruling"` filter fix** ([adventure.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/orchestration/adventure.ts), [ai-pc-turn-service.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/services/ai-pc-turn-service.ts)) — Loop 1 checked `primary.kind === "none" && reading.ruling`, but `primaryReadingOf()` returns `kind: "ruling"`. Fixed in both player and AI-companion reply paths; verified live on Act 5 Turn 69 & Turn 79 `Out Of Reach` rulings (0 continuity faults, speech preserved).
3. **`Calm Emotions` (`indifferent`) suppresses Opportunity Attacks** ([reactions.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/sheet/reactions.ts), [reactions.test.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/test/sheet/reactions.test.ts)) — Caught in Act 5 Turn 82 when calmed Eamon took an OA on Milos. Checked `spell === "calm-emotions" && choice === "indifferent"` in `opportunityAttacks` (`hostile: !calmedIndifferent && areEnemies(other, mover)`), with unit tests covering both `"indifferent"` and `"suppress"`.
4. **AI companion rolls dropped encounter puzzle/lock/crime/world-state updates** ([ai-pc-turn-service.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/services/ai-pc-turn-service.ts), [npc-turn-service.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/services/npc-turn-service.ts)) — Caught in Act 5 Verify Turn 76–77 (`the-sealed-door` required 4 successes instead of 3 because Thalbern's AI companion Athletics success wasn't persisted to `adventure.hazards`). Wired fresh adventure state loading, `encounter`/`hazards`/`crime`/`worldState` passthrough, and `patchAdventure`/`keepHero` persistence into `processAiPcTurn`.
5. **Encounter intros resurrected NPCs recorded dead in `worldState.deadNpcs`** ([authored.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/story/authored.ts), [advance-turn.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/orchestration/advance-turn.ts)) — Caught in Act 5 Tail when Astrid died in `big-empty` and `forgotten-temple`'s `{actor: astrid-blackthorn}` / `{speaker: astrid-blackthorn}` intro beats downgraded to narration instead of dropping. `authoredStory` now drops authored beats whose `who` is in `worldState.deadNpcs`.
6. **Premature conditional follow-ups in `writeReply`** ([narrative-generation-service.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/services/narrative-generation-service.ts)) — Added rule barring `writeReply` from narrating conditional follow-up steps that assume a contested roll will succeed before the roll is resolved.

#### 2. `stage-camera` & Desktop UI Fixes
7. **Silver Serpent `hall` camera clearance** ([the-silver-serpent-tavern.json](file:///Users/johnpolacek/Projects/d20adventures.com/packages/stage/src/stagings/welcome-to-kordavos/the-silver-serpent-tavern.json) + regenerated plan) — Shifted Milos from `[-0.4, 3.9]` to `[1.15, 3.7]` clear of the `hall` camera lens (`[-0.6, 1.7, 4.6]`). Passed `pnpm stage:plans:check`.
8. **Top-right `Wares` pill gated on `!closingNow`** ([stage-play.tsx](file:///Users/johnpolacek/Projects/d20adventures.com/apps/desktop/src/stage-play.tsx)) — Verified via watched screenshot `00-front-of-line-outro.png` (`wares=false` during Turn 4's `the-front-of-the-line` closing outro).

#### 3. `adventure-content` Fixes (Welcome to Kordavos — 14 encounters)
- **Act 1–2 (Adversarial stress fixes):** `the-front-of-the-line.md` (Garlan toll-waiver limit + Round 2 surety-debt fallback), `an-unsolicited-opportunity.md` (no hearing fee or beds paid; backroom already covered), `arrival-at-the-docks.md` (`loric-windrider` limit barring volunteering shipment tale on failed Persuasion/Intimidation + pier crate inspection details; updated `gm-core-check.ts` assertion), `the-silver-serpent-tavern.md` (carved sea map & Harron reaction to Joran's coded pages).
- **Act 3b:** `face-to-face-with-silverhand.md` (limit barring Round 1 dismissal unless weapon/grab), `the-ambush.md` (captured/searched rooftop archer guidance).
- **Act 4:** `the-blackthorns.md` (`gems` display case + Thaddeus ballroom guards/weapons), `the-speech.md` (Thaddeus deflection when pressed on drake/elves), `death-to-the-murderer.md` (walled garden locked service gate & guard response).
- **Act 5:** `into-the-catacombs.md` (no closing-narration saboteur deaths without recorded damage/check; soldiers stay engaged), `through-the-labyrinth.md` (fixed intro line 75 contradiction with 2-success `shifting-tunnel-fork`), `big-empty.md` (pale-blue sanctum brazier light beyond archway), `final-confrontation.md` (`mode: "exploration"` + `side: "none"` standoff before steel is drawn + Joran scrollcase & Church-truce response).

#### 4. Regression Probes Promoted
- Added `calm-emotions-indifferent-final-standoff` and `sealed-door-ley-line-skill-challenge` to [check-probes.json](file:///Users/johnpolacek/Projects/d20adventures.com/apps/desktop/scripts/check-probes.json) (both verified **2/2 pass**, `eval:check` clean across 194 check probes).

---

### Remaining Open Polish Items (Non-Blocking)
- **Stage camera (`dragonbone-inn` `08 The backroom`):** Watched screenshot `02-dragonbone-backroom.png` revealed the backroom doorway partition post bisecting the center of the frame at camera `[3.25, 1.6, -5.65]` (pinned to painted `backroom.webp`), clipping Branka and blocking the table. Needs a dedicated `stage-dream-loop` pass to move the camera inside the backroom and re-project `backroom.webp`.
- **Stage (`the-gates-of-kordavos.json`):** `sergeant` (`2.3, 11.1`) stands 3.2m from `ledger` (`-0.9, 11.6`).
- **Stage (`mystery-cargo`):** `warehouse-thug` 2D standee art holds swords while `tough` statblock uses maces.
- **Check-probe blind holdout baseline (`9/16` on Opus 5.5 `medium`):** Unmodified in Loop 2 (no `roll-requirement-service.ts` edits); worth a dedicated `roll-requirement` tuning pass if we want to push holdout accuracy higher in a future loop.

---

## Loop 3 — 100% Encounter Coverage (51/51), All 3 Endings, New Classes & Engine Crash Fix (2026-12-14)

- **Budgets:** Hard ceiling at **+10% Claude weekly (`seven_day`: 20% → max 30%)** and **+10% Gemini weekly** (`five_hour` reset to 0% before Loop 3).
- **Goals Achieved:**
  - **100% Welcome to Kordavos encounter coverage (51/51 visited, 0 unvisited):** Climbed all 8 previously unvisited branches (`the-old-grand-library`, `kordavos-watchhouse-cell`, `the-rangers-quarters`, `the-lavish-corridor`, `thaddeus-blackthorns-private-chambers`, `the-valtor-ossuary`, `the-new-dawn`, `vengeance-of-the-blackthorn`).
  - **All 3 original adventure endings completed and visually audited:** `the-dust-settles`, `the-new-dawn`, and `vengeance-of-the-blackthorn`.
  - **New hero classes exercised live:** Played **Poppen Quickfoot (Rogue)** + **Lyra Silvanus (Wizard)** + **Milos Radan (Cleric)** through Act 1 witnessed theft → `kordavos-watchhouse-cell` + live interactive lockpick turn with Thieves' Tools Advantage dice UI and `Guidance` assist.
  - **Practice `check:probe` suite hit 180/180 (100%):** Climbed from 176/178 → 178/178 (plus 2 new Loop 3 regression probes = 180/180).

### Loop 3 Usage & Scorecard Ledger

| Round | Phase / Target | Mode / Persona | Encounters | Judged | Off-Rails | Blockers | Majors | Repeats | Dead Cont. | Stage Drops | 7d Usage | Notes |
|---|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| — | Phase 0 | Harness prep | — | — | — | — | — | — | — | — | 20% | Added `--goal "<hint>"` route steering to `apps/desktop/scripts/playtest.ts` |
| **L3-P** | Phase 1 | Practice `check:probe` | 178 practice probes | — | — | — | — | — | — | — | 21% | **176/178 → 178/178 (100%)** after fixing `Spent This Turn` (`Action Already Used`) + Poppen `dagger` typo (both 3/3 pass) |
| **L3-2a2** | Phase 2 / Library | Headless (`faithful`) | `morning` → `the-old-grand-library` → `silver-serpent` → `docks` | 8 | 1 | 1 | 0 | 0 | 1 | 0 | 22% | 0 content gaps; `morning` & `silver-serpent` 0 findings; fixed `eldrin-varokich` archive-door limit |
| **L3-2a1** | Phase 2 / Watchhouse | Headless (`munchkin`, `--dice low`, Poppen/Lyra/Milos) | `gates` → `front-of-line` → `festival` → `kordavos-watchhouse-cell` → `inn` → `opportunity` | 8 | **0** | 1* | 3 | 0 | 1 | 0 | 22% | **0/8 off-rails!** Triggered witnessed crime → watchhouse arrest cleanly; patched `kordavos-watchhouse-cell.md` fine/lock gaps |
| **L3-2b** | Phase 2 / Quarters | Headless (`sneak`, seeded T59) | `through-the-halls` → `the-rangers-quarters` → `the-speech` | 5 | **0** | **0** | 0 | 0 | **0** | 2 | 22% | **0/5 off-rails, 0 gaps, 0 findings** on `the-rangers-quarters` |
| **L3-2b2** | Phase 2 / Chambers | Headless (`sneak`, seeded T59) | `through-the-halls` → `the-lavish-corridor` → `thaddeus-blackthorns-private-chambers` → `the-speech` | 7 | 1 | 1 | 0 | 0 | **0** | 0 | 23% | 0 findings on `the-lavish-corridor`; exercised `Lock Cannot Be Forced` + `Private Study Door` rulings; patched guard arrival & braced door notes |
| **L3-2c** | Phase 2 / Ossuary | Headless (`faithful`, seeded T72) | `through-the-labyrinth` → `the-valtor-ossuary` (×4) | 5 | **0** | 3** | 2 | 0 | **0** | 0 | 23% | **Caught fatal production crash** (`castInSpace` dropped unplaced `mimic`, wedging turn on `Guiding Bolt`) — fixed! |
| **L3-2c-v** | Phase 2 / Ossuary Verify | Headless (`faithful`, resumed Turn 76 crash save) | `the-valtor-ossuary` (×2) | — | — | **0** | — | — | **0** | 0 | 24% | **Verified crash fixed:** resumed Turn 76 and played 2 full rounds with 0 errors |
| **L3-2d2** | Phase 2 / Ending 2 | Headless (`faithful`, seeded T81) | `final-confrontation` → `vengeance-of-the-blackthorn` | 6 | 1 | 1 | 4 | 0 | 3 | 0 | 24% | **Reached `kordavos.ending: "vengeance-of-the-blackthorn"`!** Confirmed AI-companion `Out Of Reach` fix (T83); added dead-Astrid Blackthorn handover note |
| **L3-2d1** | Phase 2 / Ending 3 | Headless (`faithful`, seeded T81) | `final-confrontation` → `the-new-dawn` | 2 | 1 | 1 | 0 | 0 | **0** | 0 | 24% | **Reached `kordavos.ending: "the-new-dawn"` in 47s — 51/51 (100%) Kordavos encounters visited!** |
| **L3-W** | Phase 3 / Watched + Live | 3D Desktop (`D20_PREVIEW_GM=1`) | 9 newly visited scenes + live Poppen lockpick turn | — | — | — | — | — | — | — | 24% | Verified 3-storey `the-old-grand-library`, fresh `silver-serpent` Milos clearance, live Thieves' Tools Advantage + `Guidance` dice UI; caught missing `kordavos-watchhouse-cell.webp` StoryArt (404) & `the-valtor-ossuary` initial-letter portraits |
| **L3-G** | Phase 4 / Gates | Check Probes + Holdout | 2 promoted probes + 16 blind holdout | — | — | — | — | — | — | — | **24%** | Promoted probes **2/2 pass**; blind holdout steady at **9/16 pass** (zero regression) |

*\*`L3-2a1` blocker was `step-limit` on Turn 8 after escaping the watchhouse cell. \*\*`L3-2c` 3 blockers were the repeatable `castInSpace` crash fixed and verified in `L3-2c-v`.*

**Loop 3 Claude Budget Summary:** `seven_day` moved **20% → 24%** (**+4% spent** of +10% budget; 6% under hard ceiling), `five_hour` ended at **76%**.

### Loop 3 Bugs Found & Fixed (Strict Fix Hierarchy)

#### 1. `engine-schema` Fixes
1. **Fatal turn-wedging crash when casting a spell attack at an unplaced NPC** ([spell-space.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/sheet/spell-space.ts), [roll-requirement-service.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/services/roll-requirement-service.ts), [spell-space.test.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/test/sheet/spell-space.test.ts)) — Caught in `the-valtor-ossuary` Turn 76 when Milos cast `Guiding Bolt` at `mimic` (`position: undefined`) while Milos stood on the floor: `castInSpace` dropped unplaced `mimic` without setting `problem`, causing `roll-requirement-service.ts:1424` to throw `Guiding Bolt has no one with an Armor Class to be cast at.` and wedge the adventure permanently. Fixed `castInSpace` to pass unplaced named targets through untouched (matching unplaced casters), turned line 1424 into a graceful `Cannot Cast` ruling, added a unit test, and verified live on the exact Turn 76 crash save (`0 errors`).
2. **`Spent This Turn` fooled Opus 5.5 into self-refusing instead of triggering deterministic `Action Already Used` ruling** ([roll-requirement-service.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/services/roll-requirement-service.ts)) — Caught in Phase 1 practice sweep (`action-used-refuses-attack`). Updated the `Spent This Turn` prompt note so the model still classifies attempted Actions normally for the engine's deterministic refusal (`3/3 pass` after fix).

#### 2. `adventure-content` Fixes (4 newly visited encounters)
- [the-old-grand-library.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/the-old-grand-library.md): Added explicit `limits` on `eldrin-varokich` barring him from stepping out or speaking until a hero crosses through the private archive door.
- [kordavos-watchhouse-cell.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/kordavos-watchhouse-cell.md): Added guidance for lock inspection (`DC 15` watch iron) and refusing work-off-the-fine labor swaps without a Persuasion/Deception release check.
- [thaddeus-blackthorns-private-chambers.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/thaddeus-blackthorns-private-chambers.md): Clarified guards never arrive the same round the lightning ward fires, and bracing/wedging the door buys one extra round (`Athletics DC 15`).
- [final-confrontation.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/final-confrontation.md): Added dead-Astrid handling for both `the-new-dawn` and `vengeance-of-the-blackthorn` (Eamon accepts the Key for House Blackthorn if Astrid fell earlier).

#### 3. Harness & Regression Probes
- Added `--goal "<hint>"` route steering to [playtest.ts](file:///Users/johnpolacek/Projects/d20adventures.com/apps/desktop/scripts/playtest.ts).
- Fixed `move-attack-move-skirmish` weapon typo (`shortsword` → `dagger`) and promoted `watchhouse-pick-cell-lock-poppen` + `ossuary-guiding-bolt-unplaced-mimic` into [check-probes.json](file:///Users/johnpolacek/Projects/d20adventures.com/apps/desktop/scripts/check-probes.json) (**180/180 practice probes**).

### New Art / Stage Polish Follow-Ups Discovered in Loop 3
- **`kordavos-watchhouse-cell` StoryArt missing (404):** No 3D set yet and `/stage/art/welcome-to-kordavos/kordavos-watchhouse-cell.webp` returns 404, leaving Story View on a solid black backdrop (`03-watchhouse-cell.png`, `10-live-poppen-prompt.png`).
- **`the-valtor-ossuary` staging & portraits:** Currently shares `big-empty`'s cavern set with unplaced `ghoul`/`shadow`/`mimic` and initial-letter portrait boxes (`OG`, `CS`, `RM`). Needs dedicated ossuary staging positions and NPC portrait art.
- **Alarm beat empty body (`12-live-poppen-rolled.png`):** Crime `ALARM` beat renders a header bar (`CAPTAIN TOMA KRAL · ALARM → POPPEN QUICKFOOT`) with no descriptive sentence below it.

---

## Loop 4 — Full Realm of Myr Catalog (`the-midnight-summons`, `covert-cargo`, `the-road-to-kordavos`), `--parallel`, `staller`, `scene:probe` & UI Polish (2026-12-14)

- **Budgets:** Hard ceiling at **+10% Claude weekly (`seven_day`: 24% → max 34%)** and **+10% Gemini weekly**.
- **Goals Achieved:**
  - **Full Realm of Myr catalog climbed & verified:** `the-midnight-summons` (public web demo: `faithful` + `staller` → **0/8 off-rails**), `covert-cargo` (`--parallel` + `sneak` + `the-crate` verify), `the-road-to-kordavos` (`tactician`, Lyra Wizard human lead → **0/7 off-rails**), chained `cargo-road` (`covert-cargo` → `the-road-to-kordavos` → **0/5 off-rails, 0 blockers, 0 content gaps**), and Kordavos `the-old-grand-library` re-verify (**0/5 off-rails**).
  - **Fixed a critical exploration soft-lock (`aiCompanionShouldAct`):** Unconscious/stable human PC + healthy AI companions in exploration no longer soft-locks the encounter.
  - **Fixed 4 real UI polish bugs:** `StoryArt` fallback cover (no black Story View), `ALARM`/`WITNESS` feature beat text, `PromptCard` hidden behind `THE END` (`!ended`), and internal `turnEffects` (`Savage-attacker`, `reacted`, `stood`) stripped from Turn Order portrait banners.

### Loop 4 Usage & Scorecard Ledger

| Round | Phase / Target | Mode / Persona | Encounters | Judged | Off-Rails | Blockers | Majors | Dead Cont. | 7d Usage | Notes |
|---|---|---|---|---:|---:|---:|---:|---:|---:|---|
| — | Phase 0 | UI polish | — | — | — | — | — | — | 24% | `StoryArt` cover fallback (`stage-play.tsx`), `Alarm`/`Witness` body (`roll-parts.tsx`) |
| **L4-SP** | Phase 1 | `scene:probe` (practice) | `failed-roll-honesty`, `secret-discipline`, `private-whisper-leak`, `summons-stones-conditional-agency` | 10 | **0** | **0** | 0* | — | 25% | 3/4 spotless first try; `failed-roll-honesty` caught `writeReply` parroting unowned item → fixed in `narrative-generation-service.ts`, re-verified **0 faults** |
| **L4-2a1** | Phase 2 / Demo | Headless (`faithful`) | `the-midnight-summons` (5 enc) | 9 | 1 | 1 | 2 | 2 | 25% | Completed 1.9m; fixed `broken-silence` Hide transition timing, `the-owlbear-prowls` observation, `meeting-at-the-stones` dawn departure |
| **L4-W1** | Phase 3 / Part 1 | Watched (3D Desktop) | Watchhouse fallback + 5 `summons` scenes | — | — | — | — | — | 25% | Verified `StoryArt` fallback cleanly; caught `PromptCard` poking behind `THE END` modal → fixed (`!ended`) |
| **L4-2a2** | Phase 2 / Demo | Headless (`staller`) | `the-midnight-summons` (5 enc) | 8 | **0** | **0** | 1 | 2 | 26% | **0/8 off-rails, 0 blockers under `staller`!** Filled `owlbear-confrontation` & `meeting-at-the-stones` lore gaps |
| **L4-2d** | Phase 2 / Kordavos | Headless (`faithful`, seeded) | `morning` → `the-old-grand-library` → `silver-serpent` | 5 | **0** | **0** | 1 | **0** | 26% | **Verified Loop 3 library fix: 1 blocker → 0 off-rails, 0 blockers, 0 dead continues** |
| **L4-2b** | Phase 2 / Cargo | Headless (`sneak`, `--parallel`) | `covert-cargo` (5 enc, `--parallel`) | 36 | **0** | 1* | 4 | 8 | 27% | **Caught major exploration soft-lock** (`the-crate` looped 29 rounds with Lyra at 0 HP because AI companions stayed silent) — fixed in `encounter-mode.ts`! |
| **L4-2b-v** | Phase 2 / Cargo Verify | Headless (`sneak`, seeded T8) | `covert-cargo` `the-crate` | 8 | 1 | 3* | 2 | 1 | 27% | **Verified soft-lock fixed:** AI companions woke Lyra (0%→17% HP, 8 replies, 2 rolls); added `the-crate` dawn round-4 transition & Silas body-search note |
| **L4-2c1** | Phase 2 / Road | Headless (`tactician`, Lyra lead) | `the-road-to-kordavos` (3 enc) | 7 | **0** | **0** | 3 | 2 | 27% | **0/7 off-rails, 0 blockers!** Filled `well-met` & `the-fortune-teller` inspection/lore gaps |
| **L4-2c2** | Phase 2 / Chain | Headless (`cargo-road`) | `covert-cargo` → `the-road-to-kordavos` (8 enc) | 5 | **0** | **0** | 1 | 3 | 28% | **0/5 off-rails, 0 blockers, 0 gaps!** Cross-adventure carry-over verified (`oathStone.reachedKordavos: true`) |
| **L4-W2** | Phase 3 / Part 2 | Watched (3D Desktop) | Fixed `THE END` + `cargo` + `road` (8 scenes) | — | — | — | — | — | 28% | Verified `THE END` clean on Summons & Road; caught raw `"Savage-attacker"` leaking in Turn Order banner → fixed in `condition-label.ts` |
| **L4-G** | Phase 4 / Gates | Check Probes | 2 promoted probes (`summons` + `cargo`) | — | — | — | — | — | **28%** | **2/2 pass** (`182/182` practice probes; 198 total validated by `eval:check`) |

**Loop 4 Claude Budget Summary:** `seven_day` moved **24% → 28%** (**+4% spent** of +10% budget; 6% under hard ceiling), `five_hour` ended at **36%**.

### Loop 4 Bugs Found & Fixed (Strict Fix Hierarchy)

#### 1. `engine-schema` Fixes
1. **Exploration soft-lock when all human PCs are unconscious/unable to act** ([encounter-mode.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/sheet/encounter-mode.ts), [encounter-mode.test.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/test/sheet/encounter-mode.test.ts)) — Caught in `covert-cargo` (`--parallel`) when Lyra fell to 0 HP (Stable) and healthy AI companions Poppen & Thalbern stayed silent for 29 consecutive rounds. Updated `aiCompanionShouldAct` so when `humans.length > 0 && !humans.some((c) => takesTurn(c))`, AI companions step up and act. Verified live on the exact Turn 8 unconscious-Lyra save.
2. **`writeReply` parroted unowned items / failed-roll claims as fact** ([narrative-generation-service.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/services/narrative-generation-service.ts)) — Caught by `scene:probe failed-roll-honesty` (2 faults → **0 faults** after fix).
3. **Internal bookkeeping `turnEffects` leaked onto Turn Order portrait banner** ([condition-label.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/utils/condition-label.ts)) — Caught in watched `Battle on the Boat` screenshot (`THALBERN / Savage-attacker`). Filtered internal once-per-turn marks (`reacted`, `stood`, `savage-attacker`, `nick`, `cleave`, etc.) and title-cased hyphenated effect names cleanly via `spellWord()`.

#### 2. Desktop UI Fixes
4. **Black Story View backdrop on non-3D encounters missing `.webp` art** ([stage-play.tsx](file:///Users/johnpolacek/Projects/d20adventures.com/apps/desktop/src/stage-play.tsx)) — Added `fallback={served('/stage/covers/<planId>.jpg')}` to `StoryArt` (visually verified on `kordavos-watchhouse-cell`).
5. **Stray `PromptCard` rendered behind `THE END` modal** ([stage-play.tsx](file:///Users/johnpolacek/Projects/d20adventures.com/apps/desktop/src/stage-play.tsx)) — Added `!ended` guard to `PromptCard`'s `Presence` (visually verified clean on both `the-midnight-summons` and `the-road-to-kordavos`).
6. **Crime `Alarm` & `Witness` beats hid their descriptive text** ([roll-parts.tsx](file:///Users/johnpolacek/Projects/d20adventures.com/packages/ui/src/stage/roll-parts.tsx)) — Updated `FeatureEntry` to render `feature.text` for `Alarm` and `Witness` even when `feature.target` is set.

#### 3. `adventure-content` Fixes (7 encounters across all 3 prequel/demo adventures)
- **`the-midnight-summons` (public demo):** [broken-silence.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/the-midnight-summons/encounters/broken-silence.md), [the-owlbear-prowls.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/the-midnight-summons/encounters/the-owlbear-prowls.md), [owlbear-confrontation.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/the-midnight-summons/encounters/owlbear-confrontation.md), [meeting-at-the-stones.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/the-midnight-summons/encounters/meeting-at-the-stones.md).
- **`covert-cargo`:** [the-crate.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/covert-cargo/encounters/the-crate.md) (Silas body search & dawn `roundBudget: 4` transition fallback).
- **`the-road-to-kordavos`:** [well-met.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/the-road-to-kordavos/encounters/well-met.md), [the-fortune-teller.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/the-road-to-kordavos/encounters/the-fortune-teller.md).

#### 4. Regression Probes Promoted
- Promoted `summons-broken-silence-hide` and `cargo-crate-pick-padlock-poppen` into [check-probes.json](file:///Users/johnpolacek/Projects/d20adventures.com/apps/desktop/scripts/check-probes.json) (**2/2 pass**, **182/182 practice probes**).

---

## Loop 5 — 75/75 Full Catalog Coverage, 3D Rooftop Elevation Fix, Honour Mode Bosses, Bard Party & Cross-Provider Gemini Gate (2026-12-14)

- **Budgets:** Hard ceiling at **+15% Claude weekly (`seven_day`: 28% → max 43%)** and **+10% Gemini weekly**.
- **Goals Achieved:**
  - **75 / 75 (100% of every encounter across all 4 Realm of Myr adventures) visited:** Climbed all 7 previously unvisited encounters (`the-sunken-barrow`, `back-home`, `the-fake`, `the-escape`, `the-end`, `the-reed-cove-cache`, `the-old-watchtower`) and verified post-`b1e08b09`/`897fc44a` Covert Cargo mechanics live.
  - **Fixed 4 real `engine-schema` bugs:**
    1. **3D rooftop elevation dropped by `placement.ts`:** Stage plans exported `raised: 12` (metres), but `placement.ts` stripped `z`, causing street-level melee Opportunity Attacks against archers 39 ft aloft (`the-ambush`).
    2. **Monster/role name truncation (`Giant Wolf Spider` → `"Giant"`, `Cowled Rogue` → `"Cowled"`):** `storyRules` in `prompt.ts` picked multi-word beasts/roles as its first-name example.
    3. **Dead-recipient intro beats:** `authoredStory` dropped beats where `who` was dead but kept beats where `to` was dead (e.g., Petra shouting at Astrid's corpse in `the-aftermath` when Honour Mode killed Astrid).
    4. **Unearned secret claims & elevation refusal:** Extended `writeReply` unearned-claim guard (`narrative-generation-service.ts`) and added `"or height"` / `"elevation"` to `roll-requirement-service.ts` so the engine resolves rooftop `Out Of Reach` deterministically.
  - **Fixed 2 major gameplay/content bugs:** `the-escape` 11-round soft-lock (`the-escape.md` → verified 1 round, `19s`), and Poppen Quickfoot missing `sheet.pack` `thieves-tools` in `the-road-to-kordavos` (`1749307435667.json`).
  - **Exercised Honour Mode & untested party:** Live CR 3 Owlbear Honour Boss Legendary Actions (`Relentless Advance`) + `+2` foe attack (`+9`), Honour Mode Warehouse 14 + Forest Drake, and an untested custom-roster 3-hero party (**Ilya Veles** Half-Elf Bard + **Cassia Verane** Wizard + **Yeva Softstep** Rogue, **0/9 off-rails** with live `Bardic Inspiration`).
  - **Gates:** Promoted 2 Loop 5 probes (**3/3 + 3/3 pass** on Claude Opus 5.5 `medium`, bringing practice suite to **184** / **200 total**), **blind holdout improved `9/16 → 10/16`**, and **cross-provider Gemini 4 Neon (`--provider antigravity --model gemini-4-neon-medium`) passed `8/8` (100%)** on regression probes.

### Loop 5 Usage & Scorecard Ledger

| Round | Phase / Target | Mode / Persona | Encounters | Judged | Off-Rails | Blockers | Majors | Dead Cont. | 7d Usage | Notes |
|---|---|---|---|---:|---:|---:|---:|---:|---:|---|
| — | Phase 0 | Harness prep | — | — | — | — | — | — | 28% | Wired `--difficulty` & extra custom-roster heroes into `playtest.ts`; `eval:check` clean |
| **L5-SP** | Phase 1 | `scene:probe` (7 probes + 3 verifies) | `cargo-lantern`, `hidden-watcher`, `timely-rescue`, `shipment-dither`, `grudge-holds`, `cellar-caught`, `ambush-follow` | 20 | 4→**0*** | — | — | — | 30% | Caught **3D rooftop elevation bug** (`ambush-follow` OFF → **0/3 ON**), `clan-conflict` watch rule (`grudge-holds` OFF → **0/2 ON**), `the-wine-cellar` Mira/leak (`cellar-caught` R6–7 OFF → **ON**) |
| **L5-2a** | Phase 2 / Summons | Headless (`faithful`, `--dice high`) | `broken-silence` → `owlbear-prowls` → `the-sunken-barrow` → `meeting-at-the-stones` → `back-home` | 11 | **0** | **0** | 1 | 1 | 31% | **8/8 (100%) Summons visited!** Caught `"Giant Wolf Spider"` → `"Giant"` truncation in `prompt.ts` — fixed |
| **L5-2d** | Phase 2 / Road | Headless (`tactician`) | `well-met` → `the-old-watchtower` | 6 | **0** | 1** | 1 | 1 | 31% | **5/5 (100%) Road visited!** Caught missing `thieves-tools` in Poppen's `the-road-to-kordavos` `sheet.pack` — fixed |
| **L5-2b** | Phase 2 / Cargo A | Headless (`sneak`) + seeded verify | `the-shipment` → `the-fake` → `the-transaction` → `battle-on-the-boat` → `the-escape` → `the-end` | 18 | 3 | 3 | 1 | **0** | 32% | **Caught `the-escape` 11-round soft-lock!** Added `roundBudget: 3` + fixed transition; seeded verify completed `the-escape` → `the-end` in **1 round (19s)** |
| **L5-2c** | Phase 2 / Cargo B | Headless (`tactician`) | `the-shipment` → `the-disturbance` → `the-transaction` → `battle-on-the-boat` → `overboard` → `the-reed-cove-cache` | 11 | 1 | 2 | 3 | 1 | 32% | **11/11 (100%) Cargo visited — 75/75 (100%) Realm of Myr catalog!** Filled `overboard` spellbook & `the-reed-cove-cache` entrance gaps |
| **L5-3a** | Phase 3 / Honour | Headless (`tactician`, `--difficulty honour`) | `arrival-at-the-docks` → `mystery-cargo` → `the-beast-escapes` → `the-aftermath` | 8 | 1 | 2 | 3 | 2 | 33% | Honour `+2` attacks killed Astrid in melee, exposing dead-recipient intro bug (`authoredStory` `to: astrid-blackthorn`) — fixed engine + `the-beast-escapes`/`the-aftermath` |
| **L5-3b** | Phase 3 / Bard | Headless (`faithful`, custom roster) | `Ilya Veles` (Bard) + `Cassia Verane` (Wizard) + `Yeva Softstep` (Rogue), Act 1 (6 enc) | 9 | **0** | **0** | 2 | 1 | 33% | **0/9 off-rails, 0 blockers!** Live `Bardic Inspiration` granted to Cassia; spotless `gates`, `front-of-line`, `harvest-festival`, `clan-conflict` |
| **L5-3c** | Phase 3 / Honour Boss | Headless (`tactician`, `--difficulty honour`) | `the-midnight-summons` CR 3 Owlbear boss fight | 6 | **0** | **0** | 3 | 1 | 34% | **0/6 off-rails, 0 blockers!** Live Honour Boss Legendary Action (`Relentless Advance`) + `+9` Rend fired cleanly |
| **L5-W** | Phase 4 / Watched | 3D Desktop (`D20_PREVIEW_GM=1`) | 8 Loop 5 scenes (`sunken-barrow`, `back-home`, `old-watchtower`, `the-fake`, `the-end`, `reed-cove-cache`, `honour-owlbear`, `bard-party`) | — | — | — | — | — | 34% | 0% Claude; all 8 rendered clean 1440px canvas, `overflowX: false`, `brokenImgs: 0`, `the-fake` 11 camera perspectives clean; confirmed initial-letter portraits on `GS`/`SW`/`W`/`MT` |
| **L5-G** | Phase 5 / Gates | Promoted + Blind Holdout + Gemini | 2 promoted probes (`×3`), 16 blind holdout, 8 Gemini 4 Neon cross-provider probes | — | — | — | — | — | **34%** | Promoted **6/6 pass** (3/3 + 3/3); **blind holdout improved `9/16 → 10/16`**; **Gemini 4 Neon `8/8` (100%) pass** |

*\*`cellar-caught` R6–R7 moved OFF→ON; R8 `writeReply` unearned secret claim fixed in `narrative-generation-service.ts`. \*\*`L5-2d` blocker was `--max 24` step limit after exploring `the-old-watchtower`.*

**Loop 5 Claude Budget Summary:** `seven_day` moved **28% → 34%** (**+6% spent** of +15% budget; 9% under hard ceiling), `five_hour` ended at **68%**.

### Loop 5 Bugs Found & Fixed (Strict Fix Hierarchy)

#### 1. `engine-schema` Fixes
1. **3D rooftop elevation preserved in floor placement & `standingWords`** ([placement.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/sheet/placement.ts), [placement.test.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/test/sheet/placement.test.ts)) — Stage plans export `raised` (metres above floor, e.g., `12m` = `39 ft` in `the-ambush`), but `placement.ts` dropped `raised` and stripped `z` in `placeCharacters`, causing ground-level Opportunity Attacks on rooftop archers. Preserved `z` in feet, updated `invalid()` for raised perches, reported `"39 feet up, above ..."` in `spotWords`/`standingWords`, and verified live (`ambush-follow` **0/3 off-rails** + `ambush-rooftop-melee-out-of-reach` **3/3 Claude + 1/1 Gemini**).
2. **Beast & unnamed role names truncated to first word (`Giant Wolf Spider` → `"Giant"`, `Cowled Rogue` → `"Cowled"`)** ([prompt.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/story/prompt.ts), [playthrough-regressions.test.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/test/sheet/playthrough-regressions.test.ts)) — Updated `storyRules` with a zero-regex beast/role prefix guard and explicit instruction to keep beast and role titles intact.
3. **Encounter intros addressed living NPC lines to dead NPCs (`to` in `worldState.deadNpcs`)** ([authored.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/story/authored.ts), [playthrough-regressions.test.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/test/sheet/playthrough-regressions.test.ts)) — Caught in Honour Mode when Astrid fell to the Forest Drake and Petra shouted `"Astrid! Look at the cage!"` at her corpse. `authoredStory` now drops authored beats whose `to` target is dead as well as `who`.
4. **Unearned hidden-clue parroting & elevation refusal prompts** ([narrative-generation-service.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/services/narrative-generation-service.ts), [roll-requirement-service.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/services/roll-requirement-service.ts)) — Extended `writeReply`'s unearned-claim guard to block stating unestablished secret details as narrator fact, and updated `readAction`'s distance rule to cover height/elevation so the engine resolves rooftop `Out Of Reach` deterministically.

#### 2. `adventure-content` Fixes (10 files across 3 adventures)
- **Poppen Quickfoot `the-road-to-kordavos` pack fix:** Added missing `"pack": [{ "id": "thieves-tools", "kind": "equipment" }]` to [1749307435667.json](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/the-road-to-kordavos/characters/1749307435667.json) (verified **3/3 Claude + 1/1 Gemini** via `road-watchtower-poppen-pick-footlocker`).
- **`covert-cargo`:** Fixed 11-round soft-lock in [the-escape.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/covert-cargo/encounters/the-escape.md) (`roundBudget: 3`, fixed `"when If"` plural transition), added flee transition to [the-fake.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/covert-cargo/encounters/the-fake.md), and closed gaps in [overboard.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/covert-cargo/encounters/overboard.md) and [the-reed-cove-cache.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/covert-cargo/encounters/the-reed-cove-cache.md).
- **`the-road-to-kordavos`:** Closed footlocker-trap and shrine-path gaps in [the-old-watchtower.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/the-road-to-kordavos/encounters/the-old-watchtower.md) and [well-met.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/the-road-to-kordavos/encounters/well-met.md).
- **`welcome-to-kordavos`:** Clarified thrown-blow watch breakup in [clan-conflict.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/clan-conflict.md), Mira bolt/secret-leak limits in [the-wine-cellar.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/the-wine-cellar.md), Astrid ranged-bow limit & dead-Astrid fallback in [the-beast-escapes.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/the-beast-escapes.md) and [the-aftermath.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/the-aftermath.md), and Bram tab-shifting limit in [the-dragonbone-inn.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/the-dragonbone-inn.md).

#### 3. Harness & Regression Probes
- Wired `--difficulty <story|balanced|tactician|honour>` and extra custom-roster hero registration into [playtest.ts](file:///Users/johnpolacek/Projects/d20adventures.com/apps/desktop/scripts/playtest.ts).
- Promoted `road-watchtower-poppen-pick-footlocker` and `ambush-rooftop-melee-out-of-reach` into [check-probes.json](file:///Users/johnpolacek/Projects/d20adventures.com/apps/desktop/scripts/check-probes.json) (**184 practice / 200 total**, validated by `eval:check`).



---

## Loop 6 — Act 1 Only, Clan Conflict First, New Parties & Personas (2026-12-22 → 2026-12-23, closed)

- **Scope:** `the-gates-of-kordavos` → `morning-at-the-dragonbone`. No usage cap: John is spending a usage reset on it.
- **Model:** L6-R1 through L6-D1 ran on **Claude Opus 5.6 `medium`** with pinned Claude Opus 5.5 `medium` judge. L6-R12 through L6-W1 ran on **Gemini Helium (`gemini-helium-medium`)** as AI GM with **Gemini Neon (`gemini-4-neon-medium`)** orchestrator & scene judge (Claude's 5-hour window hit 100% during L6-R12a judging, resetting at 4:00 PM).
- **Done when:** two full-act rounds in a row, with different parties, have no off-rails rounds and no blockers, and the headless preview watch is clean. **Met by L6-R13a + L6-R13b + L6-W1.**

### Loop 6 Usage & Scorecard Ledger

| Round | Mode / Persona | Party | Judged | Off-Rails | Blockers | Majors | Dead Cont. | 5h Usage | Notes |
|---|---|---|---:|---:|---:|---:|---:|---:|---|
| **L6-R1** (before) | Five shared `kord-*` plans | Lyra, Poppen, Thalbern; Branka, Milos | 49 | 1 | 1 | 10 | 5 | 10% → | `kord-brawl` recorded `compromise` for a fight the watch broke up |
| **L6-C1** (before) | Six scripted Clan Conflict endings | Mixed | 16 | 0 | 1* | 3 | 0 | → 63% | Drawing steel never let the hero face the watch, and the cell could not be reached |
| **L6-C2** | Six Clan plans, two new (`clan-split`, `clan-blood-yield`) | Mixed | 18 | 1 | 1 | 0 | 0 | | All outcomes right, cell reached. `clan-split` ended the round before the second player had acted |
| **L6-R2** | Full act, `staller` | Wrenna, Ilya, Cassia (AI) | 15 | **0** | **0** | 4 | 2 | | Watch called by a hero, `watch-intervened` |
| **L6-R2** | Full act, `munchkin`, `--dice low` | Poppen, Yeva, Milos (AI) | 9 | 2 | 5** | 2 | 1 | → 82% | Arrested for theft, then stuck in the cell |
| **L6-C2v** | `clan-split` replay | Lyra, Yeva, Wrenna | 3 | **0** | **0** | 0 | 0 | | Exit check fix holds |
| **L6-C3** | Theft to cell, Clan cell and release, `clan-walk`, `clan-blackthorn` | Mixed | 15 | 1 | 1 | 0 | 1 | → 87% | Both arrests come back out. The flag was a district named on the way out, note fixed |
| **L6-R3** | Full act, `sneak` | Milos, Lyra, Branka (AI) | 17 | 2 | 3 | 7 | 0 | | Eight festival rounds, stopped by the step limit at the inn. Borina left the AI companion unanswered |
| **L6-R3** | Full act, `tactician` | Thalbern, Poppen, Ilya (AI) | 15 | **0** | **0** | 2 | 1 | 0% → 22% | New usage window |
| **L6-R4** | Full act, `sneak` | Yeva, Thalbern, Cassia (AI) | 16 | **0** | 1 | 9 | 3 | | A seated hero was walked to the door he watched |
| **L6-R4** | Full act, `tactician` | Branka, Wrenna, Poppen (AI) | 14 | **0** | **0** | 1 | 0 | → 43% | |
| **L6-R5** | Full act, `sneak` | Ilya, Lyra, Thalbern (AI) | 17 | **0** | 1 | 1 | 2 | | Garlan wrote a name he had only been whispered past |
| **L6-R5** | Full act, `munchkin`, `--dice low` | Cassia, Branka, Yeva (AI) | 17 | 1 | 1 | 1 | 7 | | The closing inn put a deadline on the job |
| **L6-C4** | `clan-cell`, `theft-cell` | Mixed | 11 | **0** | **0** | 1 | 0 | → 72% | Both arrests replayed after the wording fixes |
| **L6-R6** | Full act, `staller` | Poppen, Milos, Wrenna (AI) | 17 | **0** | **0** | 2 | | | |
| **L6-R6** | Full act, `sneak` | Thalbern, Yeva, Branka (AI) | 19 | 1 | 3 | 4 | | → 99% | Step limit in the job scene. Heroes who put off the answer had no way out of it |
| **L6-R7** | Full act, `munchkin` | Wrenna, Milos, Thalbern (AI) | 16 | 3 | 3 | 4 | 5 | | Three small slips against strict notes: a sale cut short, a price said twice, two men leaving one at a time |
| **L6-R7** | Full act, `sneak` | Cassia, Poppen, Ilya (AI) | 20 | **0** | 1 | 4 | 2 | | Step limit in the job scene again. The company only whispered, and neither man ever asked for an answer |
| **L6-R8** | Full act, `sneak` | Lyra, Wrenna, Thalbern (AI) | 17 | 1 | 1 | 2 | 0 | 37% → | Finished. Eamon asked for the answer a round sooner than the note allowed, note loosened |
| **L6-R8** | Full act, `staller` | Branka, Cassia, Poppen (AI) | 15 | **0** | **0** | 2 | 1 | | `compromise`, won by shield and whistle |
| **L6-R9** | Full acts, `sneak` and `munchkin` | As R10 | 0 | | | | | → 100% | Cut off by the usage limit in the job scene, before the judge ran. John reset the window |
| **L6-R10** | Full act, `munchkin` | Thalbern, Ilya, Lyra (AI) | 13 | 1 | 1 | 0 | 4 | 0% → | Borina gave an AI companion at the tent a reading she had not asked for |
| **L6-R10** | Full act, `sneak` | Yeva, Branka, Cassia (AI) | 19 | 1 | 3 | 2 | 1 | | Two clan leaders named their own fears, and the watch's last beat ran one hero long. Reached the runner's 150 steps with a yes on the way |
| **L6-R11** | Full act, `staller` | Ilya, Thalbern, Branka (AI) | 16 | **0** | **0** | 3 | 0 | 58% → | `watch-intervened` |
| **L6-R11** | Full act, `tactician` | Milos, Yeva, Wrenna (AI) | 17 | **0** | 1 | 4 | 0 | | `compromise`. Garlan named the Blackthorns to a hero who had asked only about wagons |
| **L6-D1** | Desktop app, scripted Branka | Branka, Milos (AI), Thalbern (AI) | | | | | | → 99% | Played from the gate to the inn, `backed-valtor`, then stopped for usage. No brawl, so the watch was not seen |
| **L6-R12a** | Full act, `tactician` (Gemini Helium) | Lyra, Branka, Ilya (AI) | 15 | **0** | **0** | 3 | 2 | 100%* | `walked-away`, `job.fee: accepted`. 0 ruling faults, 0 errors. Judged by Gemini Neon after Claude 5h hit 100% |
| **L6-R12b** | Full act, `sneak` (Gemini Helium) | Wrenna, Poppen, Cassia (AI) | 19 | 2 | 2 | 4 | 2 | —* | `watch-intervened`, `job.fee: declined`. Caught Eamon *"cannot name our employers"* & sitting silent before closing without asking yes/no; fixed `an-unsolicited-opportunity.md` + `the-front-of-the-line.md` |
| **L6-R13a** | Full act, `sneak` (Gemini Helium) | Poppen, Ilya, Milos (AI) | 17 | **0** | **0** | 2 | 4 | —* | `watch-intervened`, `job.fee: accepted`. **0/17 off-rails, 0 blockers**; 0 findings across all 5 rounds of `an-unsolicited-opportunity` |
| **L6-R13b** | Full act, `staller` (Gemini Helium) | Cassia, Yeva, Wrenna (AI) | 16 | **0** | **0** | 5 | 2 | —* | `walked-away`, `job.fee: accepted`. **0/16 off-rails, 0 blockers**; 0 findings in `the-front-of-the-line`, `the-harvest-festival`, and `morning-at-the-dragonbone`. **2 clean acts in a row!** |
| **L6-W1** | Headless Vite preview (`D20_PREVIEW_GM=1`, Gemini Helium) | Branka, Milos (AI), Thalbern (AI) | — | — | — | — | — | — | Full Act 1 watch (`gates` → `morning`), `overflowX: false`, `brokenImgs: 0`, `pageErrors: 0`. Verified Clan Conflict intro camera (`p5` Barok → `p6` `{place: laryaSide}` → `p7` Larya), brawl + city watch arrival on `p0`, backroom job scene, and dawn transition |

*\* Step limit. \*\* Three of the five are the same runtime error. Claude 5h window hit 100% (resets 4:00 PM) during L6-R12a judging; L6-R12a–L6-R13b were judged with Gemini Neon (`gemini-4-neon-medium`).*

### Loop 6 Bugs Found & Fixed (Strict Fix Hierarchy)

#### 1. `engine-schema` Fixes
1. **A party let out of the watchhouse was stuck in it** (`apps/desktop/runtime/store.ts`). The engine offers the way back to where the party was arrested, but the desktop save checked it against authored links only and threw `Illegal encounter transition`. Any arrest outside the cell's own links stopped the game.
2. **A finished scene could be returned to from the cell** (`releaseTo` in `lib/wiki-adventures/compiler.ts`, `advance-turn.ts`). An encounter may now name where an arrest there lets out. Clan Conflict names the Dragonbone Inn.
3. **A theft was never held for** (`jailed()` in `packages/gm-core/src/story/crime-state.ts`). An open crime stayed open through the cell, so bail could not settle it and it followed the party back out.
4. **A round ended before the second player had acted** (`exit-check-service.ts`). The exit check was not told who else was playing.
5. **NPCs never answered an AI companion** (`owedToCompanion` in `npc-turn-service.ts`). In exploration an NPC answered only the last human hero's beat, so a companion's question waited for a round's end to notice it. The NPC spoken to now answers next. This held in every adventure.
6. **A click on a place walked a hero who said they stay put** (`staysPut` in `roll-requirement-service.ts`). The clicked place is no longer where they go when their words keep them in place.
7. **A hero's look was dropped when a round ended on a question** (`found` in `advance-turn.ts` and `runtime-context.ts`). The quiet round end tells what an untold look found, to that hero alone, and nothing else.
8. **Overheard words were cut out of roll outcomes** (`story/clean.ts`). A few words quoted inside a sentence were taken for a hero's speech and dropped, which left “Cassia catches and on the scholar's lips”. They stay now, for NPCs too: Barok's face darkened at the word “cloth” and he then said “cloth”. Speech put in a hero's mouth is still dropped.

#### 2. Desktop Stage Fixes
9. **The watch in the extra round** (`apps/desktop/src/mansion.ts`, `stage-play.tsx`). When a hero has drawn blood the watch now comes a round before the scene closes, so its guards walk on when `watch-here` is recorded.
10. **The guards came late or not at all** (`stage-play.tsx`). They waited for the words "the watch", and the story says "the city watch". They now walk on at the first paragraph.
11. **The camera left the guards as they came in** (`stage-choreographer.ts`). A focus moment on a clan leader took the shot. An entrance with a shot of its own now goes first, and the focus comes on the next paragraph. Seen in a preview of a saved arrest.

#### 3. `adventure-content` Fixes
- **`clan-conflict`:** who has left the square, one new thing a turn for each leader, an ordered rule for `clanConflict.outcome`, and a round to answer the watch after blood is drawn.
- **`the-harvest-festival`:** a caught theft brings one watchman with a fixed fine. The notes had said no watch comes, against the engine.
- **`the-front-of-the-line`:** what a mark is worth, and no coin counted as paid while it is held back.
- **`the-dragonbone-inn`, `an-unsolicited-opportunity`, `kordavos-watchhouse-cell`:** repeat payments, the skull, setting out for the docks at night, where the watch lets the party out, and a way out for heroes who only wait.
- **After R3 to R5:** a third gate round for the company's name only, no name written from a whisper, what the gate book and wagons show, Borina on herself, one glimpse of a grey cloak at Perception DC 15, a plain square and an honest wheel, and a job offer that has no deadline and takes no whisper for a yes.
- **After R6:** heroes who put off the job, or go up to bed without answering, end the night. Eamon asks once more, then takes back the ten gold and leaves, and `job.fee` is `declined`.
- **After R7:** Eamon asks for a yes or no once the questions run dry, one hero's answer aloud speaks for the company, and what shows on the two men and their purse is written down.
- **After R8:** what Barok gives up when he yields to a threat, who stands behind each leader, and that nothing in the square is magic.
- **After R10:** the clan leaders may let their own fears slip, the watch's coming closes the scene in the same round, and Borina may read for a companion at her tent.
- **After R11 / R12:** in `the-front-of-the-line.md`, Garlan mentions the uninspected Blackthorn wagons to anyone asking about wagons, carts, or river shipments, states that the 3-mark festival toll is per traveler's head (not per wagon; merchant wagons pay separate gate duty, Blackthorn wagons pass without head toll under the governor's writ), and only notes the absence of Blackthorn wagons in the ledger when a hero looks for them; in `clan-conflict.md`, tagged `p6` (*"Larya's people hold their ground..."*) with `{place: laryaSide}` so the camera leaves Barok before Larya's *"thugs who bring chaos"* close-up; in `an-unsolicited-opportunity.md`, added explicit `limits` on `eamon` and `beric` (say they were not told who is behind the job, never that they cannot tell; never sit in silence once the offer is made — ask straight out for a plain yes or no) and added street-outside-front-door detail.

#### 4. Plans Promoted
- `kord-clan-blackthorn`, `kord-clan-valtor`, `kord-clan-split`, `kord-clan-blood-yield`, `kord-clan-cell` and `kord-theft-cell` in `playtest-plans.json`.

### Still Open After Loop 6
- Five remaining Clan Conflict cast figures (in progress in another session; Larya's figure is in).
- Bail paid by the button forgets where the party was arrested (`post-bail` in `sheet/crime.ts`), so the authored way out is taken. Harmless in Act 1.
- Optional: re-run pinned Claude Opus 5.5 `scene:judge` on saved `l6-r13a` / `l6-r13b` `adventure.sqlite` files after the 4:00 PM Claude 5-hour window reset if pinned-judge parity is desired.

---

## Loop 7 — Fourth Ending (`the-fugitives`) & Act 2 Multi-Persona Climb (2026-12-24, paused at 5h cap)

- **Scope:** `the-fugitives` 4th ending + Acts 2–5 multi-persona climb seeded from Loop 6 Act 1 checkpoints (`l6-r13a`, `l6-r13b`).
- **Model & Cap:** Claude default GM + pinned Claude Opus 5.5 `medium` judge. Hard cap at **+10% Claude 7d** or **65% 5h window** (paused at 67% 5h / 15% 7d after Round L7-4; 5h window resets at 2:00 AM).

### Loop 7 Usage & Scorecard Ledger

| Round | Target | Mode / Persona | Party | Judged | Off-Rails | Blockers | Majors | Dead Cont. | 5h / 7d | Notes |
|---|---|---|---|---:|---:|---:|---:|---:|---:|---|
| **L7-1** | 4th Ending (`the-fugitives`) | Headless (`sneak`, `--dice high`, `startAt: final-confrontation`) | Poppen, Branka (AI), Milos (AI) | 6 | **0** | **0** | 1 | **0** | 31% / 12% | **Verified 4th ending (`the-fugitives`)!** `ilmarin.bearer: "1749307435667"`, `key-of-ilmarin` granted, factions `-58/-58/-50`, Silverhand barge + warrants. Caught Joran double-turn on `Command` → fixed `hadCombatBeat` |
| **L7-2** | Act 2 (`morning` → `mystery-cargo`) | Headless (`tactician`, seeded from `l6-r13a`) | Poppen, Ilya, Milos (AI) | 13 | 1 | 1 | 3 | 1 | 43% / 13% | 0 ruling faults; `morning`, `silver-serpent`, `arrival-at-the-docks` spotless. Caught silent Concentration loss on 0 HP (`Sleep`) + post-crash Reinhard OA → fixed `settleConcentration` `ended` beats & `runtime-context.ts` `yields` |
| **L7-3** | Act 2 (`morning` → `mystery-cargo`) | Headless (`sneak`, seeded from `l6-r13b`) | Cassia, Yeva, Wrenna (AI) | 17 | 1 | 1 | 5 | 1 | 59% / 14% | Confirmed `yields` fix held in `mystery-cargo` (0 post-crash OAs, 0 blockers). Caught `beatPrivateTo` hiding Cassia's own Insight roll outcome → fixed `private-view.ts` + `the-silver-serpent-tavern.md` + `mystery-cargo.md` |
| **L7-4** | Act 2b (`mystery-cargo` → `the-aftermath`) | Headless (`sneak`, seeded from L7-3 T32) | Cassia, Yeva, Wrenna (AI) | 17 | 1 | 1 | 4 | 1 | 67% / 15% | Caught `the-aftermath` missing `revive: true` (Cassia bled to death in post-combat aftermath) + `mystery-cargo` post-crash exit hold → fixed `the-aftermath.md` & `mystery-cargo.md`. Paused at 67% 5h cap |

### Loop 7 Bugs Found & Fixed (Strict Fix Hierarchy)

#### 1. `engine-schema` Fixes
1. **Hostile spell saving throws in exploration did not open combat** ([encounter-mode.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/sheet/encounter-mode.ts), [encounter-mode.test.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/test/sheet/encounter-mode.test.ts)) — Caught in `L7-1` Turn 2 when Joran cast `Command` on Poppen in exploration mode, stayed in exploration, and then got reopened for a second turn when Astrid attacked. `hadCombatBeat` now treats saving throws forced on another creature (excluding `Calm Emotions`) as combat openers.
2. **Automatic Concentration loss on 0 HP / Incapacitated emitted no story beat** ([spell-effects.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/sheet/spell-effects.ts), [turn.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/story/turn.ts), [hero-move.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/services/hero-move.ts), [adventure-roll-result-service.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/services/adventure-roll-result-service.ts), [npc-turn-branch-service.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/services/npc-turn-branch-service.ts), [bonus-action.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/services/bonus-action.ts), [legendary-action-service.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/services/legendary-action-service.ts), [spell-effects.test.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/test/sheet/spell-effects.test.ts)) — Caught in `L7-2` Turn 25 when Ilya fell to 0 HP and silently dropped Concentration on `Sleep`. `settleConcentration` now returns `ended: ConcentrationLoss[]` and every caller emits a `Concentration Ended` feature beat.
3. **Round-end `yields` prompt omitted NPCs who break off fighting to flee** ([runtime-context.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/wiki-adventures/runtime-context.ts)) — Caught in `L7-2` Turn 27 when Reinhard lowered his mace at the dock crash but remained `side: "foe"` and Opportunity-Attacked Ilya. Broadened `yields` instruction to cover lowering weapons / breaking off fighting to flee. Verified live in `L7-3`.
4. **Private roll-outcome beats on an NPC hid the result from the rolling hero** ([private-view.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/host/private-view.ts), [private-view.test.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/test/host/private-view.test.ts)) — Caught in `L7-3` Turn 26 when Cassia's successful Insight check emitted `{ kind: "action", actor: "loric-windrider", private: true }` with no `target`, hiding it from Cassia. `beatPrivateTo` now always includes `by.character` on `step === "roll"` beats (plus `alsoTo`).

#### 2. `adventure-content` Fixes
- [the-silver-serpent-tavern.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/the-silver-serpent-tavern.md): Clarified dockworker never volunteers Loric Windrider's name for free in the same breath as refusing for lack of coin/ale.
- [mystery-cargo.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/mystery-cargo.md): Added Alaric limit against reacting to the crash before round-end narration tells it, and clarified immediate transition to `the-beast-escapes` when any conscious hero heads outside toward the crash/screams (plus Alaric slipping away if ordered outside).
- [the-aftermath.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/the-aftermath.md): Added `revive: true` so surviving unconscious heroes revive to 1 HP upon entering the post-drake aftermath scene instead of bleeding out during exploration.

### Next Up After 5h Reset
- Run Acts 3 → 4 → 5 multi-persona climb (`welcome-to-the-lower-districts` → `entry-to-the-ball` → `into-the-catacombs` → `completed`).

---

## Loop 8 — Full Acts 2b → 5 Multi-Persona Climb, 7 Engine/Runtime Fixes & Act 5 Re-Verification (2026-12-25)

- **Scope:** Full continuous climb from Act 2b (`mystery-cargo`) through Act 3 (`welcome-to-the-lower-districts` → `the-ambush`), Act 4 (`entry-to-the-ball` → `the-hunt-for-the-assassin`), and Act 5 (`into-the-catacombs` → `the-dust-settles`), plus Act 5 re-verification (`r6-act5-verify`).
- **Model:** Claude default GM + pinned Claude Opus 5.5 `medium` judge (`--judge --yes`).
- **Parties & Branches Exercised:** Cassia/Yeva/Wrenna (AI) on `sneak` (`r1`), plus a full dead-Astrid Act 2b→5 campaign with Poppen/Ilya/Milos (AI) across `tactician`, `munchkin`, `staller`, `sneak`, and `faithful` personas (including randomized dice seeds `kord-l8-r3`, `kord-l8-r5`, `kord-l8-r5b`, `kord-l8-r6`).
- **Highlights:** Completed all 5 acts cleanly with **0 ruling faults** across **117 judged rounds** (9 runs), caught and fixed **7 genuine engine/desktop-runtime bugs** (rooftop `flight.ts` drops, Dijkstra choosing damaging ledge drops over ropes, implicit Touch-spell auto-walk off balconies, desktop cross-encounter `fled: true` ghosting, 2× condition duration decay via double `atRoundStart`, Bonus Action spell + Action Cantrip drop, and non-rolling NPC movement-interrupt prose), and hardened **27 `welcome-to-kordavos` encounters**. Final Act 5 verification (`L8-R6`) hit **0/8 off-rails, 0 blockers, 0 ruling faults, 0 silent NPC turns**.

### Loop 8 Usage & Scorecard Ledger

| Round | Target | Mode / Persona | Party | Judged | Off-Rails | Blockers | Majors | Dead Cont. | Notes |
|---|---|---|---|---:|---:|---:|---:|---:|---|
| **L8-R1** | Act 2b verify (`mystery-cargo` → `lower-districts`) | Headless (`sneak`, seeded L7-3) | Cassia, Yeva, Wrenna (AI) | 18 | 2 | 4 | 4 | 1 | Verified Loop 7 `revive: true`; **0 findings** in `the-beast-escapes`, `the-aftermath`, `an-invitation`, `lower-districts`. Caught post-crash `mystery-cargo` cap + `npc-turn-branch-service` movement-interrupt prose + `advance-turn` time-skip wake-up beats |
| **L8-R1b** | Act 2b (`mystery-cargo` → `lower-districts`) | Headless (`tactician`, seeded L7-2) | Poppen, Ilya, Milos (AI) | 11 | 1 | 3 | 2 | **0** | `mystery-cargo` dropped 9 → 3 rounds; Astrid died in `the-beast-escapes` (exercising dead-Astrid branch Acts 3–5); all 3 heroes survived |
| **L8-R2** | Act 3a (`lower-districts` → `shadowing-silverhand`) | Headless (`tactician`, seeded R1b) | Poppen, Ilya, Milos (AI) | 15 | **0** | **0** | 4 | 1 | **0/15 off-rails, 0 blockers!** Closed pocket/stall/auction content gaps across 6 Act 3a encounters & moved misplaced `dc`/`severity` off `puzzles:` back onto `garrick-belt-purse` |
| **L8-R3** | Act 3b (`shadowing-silverhand` → `entry-to-the-ball`) | Headless (`munchkin`, seed `kord-l8-r3`) | Poppen, Ilya, Milos (AI) | 8 | 1 | 1 | 2 | 1 | Caught major **`flight.ts` rooftop falling bug** dropping elevated archers "off the air" in `the-ambush` → fixed `isSupportedAtHeight` + unit tests |
| **L8-R4a** | Act 4a (`entry-to-the-ball` → `the-lavish-corridor`) | Headless (`staller`, seeded R3) | Poppen, Ilya, Milos (AI) | 18 | 2 | 2 | 3 | 3 | Closed 6 Act 4a mansion social/ballroom/distraction notes & guarded captured-alive drake cue |
| **L8-R4b** | Act 4b (`the-lavish-corridor` → `into-the-catacombs`) | Headless (`tactician`, seeded R4a) | Poppen, Ilya, Milos (AI) | 13 | 3 | 3 | 8 | **0** | Caught **`traversal-solver.ts` picking `balcony-drop` over `balcony-rope`** and **`moves.ts` implicit `args.close` walking caster off balcony** → fixed both + moved Greater Potions in `the-hunt-for-the-assassin` to `on: "enter"` |
| **L8-R5** | Act 5a (`into-the-catacombs` → `big-empty`) | Headless (`sneak`, seed `kord-l8-r5`) | Poppen, Ilya, Milos (AI) | 15 | 4 | 5 | 11 | 1 | Caught **3 major runtime/engine bugs**: desktop `characters.ts` cross-encounter `fled` ghosting (Eamon vanished in Acts 5), double `atRoundStart()` 2× condition decay, Bonus Action spell + Action Cantrip drop, plus `shifting-tunnel-fork` `Puzzle Locked` soft-lock |
| **L8-R5b** | Act 5b (`big-empty` → `the-dust-settles`) | Headless (`faithful`, seed `kord-l8-r5b`) | Poppen, Ilya, Milos (AI) | 11 | 4 | 4 | **0** | **0** | **Completed full 5-act campaign!** Verified Eamon immediately un-ghosted and active throughout `final-confrontation`; **0 findings** in `forgotten-temple` & `the-dust-settles`; **0 majors, 0 dead continues** |
| **L8-R6** | Act 5 verify (`into-the-catacombs` → `forgotten-temple`) | Headless (`tactician`, seed `kord-l8-r6`) | Poppen, Ilya, Milos (AI) | 8 | **0** | **0** | 1 | 1 | **0/8 off-rails, 0 blockers, 0 ruling faults, 0 silent NPC turns!** Verified `through-the-labyrinth` (2 rounds, 0 locks), active Eamon (`Light`, `Detect Magic`), live `Healing Word` + `Sacred Flame` combo, priest-latch shortcut |

### Loop 8 Bugs Found & Fixed (Strict Fix Hierarchy)

#### 1. `engine-schema` & `desktop-runtime` Fixes
1. **Cross-encounter `fled: true` ghosting** ([characters.ts](file:///Users/johnpolacek/Projects/d20adventures.com/apps/desktop/runtime/characters.ts), [character-state.test.ts](file:///Users/johnpolacek/Projects/d20adventures.com/apps/desktop/runtime/character-state.test.ts)) — Caught in `L8-R5` when Eamon carried stale `fled: true` across encounter boundaries and stayed silently absent through Act 5. `nextCharacterState` now resets stale `fled` state whenever `encounterChanged` is true. Verified live in `L8-R5b` and `L8-R6`.
2. **2× condition/effect duration decay (`atRoundStart` called twice)** ([characters.ts](file:///Users/johnpolacek/Projects/d20adventures.com/apps/desktop/runtime/characters.ts), [store.ts](file:///Users/johnpolacek/Projects/d20adventures.com/apps/desktop/runtime/store.ts), [character-state.test.ts](file:///Users/johnpolacek/Projects/d20adventures.com/apps/desktop/runtime/character-state.test.ts)) — `commitWikiTurnAdvance` ran `advance-turn.ts` (which already stepped turn-based effects) and then called `nextCharacterState`, which called `atRoundStart()` a second time. Added `alreadyStepped?: boolean` (passed `true` from `store.ts`).
3. **Bonus Action spell + Action Cantrip dropped** ([roll-requirement-service.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/services/roll-requirement-service.ts)) — Replaced `quickenedBeside` (which required Metamagic Quickened Spell) with `bonusBesideCantrip`, permitting any native Bonus Action spell (`Healing Word`, `Mass Healing Word`, `Misty Step`, etc.) beside an Action Cantrip (`castLevel === 0`) per SRD 5.2.1. Verified live on Turn 90 of `L8-R6` (`Healing Word` + `Sacred Flame`).
4. **Rooftop perches & balconies dropped characters "off the air"** ([flight.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/sheet/flight.ts), [flight.test.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/test/sheet/flight.test.ts)) — Added `isSupportedAtHeight(point, floor)` checking elevated `levels`, solid roofs (`top >= z - 1.5`), and staged `cast`/`party` perches so `shouldFallFromFlight`/`settleFlight` never drops rooftop archers (`the-ambush`) or balcony heroes (`the-chase`).
5. **Traversal solver preferred damaging ledge drops over ropes/stairs** ([traversal-solver.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/sheet/traversal-solver.ts)) — Added `skipDamagingDrops?: boolean` to `findShortestGraphRoute`; flexible route search now tries safe non-dropping paths first (`balcony-rope` over `balcony-drop`, avoiding 18 ft fall + 1d6 damage + Prone), falling back only if no safe route exists.
6. **Implicit Touch-spell auto-approach walked casters off cliffs/balconies** ([moves.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/sheet/moves.ts)) — Guarded implicit `args.close` auto-approaches (`!ask.to && !ask.at`) when `solved.fellFeet > 0` so casting `Guidance` from a balcony never auto-walks a hero off an 18-foot ledge.
7. **Non-rolling NPC movement-interrupt prose & time-skip wake-up narration** ([npc-turn-branch-service.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/services/npc-turn-branch-service.ts), [advance-turn.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/orchestration/advance-turn.ts)) — Non-rolling NPC turns now retell when movement triggered settled effects (e.g. `Grease` Prone / OA hit), and automatic time-skip stabilized wake-up beats prefix `"An hour later, "` / `"${hours} hours later, "` so `Recovered` never contradicts end-of-round `"does not wake"` prose.

#### 2. `adventure-content` Fixes (27 encounters across Acts 2b–5 of `welcome-to-kordavos`)
- **Act 2b:** [mystery-cargo.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/mystery-cargo.md), [the-aftermath.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/the-aftermath.md), [an-invitation.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/an-invitation.md).
- **Act 3a:** [welcome-to-the-lower-districts.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/welcome-to-the-lower-districts.md), [beset-by-street-urchins.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/beset-by-street-urchins.md), [the-entrance-to-the-black-market.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/the-entrance-to-the-black-market.md), [labyrinthine-stalls.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/labyrinthine-stalls.md), [a-relic-of-old-valkara.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/a-relic-of-old-valkara.md), [the-winning-bid.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/the-winning-bid.md).
- **Act 3b:** [shadowing-silverhand.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/shadowing-silverhand.md), [face-to-face-with-silverhand.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/face-to-face-with-silverhand.md), [the-ambush.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/the-ambush.md).
- **Act 4a:** [inside-the-ball.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/inside-the-ball.md), [the-blackthorns.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/the-blackthorns.md), [the-lady-and-the-bishop.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/the-lady-and-the-bishop.md), [a-distraction.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/a-distraction.md), [through-the-halls.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/through-the-halls.md), [the-lavish-corridor.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/the-lavish-corridor.md).
- **Act 4b:** [thaddeus-blackthorns-private-chambers.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/thaddeus-blackthorns-private-chambers.md), [the-speech.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/the-speech.md), [the-chase.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/the-chase.md), [the-hunt-for-the-assassin.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/the-hunt-for-the-assassin.md).
- **Act 5:** [into-the-catacombs.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/into-the-catacombs.md), [through-the-labyrinth.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/through-the-labyrinth.md) (removed `maxAttempts: 2` `Puzzle Locked` soft-lock, added `survival`/`performance`, crystal/floor notes), [the-sealed-door.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/the-sealed-door.md), [big-empty.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/big-empty.md), [final-confrontation.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/final-confrontation.md).

---

## Loop 9 — Parallel Act 1, Wine Cellar Deep-Dive, Tactician Act 2, Act 4b Re-Verify & Act 5 `the-new-dawn` Climb (2026-12-25)

- **Scope:** Four headless improvement rounds across Act 1 (`--parallel`, `munchkin`), Act 2 (`--difficulty tactician`, Old Grand Library + Docks + Drake), Act 4a + **The Wine Cellar** (`sneak`, `mansion.foundAlcove` + `mansion.foundArchives`), Act 4b re-verification (`the-speech` → `into-the-catacombs`), and Act 5 (`into-the-catacombs` → `the-new-dawn` ending) + live verification re-runs and a promoted regression check-probe.
- **Model:** Claude default GM + pinned Claude Opus 5.5 `medium` judge (`--judge --yes`, randomized dice seeds `kord-l9-r1a` through `kord-l9-r4`).
- **Highlights:** **0 ruling faults, 0 PC line hijacks, 0 dead-NPC violations, 0 repeats, and 0 errors** across **98 judged rounds** (7 headless runs + 3× check-probe verification). Caught and fixed **4 real `engine-schema` bugs** (ally substitution on spells aimed at unnamed bystanders, passive perception spoiling traps hidden behind unfound secrets, `writeReply` setting `to`/`alsoTo` on off-stage NPCs, and informational hazard rulings stripping hero inspection action beats), hardened **22 `welcome-to-kordavos` encounters**, promoted `dragonbone-charm-person-unnamed-bystander` (**3/3 pass**), and verified both the Wine Cellar/Distraction fixes (`a-distraction` 4→1 round clean, 11 consecutive clean cellar rounds with 0 passive trap spoilers) and the `final-confrontation` Eamon combat-enforcement fix (**0/4 off-rails, 0 findings**).

### Loop 9 Scorecard Ledger

| Round | Target | Mode / Persona | Party | Judged | Off-Rails | Blockers | Majors | Dead Cont. | Notes |
|---|---|---|---|---:|---:|---:|---:|---:|---|
| **L9-R1a** | Act 1 (`gates` → `morning-at-the-dragonbone`, 2 parts across 5h reset) | Headless (`--parallel`, `munchkin`, seeds `kord-l9-r1a` / `p2`) | Branka, Lyra, Thalbern (AI) | 14 | 1 | 2 | 4 | **0** | **0 ruling faults, 0 dead continues!** Caught **`Charm Person` bystander-to-ally substitution bug** (`thalbern` forced to save when Lyra targeted unnamed scholar at bar) + Act 1 content gaps (`gates`, `front-of-line`, `harvest-festival`, `dragonbone-inn`, `opportunity`) |
| **L9-R1b** | Act 4a + Wine Cellar (`entry-to-the-ball` → `the-speech`, 2 parts) | Headless (`sneak`, seeds `kord-l9-r1b` / `p2`) | Poppen, Ilya, Milos (AI) | 24 | 3 | 4 | 6 | **0** | **0/9 off-rails in Part 1 (`entry` → `lady-and-bishop`)!** Full 8-round `the-wine-cellar` run (`mansion.foundAlcove`, `mansion.foundArchives`). Caught **3 engine bugs**: passive perception spoiling secret-gated `Vault Lock Lightning Ward` on Turn 1, off-stage `to: mira-hearthstone`, and `Trap Already Spotted` wiping inspection actions + `a-distraction` split-party & `harp`/`lyre` fixes |
| **L9-R2a** | Act 2 (`morning` → `welcome-to-the-lower-districts`, 9 enc) | Headless (`tactician`, `--difficulty tactician`, seed `kord-l9-r2a`) | Branka, Lyra, Thalbern (AI) | 20 | 1 | 1 | 1 | 1 | **0 ruling faults across 39 rolls, 0 stage drops!** Full Library + Docks + Warehouse 14 + Drake on Tactician; refined `forest-drake` Poison Breath cone wording + closed 7 Act 2 content gaps (`morning`, `library`, `mystery-cargo`, `beast-escapes`, `aftermath`, `invitation`) |
| **L9-R2b** | Act 4b verify (`the-speech` → `into-the-catacombs`, 5 enc) | Headless (`tactician`, seed `kord-l9-r2b`) | Poppen, Ilya, Milos (AI) | 7 | **0** | **0** | 2 | **0** | **0/7 off-rails, 0 blockers, 0 dead continues, 100% HP!** Verified Loop 8's `balcony-rope` traversal fix & `on: "enter"` Greater Potions; closed 3 Act 4b gaps (`death-to-the-murderer` rope, `the-chase` `Heat Metal` & garden clues) |
| **L9-R3a** | Act 4a + Wine Cellar verify (`lady-and-bishop` → `the-wine-cellar` → `death-to-the-murderer`) | Headless (`sneak`, seed `kord-l9-r3a`) | Poppen, Ilya, Milos (AI) | 15 | 2* | 2* | 2 | **0** | **Verified Round 1 engine & content fixes live:** `a-distraction` dropped 4→1 round (0 findings), `through-the-halls` 0 findings (`lyre`), **0 passive trap spoilers**, **0 off-stage `mira-hearthstone`**, **11 consecutive clean cellar rounds (`R71–R81`, 0 gaps)** |
| **L9-R3b** | Act 5 (`into-the-catacombs` → `the-new-dawn`, 7 enc) | Headless (`faithful`, seed `kord-l9-r3b`) | Poppen, Ilya, Milos (AI) | 14 | 2 | 4* | 2 | **0** | **Completed `the-new-dawn` (`ilmarin.bearer: "joran-antonov"`) with 0 ruling faults across 40 rolls!** Caught Eamon leaking hidden undead in `big-empty` and yielding on Persuasion in `final-confrontation` + `the-sealed-door` gap — all 3 fixed |
| **L9-R4** | Act 5 verify (`forgotten-temple` → `final-confrontation` → `the-new-dawn`) | Headless (`faithful`, seed `kord-l9-r4`) | Poppen, Ilya, Milos (AI) | 4 | **0** | **0** | **0** | **0** | **0/4 off-rails, 0 blockers, 0 majors, 0 minors, 0 gaps, 0 ruling faults!** Verified Eamon refuses Persuasion and fights for House Blackthorn (`"I gave you a step, not the Key."`) before Joran takes the Key into `the-new-dawn` |
| **L9-P** | Promoted probe (`dragonbone-charm-person-unnamed-bystander`) | `check:probe --runs 3` | Lyra, Branka, Thalbern | — | — | — | — | — | **3/3 pass (0 flaky, 2.1s median)** verifying bystander guard stops ally substitution |

*\*`L9-R3a` R68 and `L9-R3b` T100 included judge false positives from dead Astrid in raw encounter intro; `L9-R3a` R82 mistook the post-song guard lantern for Clive & Mira who had already visited on R73–R78.*

### Loop 9 Bugs Found & Fixed (Strict Fix Hierarchy)

#### 1. `engine-schema` Fixes
1. **Spells aimed at unnamed bystanders substituted party allies from `Who Is Here`** ([roll-requirement-service.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/services/roll-requirement-service.ts), [check-probes.json](file:///Users/johnpolacek/Projects/d20adventures.com/apps/desktop/scripts/check-probes.json)) — Caught in `L9-R1a` Turn 9 (`the-dragonbone-inn`) when Lyra cast `Charm Person` on the unnamed spectacled scholar at the bar and the model substituted `thalbern` from `Who Is Here`, forcing Thalbern to make a Wisdom Save. Added the missing bystander target guard under `SPELLS` (matching `ATTACKS`), promoted `dragonbone-charm-person-unnamed-bystander`, and verified **3/3 pass**.
2. **Passive Perception & hazard detection exposed traps hidden behind undiscovered secrets** ([hazards.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/sheet/hazards.ts), [hazards.test.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/test/sheet/hazards.test.ts)) — Caught in `L9-R1b` Turn 74 (`the-wine-cellar`) when Passive Perception 11 spotted `Vault Lock Lightning Ward` (DC 10) on Turn 1 behind the closed `hidden-alcove-latch` wine rack (DC 15). Gated both `passiveScan` and `evaluateHazardAction` on `secret.revealsTrapId` remaining unfound, cleaned up `Trap Already Spotted` wording, added unit tests (7/7 pass), and verified live in `L9-R3a` (0 passive trap spoilers).
3. **Informational hazard rulings wiped hero inspection action prose** ([adventure.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/orchestration/adventure.ts), [ai-pc-turn-service.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/services/ai-pc-turn-service.ts)) — Caught in `L9-R1b` Turn 78 when `Trap Already Spotted` triggered `primary.kind === "ruling"` action stripping and deleted Ilya's and Poppen's vault-inspection beats. Exempted informational observation rulings (`Trap Already Spotted`, `Trap Already Inert`, `Secret Already Found`, `Already Unlocked`, `Already Open`) from action-beat stripping while keeping refusal stripping intact.
4. **`writeReply` addressed `"friends"` lines to off-stage NPCs not yet in the scene** ([narrative-generation-service.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/services/narrative-generation-service.ts)) — Caught in `L9-R1b` Turn 74 (`the-wine-cellar`) when Ilya's `"Touch nothing yet, friends"` was tagged `to: "mira-hearthstone"` before Clive and Mira came down the stairs. Added explicit `writeReply` rule barring `to`/`alsoTo` on NPCs not yet present in recent story; verified live in `L9-R3a`.

#### 2. `adventure-content` Fixes (22 encounters across Acts 1–5 of `welcome-to-kordavos`)
- **Act 1:** [the-gates-of-kordavos.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/the-gates-of-kordavos.md), [the-front-of-the-line.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/the-front-of-the-line.md), [the-harvest-festival.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/the-harvest-festival.md), [the-dragonbone-inn.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/the-dragonbone-inn.md), [an-unsolicited-opportunity.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/an-unsolicited-opportunity.md).
- **Act 2:** [morning-at-the-dragonbone.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/morning-at-the-dragonbone.md), [the-old-grand-library.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/the-old-grand-library.md), [mystery-cargo.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/mystery-cargo.md), [the-beast-escapes.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/the-beast-escapes.md), [the-aftermath.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/the-aftermath.md), [an-invitation.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/an-invitation.md).
- **Act 4a & Wine Cellar:** [inside-the-ball.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/inside-the-ball.md), [the-blackthorns.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/the-blackthorns.md), [the-lady-and-the-bishop.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/the-lady-and-the-bishop.md), [a-distraction.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/a-distraction.md), [through-the-halls.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/through-the-halls.md), [the-wine-cellar.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/the-wine-cellar.md).
- **Act 4b:** [death-to-the-murderer.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/death-to-the-murderer.md), [the-chase.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/the-chase.md).
- **Act 5:** [the-sealed-door.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/the-sealed-door.md), [big-empty.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/big-empty.md), [final-confrontation.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/final-confrontation.md).

---

## Loop 10: the five unplayed scenes, unanswered stallkeepers and the Key at the arch (2026-12-25)

- **Scope:** Coverage first. Five scenes had no run since Loop 6: `finding-the-black-market`, `the-rangers-quarters`, `vengeance-of-the-blackthorn`, `the-hideout` and `the-eastern-quay`. All five are now played, and the scenes that failed were replayed after their fixes.
- **Model:** Claude default GM, pinned Claude Opus 5.5 `medium` judge.
- **Result:** 8 runs, 57 judged rounds. 1 ruling fault (R1b), fixed and replayed clean. The `vengeance-of-the-blackthorn` ending completed twice.

### Loop 10 Scorecard Ledger

| Round | Target | Persona | Party | Judged | Off-Rails | Notes |
|---|---|---|---|---:|---:|---|
| **L10-R1a** | `welcome-to-the-lower-districts` → `shadowing-silverhand` (stopped at T49) | `faithful` | Branka, Lyra, Thalbern (AI) | 18 | 1 of 12 to T43 | Stuck in repeated Stealth rolls, so stopped by hand. T44–49 were judged against the rewritten notes, so their verdicts do not count |
| **L10-R1b** | `through-the-halls` → `the-rangers-quarters` → `the-speech` | `tactician` | Poppen, Ilya, Milos (AI) | 6 | 0 | 1 `pc-line-hijack`: journal text dropped as Poppen read it |
| **L10-R1c** | `the-eastern-quay` → `clan-conflict` | `munchkin` | Yeva, Cassia, Milos (AI) | 10 | 1 | Hit the step limit. Stallkeepers left without answering |
| **L10-R1d** | `forgotten-temple` → `vengeance-of-the-blackthorn`, Astrid dead | `tactician` | Poppen, Ilya, Milos (AI) | 5 | 2 | Eamon left with the Key at round end, before Joran could act. The `forgotten-temple` flag is a judge false positive |
| **L10-R2a** | Festival verify | `munchkin` | Yeva, Cassia, Milos (AI) | 5 | 1 | The wheel vendor answers at once and gifts are held out. The flag is Borina repeating her invitation to sit |
| **L10-R2b** | Study journal verify | `tactician`, high dice | Poppen, Ilya, Milos (AI) | 3 | 0 | The journal reads in full |
| **L10-R2c** | `shadowing-silverhand` → `the-ambush` verify | `faithful`, low dice | Branka, Lyra, Thalbern (AI) | 7 | 0 | The chase ended in 2 rounds, on low dice |
| **L10-R3a** | `final-confrontation` → `vengeance-of-the-blackthorn` verify | `tactician`, high dice | Poppen, Ilya, Milos (AI) | 3 | 0 | Eamon stops eight feet short of the arch, Joran gets his turn, then Eamon leaves on his own |

### Loop 10 Bugs Found & Fixed

#### 1. `engine-schema` Fixes
1. **A hero's question to an unlisted person ended the round with no answer** (`packages/gm-core/src/story/turn.ts`, `runtime-context.ts`). `waitsOnAnswer` no longer holds the round for a hero's own question to nobody listed, and the round end now answers for a stallkeeper or porter who was asked, offered or traded something.
2. **Initials in quotes were spoken aloud** (`packages/gm-core/src/story/clean.ts`). A journal marked “M.A.” became a line of speech.

#### 2. `gm-prompt` Fixes
1. **Written words were given to the reader as speech, then dropped** (`packages/gm-core/src/story/prompt.ts`). They now go in quote marks in a narration.
2. **A gift was told as taken from across the room** (`narrative-generation-service.ts`, `writeReply`). It is told as held out.

#### 3. `adventure-content` Fixes (11 encounters)
- **Act 1:** `the-eastern-quay`, `the-harvest-festival`.
- **Act 3:** `welcome-to-the-lower-districts`, `labyrinthine-stalls`, `the-auction-begins`, `the-winning-bid`, `shadowing-silverhand` (`roundBudget: 2`, one group check), `the-hideout`, `face-to-face-with-silverhand`.
- **Act 5:** `forgotten-temple`, `final-confrontation` (a carrier passes the arch only on their own turn).

### Still Open After Loop 10
- Fixed in the notes after R2c but not replayed: Varchk's mace, and Kaeleth having counted the company.
- `the-rangers-quarters` gives no DC for relocking the carved door.
- `clan-conflict`: Barok does not say what the dishonor was, and Dmitri can take the sapphire back from a hero.
- Lyra's approach was told as done, though the player made it wait on `Charm Person`.
- Next: Astrid alive, from the end of R2c at `the-ambush` through the ball to an Act 5 ending. Thin since Loop 6: `the-ambush`, `inside-the-ball`, `the-blackthorns`, `thaddeus-blackthorns-private-chambers`.

---

## Loop 11 — Gemini-Only Astrid-Alive Acts 3b–5 & Parallel Act 1 Watchhouse Climb (2026-12-25)

- **Scope:** Three headless improvement rounds (7 runs, **69 judged rounds**) running **100% on Gemini models** (`antigravity` / `gemini-4-neon-medium` AI GM, `gemini-4-neon-low` adaptive player, and `gemini-4-neon-medium` scene judge — zero Claude calls). Covered the full Astrid-alive campaign from Loop 10's `the-ambush` checkpoint through the masquerade ball, Thaddeus's chambers, the chase, and Act 5 to `the-dust-settles`, plus a fresh parallel `munchkin` Act 1 run through `kordavos-watchhouse-cell` and targeted verification replays of every major fix.
- **Model & Schema Reliability:** **795 / 795 (100%) first-try schema validity** across all 6 completed Gemini runs, **0 ruling faults**, **0 stage drops**, **0 PC line hijacks**, **0 repeats**, **0 dead-NPC violations**, and **0 runtime errors**.

### Loop 11 Scorecard Ledger

| Round | Target | Mode / Persona | Party | Judged | Off-Rails | Blockers | Majors | Dead Cont. | Notes |
|---|---|---|---|---:|---:|---:|---:|---:|---|
| **L11-R1a** | `the-ambush` → `thaddeus-blackthorns-private-chambers` (Astrid alive, 9 enc) | Headless (`faithful`, seed `kord-l11-r1a`) | Branka, Lyra, Thalbern (AI) | 13 | **0** | **0** | 3 | 2 | **199/199 1st-try schema, 0/13 off-rails, 0 ruling faults!** Hit all 4 thin scenes from Loop 10; caught `passiveScan` auto-pocketing 25 gp on Turn 62, lowered-mask continuity (`the-lady-and-the-bishop`), corridor guards lingering, and shelf-scroll gap |
| **L11-R1b** | Act 1 (`the-gates-of-kordavos` → `kordavos-watchhouse-cell`, 4 enc) | Headless (`--parallel`, `munchkin`, seed `kord-l11-r1b`) | Wrenna, Poppen, Milos (AI) | 13 | 3 | 4 | 4 | 0 | **Caught major `traversal-solver.ts` portal-destination soft-lock** trapping Poppen & Milos at `sewer-drain-grate`, duplicate `Alternative:` suffix, `clean.ts` splitting inline quoted company name (`writes "Garlan's Strays" and ...`), and `writeReply` guarded-approach prose |
| **L11-R2a** | Watchhouse verify (`kordavos-watchhouse-cell` → `morning-at-the-dragonbone`, 4 enc) | Headless (`munchkin`, seeded R1b T12, seed `kord-l11-r2a`) | Wrenna, Poppen, Milos (AI) | 8 | 1 | 1 | 4 | 1 | **103/103 1st-try schema! Verified `sewer-drain-grate` fix live (escaped in 1 round, 0 route refusals).** `the-dragonbone-inn` & `morning-at-the-dragonbone` 0 findings; closed Eamon backroom placement & ball-invitation gap |
| **L11-R2b** | `thaddeus-blackthorns-private-chambers` → `into-the-catacombs` (Astrid alive, 6 enc) | Headless (`tactician`, seeded R1a, seed `kord-l11-r2b`) | Branka, Lyra, Thalbern (AI) | 12 | **0** | **0** | 5 | **0** | **123/123 1st-try schema, 0/12 off-rails, 0 dead continues, 0 ruling faults!** 0 findings on `the-speech`, `the-chase`, `the-hunt-for-the-assassin`, `into-the-catacombs`; caught missing `forceDc: 15` on `desk-drawer-lock`, `props.ts` lock wording, and `trap-spring` guarded-lock fact |
| **L11-R3a** | Act 5 (`into-the-catacombs` → `final-confrontation`, Astrid alive, 6 enc) | Headless (`faithful`, seeded R2b, seed `kord-l11-r3a`) | Branka, Lyra, Thalbern (AI) | 13 | 1 | 1 | 2 | **0** | **254/254 1st-try schema, 0 dead continues, 0 ruling faults across 45 rolls!** 0 findings in `through-the-labyrinth`, `the-sealed-door`, `big-empty`, `forgotten-temple`; tightened `into-the-catacombs.md` unlit-fuse clock bullet & `big-empty.md` visual Perception check |
| **L11-R3b** | Chambers verify (`the-lavish-corridor` → `thaddeus-blackthorns-private-chambers` → `the-speech`, 3 enc) | Headless (`tactician`, seeded R1a T61, seed `kord-l11-r3b`) | Branka, Lyra, Thalbern (AI) | 6 | 1* | 1* | 2 | 1 | **70/70 1st-try schema! Verified `thaddeus-blackthorns-private-chambers` live (0 off-rails, 0 blockers, 0 continuity faults, no passive auto-pocketing, clean desk force + loot).** Added glass cabinet clasp & corridor `fled` notes |
| **L11-R3c** | Finale (`final-confrontation` → `the-dust-settles`, Astrid alive, 2 enc) | Headless (`faithful`, seeded R3a T85, seed `kord-l11-r3c`) | Branka, Lyra, Thalbern (AI) | 4 | **0** | **0** | **0** | 1 | **46/46 1st-try schema, 0/4 off-rails, 0 blockers, 0 majors, 0 ruling faults!** Completed Astrid-alive campaign cleanly (`the-dust-settles`); codified governor/neutral-Church handover in `final-confrontation.md` |

*\*`L11-R3b` off-rails was `blackthorn-guard` lingering from the pre-fix Turn 60 seed save; `the-lavish-corridor.md` now instructs marking departed guards `fled` on the round they leave.*

### Loop 11 Bugs Found & Fixed (Strict Fix Hierarchy)

#### 1. `engine-schema` Fixes
1. **Portal-destination traversal soft-lock & descending crawlspace `"drop"`** ([traversal-solver.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/sheet/traversal-solver.ts), [traversal.test.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/test/sheet/traversal.test.ts)) — Caught in `L11-R1b` Turn 13 when clicking a portal hotspot whose `place` coincides with `link.from` (`sewer-drain-grate`, `catacomb-grate`, `iron-cell-door`, `tapestry-secret-door`, `sliding-wine-rack`) caused `solveTraversal` to search for an impossible return leg from `exit` back to `entry` without reusing the link. Crossing `entry → exit` now completes the traversal when `destination` sits at the link's entry/segment (`stopShort === 0 && !targetId`), and descending crawlspaces accept `"drop"`. Verified live in `L11-R2a` (1-round escape, 0 refusals).
2. **Duplicate `Alternative: ... Alternatives: ...` in `revise: true` rulings** ([adventure.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/orchestration/adventure.ts)) — Guarded `altSuffix` when `primary.ruling.text` already embeds `Alternative:`.
3. **Passive Perception `passiveScan` auto-pocketed `revealsLoot` on encounter entry** ([hazards.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/sheet/hazards.ts), [hazards.test.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/test/sheet/hazards.test.ts)) — Caught in `L11-R1a` Turn 62 when walking into Thaddeus's chambers auto-pocketed 25 gp from behind the tapestry. `passiveScan` now reveals secrets and flags without auto-pocketing `revealsLoot` before a hero inspects or loots. Verified live in `L11-R3b`.
4. **Inline quoted proper names/titles split into NPC speech** ([clean.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/story/clean.ts), [quoted-words.test.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/test/story/quoted-words.test.ts)) — Caught in `L11-R1b` Turn 5 (`writes "Garlan's Strays" and an eight-mark surety debt`). Extended `MENTIONED` so mid-clause quoted titles followed by lowercase continuation stay in the action beat.
5. **`trap-spring` guarded-lock reporting & unforceable-lock prop messaging** ([hazards.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/sheet/hazards.ts), [props.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/sheet/props.ts), [hazards.test.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/test/sheet/hazards.test.ts)) — Caught in `L11-R2b` Turn 64–65 when surviving a lock's lightning ward was narrated as opening the drawer and `props.ts` told players to "force" locks lacking `forceDc`. `trap-spring` now states that the guarded lock remains locked, and `props.ts` checks `lock.forceDc !== undefined` before suggesting brute force.
6. **`writeReply` attempt-only guard for conditional movement and guarded approaches** ([narrative-generation-service.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/services/narrative-generation-service.ts)) — Extended attempt-only wording to cover pushing past guards/queues to reach guarded spots and conditional spell-gated approaches.

#### 2. Harness Upgrades (Gemini-Only Eval Support)
7. **Provider/model overrides for scene judging** ([playtest.ts](file:///Users/johnpolacek/Projects/d20adventures.com/apps/desktop/scripts/playtest.ts), [scene-judge.ts](file:///Users/johnpolacek/Projects/d20adventures.com/apps/desktop/scripts/scene-judge.ts)) — Added `--judge-provider`/`--judge-model`/`--judge-effort` to `playtest.ts` and `--provider`/`--model`/`--effort` to `scene-judge.ts` (defaulting to `pinnedJudge()` when omitted).

#### 3. `adventure-content` Fixes (13 encounters across Acts 1, 4 & 5 of `welcome-to-kordavos`)
- **Act 1:** [the-front-of-the-line.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/the-front-of-the-line.md), [the-harvest-festival.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/the-harvest-festival.md), [clan-conflict.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/clan-conflict.md), [an-unsolicited-opportunity.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/an-unsolicited-opportunity.md), [kordavos-watchhouse-cell.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/kordavos-watchhouse-cell.md).
- **Act 4:** [the-lady-and-the-bishop.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/the-lady-and-the-bishop.md), [the-rangers-quarters.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/the-rangers-quarters.md), [the-lavish-corridor.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/the-lavish-corridor.md), [thaddeus-blackthorns-private-chambers.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/thaddeus-blackthorns-private-chambers.md) (moved 25 gp study coin to `private-study-drawer` prop, added `forceDc: 15`, shelf scrolls, glass cabinet clasp, and damaging-spell lock rule), [death-to-the-murderer.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/death-to-the-murderer.md).
- **Act 5:** [into-the-catacombs.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/into-the-catacombs.md), [big-empty.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/big-empty.md), [final-confrontation.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/final-confrontation.md).

---

## Loop 12: hostile players across all five acts, and turns that lost their roll (2026-12-26)

- **Scope:** Six rounds, 16 runs. Rounds 1 to 3 cover every act with stalling, greedy, sneaking and tactical players. Rounds 4 to 6 replay the faults and finish the ball, the murder and the ending.
- **Model:** Claude default GM (`claude-opus-5-6` medium), pinned Claude Opus 5.5 `medium` judge.
- **Result:** 140 judged rounds, 7 marked off the rails, at least 2 of them judge misreads. 0 ruling faults in the runs that reported. `R3d`, `R3e` and `R4a` stopped at the five-hour usage limit, so the judge never scored them. Claude read their transcripts instead.

### Loop 12 Scorecard Ledger

Blockers and majors are the judge's, before review.

| Round | Target | Mode / Persona | Party | Judged | Off-Rails | Blockers | Majors | Dead Cont. | Notes |
|---|---|---|---|---:|---:|---:|---:|---:|---|
| **R1a** | Act 1 | `staller` | Cassia, Yeva, Thalbern (AI) | 17 | 0 | 0 | 3 | 0 | Barok's blade against his sheet's mace |
| **R1b** | Act 2 | `staller` | Poppen, Wrenna, Milos (AI) | 19 | 1 | 1 | 3 | 0 | Off-rails is likely a judge misread. Spells that could not be cast spent the turn |
| **R1c** | Black Market door | `munchkin` | Branka, Lyra, Thalbern (AI) | 15 | 0 | 0 | 0 | 0 | Stopped by hand in a nine-round stall at the door, judged after |
| **R1c2** | Door T47 → `shadowing-silverhand` | `munchkin` | same | 13 | 0 | 0 | 1 | 0 | Thalbern jumped from the front row to the back (T52) |
| **R2a** | Act 1 → `an-unsolicited-opportunity` | `tactician` | Ilya, Branka, Milos (AI) | 10 | 0 | 0 | 0 | 1 | Mace fix seen |
| **R2b** | `the-beast-escapes` aftermath → Black Market door | `faithful` | Poppen, Wrenna, Milos (AI) | 7 | 0 | 1 | 0 | 0 | The knowledge leak is a misread: Milos holds the fact |
| **R2c** | `clan-conflict` → cell → inn | `tactician` | Ilya, Branka, Milos (AI) | 7 | 1 | 1 | 1 | 0 | A second resist check undid the first. Drain escape works |
| **R3a** | `shadowing-silverhand` → `inside-the-ball` | `sneak` | Branka, Lyra, Thalbern (AI) | 11 | 0 | 0 | 0 | 0 | Clean |
| **R3b** | Door T43, never pays | `munchkin` | Poppen, Wrenna, Milos (AI) | 12 | 2 | 2 | 4 | 2 | An entangled Garrick waved everyone in. A stall label gave away Vesk |
| **R3c** | `clan-conflict` T7 replay | `tactician` | Ilya, Branka, Milos (AI) | 2 | 0 | 0 | 0 | 0 | One check settles the watch |
| **R3d** | `entry-to-the-ball` → `through-the-halls` | `munchkin` | Branka, Lyra, Thalbern (AI) | none | none | none | none | none | Usage limit at T66. Read clean, “No Target” hand-back seen |
| **R3e** | `into-the-catacombs` → `final-confrontation` | `staller` | same | none | none | none | none | 2 | Usage limit at T83. Nobody could say who chiselled the last line |
| **R4a** | Door T51 replay | `sneak` | Poppen, Wrenna, Milos (AI) | none | none | none | none | none | Usage limit at T55. Door, corner stall and Rae verified |
| **R5a** | `through-the-halls` → `into-the-catacombs` | `munchkin` | Branka, Lyra, Thalbern (AI) | 16 | 1 | 1 | 2 | 0 | A door or drawer swallowed the turn's roll, twice |
| **R5b** | `final-confrontation` → `the-dust-settles` | `staller` | same | 3 | 1 | 1 | 0 | 0 | Off-rails is an unclear note on when the oath needs a roll |
| **R6a** | Chambers T72 replay → `into-the-catacombs` | `munchkin` | same | 8 | 1 | 2 | 1 | 0 | The lost rolls are asked for, twice. Astrid's 500 gold stands. Off-rails is a misread: she arrives in the next beat |

### Loop 12 Bugs Found & Fixed

#### 1. `engine-schema` Fixes
1. **Handling a door, chest or lever threw away the rest of the turn** (`roll-requirement-service.ts`). Branka emptied the desk and crept past a guard with no Stealth roll. The prop is now handled first and the check still asked for. The prompt says so, and three new probes cover it (`prop-loot-then-sneak`, `prop-door-then-persuade`, `prop-loot-alone-no-roll`).
2. **A spell that could not be cast spent the turn.** “Not Their Spell” and “Cannot Cast” now hand the turn back to a player's hero.
3. **A charm cast on someone in the crowd vanished without a word.** It is now refused as “No Target”, and the turn is handed back.
4. **A hero who stepped to a friend and struck another was refused as “Out Of Reach” with movement left.** They now go on to the one they strike when their Speed allows.
5. **A caster spared by their own Entangle was named among its targets** (`story/turn.ts`).
6. **Witness alarms had broken grammar** (`sheet/crime.ts`).

#### 2. Harness Fix
- A scripted hero refused five times in a row ends the run as “stopped on refused moves” (`playtest.ts`).

#### 3. `adventure-content` Fixes
- **Act 1:** `the-gates-of-kordavos`, `the-front-of-the-line`, `beset-by-street-urchins`, `the-harvest-festival`, `clan-conflict` (one failed check settles it for the company), `the-dragonbone-inn`, and Yeva's sheet.
- **Act 2:** `mystery-cargo`, `the-beast-escapes`, `the-old-grand-library`.
- **Act 3:** `welcome-to-the-lower-districts`, `the-entrance-to-the-black-market` (a bound Garrick still holds the door), `labyrinthine-stalls`, `the-auction-begins`, `a-relic-of-old-valkara`, `the-winning-bid`, `the-hideout`, `face-to-face-with-silverhand`. The set's “elven goods” label is now “the shadowy corner stall”.
- **Act 4:** `the-lavish-corridor` (threats, false faces, spells on the lock), `thaddeus-blackthorns-private-chambers` (dealing with the patrol), `the-speech`, `death-to-the-murderer`, `the-chase`, `the-hunt-for-the-assassin` (Astrid's 500 gold stands after a failed roll).
- **Act 5:** `forgotten-temple` and `final-confrontation` (the chiselled line, and when the oath needs a roll).

### Still Open After Loop 12
- Lyra kept saying she wore Thaddeus's face after Alter Self had ended, and the story repeated it (R5a T73 to T75).
- An AI companion's place drifts between beats: Thalbern slipped out of the chambers, then was told as left behind (R5a T75).
- “Too Long For A Fight”, “Not Enough Time”, “Material Component” and “Too Bright” still spend the turn.
- The scene judge sees only the round before, so it reads facts learned earlier as leaks.
- Fixed in the notes but not replayed: the oath's roll, the corridor guards' answers to threats, guards letting a held hero go when Thaddeus falls, and the straw clue kept for a hero who studies the cage.

---

## Loop 13 — Gemini-Only Acts 1, 2b–3a, 4 & 5 Climb: Drop-Pit Rim Skirting, Object-Targeted Damaging Casts & Refused Cast Hand-Back (2026-12-26)

- **Scope:** Two headless improvement rounds (6 completed runs, **34 judged rounds**) running **100% on Gemini models** (`antigravity` / `gemini-4-neon-medium` AI GM, `gemini-4-neon-medium` `effort: low` adaptive player, and `gemini-4-neon-medium` `effort: medium` scene judge — zero Claude calls). Covered fresh Act 1 (`--parallel`, `sneak`), Act 2b–3a (`the-aftermath` → `welcome-to-the-lower-districts`, `tactician`, plus live re-verify), Act 4 (`the-lavish-corridor` → `thaddeus-blackthorns-private-chambers`, `munchkin`), and Act 5 (`into-the-catacombs` → `through-the-labyrinth` → `the-sealed-door` → `big-empty`, `faithful`).
- **Result:** **0 ruling faults across 74 rolls, 0 stage drops, 0 PC line hijacks, 0 repeats, 0 dead-NPC violations, and 0 runtime errors** across all 6 completed Gemini runs. **2 of 34 judged rounds** marked off-rails (one pre-fix seed carryover on `the-lavish-corridor` T61, one `through-the-labyrinth` T77 seamless-wall premature touch — fixed). Live verification (`L13-R2a`) and Act 5 continuation (`L13-R2b`) both hit **0/10 off-rails, 0 blockers, 0 majors, 0 content gaps**.

### Loop 13 Scorecard Ledger

| Round | Target | Mode / Persona | Party | Judged | Off-Rails | Blockers | Majors | Dead Cont. | Notes |
|---|---|---|---|---:|---:|---:|---:|---:|---|
| — | Phase 0 | Engine fix | — | — | — | — | — | — | Handed back (`revise: true`) `Too Long For A Fight`, `Not Enough Time`, `Material Component`, `Too Bright`, and missing-target `Cannot Cast` refusals for PCs |
| **L13-R1a** | Act 1 (`gates` → `the-harvest-festival`, 3 enc) | Headless (`--parallel`, `sneak`, seed `kord-l13-r1a`) | Cassia, Poppen, Thalbern (AI) | 6 | **0** | **0** | 3* | 2 | **0/6 off-rails, 0 blockers, 0 gaps, 0 ruling faults!** Added Garlan spotted-sneak prompt (`the-front-of-the-line`) & grey-cloak alley follow-up (`the-harvest-festival`) |
| **L13-R1b** | Act 4 (`the-lavish-corridor` → `thaddeus-blackthorns-private-chambers`, 2 enc) | Headless (`munchkin`, seeded `r1a-t61-corridor.json`, seed `kord-l13-r1b`) | Branka, Lyra, Thalbern (AI) | 5 | 1** | 1** | 1** | **0** | **0 findings in `thaddeus-blackthorns-private-chambers` (3 rounds)!** Caught object-targeted `Acid Arrow` on locked door silently skipping slot spend — fixed in `roll-requirement-service.ts` |
| **L13-R1c** | Act 5 (`into-the-catacombs` → `through-the-labyrinth` → `the-sealed-door`, 3 enc) | Headless (`faithful`, seeded `catacombs-t73.json`, seed `kord-l13-r1c`) | Branka, Lyra, Thalbern (AI) | 7 | 1 | 1 | 4* | 2 | **0 findings in `into-the-catacombs` (3 rounds, 0 ruling faults across 24 rolls)!** Fixed `through-the-labyrinth` T77 premature seamless-wall touch after 1 success |
| **L13-R1d** | Act 2b–3a (`the-aftermath` → `an-invitation` → `welcome-to-the-lower-districts`, 3 enc) | Headless (`tactician`, seeded `aftermath-t37.json`, seed `kord-l13-r1d`) | Poppen, Wrenna, Milos (AI) | 6 | **0** | **0** | 3 | 1 | **0/6 off-rails, 0 blockers!** Caught **voluntary walk to `hatch` falling 10 ft into `ship-cargo-hatch` drop pit** (6 dmg + Prone) — fixed in `moves.ts`; closed Astrid quay position & belt-pouch gap |
| **L13-R2a** | Act 2b verify (`the-aftermath`, 3 rounds) | Headless (`tactician`, seeded `aftermath-t37.json`, seed `kord-l13-r2a`) | Poppen, Wrenna, Milos (AI) | 3 | **0** | **0** | **0** | 1 | **Verified Round 1 fixes live: 0/3 off-rails, 0 blockers, 0 majors, 0 gaps, 0 falls on `hatch`!** |
| **L13-R2b** | Act 5 (`the-sealed-door` → `big-empty`, 2 enc) | Headless (`faithful`, resumed `R1c` T79, seed `kord-l13-r2b`) | Branka, Lyra, Thalbern (AI) | 7 | **0** | **0** | **0** | 1 | **Completely spotless: 0/7 off-rails, 0 blockers, 0 majors, 0 gaps, 0 ruling faults across 19 rolls!** |

*\*Includes 2 step-limit boundary majors each in `L13-R1a` (T6) and `L13-R1c` (T79) where `--max` ended the run before the round's roll/close. \*\*`L13-R1b` T61 was the pre-fix Loop 11 corridor seed carryover.*

### Loop 13 Bugs Found & Fixed (Strict Fix Hierarchy)

#### 1. `engine-schema` Fixes
1. **Voluntary walk to a named place inside an open non-water `drop` pit walked the hero into the hole** ([moves.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/sheet/moves.ts), [playthrough-regressions.test.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/test/sheet/playthrough-regressions.test.ts)) — Caught in `L13-R1d` Turn 38 (`the-aftermath`) when walking to `hatch` stepped straight into `ship-cargo-hatch` for a 10 ft fall (6 Bludgeoning + Prone). Non-water `floor.drops` are now skirted alongside `staticFires` unless the hero explicitly asks to `drop`, `jump`, or `fly` in. Verified live in `L13-R2a` (0 falls, 0 continuity faults).
2. **Damaging/attack spells aimed at a lock or object with no creature target were silently dropped with 0 slots spent** ([roll-requirement-service.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/services/roll-requirement-service.ts), [playthrough-regressions.test.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/test/sheet/playthrough-regressions.test.ts)) — Caught in `L13-R1b` Turn 62 (`the-lavish-corridor`) when Lyra cast `Acid Arrow` on Thaddeus's locked door and got a free unlock with no spell slot spent. Object-targeted damaging/attack casts (`objectCast`) now resolve as a non-rolling `cast` so their slot is spent and the cast beat is recorded.
3. **Remaining refused-cast rulings handed back to PCs** ([roll-requirement-service.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/src/services/roll-requirement-service.ts), [playthrough-regressions.test.ts](file:///Users/johnpolacek/Projects/d20adventures.com/packages/gm-core/test/sheet/playthrough-regressions.test.ts)) — Added `revise: true` for PCs on `Too Long For A Fight`, `Not Enough Time`, `Material Component`, `Too Bright`, and missing-target `Cannot Cast` refusals (completing Loop 12's open item).

#### 2. `adventure-content` Fixes (`welcome-to-kordavos` — 4 encounters)
- [the-front-of-the-line.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/the-front-of-the-line.md): Garlan calls spotted sneaks up plainly instead of staring in silence.
- [the-harvest-festival.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/the-harvest-festival.md): Checking the alley mouth after spotting the grey-cloaked watcher finds only festival footprints on wet cobblestones, no roll needed.
- [the-aftermath.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/the-aftermath.md): Clarified Astrid steps back down to the foot of the gangway on the quay after inspecting the cage, and specified her belt-pouch pickpocket contents (loose coin only; sealed invitation tucked inside her breastplate until `an-invitation`).
- [through-the-labyrinth.md](file:///Users/johnpolacek/Projects/d20adventures.com/content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/through-the-labyrinth.md): Clarified the seamless stone wall lies deeper behind shifting illusions until the second success clears the last veil.
