import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import type { ConditionEntry } from "../../src/sheet/condition-entry"
import { cannotMove, hasCondition, withCondition } from "../../src/sheet/conditions"
import { floorAreas } from "../../src/sheet/floor-areas"
import { ruledTurnOf } from "../../src/sheet/ruled-turns"
import type { Sheet } from "../../src/sheet/sheet"
import type { Point } from "../../src/sheet/space"
import { armorClassWithSpells, attackModesFromSpells, endConcentration, spellBarsCasting, spellDamageImmunities, weaponDamageFromSpells } from "../../src/sheet/spell-effects"
import { spellsAtRoundEnd } from "../../src/sheet/spell-rounds"
import { castAgain, castSpell, spellById, spellLabel } from "../../src/sheet/spells"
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
  isComplete?: boolean
}

const lyra: Character = { id: "lyra", name: "Lyra", type: "pc", sheet: sheet("covert-cargo/characters/1749159962941.json"), hitPoints: 40 }
const milos: Character = { id: "milos", name: "Milos", type: "pc", sheet: sheet("welcome-to-kordavos/characters/milos-radan.json"), hitPoints: 30 }
const branka: Character = { id: "branka", name: "Branka", type: "pc", sheet: sheet("welcome-to-kordavos/characters/branka-stoneveil.json"), hitPoints: 14 }
const owlbear = (id = "owlbear", extra: Partial<Character> = {}): Character => ({ id, name: "Owlbear", type: "npc", statBlock: "owlbear", hitPoints: 59, ...extra })
const imp = (id = "imp", extra: Partial<Character> = {}): Character => ({ id, name: "Imp", type: "npc", statBlock: "imp", hitPoints: 21, ...extra })
const ghoul = (id = "ghoul", extra: Partial<Character> = {}): Character => ({ id, name: "Ghoul", type: "npc", statBlock: "ghoul", hitPoints: 22, ...extra })

const spell = (id: string) => spellById.get(id) as NonNullable<ReturnType<typeof spellById.get>>
const falls =
  (...dice: number[]) =>
  () =>
    dice.shift() ?? 1
const find = (characters: readonly Character[], id: string) => characters.find((c) => c.id === id) as Character

test("all 16 Batch 8 spells are labeled run", () => {
  const ids = [
    "arcane-hand",
    "conjure-minor-elementals",
    "conjure-elemental",
    "conjure-fey",
    "conjure-celestial",
    "faithful-hound",
    "create-undead",
    "wall-of-ice",
    "wall-of-stone",
    "prismatic-wall",
    "resilient-sphere",
    "reverse-gravity",
    "forcecage",
    "telekinesis",
    "antipathy-sympathy",
    "magic-circle",
  ]
  for (const id of ids) assert.equal(spellLabel(spell(id)), "run", `${id} should be run`)
})

test("Arcane Hand executes Clenched Fist, Grasping Hand + crush, and Interposing Hand (+2 AC)", () => {
  const foe = owlbear("owlbear")
  const cast = castSpell({
    characters: [lyra, foe],
    casterId: "lyra",
    spell: spell("arcane-hand"),
    targets: ["owlbear"],
    choice: "clenched-fist",
    d20: falls(15),
    roll: falls(4, 4, 4, 4, 4),
  })
  assert.equal(find(cast.characters, "owlbear").hitPoints, 59 - 20)

  const grapple = castAgain({ characters: cast.characters, casterId: "lyra", spellId: "arcane-hand", targets: ["owlbear"], choice: "grasping-hand", d20: falls(1), roll: falls() })
  assert.equal(hasCondition(find(grapple.characters, "owlbear"), "grappled"), true)

  const crush = castAgain({ characters: grapple.characters, casterId: "lyra", spellId: "arcane-hand", targets: ["owlbear"], choice: "grasping-hand", d20: falls(), roll: falls(3, 3, 3, 3) })
  assert.equal(find(crush.characters, "owlbear").hitPoints, 59 - 20 - 15)

  const cover = castAgain({ characters: crush.characters, casterId: "lyra", spellId: "arcane-hand", targets: [], choice: "interposing-hand", d20: falls(), roll: falls() })
  assert.equal(armorClassWithSpells(find(cover.characters, "lyra"), 12), 14)
})

test("Conjure Minor Elementals adds scaling elemental damage and 15-ft Difficult Terrain", () => {
  const caster = { ...lyra, position: { x: 0, y: 0 } }
  const cast = castSpell({ characters: [caster], casterId: "lyra", spell: spell("conjure-minor-elementals"), level: 5, choice: "fire", at: { x: 0, y: 0 }, targets: [], d20: falls(), roll: falls() })
  const mods = weaponDamageFromSpells(find(cast.characters, "lyra"), { weapon: true, unarmed: false })
  assert.equal(mods.some((m) => m.damage.dice === "3d8" && m.damage.type === "fire"), true)
  assert.equal(floorAreas(cast.characters).some((a) => a.spell.id === "conjure-minor-elementals" && a.rules.rough === 2), true)
})

test("Conjure Elemental restrains foes on DEX fail for 8d8 and burns 4d8 on repeat fail", () => {
  const caster = { ...lyra, position: { x: 0, y: 0 } }
  const foe = owlbear("owlbear", { position: { x: 20, y: 0 } })
  const cast = castSpell({ characters: [caster, foe], casterId: "lyra", spell: spell("conjure-elemental"), at: { x: 20, y: 0 }, choice: "water", targets: [], d20: falls(), roll: falls() })
  const r1 = spellsAtRoundEnd({ characters: cast.characters, d20: falls(1), roll: falls(2, 2, 2, 2, 2, 2, 2, 2) })
  assert.equal(hasCondition(find(r1.characters, "owlbear"), "restrained"), true)
  assert.equal(find(r1.characters, "owlbear").hitPoints, 59 - 16)

  const r2 = spellsAtRoundEnd({ characters: r1.characters, d20: falls(1), roll: falls(3, 3, 3, 3) })
  assert.equal(find(r2.characters, "owlbear").hitPoints, 59 - 16 - 12)
})

test("Conjure Fey attacks for 3d12 + mod Psychic and Frightened, repeatable via castAgain", () => {
  const foe = owlbear("owlbear")
  const cast = castSpell({ characters: [milos, foe], casterId: "milos", spell: spell("conjure-fey"), targets: ["owlbear"], attackDice: [15], d20: falls(15), roll: falls(5, 5, 5) })
  assert.equal(find(cast.characters, "owlbear").hitPoints, 59 - 18)
  assert.equal(hasCondition(find(cast.characters, "owlbear"), "frightened"), true)

  const again = castAgain({ characters: cast.characters, casterId: "milos", spellId: "conjure-fey", targets: ["owlbear"], attackDice: [15], d20: falls(15), roll: falls(4, 4, 4) })
  assert.equal(find(again.characters, "owlbear").hitPoints, 59 - 18 - 15)
})

test("Conjure Celestial heals allies and sears enemies for 6d12 Radiant", () => {
  const injured = { ...branka, hitPoints: 2 }
  const foe = owlbear("owlbear")
  const cast = castSpell({
    characters: [milos, injured, foe],
    casterId: "milos",
    spell: spell("conjure-celestial"),
    targets: ["branka", "owlbear"],
    d20: falls(1),
    roll: falls(2, 2, 2, 2, 3, 3, 3, 3, 3, 3),
  })
  assert.equal(find(cast.characters, "branka").hitPoints, 13)
  assert.equal(find(cast.characters, "owlbear").hitPoints, 59 - 18)
})

test("Faithful Hound bites enemies within 5 ft for 4d8 Force and Create Undead summons scaling undead", () => {
  const caster = { ...lyra, position: { x: 0, y: 0 } }
  const foe = owlbear("owlbear", { position: { x: 20, y: 0 } })
  const hound = castSpell({ characters: [caster, foe], casterId: "lyra", spell: spell("faithful-hound"), at: { x: 20, y: 0 }, targets: [], d20: falls(), roll: falls() })
  const bit = spellsAtRoundEnd({ characters: hound.characters, d20: falls(1), roll: falls(4, 4, 4, 4) })
  assert.equal(find(bit.characters, "owlbear").hitPoints, 59 - 16)

  const undead6 = castSpell({ characters: [lyra], casterId: "lyra", spell: spell("create-undead"), level: 6, choice: "ghoul", targets: [], d20: falls(10, 10, 10), roll: falls() })
  assert.equal(undead6.characters.filter((c) => c.statBlock === "ghoul").length, 3)

  const undead9 = castSpell({ characters: [lyra], casterId: "lyra", spell: spell("create-undead"), level: 9, choice: "mummy", targets: [], d20: falls(10, 10), roll: falls() })
  assert.equal(undead9.characters.filter((c) => c.statBlock === "mummy").length, 2)
})

test("Wall of Ice deals 10d6 Cold on cast, Wall of Stone stands solid, and Prismatic Wall sheds 100-ft bright light", () => {
  const caster = { ...lyra, position: { x: 0, y: 0 } }
  const foe = owlbear("owlbear", { position: { x: 20, y: 0 } })
  const ice = castSpell({
    characters: [caster, foe],
    casterId: "lyra",
    spell: spell("wall-of-ice"),
    at: { x: 20, y: -10 },
    to: { x: 20, y: 10 },
    targets: ["owlbear"],
    d20: falls(1),
    roll: falls(3, 3, 3, 3, 3, 3, 3, 3, 3, 3),
  })
  assert.equal(find(ice.characters, "owlbear").hitPoints, 59 - 30)
  assert.equal(floorAreas(ice.characters).some((a) => a.spell.id === "wall-of-ice" && a.rules.solid), true)

  const stone = castSpell({ characters: [caster], casterId: "lyra", spell: spell("wall-of-stone"), at: { x: 15, y: -10 }, to: { x: 15, y: 10 }, targets: [], d20: falls(), roll: falls() })
  assert.equal(floorAreas(stone.characters).some((a) => a.spell.id === "wall-of-stone" && a.rules.solid), true)

  const prism = castSpell({ characters: [caster], casterId: "lyra", spell: spell("prismatic-wall"), at: { x: 15, y: -10 }, to: { x: 15, y: 10 }, targets: [], d20: falls(), roll: falls() })
  assert.equal(floorAreas(prism.characters).some((a) => a.spell.id === "prismatic-wall" && a.rules.light?.bright === 100), true)
})

test("Resilient Sphere grants immunity to all damage and outside spells while blocking casting", () => {
  const foe = owlbear("owlbear")
  const cast = castSpell({ characters: [lyra, foe], casterId: "lyra", spell: spell("resilient-sphere"), targets: ["owlbear"], d20: falls(1), roll: falls() })
  const enclosed = find(cast.characters, "owlbear")
  assert.equal(spellDamageImmunities(enclosed).includes("fire"), true)
  assert.ok(spellBarsCasting(enclosed, spell("fireball")))

  const blocked = castSpell({ characters: cast.characters, casterId: "lyra", spell: spell("magic-missile"), targets: ["owlbear"], d20: falls(), roll: falls(4, 4, 4) })
  assert.equal(find(blocked.characters, "owlbear").hitPoints, 59)
  assert.ok(blocked.facts.some((f) => f.includes("Resilient Sphere")))
})

test("Reverse Gravity lifts to z = 100 and drops to z = 0 on Concentration end", () => {
  const caster = { ...lyra, position: { x: 0, y: 0 } }
  const foe = owlbear("owlbear", { position: { x: 20, y: 0 } })
  const cast = castSpell({ characters: [caster, foe], casterId: "lyra", spell: spell("reverse-gravity"), at: { x: 20, y: 0 }, targets: ["owlbear"], d20: falls(1), roll: falls() })
  assert.equal(find(cast.characters, "owlbear").position?.z, 100)

  const dropped = endConcentration(cast.characters, "lyra").characters
  assert.equal(find(dropped, "owlbear").position?.z, undefined)
})

test("Forcecage box traps targets and blocks spells while leaving caster free to cast", () => {
  const foe = owlbear("owlbear")
  const cast = castSpell({ characters: [lyra, foe], casterId: "lyra", spell: spell("forcecage"), choice: "box", targets: ["owlbear"], d20: falls(), roll: falls() })
  assert.equal(cannotMove(find(cast.characters, "owlbear")), true)
  assert.equal(spellBarsCasting(find(cast.characters, "lyra"), spell("fireball")), undefined)
  assert.ok(spellBarsCasting(find(cast.characters, "owlbear"), spell("fireball")))

  const blocked = castSpell({ characters: cast.characters, casterId: "lyra", spell: spell("magic-missile"), targets: ["owlbear"], d20: falls(), roll: falls(4, 4, 4) })
  assert.equal(find(blocked.characters, "owlbear").hitPoints, 59)
})

test("Telekinesis restrains and pushes on STR fail, Antipathy/Sympathy rules turns, and Magic Circle wards chosen type", () => {
  const caster = { ...lyra, position: { x: 0, y: 0 } }
  const foe = owlbear("owlbear", { position: { x: 15, y: 0 } })
  const tk = castSpell({ characters: [caster, foe], casterId: "lyra", spell: spell("telekinesis"), targets: ["owlbear"], d20: falls(1), roll: falls() })
  assert.equal(hasCondition(find(tk.characters, "owlbear"), "restrained"), true)
  assert.equal(Math.round(find(tk.characters, "owlbear").position?.x ?? 0), 45)

  const anti = castSpell({ characters: [lyra, owlbear("owlbear")], casterId: "lyra", spell: spell("antipathy-sympathy"), choice: "antipathy", targets: ["owlbear"], d20: falls(1), roll: falls() })
  assert.equal(hasCondition(find(anti.characters, "owlbear"), "frightened"), true)
  assert.deepEqual(ruledTurnOf(find(anti.characters, "owlbear"), anti.characters)?.move, { away: "lyra" })

  const circle = castSpell({
    characters: [
      { ...milos, position: { x: 0, y: 0 } },
      { ...branka, position: { x: 5, y: 0 } },
      imp("imp", { position: { x: 15, y: 0 } }),
      ghoul("ghoul", { position: { x: 15, y: 5 } }),
    ],
    casterId: "milos",
    spell: spell("magic-circle"),
    at: { x: 0, y: 0 },
    choice: "fiend",
    targets: [],
    d20: falls(),
    roll: falls(),
  })
  const protectedAlly = find(circle.characters, "branka")
  assert.equal(attackModesFromSpells(find(circle.characters, "imp"), protectedAlly).some((m) => m.mode === "disadvantage"), true)
  assert.equal(attackModesFromSpells(find(circle.characters, "ghoul"), protectedAlly).length, 0)
  const blockedCharm = withCondition(protectedAlly, { id: "charmed", source: "imp", span: "turn" }, { present: circle.characters })
  assert.equal(blockedCharm.given, false)
})
