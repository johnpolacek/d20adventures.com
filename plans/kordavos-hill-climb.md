# Welcome to Kordavos — Playtest Hill Climb Loop

Living plan, scorecards, usage ledger, and bug log for the **Welcome to Kordavos** (`welcome-to-kordavos`, 51 encounters) playtest hill-climb loop using **Claude Opus 5.5 (`claude-opus-5-5`) at `medium` effort**.

- **Opened:** 2026-12-13
- **Model & Effort:** GM `claude` / `claude-opus-5-5` / `medium`; Scene Judge pinned `claude-opus-5-5` / `medium`; adaptive persona player `claude` / `low`
- **Usage Guardrails:** Hard cap at **20% Claude usage** (tracked via `apps/desktop/.logs/usage-limit.json`) and **7% Gemini session usage**.
- **Mode Mix:**
  - **Headless runs** (`apps/desktop/scripts/playtest.ts`) with adaptive personas (`faithful`, 3-hero party: Branka Stoneveil human + Milos Radan & Thalbern AI companions) + deterministic fault detectors + `scene-judge`, act-sliced via `--seed-save` checkpoints.
  - **Watched runs** (real `apps/desktop` React + Three.js 3D Stage + `runtime.cjs` via Vite preview with `VITE_D20_TRACE=1`, visually inspecting rendered frames, camera traces, load waits, HUD layout, and console/network errors; plus `welcome-to-kordavos` wired into `apps/desktop/src/autopilot.ts` for cut video recording via `record:playthrough`).

---

## Act Slicing & Checkpoints

Welcome to Kordavos has 51 encounters and `minPlayers: 3` (`strangers: true`). Slicing it into 5 Acts with saved `adventure.sqlite` checkpoints (`apps/desktop/.logs/kordavos-climb/checkpoints/`) avoids burning Opus 5.5 calls replaying Day 1 every round and judges only newly played turns.

| Act | Boundary (`start` → `until`) | Encounters | Status | Saved Checkpoint |
|---|---|---|---|---|
| **Act 1** | `the-gates-of-kordavos` → `morning-at-the-dragonbone` | 1–7 | **Climbed + Verified (R1 → Watched → R2)** | `checkpoints/act1-to-act2.sqlite` (Turn 12) |
| **Act 2** | `morning-at-the-dragonbone` → `welcome-to-the-lower-districts` | 8–14 | **Climbed + Verified (R1 → Watched → R2 Verify)** | `checkpoints/act2-to-act3.sqlite` (Turn 28), `checkpoints/pre-warehouse14.sqlite` (Turn 17) |
| **Act 3** | `welcome-to-the-lower-districts` → `entry-to-the-ball` | 15–26 (+50) | **R1 Climbed through Turn 45 (`the-hideout`, 0 off-rails); fixes applied** | `checkpoints/act3-hideout.sqlite` (Turn 45) |
| **Act 4** | `entry-to-the-ball` → `into-the-catacombs` | 27–40 | Pending next session (seed from Act 3b → `entry-to-the-ball`) | — |
| **Act 5** | `into-the-catacombs` → `completed` | 41–49 | Pending next session | — |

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
