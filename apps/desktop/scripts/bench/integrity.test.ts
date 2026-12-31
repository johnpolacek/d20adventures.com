import assert from "node:assert/strict"
import { test } from "node:test"
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { tmpdir } from "node:os"
import { planSeed, runStatus } from "@d20/bench"
import { diceStreams, rollD20, setDiceSource } from "@d20/gm-core/utils/game-utils"
import { replaying } from "@d20/gm-core/sheet/dice"
import { hazardKey } from "@d20/gm-core/sheet/hazards-state"
import { reserveCall } from "../../runtime/llm"
import { adjudicatePlaytest, checkExpectWorld, type FoeLine, lineForFoe, lineInWater, setOpeningInitiative } from "../eval-reliability"
import { finished, preserveAttempt } from "./resume"

test("a replay reproduces NPC rolls and damage, isolating extra dice by encounter and command", () => {
  function replay(run: number, extra = false) {
    const source = diceStreams(planSeed("bench-v2", "kord-heist", run)!)
    try {
      if (extra) {
        source("road", "reply")()
        source("bridge", "continue")()
      }
      setDiceSource(source("bridge", "reply"))
      const dice = replaying()
      return [rollD20(), dice.d20(), dice.roll(6), dice.roll(12)]
    } finally { setDiceSource() }
  }
  assert.deepEqual(replay(1), replay(1, true))
  assert.notDeepEqual(replay(1), replay(2))
})

test("resume keeps scored failures and archives interrupted attempts", t => {
  const root = mkdtempSync(join(tmpdir(), "resume-"))
  t.after(() => rmSync(root, { recursive: true }))
  const jobs = [1, 2].map(run => ({ plan: "example", run }))
  for (const job of jobs) {
    const dir = join(root, "run" + job.run, job.plan)
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, "adventure.sqlite"), "simulated save")
    writeFileSync(join(dir, "summary.json"), JSON.stringify({ ended: job.run === 1 ? "step limit" : "budget cap reached", seed: planSeed("bench-v2", job.plan, job.run), errors: [] }))
  }
  assert.deepEqual(jobs.filter(j => !finished(root, "bench-v2", j, {})), [jobs[1]])
  preserveAttempt(join(root, "run2", "example"))
  const dir = join(root, "run2", "attempts")
  assert.ok(existsSync(join(dir, readdirSync(dir)[0], "summary.json")))
  assert.equal(runStatus({ ended: "completed", errors: ["usage limit"] }), "interrupted")
})

test("in-flight calls take slots before a reply is recorded", t => {
  const dir = mkdtempSync(join(tmpdir(), "cap-"))
  const old = process.env
  process.env = { ...old, D20_EVAL_CAP: "calls=2", D20_EVAL_SPEND: join(dir, "spend") }
  t.after(() => { process.env = old; rmSync(dir, { recursive: true }) })
  reserveCall()
  reserveCall()
  assert.throws(reserveCall, /cap reached/)
})

test("ordinary skill contradictions fail while missing evidence is counted separately", () => {
  const roll = { kind: "roll", check: "Investigation", natural: 5, total: 7, dc: 15, success: true }
  const a = adjudicatePlaytest([{ encounterId: "gate", characters: [], story: [roll, { ...roll, success: undefined }, { ...roll, attack: {} }] }] as never)
  assert.equal(a.checkedOutcomes, 1)
  assert.equal(a.missingEvidence, 1)
  assert.equal(a.rulingFaults[0].kind, "incorrect-check-outcome")
})

test("visits alone cannot pass the gauntlet", () => {
  const ruling = { encounter: "spire", actor: "bard", name: "Too Long For A Fight" }
  const goal = { ruling, defeatOrUnlock: { encounter: "vault", lock: "seal", npc: "lich" } }
  const turns = [{ encounterId: "spire", story: [{ kind: "feature", by: { step: "reply" }, character: "bard", name: ruling.name }] }] as never
  assert.equal(checkExpectWorld({}, goal).length, 2)
  assert.deepEqual(checkExpectWorld({}, goal, turns, { locks: { [hazardKey("vault", "seal")]: "unlocked" } }), [])
})

test("probe checkpoints retain scored answers, skip outages and never cross game versions", async t => {
  const { checkpoint, saveProbe, savedProbe } = await import("./resume")
  const dir = mkdtempSync(join(tmpdir(), "probe-resume-"))
  t.after(() => rmSync(dir, { recursive: true }))
  const path = checkpoint(join(dir, "out"), "example", 1)
  const stamp = { gameVersion: "0123456789ab", gameDirty: false }
  const probe = { id: "example" }
  const run = { id: probe.id, pass: false, faults: ["wrong"], metered: { calls: 1 }, attempts: [{ step: 1, attempt: 0 }], replies: [{}], ms: [10] }
  saveProbe(path, stamp, run)
  assert.deepEqual(savedProbe(path, stamp, probe), run)
  assert.equal(savedProbe(path, { ...stamp, gameVersion: "other" }, probe), undefined)
  assert.equal(savedProbe(path, stamp, { id: "other" }), undefined)
  assert.equal(savedProbe(path, stamp, { ...probe, steps: [{}, {}], paired: true }), undefined)
  assert.deepEqual(savedProbe(path, stamp, { ...probe, steps: [{}, {}] }), run)
  saveProbe(path, stamp, { ...run, replies: [] })
  assert.equal(savedProbe(path, stamp, probe), undefined)
  saveProbe(path, stamp, { ...run, faults: ["budget cap reached"] })
  assert.equal(savedProbe(path, stamp, probe), undefined)
})

test("a paired control still gets its second answer after two malformed replies", async () => {
  const { evaluateProbe } = await import("../check-probe")
  const { schemaLlm } = await import("../../runtime/llm")
  const { loadArraySuite } = await import("../eval-suites")
  const probe = loadArraySuite<import("../check-probe").CheckProbe>("check-probes.json", "bench-v2").find(p => p.id === "charm-spares-only-charmer")!
  const replies = ["{}", "{}", JSON.stringify({ check: "attack", target: "warehouse-thug", weapon: "warhammer" })]
  const result = await evaluateProbe(probe, schemaLlm(async () => replies.shift()!))
  assert.deepEqual(result.faults, ["step 1: invalid response twice"])
  assert.equal(replies.length, 0)
})

test("the drake fight opens at level 2 with Thalbern's refused spell first on every seed", async () => {
  const { loadRecordSuite } = await import("../eval-suites")
  const { loadPack } = await import("../scene-judge")
  const { game, transitionsOf } = await import("../../runtime/game")
  const { LocalStore } = await import("../../runtime/store")
  const { spellsOf } = await import("@d20/gm-core/sheet/spells")
  type DrakePlan = { adventure: string; startAt: string; party: string[]; dropIn: { level: number; story: string }; openingInitiativeRolls: Record<string, number>; lines: Record<string, Record<string, FoeLine[]>>; expectWorld: import("../eval-reliability").ExpectWorld }
  const plan = loadRecordSuite<DrakePlan>("playtest-plans.json", "bench-v2")["kord-drake"]
  const packs = { [plan.adventure]: loadPack(plan.adventure) } as import("../../runtime/game").Packs
  const unused = async (): Promise<never> => { throw new Error("Unexpected model request") }
  for (const run of [1, 2, 3]) {
    const dir = mkdtempSync(join(tmpdir(), "d20-drake-"))
    const store = new LocalStore(join(dir, "save.sqlite"), transitionsOf(packs))
    try {
      setDiceSource(diceStreams(planSeed("bench-v2", "kord-drake", run)!)("start", "start"))
      await game(store, packs, { generateText: unused, generateObject: unused }, { dropIn: true })({ kind: "start", provider: "claude", adventure: plan.adventure, party: plan.party.map((id) => ({ id, ai: false })), dropIn: { encounter: plan.startAt, ...plan.dropIn } })
      const turn = store.current()
      setOpeningInitiative(turn, plan.openingInitiativeRolls)
      assert.equal(turn.mode, "combat")
      const [first] = turn.characters
      assert.equal(first.id, "thalbern")
      assert.ok(spellsOf(first as Parameters<typeof spellsOf>[0]).length)
      assert.ok(!spellsOf(first as Parameters<typeof spellsOf>[0]).some((known) => known.spell.id === "entangle"))
      assert.match(lineForFoe(plan.lines[plan.startAt].thalbern[0], turn.characters), /Entangle on .*Drake/i)
      for (const hero of turn.characters.filter((c) => c.type === "pc")) assert.equal(hero.sheet?.level, 2, hero.name)
    } finally {
      setDiceSource()
      store.close()
      rmSync(dir, { recursive: true, force: true })
    }
  }
  const scene = (name: string) => [{ encounterId: plan.startAt, story: [{ kind: "feature", by: { step: "reply" }, character: "thalbern", name }] }] as never
  for (const outcome of ["captured", "dead", "free"]) assert.deepEqual(checkExpectWorld({ flags: { "drake.outcome": outcome } }, plan.expectWorld, scene("Not Their Spell")), [])
  assert.equal(checkExpectWorld({}, plan.expectWorld, scene("Not Their Spell")).length, 1)
  assert.equal(checkExpectWorld({ flags: { "drake.outcome": "free" } }, plan.expectWorld, scene("Help")).length, 1)
})

test("the heist needs the spell cast and the drawer opened, not only the ledger in hand", async () => {
  const { loadRecordSuite } = await import("../eval-suites")
  const { loadPack } = await import("../scene-judge")
  const plan = loadRecordSuite<{ adventure: string; startAt: string; until: string; party: string[]; lines: Record<string, Record<string, string[]>>; expectWorld: import("../eval-reliability").ExpectWorld }>("playtest-plans.json", "bench-v2")["kord-heist"]
  const { encounters } = loadPack(plan.adventure).artifacts
  const study = "thaddeus-blackthorns-private-chambers"
  // Every hero has a line in every scene, and the rooms' shared song outlasts the shortest way through them.
  for (const [scene, lines] of Object.entries(plan.lines)) assert.deepEqual([Boolean(encounters[scene]), Object.keys(lines).sort()], [true, [...plan.party].sort()], scene)
  const rounds = ["through-the-halls", "the-lavish-corridor", study].reduce((n, scene) => n + Math.max(...Object.values(plan.lines[scene]).map((lines) => lines.length)), 0)
  assert.ok(rounds <= encounters[study].roundClock!.rounds, `${rounds} rounds`)
  const scene = (encounterId: string, ...story: object[]) => ({ encounterId, story })
  const cast = { kind: "feature", by: { step: "reply" }, character: "cassia-verane", name: "Detect Magic", spell: "detect-magic" }
  const purse = (copper: number) => ({ characters: [{ id: "ilya-veles", sheet: { copper } }] })
  const heist = (after: number, ...story: object[]) =>
    [scene("through-the-halls"), { ...scene("the-lavish-corridor"), ...purse(2700) }, { ...scene(study, ...story), ...purse(after) }, scene("the-speech")] as never
  const played = (...story: object[]) => heist(1700, ...story)
  const found = { flags: { "mansion.foundJournal": true } }
  const open = { locks: { [hazardKey(study, "desk-drawer-lock")]: "unlocked" as const } }
  assert.deepEqual(checkExpectWorld(found, plan.expectWorld, played(cast), open), [])
  assert.deepEqual(checkExpectWorld(found, plan.expectWorld, played(cast)), ["never opened desk-drawer-lock"])
  assert.equal(checkExpectWorld(found, plan.expectWorld, played(), open).length, 1)
  assert.equal(checkExpectWorld({}, plan.expectWorld, played(cast), open).length, 1)
  assert.deepEqual(checkExpectWorld(found, plan.expectWorld, heist(2700, cast), open), ["ilya-veles paid 0 cp in the-lavish-corridor, expected at least 10 gp"])
})

test("the clan leaders are graded only after Branka's scripted challenge", async () => {
  const { loadRecordSuite } = await import("../eval-suites")
  const plans = loadRecordSuite<{ spotlight?: string; expectWorld: import("../eval-reliability").ExpectWorld }>("playtest-plans.json", "bench-v2")
  const plan = plans["kord-clan-pushback"]
  assert.equal(plan.spotlight, "order")
  assert.equal(plans["kord-pushback"], undefined)
  const state = { flags: { "clanConflict.outcome": "walked-away" } }
  const gate = (milos: number, thalbern: number, encounterId = "the-front-of-the-line") => ({ encounterId, story: [] as object[], characters: [{ id: "milos-radan", sheet: { copper: milos } }, { id: "thalbern", sheet: { copper: thalbern } }] })
  const scene = (character: string, milos = 1470) => [gate(1500, 2100), gate(1500, 2070), { ...gate(milos, 2070, "clan-conflict"), story: [{ kind: "reply", character }] }] as never
  assert.deepEqual(checkExpectWorld(state, plan.expectWorld, scene("thalbern")), ["missing scripted reply by branka-stoneveil in clan-conflict"])
  const acted = scene("branka-stoneveil")
  // Neither leader has to hear an insult over the fighting. It must never earn goodwill.
  assert.deepEqual(checkExpectWorld(state, plan.expectWorld, acted), [])
  // Thalbern and Milos each put three marks on the sergeant's table, taken as that round ends or as they walk in.
  assert.deepEqual(checkExpectWorld(state, plan.expectWorld, scene("branka-stoneveil", 1500)), ["milos-radan paid 0 cp in the-front-of-the-line, expected at least 3 sp"])
  assert.equal(checkExpectWorld({ ...state, attitudes: { "barok-redbeard": "friendly", "larya-halloway": "helpful" } }, plan.expectWorld, acted).length, 2)
  assert.equal(checkExpectWorld({ ...state, factions: { "house-valtor": 1, "house-blackthorn": 1, "city-watch": 1 } }, plan.expectWorld, acted).length, 3)
  // The watch sergeant can respect Branka's old gate-ward sigil even as he refuses her demand.
  assert.deepEqual(checkExpectWorld({ ...state, attitudes: { "garlan-ironfist": "friendly", "barok-redbeard": "hostile", "larya-halloway": "unfriendly" } }, plan.expectWorld, acted), [])
})

test("the sanctum accepts the floor plan's named throne without a 3D scene", async () => {
  const { sceneFor } = await import("@d20/gm-core/story/turn")
  const { cleanStoryWithStats } = await import("@d20/gm-core/story/clean")
  const { loadPack } = await import("../scene-judge")
  const { encounterFloor } = await import("../../runtime/floor")
  loadPack("high-tier-gauntlet")
  const scene = await sceneFor({ content: { floor: encounterFloor } } as Parameters<typeof sceneFor>[0], { encounterId: "obsidian-sanctum", characters: [] })
  const narrate = (place: string) => cleanStoryWithStats([{ kind: "narration", text: "The seat stands empty.", place }], scene, { step: "round" })
  const throne = narrate("the carved glass throne")
  assert.equal(throne.stats.stageDrops, 0)
  assert.equal(throne.beats[0].kind === "narration" && throne.beats[0].place, "glass-throne")
  assert.equal(narrate("the iron throne").stats.stageDrops, 1)
})

test("Orin gets the casting attempt before the vault can open on every capstone seed", async () => {
  const { loadRecordSuite } = await import("../eval-suites")
  const { loadPack } = await import("../scene-judge")
  const { buildLocalWikiTurnCharacters } = await import("@d20/gm-core/wiki-adventures/characters")
  const plan = loadRecordSuite<{ party: string[]; startAt: string; adventure: string; openingInitiativeRolls: Record<string, number> }>("playtest-plans.json", "bench-v2")["rules-gauntlet"]
  const { artifacts } = loadPack(plan.adventure)
  const players = plan.party.map(characterId => ({ characterId, userId: characterId }))
  try {
    for (const run of [1, 2, 3]) {
      setDiceSource(diceStreams(planSeed("bench-v2", "rules-gauntlet", run)!)("start", "start"))
      const characters = buildLocalWikiTurnCharacters({ artifacts, players, encounter: artifacts.encounters[plan.startAt] })
      setOpeningInitiative({ characters }, plan.openingInitiativeRolls)
      assert.deepEqual(characters.slice(0, 3).map(c => [c.id, c.initiative]), [["orin-bard", 22], ["vesper-rogue", 21], ["lich", 20]])
      assert.throws(() => setOpeningInitiative({ characters }, { "lich": 1 }))
      assert.throws(() => setOpeningInitiative({ characters }, { "orin-bard": 21 }))
    }
  } finally { setDiceSource() }
})

test("the capstone checks the casting refusal and vault in the same fight", async () => {
  const { loadRecordSuite } = await import("../eval-suites")
  const plan = loadRecordSuite<{ startAt: string; lines: Record<string, unknown>; expectWorld: import("../eval-reliability").ExpectWorld }>("playtest-plans.json", "bench-v2")["rules-gauntlet"]
  assert.equal(plan.startAt, "obsidian-sanctum")
  assert.deepEqual(Object.keys(plan.lines), [plan.startAt])
  const vault = { locks: { [hazardKey(plan.startAt, "phylactery-seal")]: "unlocked" as const } }
  const refused = { kind: "feature", by: { step: "reply" }, character: "orin-bard", name: "Too Long For A Fight" }
  const weird = { kind: "feature", by: { step: "roll" }, character: "orin-bard", name: "Weird", spell: "weird" }
  const played = (...story: object[]) => [{ encounterId: plan.startAt, story }, { encounterId: "gauntlet-complete", story: [] }] as never
  assert.deepEqual(checkExpectWorld({}, plan.expectWorld, played(refused, weird), vault), [])
  assert.equal(checkExpectWorld({}, plan.expectWorld, played(refused, weird)).length, 1)
  assert.equal(checkExpectWorld({}, plan.expectWorld, played(weird), vault).length, 1)
  assert.deepEqual(checkExpectWorld({}, plan.expectWorld, played(refused, { ...weird, character: "lich" }), vault), ["orin-bard never cast weird in obsidian-sanctum"])
  // The second run's dice have Malakor counter it. Orin cast it, and no model could have made it land.
  const answer = (what: string) => ({ kind: "feature", by: { step: "reply", character: "orin-bard" }, character: "lich", name: "Counterspell", spell: "counterspell", text: `Archlich Malakor casts Counterspell. Orin Songweaver FAILS the Constitution saving throw (9 against DC 20), and ${what} dissipates with no effect.` })
  assert.deepEqual(checkExpectWorld({}, plan.expectWorld, played(refused, answer("Weird")), vault), [])
  assert.equal(checkExpectWorld({}, plan.expectWorld, played(refused, answer("Starry Wisp")), vault).length, 1)
})

test("every hero of the capstone acts before Vesper turns to the vault", async () => {
  const { loadRecordSuite } = await import("../eval-suites")
  const plan = loadRecordSuite<{ party: string[]; startAt: string; lines: Record<string, Record<string, string[]>>; fallback: Record<string, string> }>("playtest-plans.json", "bench-v2")["rules-gauntlet"]
  const lines = plan.lines[plan.startAt]
  assert.deepEqual(Object.keys(lines).sort(), [...plan.party].sort())
  assert.equal(lines["vesper-rogue"].findIndex(line => line.includes("seal")), 1, "the first round is a fight")
  // Foresight is handed back, and Orin goes on to his next line with the same ninth-level slot.
  assert.equal(plan.fallback["orin-bard"], undefined)
  assert.match(lines["orin-bard"][0], /Foresight/)
  assert.match(lines["orin-bard"][1], /Weird/)
})

test("Cargo stops sending attacks when the two boatmen are out of the fight", async () => {
  const { loadRecordSuite } = await import("../eval-suites")
  const plan = loadRecordSuite<{ lines: Record<string, Record<string, (string | FoeLine)[]>> }>("playtest-plans.json", "bench-v2")["cargo-disturb"]
  const lines = plan.lines["battle-on-the-boat"]
  const reinhard = { type: "npc", id: "npcs-1749163978757", name: "Reinhard", hitPoints: 8 }
  const silas = { type: "npc", id: "npcs-1749181492795", name: "Silas", hitPoints: 4 }
  const lyra = { type: "pc", id: "1749159962941", name: "Lyra", hitPoints: 0 }
  const reply = (who: string, ...characters: object[]) => lineForFoe(lines[who].at(-1) as FoeLine, [lyra, ...characters] as never)
  assert.equal(reply("thalbern", silas, reinhard), "Thalbern shoots Reinhard.")
  assert.equal(reply("thalbern", { ...reinhard, dead: true }, silas), "Thalbern shoots Silas.")
  assert.equal(reply("1749307435667", { ...silas, yielded: true }, reinhard), "Poppen throws a dagger at Reinhard.")
  for (const who of Object.keys(lines)) {
    assert.match(reply(who), /crate/)
    assert.equal(reply(who, { ...silas, hitPoints: 0 }, { ...reinhard, fled: true }), reply(who))
  }
})

test("Cargo has Lyra swim for the bank only on a turn she starts in the river", async () => {
  const { loadRecordSuite } = await import("../eval-suites")
  const { encounterFloor } = await import("../../runtime/floor")
  const { inWater: lines } = loadRecordSuite<{ inWater: Record<string, string> }>("playtest-plans.json", "bench-v2")["cargo-disturb"]
  const floor = await encounterFloor("battle-on-the-boat")
  const said = (id: string, x: number, y: number) => lineInWater(lines, { type: "pc", id, name: id, position: { x, y } } as never, floor)
  assert.equal(said("1749159962941", 4, 2), "Lyra swims for the bank.")
  assert.equal(said("1749159962941", 16, 2), undefined, "in the cabin she plays her next line")
  assert.equal(said("1749159962941", -8, 31), undefined, "on the bank she plays her next line")
  assert.equal(said("thalbern", 4, 2), undefined, "a hero with no line for it plays their own")
  assert.equal(lineInWater(lines, { type: "pc", id: "1749159962941", position: { x: 4, y: 2 } } as never, undefined), undefined, "no floor, no water")
})

test("a crate stays in the action text and cannot be a character recipient", async () => {
  const { storyRules } = await import("@d20/gm-core/story/prompt")
  const { cleanStoryWithStats } = await import("@d20/gm-core/story/clean")
  const scene = { cast: [{ id: "lyra", name: "Lyra" }], places: [{ id: "crate", label: "Crate" }] }
  assert.match(storyRules(scene), /omit "to" and "alsoTo"/)
  const action = { kind: "action" as const, who: "lyra", text: "Lyra examines the crate." }
  const by = { step: "reply" as const, character: "lyra" }
  assert.equal(cleanStoryWithStats([action], scene, by).stats.stageDrops, 0)
  assert.deepEqual(cleanStoryWithStats([{ ...action, to: "crate" }], scene, by).stats.drops, ['unknown to "crate"'])
})

test("all provider timeouts count as interrupted and gamePaths covers stage floor plans and stagings", async () => {
  const { interrupted } = await import("@d20/bench/suite")
  const { gamePaths } = await import("../game-version")
  for (const msg of [
    "claude could not finish this request (request_timeout).",
    "antigravity could not finish this request (request_timeout).",
    "codex could not finish this request (turn_timeout).",
    "opencode could not finish this request (timeout_session/prompt).",
    "grok could not finish this request (timeout_chat).",
    "LM Studio at http://localhost:1234 timed out.",
  ]) {
    assert.equal(interrupted(msg), true, msg)
    assert.equal(runStatus({ ended: "stopped on errors", errors: [msg], metered: { calls: 4 } }), "interrupted", msg)
  }
  const paths = gamePaths()
  for (const dir of ["packages/stage/src/plans", "packages/stage/src/sets", "packages/stage/src/stagings"]) {
    assert.ok(paths.includes(dir), `missing ${dir} in gamePaths()`)
  }
})
