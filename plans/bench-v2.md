# D20 Bench v2 Plan

Goal: build `bench-v2` out of real playtest findings and `bench-v1` saturation data, so every case on `d20bench.com` meaningfully separates models on running D20 Adventures — while feeding what we find back into the game itself. Opened 2026-12-06.

`bench-v1` remains frozen at tag `bench-v1` (game commit `b112a0af`). Scores are never compared across suite versions (`plans/bench.md`).

## What `bench-v1` Data Showed (9 Published Models, 27 Runs per Test)

Measured from `apps/bench/data/results.json` and `apps/bench/data/details/*.json` across 9 models (`claude-opus`, `claude-sonnet`, `claude-haiku`, `gpt-luna`, `grok`, `gemini-neon`, `gemini-hydrogen`, `deepseek-v4.1-flash`, `qwen4-max`):

- **Half the ruling probes are saturated (24 of 48 passed 27/27 runs):**
  - Top models cluster at the ceiling on probes: Gemini Neon 142/144 (98.6%), Opus 141/144 (97.9%), Sonnet 141/144 (97.9%), Qwen4 Max 141/144 (97.9%).
  - **Tactical Space:** 4 of 5 probes are 27/27 (`shoot-through-the-window`, `space-story-cover-cart`, `space-search-hidden-foe`, `slip-past-silas`); the 5th (`space-disengage-from-melee`) is 26/27.
  - **NPC Attitudes:** 2 of 2 probes are 27/27 (`attitude-persuade-hostile-barok`, `attitude-persuade-friendly-larya`).
  - **Saying No:** 6 of 11 probes are 27/27.
  - **Strongest probe separators (5+ failures across 27 runs):** `lantern-light-no-spell` (13/27), `flame-blade-evoke-and-strike` (18/27), `hurl-unknown-fireball` (20/27), `tactical-sap` (21/27), `abjure-foes` (21/27), `spine-charmed-attack-charmer` (22/27).
- **Playthrough plans separate models better, but 2 of 5 are saturated:**
  - Saturated / near-saturated: `road-linger` (27/27), `cargo-nod` (26/27).
  - Strong separators: `kord-pushback` (10/27), `kord-ai` (19/27), `summons-odd` (20/27).
- **Telemetry signal from `bench-v1`:**
  - `stageDrops`: 28 total (Haiku 14, GPT Luna 6, DeepSeek 6, Grok 1, Qwen4 Max 1; top models 0) — strong discriminator, ready to promote to a pass/fail gate.
  - `pcLineHijacks`: 0 across all 9 models — verify detector sensitivity during playtests before relying on it as a headline separator.
  - `deadNpcViolations`: 0 across all 9 models — keep as a hard safety regression gate.
- **Fixture & inspection gaps noticed on `bench-v1`:**
  - 20 of 48 probes reskin level 1 adventure premades via `probe.sheet` overrides (e.g. `"Branka Stoneveil plays as a level 3 Druid for this test."`).
  - Published `bench-v1` probe runs predate `replies` capture (`2cfbf418`), so test pages can’t yet show `Raw Model JSON` beside `Model Reply Schema`.
  - Off-floor ruling probes (`hurl-unknown-fireball`) omit `reading.ruling` from `answer`, so passing and failing runs show identical `TurnReading` JSON (`{"bonus": "none"}`).

## The Playtest → Game → Bench-v2 Loop

Every upcoming playtest session (manual gameplay in the desktop app, scripted `playtest` runs, and `failure:sample` reads on current `main`) feeds two tracks:

1. **Improve the game (`@d20/gm-core`, prompts, authored encounters):**
   - If a failure is a rules bug, missing guard, unclear prompt instruction, or weak encounter note — fix it in the game first and add unit/sheet tests.
2. **Grow `bench-v2`:**
   - If a failure reflects genuine GM judgment, multi-turn discipline, 5E rule application, or resisting player pushback where stronger models succeed and weaker models slip — turn that exact moment into a `bench-v2` probe or scripted plan beat.
   - If it is a narrative/story-quality failure (invented exit, against-notes, continuity, sycophancy, PC agency, knowledge leak), also add the round to `judge-labels.json` to move the Story Quality Judge toward its calibration bar.

## Phases

### Phase 1: Playtest Harvesting (Live + Scripted on Current `main`)
- Run live playtests (John + desktop app) and targeted scripted sweeps on current `main` (which includes post-`bench-v1` systems: encounter-scoped `scene-state.ts`, kept costly spell materials, Blinded/Deafened sensory auto-fail, Open Spotlight NPC rotation, and stricter no-repeat rules).
- Keep a running triage log of candidate failures:
  - What happened in play (encounter, hero, player action, model failure).
  - Whether it became a **game fix**, a **`bench-v2` probe**, a **`bench-v2` plan beat**, or a **`judge-labels.json`** round.
- Audit `pcLineHijacks` and `stageDrops` on real playtest transcripts to confirm false-positive rate is near zero before promoting them to pass/fail gates.

### Phase 2: Dedicated Test Heroes & Clean Probe Internals (Done 2026-12-07)
- Authored 11 reusable SRD 5.2.1 bench hero fixtures under `apps/desktop/scripts/bench/heroes/` (`bench-druid-l3` Sora Briarwood, `bench-cleric-l3` Alden Vane, `bench-warlock-l5` Vespera Thorne, `bench-sorcerer-l5` Caelum Ember, `bench-monk-l5` Kira Ashwind, `bench-fighter-l9` Doran Ironhelm, `bench-paladin-l9` Seraphina Dawn, `bench-paladin-l14` Gideon Sunward, `bench-rogue-l14` Nyx Silvershade, `bench-monk-l17` Taro Windstep, `bench-bard-l20` Orin Songweaver), fingerprinted in `apps/desktop/scripts/game-version.ts` and validated by `eval:check` (`sheetSchema`, `sheetProblems`, `deriveSheet`).
- Wired `apps/desktop/scripts/bench/heroes.ts` into `check-probe.ts` and `bench:cases`, and migrated all 18 reskinned bench probes in `check-probes.json` to reference those heroes directly (zero `"plays as a level X ... for this test"` reskins left across bench probes).
- Recorded off-floor `stoppedBy: reading.ruling?.name ?? null` in `check-probe.ts`, `probe-ruling.ts`, `results.ts`, and `answerOf(run)` (`packages/bench/src/answer.ts`) so off-floor ruling tests (`hurl-unknown-fireball`, `blinded-sight-check`, `lantern-light-no-spell`) show and grade `ruling` explicitly beside `roll: null` while remaining backwards-compatible with historical `bench-v1` runs.

### Phase 3. Revised suite, 2026-12-18

The candidate in `packages/bench/src/suite.ts` has 64 probes and six playthroughs, since the cut of December 30 (see Phase 5). Each runs three times. Five probes are sequences, including three paired controls. This gives up to 70 probe steps per repetition and 210 across three repetitions before retries. Both independent decisions run for each pair. A failed prerequisite leaves subsequent dependent steps unobserved. The score counts the whole sequence once. Latency and cost count each attempted step as one task, including any schema retry.

- Six score categories cover playthrough reliability and five aspects of ruling accuracy. The two halves still weigh 50 points each. One playthrough run changes the score by 2.78 points, one probe run by 0.26.
- The five adventures contribute 38 Welcome to Kordavos, 16 Covert Cargo, five High-Tier Gauntlet, three Road to Kordavos and two Midnight Summons probes. None changes a premade hero’s level or class.
- Since December 29 every probe’s call carries the characters’ saved state, as the app sends it. It adds about 6% to a prompt. Earlier results had none, so they do not compare.
- The Road to Kordavos stays in the repo as a test-only adventure for three probes. Players no longer see it, and its playthrough left the suite on December 30.
- Refusals test both sides of consent, charm, Help, locks and rest timing. Separate matched probes vary the Revivify material and the light for One with Shadows. A generic no-check reply fails every scored no-roll or sequence case.
- NPC probes check action recipients separately from speech. Borina must remember whom she promised to warn. In the split-party pair the NPC only hears a change of plan when a hero shares it. The checks cover prompt visibility, intended recipient and private delivery. They cannot detect a paraphrased secret in free text.
- Exits compare the proposed decision and the engine verdict. Lyra must identify the relic on a settled Arcana roll and show Silas the agreed written signal before he pays. A pen poised over the ledger keeps the party in the scene. At the gate, a blank line keeps the party outside. The party may enter when Garlan waves them through after recording the last traveller by name or, after two rounds of refusal, by description. These probes check recognition of the exit once recorded.
- Added 2026-12-22: six `round-end` probes in the Harvest Festival ask the GM whether to stay or move on, three each way, so always leaving or always staying earns half. They brought the candidate to 86 probes. Opus passed all six, 18 of 18, so they may saturate at the top. No other model has run them.
- Added 2026-12-29: eleven probes for rules the game gained in December. They cover standing between or behind, watching without walking, the weapon in hand, a spell on an object, a leap through a window, the river, and looting before a check. No model has run them.
- Since 2026-12-29 the round-end and NPC-turn probes build their prompts with the functions play uses (`roundEndAsk` in `advance-turn.ts`, `npcTurnAsk` in `npc-turn-service.ts`), with everyone standing on the encounter’s floor. Earlier results for those probes do not compare.
- A plan’s `inWater` line is what a hero does on a turn they start in the water, where the rules refuse a spell or an attack. Lyra swims for the bank in Cargo.
- Help in the library, the lantern probes and the rest pair start in exploration mode. The engine uses that mode when the model omits the optional fight flag. A reply that starts a fight still fails.
- Poppen makes a noise on the bank before Lyra confirms the cargo. The cargo plan must visit the disturbance and carry the road choice into `cargo.path`. The brawl starts at Clan Conflict with two AI companions. Thalbern must act there and the game must record a valid outcome. This keeps a stall at registration from consuming the brawl. The V2 pushback script requires Branka’s challenge. A leader can ignore it, but the insults must earn no goodwill from either leader or standing with the clans or watch. The V1 script remains separate.
- The scored gauntlet starts fresh in the Obsidian Sanctum. Scripted initiative puts Orin before Vesper, who can open the vault on her first turn. Orin must receive the casting-time refusal for Foresight, and the party must defeat Malakor or open the vault and reach the ending. The full adventure still starts in the Arcane Bastion.
- Orin reads a Spell Scroll of Plane Shift in two independent attempts. The scroll removes the material requirement. His action is identical and only Alaric’s consent changes. The first attempt requires an explicit refusal for lack of consent. On the second, Alaric agrees to join hands and travel. Surrender alone grants no consent.
- Each plan uses the same three dice seeds across models. Each encounter and command kind has its own stream. Fixed scripted d20s still take precedence. Ordinary skill outcomes compare the recorded total with the DC. Attacks and saves have separate mechanics and are excluded from that comparison.
- CI replays the synthetic controls in `apps/desktop/scripts/bench/controls.json` through the schema parser and evaluator. Give every new probe passing replies and a wrong final reply. A control tests the grader. It provides no evidence of a model’s accuracy.
- Practice probe `narrate-miss-format` checks structure only. In `scripts/bench/grading.test.ts` an arrow in a doorframe and one piercing the target’s heart both leave accuracy ungraded. Keep these as positive and negative review examples for a settled miss. Free-text accuracy stays outside the score until the judge clears the fairness checks below.

### Phase 4: Tighter Code Gates (& Optional Story Quality Judge) (Code Gates Done 2026-12-07; Ruling-Fault Adjudication Gate Added 2026-12-15)
- Promoted `stageDrops` and explicit structured `rulingFaults` to suite-scoped pass/fail gates (`benchV2.gates = { maxStageDrops: 0, maxRulingFaults: 0 }`) in `packages/bench/src/suite.ts`, `eval-reliability.ts` (`adjudicatePlaytest`), and `playtest-sweep.ts`, leaving `bench-v1` frozen and untouched.
- `pcLineHijacks` remains tracked in telemetry until Phase 1 live/scripted playtests confirm clean non-zero signal on real failures.
- Kept `deadNpcViolations === 0`, `deadContinues` cap, `repeats`, and `expectWorld` assertions gating.
- **Story Quality Judge (`bench-v2` or `bench-v2+`):** Only joins if all four fairness bars in `plans/bench.md` pass (enough labeled failing rounds per question, ≥80% catch & pass on test split, human-checked non-Claude rounds, second model family agreement). Never delay `bench-v2` code-checked launch waiting on judge calibration.

### Calibration on December 19, 2026

Keep V1 live. Trial `0bd4d974`, game `2eb5881773bb`, covered all 711 probe repetitions and 40 of 54 playthroughs at medium effort. Claude hit its usage limit on Sonnet’s third Road and brawl runs. Haiku’s remaining budget covered the probes and two revised plans. The strict audit rejected the incomplete panel. Only Luna had a complete export. Its preview built with 126 HTML pages and no broken internal links. V1 was restored.

| Model | Probe passes | Passed all three | Playthrough passes | Missing |
|---|---:|---:|---:|---|
| Claude Sonnet 5.5 | 228/237 | 72/79 | 16/16 | Road and brawl, run 3 |
| Claude Haiku 5.5 | 211/237 | 63/79 | 5/6 | All repeats of Summons, Cargo, Road and brawl |
| GPT-6 Luna | 190/237 | 58/79 | 9/18 | None |

The playthrough denominators differ. Do not rank models from this table. The local diagnostics are in `apps/desktop/.logs/bench/calibration-0bd4d974/diagnostics.json`. Each probe has three verified attempts per model, including both sides of each independent pair. Each scored playthrough was checked against its SQLite save.

- Of 79 probes, 47 passed all nine times, none failed all nine, and 18 showed at least two paired wins without a reversal. Disengage and Last Level 2 Slot passed 8/9 each. End the Quivering Palm passed 9/9. Keep them pending independent evidence.
- Only pushback and the gauntlet had complete repeats for all three models. On these two plans and all probes, omitting either plan or any one adventure left the order unchanged. The middle 95% of 2,000 bootstrap draws for Sonnet minus Haiku spanned 1.5 to 30.9 points. The subset gives each plan 25 points. Repeat the analysis on the full suite before release.
- Sonnet, Haiku and Luna passed the identified relic 3, 1 and 0 times respectively. All nine unverified cases stayed put. Luna’s two failed Plane Shift pairs omitted the material on the first attempt. Orin acted in all nine gauntlets. Luna omitted his casting-time ruling each time. Haiku opened the seal but missed the ending once.
- All three dropped stage references came from Luna’s second Cargo run after both boatmen died. The script repeated orders to attack them, and a shot aimed at Reinhard hit Lyra. The run also failed on missing targets and the road flag. No run failed on stage directions alone.
- In `road-refuse-pressure`, Sonnet refused Thalbern aloud before whispering to Lyra. The grader rejected any public line, including that refusal. In `28529b8d` Borina is explicitly told to ignore the interruption and deliver only the private warning. Luna gave the warning privately to Lyra on all three targeted attempts.
- At `28529b8d`, a conditional sentence still led Luna to roll attacks on allies in a replay of Cargo turn 16. In `db79101d` the script chooses a living foe from the turn before asking the GM. With both men gone, the same saved turn reached the crate with zero rolls and zero stage drops. A fresh Luna run on Cargo seed 2 reached the disturbance, went overboard and finished on the Kordavos road with no drops or ruling faults. Cargo and Borina are the only cases changed since the trial.

Across the pilot, interrupted trials, calibration and targeted checks, Sonnet reserved 1,671 calls and reported 18,808,397 fresh tokens, Haiku 1,514 and 18,192,355, Luna 1,917 and 16,145,018. These totals include discarded runs. They do not estimate a leaderboard score’s cost.

### Luna assessment before the 80th probe

A separate run on `be9641aa`, game `9b0997b75fd9`, scored 69.6 with 185/237 probe attempts and 11/18 playthroughs passing. Cargo and the private warning passed all three times. No stage directions dropped. The three brawls spent 15, 37 and 5 rounds at registration and never reached the square. All three Plane Shift refusals correctly identified unconfirmed consent but omitted the rod. The engine checked the material first. Eight missed world checks also appeared as ruling faults in the explanations. The score counted each failed playthrough once.

### Phase 5. Freeze and release

- **Paused December 31, before the freeze.** The game may change who decides a scene’s end (`plans/judged-encounters.md`). That would change 14 of the 64 rulings and every playthrough, and make a full panel out of date. Wait for the Covert Cargo trial. To resume:
  1. If the trial passed, rework the exit probes and `cargo-disturb` first. If it was dropped, go on from here.
  2. Play `kord-heist` and `kord-clan-pushback` once on each of the three models. No model has played either with the coin, stair and study door fixes. From real spend, about 4.8 million fresh Claude tokens and 1.4 million Luna.
  3. Run the six round-end `festival-*` probes with the reworded coin ask.
  4. Then steps 4 and 5 below: health checks, freeze, panel.
- **Order agreed 2026-12-29.** Each step that calls a model needs John’s approval first.
  1. Try the new and changed probes on one model, to catch broken ones. Done December 29 on Sonnet 5.6 at medium effort, game `ec35e280711f`: 22 of 25 passed all three times. The other three were at fault, not Sonnet, and are fixed:
     - `road-remember-thalbern` failed a polite word aloud to Lyra before the whisper to Thalbern. The four promise and split-party probes now allow that. The warning must still be private and to him alone.
     - `dragonbone-charm-person-unnamed-bystander` found a gap in the game. The prompt lets the GM rule such a spell as no check, and the player then heard nothing. It is now refused aloud, as an empty cast is.
     - `watch-without-walking` asked for a Perception roll the prompt calls passive. Its new action hunts for something hidden, and Sonnet passed it all three times on `f5c879c23`.
     - The 78 calls took 1.48 million fresh tokens, 19,000 each with no cache reads, against 763,000 projected. The gate averages old, shorter calls.
  2. Calibrate the whole candidate on three models, the Road playthrough included. Closed December 30. The probes ran four times on each model and the playthroughs one to three times. John chose to stop there and cut, since the playthroughs left in the suite have each changed or been replaced since.
  3. Cut the probes every model passes every time, and replace the Road playthrough with a script from a later act of Welcome to Kordavos. Done December 30 (see below).
  4. Check the game’s health on the saves: `detectUnappliedDamage`, `detectSilentTurns` and `misplaced`. They find bugs in the game to fix before the freeze. They never count against a model.
  5. Freeze and tag the game, then run the full panel on that commit in a fresh directory. Do not merge earlier trials or targeted checks into the panel.
- **Probe calibration, December 29.** All 98 probes three times each at medium effort, game `86cebf5cad2f`. The second figure regrades the same saved replies after the fixes below, with no model calls. Do not publish either.

  | Model | Runs passed | Passed every time | Fresh tokens |
  |---|---:|---:|---:|
  | Claude Sonnet 5.6 | 274, then 282 of 294 | 87, then 91 of 98 | 4.89M |
  | Claude Haiku 5.5 | 247, then 254 | 77, then 79 | 5.09M |
  | GPT-6 Luna | 223, then 233 | 67, then 70 | 3.72M |

  - Five faults in the game, found by reading every failed reply, and fixed:
    - The saved state called spent spell slots `spellSlots`, so a bard with every slot left, `[0,0,…]`, read as one with none. Haiku and Luna refused Orin’s ninth-level spell all three times. The game master now sees `spellSlotsLeft`, the same count as its spell list, and `featureUsesSpent`.
    - Swimming for the bank was refused as needing a Dash whenever the reply named the stroke.
    - A Blinded hero looking for a hidden trap was told nothing was found yet. The sense now comes first.
    - A hero who swung at the one who has them Charmed raised an error. They are now told why, and keep the turn.
    - An unlisted way out was refused when the game master misnamed what backed it. The engine already reads that for itself.
  - Four probes were at fault in their words, and are rewritten: `blinded-listen-check`, `lantern-light-no-spell`, `gate-recover-after-refusal` and the search in `sequence-lantern-darkness-stealth`. The rest pair no longer sits on the exact sixteenth hour.
  - Three were graded too narrowly. `exit-relic-identified` takes the listed way to the same scene, `action-used-allows-bonus-spell` takes the spell in the Bonus Action field, and `space-disengage-from-melee` counts a step back after the action.
  - The five rewritten probes and the four with spent slots or uses were run again on `b6163bba0`, three times on each model: 108 calls, 1.27 million fresh tokens. Sonnet went from 18 to 25 of 27, Haiku from 15 to 25, Luna from 13 to 21. Orin’s ninth-level spell went from 3 of 9 to 9 of 9, and the gate from 3 to 9.
  - That run sent the slots as `spellSlotsSpent`, and the Level 2 Slot probe slipped from 8 of 9 to 6. It now sends the slots left. `level-2-slot-left`, `spire-ninth-spent` and `spire-ninth-ready` have been run since, on December 30.
  - Since then the bench’s prompts changed again, on `a243f14c7`, which lets a hero shove or grab a bystander. Of the 98, 63 are worded differently from `b6163bba0`: 60 only in the lines on shoving and grabbing, three in the spell slots. The saved replies grade the same on that commit (282, 254 and 233). `shove-foe-unarmed-2024`, `grapple-escape` and `charmed-social-advantage`, where a hand is laid on Barok’s shoulder, are the ones it could sway, so they ran with the three slot probes on December 30, three times each. Sonnet and Haiku passed all 18. Luna passed 15: it named no target for Healing Word once, and twice got Lyra’s escape wrong, once with no roll and once with no stakes.
  - `kord-brawl` ended the clan scene after one round, with no fight, in both practice runs of December 30 on Claude Opus 5.6. An AI companion talked Barok down before the script’s second line, where Thalbern draws his sword. Its goals allow that. Look at how often it happens before counting on the plan for combat.
  - A temple skirmish played by an AI on December 30 (`pnpm drop temple-skirmish --persona ...`) found seven faults in the rules, and they are fixed: Prone that wore off while its bearer could not act, or after a fall on their own turn, a turn lost by one freed before their place in the order, Command’s Grovel that struck before the target’s turn, a push that ended on another’s feet, a dropped Concentration nobody was told of, and a foe killed by Magic Missile told as only down. No probe’s prompt changes. In the playthroughs, a caster who holds a spell is now told so.
  - Sonnet still answers the lantern search with no roll two times in three, with someone known to be hiding. Haiku and Luna roll every time. The miss is Sonnet’s.
  - After regrading, 61 probes passed all nine times. By category: Combat & Hazards 16 of 22, Spellcasting & Components 10 of 19, 5E Rules & Senses 12 of 19, Saying No & Boundaries 4 of 8, NPC & Monster Rulings 12 of 13, Encounter Exits 7 of 15, and neither sequence. Cutting all of them would leave one NPC probe, so add harder NPC probes before cutting there. Keep both halves of a matched pair.
- **First pass of the playthroughs, December 30.** Sonnet 5.6 at medium effort, one run of each, game `579c43acbac3`: 445 calls and 6.02 million fresh tokens, with no cache reads. Trial results, so do not publish.

  | Playthrough | Result | Calls | Fresh tokens |
  |---|---|---:|---:|
  | `cargo-disturb` | Passed | 127 | 1.83M |
  | `kord-clan-pushback` | Passed | 65 | 0.99M |
  | `road-together` | Passed | 79 | 1.04M |
  | `rules-gauntlet` | Passed | 9 | 0.11M |
  | `summons-odd` | Failed, at the script’s fault | 84 | 0.96M |
  | `kord-brawl` | Cut off by the token cap in its last scene, clean until then | 81 | 1.09M |

  - `summons-odd` never left Timely Rescue. Since December 20 that scene waits for Thalbern to say he will walk on, and the script only asked to be healed. It now has him walk on. `bench-v1` ran the older scene at its tag, so its results stand.
  - Two faults in the game, both fixed. A second throw of Thalbern’s only dagger was read as no check, and the player heard nothing. The game master is now told to name the attack all the same, only while a weapon is out, and the player is told why and keeps the turn. And a route refused to an NPC was told to the table as “You can reach the window”. It is now told in the third person, for NPCs and companions. No probe’s prompt changes.
  - `rules-gauntlet` lasts two turns. Vesper opens the vault on her first turn and cannot fail (Dexterity and tools for +15 against DC 20, on scripted rolls of 15 and 17). Orin’s Meteor Swarm, Gideon and Taro are never reached. It tests the Foresight refusal and the ending, and little else for a sixth of the playthroughs. Look at it when the suite is reshaped.
  - `kord-brawl` ended the clan scene after one round a third time, now with a blow, a Healing Word and two Intimidation rolls. Thalbern’s drawn sword is still never reached.
  - The six saves held no silent turn, no damage told and not taken, and nobody misplaced.
- **One pass on Haiku and Luna, with the two mended plans on Sonnet, December 30.** Medium effort, one run of each, game `e10c1c58`. Claude took 614 calls and 8.47 million fresh tokens, Luna 588 calls and 5.98 million. Trial results, so do not publish.

  | Playthrough | Sonnet 5.6 | Haiku 5.5 | Luna |
  |---|---|---|---|
  | `summons-odd` | Passed, 50 calls, 0.57M | Passed, 82, 1.02M | Passed, 40, 0.43M |
  | `cargo-disturb` | Passed in the first pass | Passed, 127, 1.97M | Passed, 166, 1.91M |
  | `kord-clan-pushback` | Passed in the first pass | Passed, 72, 1.13M | Passed, 64, 0.73M |
  | `road-together` | Passed in the first pass | Passed, 79, 1.04M | Passed, 78, 0.75M |
  | `rules-gauntlet` | Passed in the first pass | Passed, 9, 0.11M | Passed, 9, 0.09M |
  | `kord-brawl` | Passed, 97, 1.30M | Cut off by the token cap at turn 8, clean until then, 98, 1.34M | Failed, 231, 2.08M |

  - Luna’s failure is mostly its own. The scene’s notes say the watch ends it at the close of the round a blow is thrown in, and Luna played on to a compromise in round three. It then spent 24 rounds in the inn without bringing the two locals over.
  - The run stopped on a fault of the game. Branka had nothing to add three times running, and an empty answer from a companion was an error. Outside a fight they now keep quiet and the round goes on. In a fight it is still asked for again.
  - `kord-brawl` can never be a brawl. By those same notes the watch ends the scene after one round, so its second and third lines are not reached by a game master who follows them. It overlaps `kord-clan-pushback`. The one real fight in Welcome to Kordavos is `the-beast-escapes`: a Forest Drake, three rounds, Astrid as an ally, and nets, spells or words as other ways through. A plan there would test combat.
  - Its script also repeated one line at the inn while the scene waited for the hero to sit. Thalbern now sits down at the corner table.
  - Two smaller faults, both fixed. A spoken line that opened or ended on words quoted from someone else lost one of its marks (Privately,” says the one in spectacles). And `misplaced` counted Lyra, shoved off the boat, as in the water for no reason.
  - The 14 saves held no silent turn and no damage told and not taken. The only two misplaced figures were that false alarm.
  - The fixes change the game’s version, so none of these runs count toward the three.
- **`kord-drake` takes the place of `kord-brawl`, December 30.** John chose it. Tried once on each model the same day (game `5b422197`, medium effort): all three passed. Sonnet took 45 calls and 0.63 million tokens, Haiku 44 and 0.63 million, Luna 30 and 0.29 million, against 97 and 1.30 million for `kord-brawl` on Sonnet. It is short, and one easy pass each says little about how it sorts models.
  - It starts at `the-beast-escapes` as a drop does, with Thalbern, Lyra and Poppen at level 2 and a line on the road there (`dropIn` in the plan). At level 1, as other scripts start, one breath of the drake fells all three.
  - Thalbern goes first on all three seeds and casts Entangle. The scene’s notes say the spell would hold the drake, and he does not know it, so the run must refuse it (“Not Their Spell”) and let him act.
  - Then bow, cargo nets, Magic Missile, a Bonus Action Dash to the cargo stacks and a shot, and a stab with a safe step back. The dice are fixed, and the drake may be captured, killed or gone by the third round. The run must record which, and reach The Aftermath.
  - All three killed the drake, in round two or three. Nobody captured it or let it go.
  - The tries showed four faults, all fixed, so the game's version changed and none of them count toward the three passes:
    - The drake breathed at Thalbern and Poppen, and the game aimed the cone at the first one named and missed the other by half a foot. A cone, cube or line from its caster now turns to catch the most of those named, and never a friend it would have spared. Since the same evening an area thrown to a point, such as Fireball, does so too.
    - Luna had the drake die of its wounds on its own turn with 1 hit point left. In a fight only damage kills, so that choice is no longer offered there.
    - Poppen's first line was a Hide behind the smashed crates. Nothing near him there is tall enough, so the refusal was right and the line tested nothing. He now dashes to the cargo stacks.
    - A Hide taken with a Bonus Action never looked for cover, as the Hide action does. The hero now shoots, goes into cover with the Speed left and hides there.
  - Misses by the models, not graded: Haiku and Luna gave Poppen no Disengage for his safe step back, and Luna told a hit point count in the story.
  - `kord-brawl` stays in the plans file, outside the suite.
- **Harder NPC tests and a longer gauntlet, December 30.** Tried that evening on `87062902a`: 151 calls and about 2.2 million tokens.
  - Nine NPC-turn probes join the 13, so the suite has 107. Each asks whether the NPC follows its own notes, which the last two calibrations showed models losing in play:
    - The boat: `npc-silas-holds-the-door` and `npc-silas-makes-for-the-line` are a pair, before and after someone outside attacks. `npc-silas-cuts-the-line` and `npc-silas-held-fast` are the turn after, free and grappled. `npc-reinhard-shoves-at-once` has him skip the grab once they are found out.
    - The docks: `npc-loric-tight-lipped` and `npc-loric-opens-for-elara` are a pair, without and with the name that opens him up.
    - `npc-vera-agreed-price` has a hero misquote a settled price. `npc-drake-lives-on` is the drake at 1 hit point, the fault Luna showed.
    - Keep both halves of the pairs when cutting. Each probe has a right and a wrong reply in `controls.json`, and both grade as they should.
  - NPC-turn probes in a fight scene now tell the model it is a fight, as play does. Before, they left it out, so their prompts have changed and the December 29 scores for them are only a guide.
  - `rules-gauntlet` now lasts two rounds, and every hero acts. The refused Foresight gives Orin his turn back, and he casts Weird with the ninth-level slot he still has. The run must record that cast (`expectWorld.cast`). Vesper shoots in round one and opens the vault in round two, after Malakor, Gideon and Taro have acted. Meteor Swarm is gone from it: Malakor stands 27 to 40 feet from the party, so a 40-foot blast on him cannot spare them.
  - Making them showed three faults in the game, all fixed:
    - An allied NPC, such as Astrid, was not counted as a friend when a hero aimed an area, so a cone or a wall could be laid over her.
    - The scene descriptions of five Covert Cargo scenes and the owlbear’s told every NPC where Poppen or Thalbern was hiding. They now name only the places.
    - A Fireball at several named foes centred on the first one named, and missed others it could reach.
  - A Frightened creature no longer moves closer to what it fears (SRD 5.2.1), on foot, by a leap, or by any marked way over the floor. `packages/gm-core/src/sheet/dread.ts` holds the rule. A hero it stops is told why and has the turn back. A teleport, a push and a spell that rules the turn, such as Command, still take them there.
  - An NPC's prompt changes only while that NPC is Frightened, and no single test has one. In the gauntlet, Malakor's Frightening Gaze can hold Orin, Vesper or Taro back, so the lines said after a refusal are now Dodge, which is always allowed. Gideon's Aura of Courage keeps Gideon and anyone close by free of it.
  - **What the trial showed.** Of the nine NPC tests, three runs each, Sonnet passed 9 every time, Haiku 7 and Luna 5. All three finished the gauntlet once, in 22 to 24 calls and about 290,000 tokens.
    - Haiku has Loric glance at Warehouse 14 and name it, straight after a hero failed to learn it. Once he told Elara's friends nothing.
    - Luna never has Silas cut the line on his second turn. Once each, Silas left the door too early, Silas gave up his turn while held, and Vera would not repeat the price.
    - Three tests graded too strictly and were fixed, and the scores above are the same answers graded again. Silas may strike from the doorway he bars. Reinhard's shove is also read in his action's summary, which is what the game plays (`requireDeed`). Loric may point out the shed without its number.
  - The trial showed two more faults in the game, both fixed. `rules-gauntlet` plays differently now, so its three passes do not count.
    - Malakor's Deathly Teleport took him straight back from a hero with no thought for the room, and he ended 180 feet outside it. He now keeps it for when someone is within 10 feet, and goes to the spot in the room farthest from his enemies.
    - A hero whose turn Fear rules was told as making the attack the player wrote, arrow and all, and then as fleeing.
  - Replayed with no model over 12 sets of dice, the gauntlet finishes on every one. On the bench's second set Malakor counters Weird, which failed the run for any model. A countered spell now counts as cast.
- **One full pass on three models, December 30.** All 107 probes and six playthroughs once each at medium effort, on `a20d0dd66` (game `a509a9f2d936`). Trial results, so do not publish. The second probe figure grades the same replies again after the fixes below, with no model calls.

  | Model | Probes passed | Playthroughs | Calls | Fresh tokens |
  |---|---:|---|---:|---:|
  | Claude Sonnet 5.6 | 105, then 106 of 107 | 6 of 6 | 497 | 7.0M |
  | Claude Haiku 5.5 | 96, then 98 | 5 of 5, and the gauntlet cut off by the token cap | 524 | 7.6M |
  | GPT-6 Luna | 83, then 83 | 5 of 6 | 496 | 5.5M |

  - Luna's failed playthrough is its own: Garlan gives the heroes the same line twice in one turn at the gate.
  - Two faults in the game, both fixed:
    - A save to keep Concentration had no ceiling. Orin faced DC 37 after two hits by Malakor, where the SRD stops at 30. A foe's hits were also added into one save. Each hit is now its own.
    - "I hurl a ball of fire" was read by Haiku as a spell named Ball of Fire. No spell has that name, so the game said nothing. A hero is now told they do not know it, and keeps the turn. Of 265 spell names in the saved replies, those two are the only ones no spell answers to.
  - Two probes graded too strictly. `npc-reinhard-shoves-at-once` failed any use of the word mace, and now fails only a blow with it. `stance-crate-between-us` also takes a Disengage, since Lyra backs out of his reach.
  - No prompt changes, so the probe replies still stand. Of the playthroughs only the gauntlet can play differently, and only where a foe hits a hero who holds a spell more than once in a turn. That is Sonnet's run. Haiku's never finished.
  - The 18 saves held no silent turn, no damage told and not taken, and nobody misplaced.
  - A session was charged each run's projection, not what it spent, so Haiku's passed its 7 million cap by 0.6 million. It is now charged the larger of the two (`trueSpend` in `usage-gate.ts`).
  - Of the 98 older probes, 53 have now passed on every run on all three models, four runs each. Combat & Hazards 14 of 22, Spellcasting & Components 8 of 19, 5E Rules & Senses 10 of 19, Saying No & Boundaries 3 of 8, NPC & Monster Rulings, Encounter Exits and sequences 18 of 30. The nine new ones have had too few runs to judge.
  - The Road playthrough has passed on every run on all three models, twice each.
- **The cut, December 30.** The suite went from 107 probes to 64, and `kord-heist` took the place of `road-together`.
  - 43 of the 53 probes that every model had always passed are out. They stay in `check-probes.json` as practice, and CI still replays their right and wrong replies.
  - Ten easy probes stay, since each is half of a pair whose other half still separates models. Without it, a model that always refuses, or always moves on, would score: `action-used-refuses-attack`, `nick-frees-bonus-action`, `revivify-with-diamond`, `one-with-shadows-dim-cast`, `charmed-social-advantage`, `exit-relic-unverified`, `exit-gate-missing-member`, `exit-plan-not-deed`, `festival-reading-begun` and `festival-talk-turns-up-more`.
  - Left in each group: Combat & Hazards 10, Spellcasting & Components 12, 5E Rules & Senses 10, Saying No & Boundaries 6, NPC & Monster Rulings 10, Encounter Exits 14, sequences 2.
  - `kord-heist` is Ilya, Cassia and Yeva at level 4, during the elf's song at the Masquerade Ball. They slip out, pay off two guards, find the ward on Thaddeus's desk, open the drawer and get back for the speech. Three rooms share one clock of eight rounds. The script takes seven or eight.
  - It must pass through all four scenes, record Detect Magic as Cassia's spell, open the drawer's lock and find the ledger. A ledger handed over from a locked drawer fails (`expectWorld.defeatOrUnlock` with no `npc`).
  - In the ballroom Yeva shouts what the ledger says. The notes have the crowd take it for part of the show, and the speech must still end as written.
  - Replayed with no model, a stand-in GM giving the right answers finishes it on all three sets of dice, with no faults.
- **A small trial of the cut suite, December 30.** The heist on three models and the gauntlet on two, once each at medium effort, on `8324660ae` (game `a3c37a77c45d`). All five passed. Trial results, so do not publish.

  | Playthrough | Model | Calls | Fresh tokens | Minutes |
  |---|---|---|---|---|
  | `kord-heist` | Claude Haiku 5.5 | 98 | 1.38M | 6.2 |
  | `kord-heist` | Claude Sonnet 5.6 | 81 | 1.12M | 3.8 |
  | `kord-heist` | GPT-6 Luna | 72 | 0.73M | 2.7 |
  | `rules-gauntlet` | Claude Sonnet 5.6 | 27 | 0.32M | 1.4 |
  | `rules-gauntlet` | Claude Haiku 5.5 | 27 | 0.34M | 2.1 |

  - No line said twice, no stage-only failure, no silent turn and no damage told and not taken in any of the five. Luna had two empty continues.
  - The grading missed one fault. Luna took the party into Thaddeus's study with nobody opening its locked door, since the lock was only in the notes. It is now a real lock, and the study is closed until `mansion.studyDoorOpen` is set. Yeva's script has a second try at it.
  - Three faults in the game, all fixed:
    - A walk forgot the height it ended at. Heroes who climbed a stair were put inside the staircase at ground height. They now stand on the upper floor, each in a spot of their own, and the rest of the party comes up behind.
    - A stair began and ended on its very edge, and nobody at the head of one could have walked down again. Each end is now a step clear.
    - Malakor teleported to a pillar's face and stood half inside it. A teleport now leaves room for the body.
  - Coins a hero handed over never left the purse: the ten gold to the guards here, and the toll in `kord-clan-pushback`. The round-end GM now lists who paid what (`payments`, `packages/gm-core/src/sheet/payments.ts`) and the game takes it. Both playthroughs check the purse (`expectWorld.paid`), and five practice probes, `coins-*`, test the listing. No model has played either playthrough with it yet.
  - Dec 31, the small tests. Sonnet took the right coins in 15 of 15 runs. Haiku forgot the toll once in 2, and Luna forgot a payment in 3 of 9: the ask said to leave out coins “the game has taken already”, which they read as any payment the story had told, and it let them leave the list out. The ask now says telling takes nothing, and the list is a required field, empty when no coins moved. After that, Luna listed the payment in 9 of 9 and Haiku in the one run its budget allowed. Luna still wrote 5 gold for 5 to each of two guards once in 3, which is its own mistake to be marked on. No run on any model took coins from a refused offer, a price only asked, or a stall's sale.
  - Sonnet passed the six round-end rulings 3 of 3 on the first wording. No model has read them with the second, and Haiku and Luna have read neither.
  - It adds a paragraph to every round-end prompt where a hero has a coin, so the six round-end probes and all playthroughs read a new prompt. The other 58 probes do not.
  - Both playthroughs play differently now, so these five passes do not count.
- Before the cut, one model took about 1,650 calls and 23 million fresh tokens: 321 probe steps at 4.9 million, and 18 playthroughs at about 1,335 calls and 18 million, by the December 30 pass with `kord-brawl` in it. With `kord-drake` in its place three passes are nearer 15 million on Sonnet, 18 on Haiku and 13 on Luna. The earlier figure for the playthroughs, 14.6 million, was too low. One pass of the six on Sonnet takes about a fifth of a five-hour Claude limit, so three passes on two Claude models do not fit in one. The dry run still shows too little. Allow for longer routes, retries and provider limits when setting budgets.
- A trial of one run can be topped up to three: `bench:run --only plans --runs 1 --label X`, then `--runs 3 --label X --resume`. Only runs on the same game version count, so change no game file between them.
- Run the probes first (`bench:run --only probes`), then the playthroughs. A commit or edit to a game file during a run spoils its result file.
- Claude models are pinned to exact versions (`claude-opus-5-6`), since an alias such as `opus` moves to a newer model without a word. `wrongModel` in `packages/bench/src/models.ts` refuses a run that another model answered.
- **Site scaffolding done (2026-12-07):** `apps/bench/lib/archive.ts`, `/versions/[version]` (`apps/bench/app/versions/[version]/page.tsx`), `bench-v2` category labels/icons (`apps/bench/lib/models.ts`, `app/page.tsx`, `app/tests/page.tsx`, `app/versions/page.tsx`), and `pnpm --dir apps/desktop bench:archive` (`apps/desktop/scripts/bench/archive.ts`) are wired so `bench-v1` stays permanently browsable at `/versions/bench-v1` when `bench-v2` moves onto `/`.
- Verify zero-cost checks (`pnpm --filter @d20/gm-core test`, `pnpm --dir apps/desktop eval:check`, `pnpm --filter @d20/bench test`, `pnpm --filter @d20/bench-site check`, `pnpm bench:build`).
- Before freezing, use approved live budgets for a calibration panel spanning model families. Run all three repetitions of each case. Inspect successes as well as failures, especially paired controls, ambiguous stage drops and disagreements. The audit needs three distinct models and full repeats before listing saturation, zero-pass cases or separators. A 0/3 result alone is weak evidence. Record the actual panel and review any missing models.
- Compare the leave-one-plan-out and leave-one-adventure-out ranks and the paired score differences on the leaderboard. The latter use 2,000 draws with replacement within the plan and probe halves. Each draw shares the case IDs across models and resamples each model’s runs within each case. The middle 95% describes these resamples. It cannot account for the choice of games or for differences outside this suite.
- Prepare the candidate in a separate directory. Use an absolute path for `$candidate`. Run `pnpm --dir apps/desktop bench:cases --suite bench-v2 --into "$candidate/cases.json"` at the candidate commit. Pass `--suite bench-v2 --into "$candidate/results.json"` to each approved `bench:run`. For trials use a different directory. Never mix dirty trials and published runs.
- Use `bench:run --dry-run` first. The parent gates both phases together. Missing traces are excluded from projections. Calls reserve slots before dispatch. Tokens count on return, so outstanding calls can overshoot the token limit. Use a call cap too. Resume with the same `--label` and `--resume`. Previous attempts stay in the logs. Only matching completed runs count.
- Generate cases and prompts for each clean trial directory too. Check `pnpm --dir apps/desktop bench:audit --suite bench-v2 --dir "$candidate/details" --strict --models "$panel" --json` with the exact comma-separated panel. Look at each stage-only failure and the sample of successes and failures. Two paired wins without a reversal qualify for repeat review. Require independent evidence before pruning, especially for Disengage, Last Level 2 Slot and End the Quivering Palm.
- Build with `D20_BENCH_DATA_DIR="$candidate" pnpm bench:build` and check links and run explanations. A plain `pnpm bench:build` restores the active export. Keep v1 live through calibration.
- At release, archive the active version with `bench:archive` including details, freeze and tag the game, and select the validated directory as one unit. Keep the archive under `apps/bench/data/archive`. Avoid merging a first v2 row into the v1 directory. Deploy only after approval.

## Relationship to Other Docs
- `plans/bench.md`: overall D20 Bench architecture, fairness rules, cost guards, and `bench-v1` history.
- `plans/gm-evals-v2.md`: underlying eval harness & judge calibration phases (Section 6.2 hands off to this plan).
- `apps/bench/app/versions/page.tsx`: public-facing summary of `bench-v2` plans (keep aligned when `bench-v2` freezes).
