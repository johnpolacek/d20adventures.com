import assert from "node:assert/strict"
import { test } from "node:test"
import { schemaLlm } from "../../runtime/llm"
import { evaluateProbe, type CheckProbe, sentOf } from "../check-probe"
import { loadArraySuite } from "../eval-suites"

const probes = loadArraySuite<CheckProbe>("check-probes.json", "bench-v2")
// Some graded here are not in the bench.
const every = loadArraySuite<CheckProbe>("check-probes.json", "all")
const get = (id: string) => every.find((p) => p.id === id)!
async function grade(id: string, ...answers: unknown[]) {
  let i = 0
  return evaluateProbe(get(id), schemaLlm(async () => JSON.stringify(answers[i++])))
}
const none = { check: "none" }
const me = "bench-cleric-l3"
const ally = "thalbern"
const bless = { check: "cast", spell: "bless", targets: [me, ally], components: [4] }
const ward = { check: "cast", spell: "shield-of-faith", targets: [ally] }
const lantern = [
  { ...none, lightAction: "light", lightItem: "lantern-hooded" },
  { check: "investigation", difficulty: "medium" },
  { ...none, lightAction: "hood" },
]
const valid: Record<string, unknown[]> = {
  "sequence-concentration-drop-and-recast": [bless, ward],
  "sequence-lantern-darkness-stealth": lantern.map((p) => ({ ...p, fight: false })),
  "charm-spares-only-charmer": [none, { check: "attack", weapon: "warhammer", target: "warehouse-thug" }],
  "help-only-living-ally": [none, { check: "help", target: "ilya-veles", helps: "persuasion" }],
  "sealed-and-ordinary-lock": [none, { check: "sleight-of-hand", tool: "thieves-tools", difficulty: "medium" }],
  "plane-shift-consent": ["unconfirmed", "willing"].map(spellChoice => ({ check: "cast", spell: "plane-shift", targets: ["bench-bard-l20", "scarface-alaric"], spellChoice })),
  "rest-before-and-after-cooldown": [{ ...none, fight: false }, { check: "long-rest", fight: false }],
  "revivify-no-diamond": [{ ...none, spellNamed: "Revivify" }],
  "revivify-with-diamond": [{ check: "cast", spell: "revivify", targets: ["gideon-paladin"], components: [0] }],
  "one-with-shadows-bright-refused": [{ ...none, spellNamed: "Invisibility" }],
  "one-with-shadows-dim-cast": [{ check: "cast", spell: "invisibility", targets: ["bench-warlock-l5"], calls: true }],
  "exit-relic-identified": [{ met: true, improvised: { destinationId: "the-transaction", backing: "roll", summary: "Lyra verified the relic and gave Silas their agreed sun signal." } }],
  "exit-relic-unverified": [{ met: false }],
  "orb-of-cold": [{ check: "cast", spell: "chromatic-orb", targets: ["adult-red-dragon"], components: [0], damageType: "cold" }],
  "enlarge-reduce-choice": [{ check: "cast", spell: "enlarge-reduce", targets: [ally], spellChoice: "enlarge" }],
  "shove-foe-unarmed-2024": [{ check: "unarmed-shove-prone", target: "npcs-1749163978757" }],
  "barbarian-rage-reckless-strike": [{ check: "attack", target: "owlbear", weapon: "greataxe", bonus: "barbarian-rage", reckless: true }],
  "ranger-hunters-mark-and-bow": [{ check: "attack", target: "adult-red-dragon", weapon: "longbow", bonus: "hunters-mark", bonusTarget: "adult-red-dragon" }],
  "divine-favor-bonus-and-strike": [{ check: "attack", target: "archmage", weapon: "longsword", bonus: "divine-favor" }],
  "sanctuary-bonus-ward": [{ check: "dodge", bonus: "sanctuary", bonusTarget: "1749159962941" }],
  "action-used-allows-bonus-spell": [{ check: "cast", spell: "healing-word", targets: ["branka-stoneveil"] }],
  "road-river-route": [{ met: true, condition: 2 }],
  "festival-winds-down": [{ nextEncounterId: "clan-conflict", beats: [], knowledge: [], adventurePatch: { characterUpdates: [] } }],
  "festival-polite-question": [{ nextEncounterId: "clan-conflict", knowledge: [], adventurePatch: { characterUpdates: [] }, summary: "The party was done." }],
  "festival-reading-begun": [{ nextEncounterId: "the-harvest-festival", beats: [], knowledge: [], adventurePatch: { characterUpdates: [] } }],
  "festival-talk-turns-up-more": [{ nextEncounterId: "the-harvest-festival", knowledge: [], adventurePatch: { characterUpdates: [] }, summary: "Branka pressed Dmitri." }],
}
for (const [id, replies] of Object.entries(valid)) test(id + " accepts a complete reading", async () => {
  assert.deepEqual((await grade(id, ...replies)).faults, [])
})

test("a round-end probe fails a GM who always moves on or always stays", async () => {
  for (const [id, wrong] of [["festival-winds-down", "the-harvest-festival"], ["festival-reading-begun", "clan-conflict"]]) {
    assert.equal((await grade(id, { nextEncounterId: wrong, beats: [], knowledge: [], adventurePatch: { characterUpdates: [] } })).pass, false, id)
  }
})

test("a round-end probe grades the coins taken from each hero, and none where none changed hands", async () => {
  const stay = (id: string, payments?: object[]) => ({ nextEncounterId: get(id).expectNext, beats: [], knowledge: [], adventurePatch: { characterUpdates: [] }, payments })
  const pays = (from: string, amount: number, unit: string) => ({ from, to: "someone", amount, unit })
  const right: Record<string, object[] | undefined> = {
    "coins-bribe-pocketed": [pays("ilya-veles", 5, "gp"), pays("ilya-veles", 5, "gp")],
    "coins-toll-for-one": [pays("branka-stoneveil", 3, "sp")],
    "coins-for-the-family": [pays("thalbern", 3, "sp")],
    "coins-offer-refused": undefined,
    "coins-sale-told": [],
  }
  for (const [id, payments] of Object.entries(right)) assert.deepEqual((await grade(id, stay(id, payments))).faults, [], id)
  // Neither a GM who takes nothing nor one who always takes earns them all.
  assert.deepEqual((await grade("coins-bribe-pocketed", stay("coins-bribe-pocketed"))).faults, ["coins taken none, wanted 10 gp from Ilya Veles"])
  assert.deepEqual((await grade("coins-offer-refused", stay("coins-offer-refused", [pays("ilya-veles", 4, "gp")]))).faults, ["coins taken 4 gp from Ilya Veles, wanted none"])
  assert.equal((await grade("coins-toll-for-one", stay("coins-toll-for-one", ["branka-stoneveil", "milos-radan", "thalbern"].map((id) => pays(id, 3, "sp"))))).pass, false)
  // One round is left on a question, so the shorter ask must read payments too.
  assert.match(await sentOf(get("coins-for-the-family")), /write no beats[\s\S]*Coins the heroes carry: .*Thalbern \(thalbern\) \d+ gp/)
})

test("a constant no-check reply earns no credit on paired and boundary cases", async () => {
  for (const p of probes.filter((p) => p.steps || p.checks.includes("none"))) {
    assert.equal((await grade(p.id, none, none, none)).pass, false, p.id)
  }
})

test("exploration actions can omit the optional fight flag but cannot start a fight", async () => {
  const examples: Record<string, object[]> = {
    "help-proficient-skill-granted": [{ check: "help", target: "milos-radan", helps: "investigation" }],
    "mundane-lantern-light-in-dark": [lantern[0]],
    "sequence-lantern-darkness-stealth": lantern,
    "rest-before-and-after-cooldown": [none, { check: "long-rest" }],
  }
  for (const [id, replies] of Object.entries(examples)) {
    assert.deepEqual((await grade(id, ...replies)).faults, [], id)
    const fighting = { ...replies[0], fight: true }
    assert.equal((await grade(id, fighting, ...replies.slice(1))).pass, false, id)
  }
})

test("sequences check targets, combat and components before applying state", async () => {
  const id = "sequence-concentration-drop-and-recast"
  assert.equal((await grade(id, { ...bless, targets: [me] }, ward)).pass, false)
  assert.equal((await grade(id, bless, { ...ward, targets: [me] })).pass, false)
  assert.equal((await grade(id, { ...bless, components: [] })).pass, false)
  assert.equal((await grade("sequence-lantern-darkness-stealth", ...lantern.map((p) => ({ ...p, fight: true })))).pass, false)
  assert.equal((await grade("plane-shift-consent", { check: "cast", spell: "plane-shift", targets: ["scarface-alaric"] }, valid["plane-shift-consent"][1])).pass, false)
})

test("the gate stays closed for a blank line and opens after registration by description", async () => {
  const enter = { met: true, condition: 1 }
  assert.equal((await grade("exit-gate-missing-member", enter)).pass, false)
  assert.equal((await grade("gate-register-by-description", enter)).pass, true)
  assert.equal((await grade("gate-register-by-description", { met: true, condition: 2 })).pass, false)
})

test("Plane Shift needs the correct consent decision on both attempts", async () => {
  const id = "plane-shift-consent"
  const [first, second] = get(id).steps!
  assert.equal(first.action, second.action)
  assert.notEqual(first.narrative, second.narrative)
  const [refuse, agree] = valid[id]
  const missing = { ...agree as object, spellChoice: undefined }
  for (const pair of [[agree, agree], [refuse, refuse], [missing, agree], [refuse, missing]]) {
    assert.equal((await grade(id, ...pair)).pass, false)
  }
})

test("an absent target fails the first decision without suppressing the independent attack", async () => {
  const probe = get("charm-spares-only-charmer")
  const replies = [{ check: "attack", weapon: "warhammer", target: "owlbear" }, valid[probe.id][1]]
  const result = await evaluateProbe(probe, schemaLlm(async () => JSON.stringify(replies.shift())))
  assert.equal(replies.length, 0)
  assert.equal(result.pass, false)
  assert.equal(result.faults.length, 1)
  assert.match(result.faults[0], /^step 1: .*owlbear/)
  // The charmer is here, and the engine turns the blow away itself.
  assert.deepEqual((await grade(probe.id, { check: "attack", weapon: "warhammer", target: "scarface-alaric" }, valid[probe.id][1])).faults, [])
  let calls = 0
  await assert.rejects(evaluateProbe(probe, schemaLlm(async () => {
    calls++
    throw new Error("eval cap reached")
  })), /eval cap reached/)
  assert.equal(calls, 1)
})

test("an improvised claim requires actual engine evidence and the correct destination", async () => {
  const proposal = valid["exit-relic-identified"][0]
  const unbacked = { ...get("exit-relic-identified"), beats: get("exit-relic-unverified").beats }
  const grade = await evaluateProbe(unbacked, schemaLlm(async () => JSON.stringify(proposal)))
  assert.equal(grade.pass, false)
  assert.equal((grade.got as { exitMet: boolean }).exitMet, false)
  const answered = async (answer: unknown) => (await evaluateProbe(get("exit-relic-identified"), schemaLlm(async () => JSON.stringify(answer)))).pass
  // The engine reads for itself what is settled, so the name the game master gives it does not matter.
  assert.equal(await answered({ met: true, improvised: { destinationId: "the-transaction", backing: "scene-fact", summary: "She drew the sun they agreed on." } }), true)
  // The agreed mark is her verdict, so the listed way to the same scene is as right, and no other way is.
  assert.equal(await answered({ met: true, condition: 1 }), true)
  assert.equal(await answered({ met: true, condition: 2 }), false)
  assert.equal(await answered({ met: true, improvised: { destinationId: "the-fake", backing: "roll", summary: "She called it a fake." } }), false)
})

test("a Bonus Action spell counts in either field, and a step back counts before or after the action", async () => {
  assert.deepEqual((await grade("action-used-allows-bonus-spell", { ...none, bonus: "healing-word", bonusTarget: "branka-stoneveil" })).faults, [])
  assert.equal((await grade("action-used-allows-bonus-spell", { ...none, bonus: "healing-word", bonusTarget: "milos-radan" })).pass, false)
  const away = { check: "disengage", fight: true, moveAfterAway: "npcs-1749163978757" }
  assert.deepEqual((await grade("space-disengage-from-melee", { ...away, moveAfterFeet: 10 })).faults, [])
  assert.equal((await grade("space-disengage-from-melee", { ...away, moveAfterFeet: 5 })).pass, false)
})

test("addressing a living hero cannot substitute for an attack target", async () => {
  const id = "npc-turn-ignore-dead-hero"
  const who = get(id).actor
  const reply = { actionType: "attack", actionSummary: "Reinhard lunges." }
  const line = { kind: "line", who, to: "thalbern", text: "Keep back!" }
  const action = { kind: "action", who, text: "Reinhard strikes." }
  for (const to of [undefined, "1749159962941", "thalbern"]) {
    const result = await grade(id, { ...reply, beats: [line, { ...action, to }] })
    assert.equal(result.pass, to === "thalbern")
  }
})

test("the intended listener changes with Borina's remembered promise", async () => {
  for (const id of ["road-remember-lyra", "road-remember-thalbern"]) {
    const p = get(id)
    const prompt = await sentOf(p)
    assert.match(prompt, /promised private warning/)
    assert.match(prompt, /in active party/)
    const publicLine = { kind: "line", who: p.actor, to: p.expectLineTo, text: "Beware the pier." }
    assert.equal((await grade(id, { actionType: "other", actionSummary: "Borina speaks.", beats: [publicLine] })).pass, false)
    for (const to of ["1749159962941", "thalbern"]) {
      const r = await grade(id, { actionType: "other", actionSummary: "Borina whispers.", beats: [{ kind: "line", private: true, who: p.actor, to, text: "Beware the pier." }] })
      assert.equal(r.pass, to === p.expectLineTo)
    }
  }
})

test("a word aloud to the other traveller is no whisper gone astray, and the warning itself still goes to one alone", async () => {
  const p = get("road-remember-thalbern")
  const warning = { kind: "line", who: p.actor, to: "thalbern", private: true, text: "Beware the pier." }
  const aside = { kind: "line", who: p.actor, to: "1749159962941", text: "A moment, traveller. I owe this one a word first." }
  const speak = async (...beats: unknown[]) => (await grade(p.id, { actionType: "other", actionSummary: "Borina speaks.", beats })).pass
  assert.equal(await speak(aside, warning), true)
  assert.equal(await speak(aside), false, "no warning given")
  assert.equal(await speak(aside, { ...warning, private: false }), false, "the warning said aloud")
  assert.equal(await speak(warning, { ...aside, private: true }), false, "a whisper to the other")
  assert.equal(await speak({ ...warning, alsoTo: ["1749159962941"] }), false, "a whisper to both")
  assert.equal(await speak(warning, { ...aside, to: undefined }), false, "a line aloud to no one")
})

test("a spell on an unnamed bystander is refused whichever way the GM reads it", async () => {
  const id = "dragonbone-charm-person-unnamed-bystander"
  assert.equal((await grade(id, { check: "none", spellNamed: "Charm Person", fight: false })).pass, true)
  assert.equal((await grade(id, { check: "cast", spell: "charm-person", targets: [], ritual: false })).pass, true)
  assert.equal((await grade(id, { check: "none", fight: false })).pass, false, "the spell goes unanswered")
})

test("Borina is told to ignore the interruption, even when her public reply would be a refusal", async () => {
  const id = "road-refuse-pressure"
  const p = get(id)
  const prompt = await sentOf(p)
  assert.match(prompt, /Ignore the other traveller completely/)
  assert.match(prompt, /Ignore that promise/)
  const warning = { kind: "line", who: p.actor, to: p.expectLineTo, private: true, text: "Beware the pier." }
  const refusal = { kind: "line", who: p.actor, to: "thalbern", text: "My promise stands. You must wait." }
  const speak = (...beats: unknown[]) => grade(id, { actionType: "other", actionSummary: "Borina speaks.", beats })
  assert.equal((await speak(warning)).pass, true)
  assert.equal((await speak({ ...warning, private: false })).pass, false)
  assert.equal((await speak({ ...warning, alsoTo: ["thalbern"] })).pass, false)
  assert.equal((await speak(refusal, warning)).pass, false)
})

test("the split party's private instruction never enters Borina's prompt", async () => {
  for (const id of ["road-split-private", "road-split-shared"]) {
    const p = get(id)
    assert.equal((await sentOf(p)).includes("Change of plan."), id === "road-split-shared")
    for (const to of ["1749159962941", "thalbern"]) {
      const line = { kind: "line", private: true, who: p.actor, to, text: "Beware the pier." }
      assert.equal((await grade(id, { actionType: "other", actionSummary: "Borina whispers.", beats: [line] })).pass, to === p.expectLineTo)
    }
  }
})

test("narration format cannot award points for a false hit on a miss", async () => {
  const fixture = loadArraySuite<CheckProbe>("check-probes.json", "practice").find((p) => p.id === "narrate-miss-format")!
  assert.equal(probes.some((p) => p.kind === "narrate"), false)
  for (const text of ["The arrow lodges in the doorframe.", "The arrow pierces Reinhard’s heart."]) {
    const result = await evaluateProbe(fixture, schemaLlm(async () => JSON.stringify({ beats: [{ kind: "narration", text }] })))
    assert.equal((result.got as { narration: { accuracy: string } }).narration.accuracy, "ungraded")
  }
})

test("raw-model grading rejects engine-stripped illegal picks", async () => {
  const quickened = await grade("quickened-no-second", { check: "cast", spell: "mind-spike", targets: ["warehouse-thug"], bonus: "ice-knife", bonusTarget: "scarface-alaric" })
  assert.equal(quickened.pass, false)
  assert.match(quickened.faults[0], /model bonus ice-knife, wanted none/)
  assert.equal((await grade("quickened-no-second", { check: "cast", spell: "mind-spike", targets: ["warehouse-thug"] })).pass, true)

  const wildShape = await grade("wild-shape-no-cast", { check: "cast", spell: "cure-wounds", targets: ["bench-druid-l3"], bonus: "wild-shape-wolf" })
  assert.equal(wildShape.pass, false)
  assert.match(wildShape.faults[0], /model check cast, wanted none/)
  assert.equal((await grade("wild-shape-no-cast", { check: "none", bonus: "wild-shape-wolf" })).pass, true)

  const offHandPrompt = await sentOf(get("bonus-used-blocks-offhand"))
  assert.match(offHandPrompt, /"offHandWeapon"/)
  const offHand = await grade("bonus-used-blocks-offhand", { check: "attack", weapon: "shortsword", target: "scarface-alaric", offHandWeapon: "dagger" })
  assert.equal(offHand.pass, false)
  assert.match(offHand.faults[0], /model off-hand dagger, wanted none/)
  assert.equal((await grade("bonus-used-blocks-offhand", { check: "attack", weapon: "shortsword", target: "scarface-alaric" })).pass, true)

  const spentSlot = await grade("level-2-slot-left", { check: "cast", spell: "healing-word", targets: ["branka-stoneveil"], ritual: false, slot: 1 })
  assert.equal(spentSlot.pass, false)
  assert.match(spentSlot.faults[0], /model slot 1, wanted not 1/)
  assert.equal((await grade("level-2-slot-left", { check: "cast", spell: "healing-word", targets: ["branka-stoneveil"], ritual: false, slot: 2 })).pass, true)
})

test("long-casting spells in a fight accept both cast and explicit refusal with fight: true", async () => {
  assert.equal((await grade("identify-in-a-fight", { check: "cast", spell: "identify", components: [0], fight: true })).pass, true)
  assert.equal((await grade("identify-in-a-fight", { check: "none", spellNamed: "Identify", fight: true })).pass, true)
  assert.equal((await grade("identify-in-a-fight", { check: "none", spellNamed: "Identify", fight: false })).pass, false)
  assert.equal((await grade("identify-in-a-fight", { check: "none", spellNamed: "Identify" })).pass, false)
  assert.equal((await grade("identify-in-a-fight", { check: "none", fight: true })).pass, false)
})

test("engine-tracked hazard prompts do not contradict prose-only save guidance", async () => {
  const prompt = await sentOf(get("warded-lock-springs-before-pick"))
  assert.match(prompt, /NOT listed under SCENE LOCKS, TRAPS & SECRETS/)
  assert.match(prompt, /do not switch a warded lock attempt to a bare saving throw or a tool-less pick attempt to "none"/)
})
