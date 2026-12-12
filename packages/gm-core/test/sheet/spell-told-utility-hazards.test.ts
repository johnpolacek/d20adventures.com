import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import type { ConditionEntry } from "../../src/sheet/condition-entry"
import { cannotMove, hasCondition } from "../../src/sheet/conditions"
import { floorAreas } from "../../src/sheet/floor-areas"
import { ruledTurnOf } from "../../src/sheet/ruled-turns"
import type { Sheet } from "../../src/sheet/sheet"
import { type Point, speedOf } from "../../src/sheet/space"
import { attackModesFromSpells, divinationBlockedBySpell, settleConcentration, spellBarsCasting, spellDamageImmunities } from "../../src/sheet/spell-effects"
import { spellsAtRoundEnd } from "../../src/sheet/spell-rounds"
import { castAgain, castSpell, spellById, spellLabel } from "../../src/sheet/spells"
import type { Concentration, SpellEffect, TurnEffect } from "../../src/sheet/turn-effect"
import { isAway } from "../../src/utils/turn-actors"

const sheet = (path: string) => (JSON.parse(readFileSync(new URL(`../../../../content/settings/realm-of-myr/adventures/${path}`, import.meta.url), "utf8")) as { sheet: Sheet }).sheet

type Character = {
  id: string
  name: string
  type: string
  sheet?: Sheet
  statBlock?: string
  hitPoints?: number
  dead?: true
  fled?: true
  initiative?: number
  position?: Point
  conditions?: ConditionEntry[]
  spellEffects?: SpellEffect[]
  turnEffects?: TurnEffect[]
  concentration?: Concentration
  isComplete?: boolean
}

const lyra: Character = { id: "lyra", name: "Lyra", type: "pc", sheet: sheet("covert-cargo/characters/1749159962941.json"), hitPoints: 40 }
const milos: Character = { id: "milos", name: "Milos", type: "pc", sheet: sheet("welcome-to-kordavos/characters/milos-radan.json"), hitPoints: 30 }
const branka: Character = { id: "branka", name: "Branka", type: "pc", sheet: sheet("welcome-to-kordavos/characters/branka-stoneveil.json"), hitPoints: 14 }
const owlbear = (id = "owlbear", extra: Partial<Character> = {}): Character => ({ id, name: "Owlbear", type: "npc", statBlock: "owlbear", hitPoints: 59, ...extra })

const spell = (id: string) => spellById.get(id) as NonNullable<ReturnType<typeof spellById.get>>
const falls =
  (...dice: number[]) =>
  () =>
    dice.shift() ?? 1
const find = (characters: readonly Character[], id: string) => characters.find((c) => c.id === id) as Character

test("Batch 9 spells are labeled accurately (12 run, 4 partly)", () => {
  const runIds = [
    "continual-flame",
    "dancing-lights",
    "tiny-hut",
    "plant-growth",
    "phantom-steed",
    "sequester",
    "symbol",
    "imprisonment",
    "meld-into-stone",
    "control-water",
    "geas",
    "reincarnate",
  ]
  const partlyIds = ["contact-other-plane", "modify-memory", "dream", "hallow"]
  for (const id of runIds) assert.equal(spellLabel(spell(id)), "run", `${id} should be run`)
  for (const id of partlyIds) assert.equal(spellLabel(spell(id)), "partly", `${id} should be partly`)
})

test("Continual Flame sheds 20/20 light, Dancing Lights sheds 10-ft dim light, and Plant Growth sets 4x movement cost", () => {
  const caster = { ...lyra, position: { x: 0, y: 0 } }
  const cf = castSpell({ characters: [caster], casterId: "lyra", spell: spell("continual-flame"), targets: [], d20: falls(), roll: falls() })
  assert.equal(floorAreas(cf.characters).some((a) => a.spell.id === "continual-flame" && a.rules.light?.bright === 20), true)

  const dl = castSpell({ characters: [caster], casterId: "lyra", spell: spell("dancing-lights"), at: { x: 20, y: 0 }, targets: [], d20: falls(), roll: falls() })
  assert.equal(floorAreas(dl.characters).some((a) => a.spell.id === "dancing-lights" && a.rules.light?.dim === 10), true)

  const pg = castSpell({ characters: [caster], casterId: "lyra", spell: spell("plant-growth"), at: { x: 20, y: 0 }, targets: [], d20: falls(), roll: falls() })
  assert.equal(floorAreas(pg.characters).some((a) => a.spell.id === "plant-growth" && a.rules.rough === 4), true)
})

test("Tiny Hut blocks spells of level <= 3 from outside while allowing level 4+", () => {
  const caster = { ...lyra, position: { x: 0, y: 0 } }
  const ally = { ...branka, position: { x: 5, y: 0 } }
  const enemy = { ...milos, type: "npc", position: { x: 40, y: 0 } }
  const hut = castSpell({ characters: [caster, ally, enemy], casterId: "lyra", spell: spell("tiny-hut"), at: { x: 0, y: 0 }, targets: [], d20: falls(), roll: falls() })

  const blocked = castSpell({ characters: hut.characters, casterId: "milos", spell: spell("fireball"), targets: ["branka"], d20: falls(1), roll: falls(5, 5, 5, 5, 5, 5, 5, 5) })
  assert.equal(find(blocked.characters, "branka").hitPoints, 14)
  assert.ok(blocked.facts.some((f) => f.includes("Tiny Hut")))

  const through = castSpell({ characters: hut.characters, casterId: "milos", spell: spell("blight"), targets: ["branka"], d20: falls(1), roll: falls(2, 2, 2, 2, 2, 2, 2, 2) })
  assert.equal(find(through.characters, "branka").hitPoints, 0)
})

test("Phantom Steed summons a 100-ft Speed Riding Horse that vanishes when damaged", () => {
  const cast = castSpell({ characters: [lyra], casterId: "lyra", spell: spell("phantom-steed"), targets: [], d20: falls(10), roll: falls() })
  const steed = cast.characters.find((c) => c.statBlock === "riding-horse")
  assert.ok(steed)
  assert.equal(speedOf(steed), 100)

  const hurt = cast.characters.map((c) => (c.id === steed.id ? { ...c, hitPoints: (c.hitPoints ?? 13) - 2 } : c))
  const settled = settleConcentration({ before: cast.characters, after: hurt, d20: falls(), roll: falls() })
  assert.equal(find(settled.characters, steed.id).fled, true)
})

test("Sequester makes willing target Invisible, Unconscious, and hidden from Divination", () => {
  const cast = castSpell({ characters: [lyra, branka], casterId: "lyra", spell: spell("sequester"), targets: ["branka"], d20: falls(), roll: falls() })
  const seq = find(cast.characters, "branka")
  assert.equal(hasCondition(seq, "invisible"), true)
  assert.equal(hasCondition(seq, "unconscious"), true)
  assert.equal(divinationBlockedBySpell(seq), true)
})

test("Symbol triggers Death (10d10 Necrotic), Discord (Disadvantage), and Fear (ruled flight)", () => {
  const death = castSpell({
    characters: [lyra, owlbear("f1")],
    casterId: "lyra",
    spell: spell("symbol"),
    choice: "death",
    targets: ["f1"],
    d20: falls(1),
    roll: falls(3, 3, 3, 3, 3, 3, 3, 3, 3, 3),
  })
  assert.equal(find(death.characters, "f1").hitPoints, 59 - 30)

  const discord = castSpell({ characters: [lyra, owlbear("f2")], casterId: "lyra", spell: spell("symbol"), choice: "discord", targets: ["f2"], d20: falls(1), roll: falls() })
  assert.equal(attackModesFromSpells(find(discord.characters, "f2"), lyra).some((m) => m.mode === "disadvantage"), true)

  const fear = castSpell({ characters: [lyra, owlbear("f3")], casterId: "lyra", spell: spell("symbol"), choice: "fear", targets: ["f3"], d20: falls(1), roll: falls() })
  assert.equal(hasCondition(find(fear.characters, "f3"), "frightened"), true)
  assert.deepEqual(ruledTurnOf(find(fear.characters, "f3"), fear.characters)?.move, { away: "lyra" })
})

test("Imprisonment handles Chaining and Burial, and Meld into Stone hides caster away", () => {
  const chained = castSpell({ characters: [lyra, owlbear("f1")], casterId: "lyra", spell: spell("imprisonment"), choice: "chaining", targets: ["f1"], d20: falls(1), roll: falls() })
  assert.equal(hasCondition(find(chained.characters, "f1"), "restrained"), true)
  assert.equal(cannotMove(find(chained.characters, "f1")), true)
  assert.equal(divinationBlockedBySpell(find(chained.characters, "f1")), true)

  const buried = castSpell({ characters: [lyra, owlbear("f2")], casterId: "lyra", spell: spell("imprisonment"), choice: "burial", targets: ["f2"], d20: falls(1), roll: falls() })
  assert.equal(isAway(find(buried.characters, "f2")), true)

  const melded = castSpell({ characters: [milos], casterId: "milos", spell: spell("meld-into-stone"), targets: [], d20: falls(), roll: falls() })
  assert.equal(isAway(find(melded.characters, "milos")), true)
})

test("Control Water Whirlpool deals 2d8 Bludgeoning, Geas punishes defiance for 5d10 Psychic, and Reincarnate revives dead Humanoid", () => {
  const caster = { ...milos, position: { x: 0, y: 0 } }
  const foe = owlbear("owlbear", { position: { x: 40, y: 0 } })
  const cw = castSpell({ characters: [caster, foe], casterId: "milos", spell: spell("control-water"), at: { x: 40, y: 0 }, choice: "whirlpool", targets: [], d20: falls(), roll: falls() })
  const r1 = spellsAtRoundEnd({ characters: cw.characters, d20: falls(1), roll: falls(5, 5) })
  assert.equal(find(r1.characters, "owlbear").hitPoints, 59 - 10)

  const geased = castSpell({ characters: [milos, owlbear("owlbear")], casterId: "milos", spell: spell("geas"), targets: ["owlbear"], d20: falls(1), roll: falls() })
  assert.equal(hasCondition(find(geased.characters, "owlbear"), "charmed"), true)
  const defied = castAgain({ characters: geased.characters, casterId: "milos", spellId: "geas", targets: ["owlbear"], d20: falls(), roll: falls(4, 4, 4, 4, 4) })
  assert.equal(find(defied.characters, "owlbear").hitPoints, 59 - 20)

  const deadHero = { ...branka, hitPoints: 0, dead: true as const }
  const reinc = castSpell({ characters: [milos, deadHero], casterId: "milos", spell: spell("reincarnate"), targets: ["branka"], d20: falls(), roll: falls(4) })
  assert.equal(find(reinc.characters, "branka").dead, undefined)
  assert.equal(find(reinc.characters, "branka").hitPoints, 14)
  assert.ok(reinc.facts.some((f) => f.includes("Elf")))
})

test("PARTLY spells run their mechanical cores: Contact Other Plane, Modify Memory, Dream, and Hallow", () => {
  // Milos has 9 max HP; 6d6 rolling all 1s deals 6 Psychic (leaving 3 HP, alive and Incapacitated).
  const cop = castSpell({ characters: [milos], casterId: "milos", spell: spell("contact-other-plane"), targets: [], d20: falls(1), roll: falls(1, 1, 1, 1, 1, 1) })
  assert.equal(hasCondition(find(cop.characters, "milos"), "incapacitated"), true)
  assert.ok(cop.facts.some((f) => f.includes("FAILS")))

  const mm = castSpell({ characters: [lyra, owlbear("owlbear", { initiative: 12 })], casterId: "lyra", spell: spell("modify-memory"), targets: ["owlbear"], d20: falls(2, 18), roll: falls() })
  assert.equal(mm.saves[0]?.mode, "advantage")
  assert.equal(mm.saves[0]?.success, true)

  const nightmare = castSpell({ characters: [lyra, owlbear("owlbear")], casterId: "lyra", spell: spell("dream"), choice: "nightmare", targets: ["owlbear"], d20: falls(1), roll: falls(4, 4, 4) })
  assert.equal(find(nightmare.characters, "owlbear").hitPoints, 59 - 12)

  const hallowCast = castSpell({
    characters: [
      { ...milos, position: { x: 0, y: 0 } },
      { ...branka, position: { x: 10, y: 0 } },
    ],
    casterId: "milos",
    spell: spell("hallow"),
    at: { x: 0, y: 0 },
    choice: "silence",
    targets: [],
    d20: falls(),
    roll: falls(),
  })
  const r1 = spellsAtRoundEnd({ characters: hallowCast.characters, d20: falls(), roll: falls() })
  const silenced = find(r1.characters, "branka")
  assert.equal(hasCondition(silenced, "deafened"), true)
  assert.equal(spellDamageImmunities(silenced).includes("thunder"), true)
  assert.ok(spellBarsCasting(silenced, spell("fireball")))
})
