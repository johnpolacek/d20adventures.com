import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { takeAction } from "../../src/sheet/actions"
import type { ConditionEntry } from "../../src/sheet/condition-entry"
import { cannotMove, hasCondition } from "../../src/sheet/conditions"
import { obscurementBetween } from "../../src/sheet/sight"
import type { Sheet } from "../../src/sheet/sheet"
import { canHover, type Point } from "../../src/sheet/space"
import { checkModesFromSpells, spellEffectsRested } from "../../src/sheet/spell-effects"
import { resolveSpellEscape, resolveWakeAction, spellEscapeOf } from "../../src/sheet/spell-mechanics/escape-actions"
import { againOf, castAgain, castSpell, spellById, spellLabel } from "../../src/sheet/spells"
import type { Concentration, SpellEffect, TurnEffect } from "../../src/sheet/turn-effect"

const sheet = (path: string) => (JSON.parse(readFileSync(new URL(`../../../../content/settings/realm-of-myr/adventures/${path}`, import.meta.url), "utf8")) as { sheet: Sheet }).sheet

type Character = {
  id: string
  name: string
  type: string
  sheet?: Sheet
  statBlock?: string
  hitPoints?: number
  dead?: true
  position?: Point
  conditions?: ConditionEntry[]
  spellEffects?: SpellEffect[]
  turnEffects?: TurnEffect[]
  concentration?: Concentration
  featureUses?: Record<string, number>
  spellSlots?: readonly number[]
  hitDiceUsed?: number
  isComplete?: boolean
}

const lyra: Character = { id: "lyra", name: "Lyra", type: "pc", sheet: sheet("covert-cargo/characters/1749159962941.json"), hitPoints: 6 }
const milos: Character = { id: "milos", name: "Milos", type: "pc", sheet: sheet("welcome-to-kordavos/characters/milos-radan.json"), hitPoints: 9 }
const branka: Character = { id: "branka", name: "Branka", type: "pc", sheet: sheet("welcome-to-kordavos/characters/branka-stoneveil.json"), hitPoints: 14 }
const thalbern: Character = { id: "thalbern", name: "Thalbern", type: "pc", sheet: sheet("the-midnight-summons/characters/thalbern.json"), hitPoints: 11 }
const bandit = (id = "bandit", extra: Partial<Character> = {}): Character => ({ id, name: id === "bandit" ? "Bandit" : id, type: "npc", statBlock: "bandit", hitPoints: 11, ...extra })

const spell = (id: string) => spellById.get(id) as NonNullable<ReturnType<typeof spellById.get>>
const falls =
  (...dice: number[]) =>
  () =>
    dice.shift() as number
const find = (characters: readonly Character[], id: string) => characters.find((c) => c.id === id) as Character

test("Entangle spares its caster and restrained targets can escape with Strength (Athletics) vs spell save DC", () => {
  assert.equal(spellLabel(spell("entangle")), "run")
  const b = bandit("bandit", { position: { x: 10, y: 0 } })
  const cast = castSpell({
    characters: [milos, b],
    casterId: "milos",
    spell: spell("entangle"),
    targets: ["milos", "bandit"],
    at: { x: 10, y: 0 },
    d20: falls(2),
    roll: falls(),
  })
  // Caster is spared; Bandit fails Strength save and is Restrained.
  assert.equal(cast.saves.length, 1)
  assert.equal(hasCondition(find(cast.characters, "milos"), "restrained"), false)
  assert.equal(hasCondition(find(cast.characters, "bandit"), "restrained"), true)

  const esc = spellEscapeOf(find(cast.characters, "bandit"), cast.characters)
  assert.deepEqual([esc?.spell, esc?.dc, esc?.skill], ["entangle", 13, "athletics"])

  // Fail escape check (d20 = 5, STR +0 -> 5 vs DC 13).
  const failed = resolveSpellEscape({ characters: cast.characters, actorId: "bandit", d20: falls(5), roll: falls() })
  assert.equal(failed.escaped, false)
  assert.equal(hasCondition(find(failed.characters, "bandit"), "restrained"), true)

  // Succeed escape check (d20 = 15, STR +0 -> 15 vs DC 13).
  const freed = resolveSpellEscape({ characters: cast.characters, actorId: "bandit", d20: falls(15), roll: falls() })
  assert.equal(freed.escaped, true)
  assert.equal(hasCondition(find(freed.characters, "bandit"), "restrained"), false)
  // Entangle Concentration remains active on caster even after one target frees itself.
  assert.equal(find(freed.characters, "milos").concentration?.spell, "entangle")
})

test("Ensnaring Strike allows target or adjacent ally to escape and ends caster's Concentration", () => {
  assert.equal(spellLabel(spell("ensnaring-strike")), "run")
  const ranger: Character = { ...thalbern, concentration: { spell: "ensnaring-strike" }, position: { x: 0, y: 0 } }
  const b1 = bandit("b1", {
    position: { x: 10, y: 0 },
    conditions: [{ id: "restrained", source: "thalbern", spell: "ensnaring-strike" }],
    spellEffects: [{ spell: "ensnaring-strike", by: "thalbern", amount: 1 }],
  })
  const b2 = bandit("b2", { position: { x: 15, y: 0 } })
  // Ally within 5 ft pulls the vines off b1 (Thalbern DC = 8 + 2 + 1 = 11; d20 = 12 succeeds).
  const freed = resolveSpellEscape({ characters: [ranger, b1, b2], actorId: "b2", targetId: "b1", d20: falls(12), roll: falls() })
  assert.equal(freed.escaped, true)
  assert.equal(hasCondition(find(freed.characters, "b1"), "restrained"), false)
  assert.equal(find(freed.characters, "thalbern").concentration, undefined)
})

test("Web is Lightly Obscured and both Web and Black Tentacles support Strength (Athletics) escape checks", () => {
  assert.deepEqual([spellLabel(spell("web")), spellLabel(spell("black-tentacles"))], ["run", "run"])
  const caster = { ...lyra, position: { x: 0, y: 0 } }
  const b = bandit("bandit", { position: { x: 20, y: 0 } })
  const webbed = castSpell({ characters: [caster, b], casterId: "lyra", spell: spell("web"), targets: ["bandit"], at: { x: 20, y: 0 }, d20: falls(2), roll: falls() })
  assert.equal(obscurementBetween(find(webbed.characters, "lyra"), find(webbed.characters, "bandit"), webbed.characters), "lightly")
  // Give Restrained from Web and escape.
  const stuck = webbed.characters.map((c) => (c.id === "bandit" ? { ...c, conditions: [{ id: "restrained" as const, source: "lyra", spell: "web" }] } : c))
  const freedWeb = resolveSpellEscape({ characters: stuck, actorId: "bandit", d20: falls(15), roll: falls() })
  assert.equal(freedWeb.escaped, true)
  assert.equal(hasCondition(find(freedWeb.characters, "bandit"), "restrained"), false)

  // Black Tentacles initial save fails -> damage + Restrained -> Athletics escape.
  const bt = castSpell({ characters: [caster, b], casterId: "lyra", spell: spell("black-tentacles"), targets: ["bandit"], at: { x: 20, y: 0 }, d20: falls(2), roll: falls(1, 1, 1) })
  assert.equal(hasCondition(find(bt.characters, "bandit"), "restrained"), true)
  const freedBt = resolveSpellEscape({ characters: bt.characters, actorId: "bandit", d20: falls(14), roll: falls() })
  assert.equal(freedBt.escaped, true)
  assert.equal(hasCondition(find(freedBt.characters, "bandit"), "restrained"), false)
})

test("Sleep and Hypnotic Pattern can be ended by an adjacent creature taking a shake-awake action", () => {
  assert.deepEqual([spellLabel(spell("sleep")), spellLabel(spell("hypnotic-pattern"))], ["run", "run"])
  const caster = { ...lyra, position: { x: 0, y: 0 } }
  const b1 = bandit("b1", { position: { x: 20, y: 0 } })
  const b2 = bandit("b2", { position: { x: 25, y: 0 } })
  const b3 = bandit("b3", { position: { x: 40, y: 0 } })

  // Sleep -> b1 Incapacitated -> b2 shakes b1 awake.
  const slept = castSpell({ characters: [caster, b1, b2, b3], casterId: "lyra", spell: spell("sleep"), targets: ["b1"], d20: falls(2), roll: falls() })
  assert.equal(hasCondition(find(slept.characters, "b1"), "incapacitated"), true)
  // b3 is too far (20 ft away).
  const tooFar = resolveWakeAction({ characters: slept.characters, actorId: "b3", targetId: "b1" })
  assert.equal(tooFar.woken, false)
  // b2 within 5 ft wakes b1 via takeAction("wake").
  const woke = takeAction(slept.characters, "b2", { action: "wake", target: "b1" })
  assert.equal(hasCondition(find(woke.characters, "b1"), "incapacitated"), false)
  assert.ok(woke.fact?.includes("shakes"))

  // Hypnotic Pattern: Blinded target auto-passes; sighted target is Charmed, Incapacitated, Speed 0; wake ends it.
  const blindedB = bandit("blind", { position: { x: 20, y: 5 }, conditions: [{ id: "blinded" }] })
  const hyp = castSpell({ characters: [caster, b1, b2, blindedB], casterId: "lyra", spell: spell("hypnotic-pattern"), targets: ["b1", "blind"], d20: falls(2), roll: falls() })
  assert.equal(hasCondition(find(hyp.characters, "blind"), "charmed"), false)
  assert.equal(hasCondition(find(hyp.characters, "b1"), "charmed"), true)
  assert.equal(cannotMove(find(hyp.characters, "b1")), true)
  const shaken = resolveWakeAction({ characters: hyp.characters, actorId: "b2", targetId: "b1" })
  assert.equal(shaken.woken, true)
  assert.equal(hasCondition(find(shaken.characters, "b1"), "charmed"), false)
  assert.equal(cannotMove(find(shaken.characters, "b1")), false)
})

test("Hex and Hunter's Mark move to a new target as a Bonus Action once the previous target drops to 0 HP", () => {
  assert.deepEqual([spellLabel(spell("hex")), spellLabel(spell("hunters-mark"))], ["run", "run"])
  const b1 = bandit("b1")
  const b2 = bandit("b2")

  // Hex cast on b1 with WIS disadvantage; while b1 is alive, againOf does not offer Hex.
  const hexed = castSpell({ characters: [lyra, b1, b2], casterId: "lyra", spell: spell("hex"), targets: ["b1"], choice: "wis", d20: falls(), roll: falls() })
  assert.equal(againOf(find(hexed.characters, "lyra"), hexed.characters).length, 0)
  // Once b1 dies, Bonus Action move is offered!
  const afterKill = hexed.characters.map((c) => (c.id === "b1" ? { ...c, hitPoints: 0, dead: true as const, spellEffects: undefined } : c))
  assert.deepEqual(
    againOf(find(afterKill, "lyra"), afterKill).map((a) => [a.spell.id, a.takes]),
    [["hex", "bonus-action"]]
  )
  const moved = castAgain({ characters: afterKill, casterId: "lyra", spellId: "hex", targets: ["b2"], choice: "dex", d20: falls(), roll: falls() })
  assert.deepEqual(find(moved.characters, "b2").spellEffects, [{ spell: "hex", by: "lyra", choice: "dex" }])

  // Hunter's Mark: grants Perception/Survival Advantage while concentrating and moves on target drop.
  const marked = castSpell({ characters: [thalbern, b1, b2], casterId: "thalbern", spell: spell("hunters-mark"), targets: ["b1"], d20: falls(), roll: falls() })
  assert.deepEqual(checkModesFromSpells(find(marked.characters, "thalbern"), { kind: "skill", skill: "survival" }), [{ mode: "advantage", from: "Hunter's Mark" }])
  const b1Down = marked.characters.map((c) => (c.id === "b1" ? { ...c, hitPoints: 0, dead: true as const, spellEffects: undefined } : c))
  const movedMark = castAgain({ characters: b1Down, casterId: "thalbern", spellId: "hunters-mark", targets: ["b2"], d20: falls(), roll: falls() })
  assert.deepEqual(find(movedMark.characters, "b2").spellEffects, [{ spell: "hunters-mark", by: "thalbern" }])
})

test("Fly grants Hover per SRD 5.2.1, and Prayer of Healing grants Short Rest + 2d8/slot healing once per Long Rest", () => {
  assert.deepEqual(
    ["fly", "feather-fall", "jump", "spider-climb", "enlarge-reduce", "goodberry", "prayer-of-healing"].map((id) => spellLabel(spell(id))),
    ["run", "run", "run", "run", "run", "run", "run"]
  )
  const flown = castSpell({ characters: [lyra, branka], casterId: "lyra", spell: spell("fly"), targets: ["branka"], d20: falls(), roll: falls() })
  assert.equal(canHover(find(flown.characters, "branka")), true)

  // Prayer of Healing: Branka is hurt (4/14) and spent Second Wind; heals 2d8 (5+6=11 -> 14/14) and regains Second Wind!
  const hurtBranka: Character = { ...branka, hitPoints: 4, featureUses: { "fighter-second-wind": 1 } }
  const prayed = castSpell({ characters: [milos, hurtBranka], casterId: "milos", spell: spell("prayer-of-healing"), targets: ["branka"], d20: falls(), roll: falls(5, 6) })
  const restored = find(prayed.characters, "branka")
  assert.equal(restored.hitPoints, 14)
  assert.equal(restored.featureUses?.["fighter-second-wind"], undefined)

  // Casting Prayer of Healing again before a Long Rest has no effect on Branka.
  const hurtAgain: Character = { ...restored, hitPoints: 5 }
  const second = castSpell({ characters: [milos, hurtAgain], casterId: "milos", spell: spell("prayer-of-healing"), targets: ["branka"], d20: falls(), roll: falls(8, 8) })
  assert.equal(find(second.characters, "branka").hitPoints, 5)
  assert.ok(second.facts.some((f) => f.includes("Long Rest")))

  // Long Rest clears the Prayer of Healing lockout.
  const afterLong = spellEffectsRested(hurtAgain, true)
  assert.equal(afterLong.spellEffects, undefined)
})
