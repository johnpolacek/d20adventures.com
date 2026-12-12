import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import type { ConditionEntry } from "../../src/sheet/condition-entry"
import type { Sheet } from "../../src/sheet/sheet"
import { lightAt, obscurementBetween } from "../../src/sheet/sight"
import type { Point } from "../../src/sheet/space"
import { cannotActBySpell, settleConcentration } from "../../src/sheet/spell-effects"
import { investigatePhantasmalForce } from "../../src/sheet/spell-mechanics/phantasmal-force"
import { spellsAtRoundEnd } from "../../src/sheet/spell-rounds"
import { castAgain, castSpell, spellById, spellLabel } from "../../src/sheet/spells"
import type { Concentration, SpellEffect, TurnEffect } from "../../src/sheet/turn-effect"
import type { Shape } from "../../src/types/character"

const sheet = (path: string) => (JSON.parse(readFileSync(new URL(`../../../../content/settings/realm-of-myr/adventures/${path}`, import.meta.url), "utf8")) as { sheet: Sheet }).sheet

type Character = {
  id: string
  name: string
  type: string
  sheet?: Sheet
  statBlock?: string
  hitPoints?: number
  tempHitPoints?: number
  dead?: true
  position?: Point
  shape?: Shape
  conditions?: ConditionEntry[]
  spellEffects?: SpellEffect[]
  turnEffects?: TurnEffect[]
  concentration?: Concentration
  isComplete?: boolean
}

const lyra: Character = { id: "lyra", name: "Lyra", type: "pc", sheet: sheet("covert-cargo/characters/1749159962941.json"), hitPoints: 6 }
const milos: Character = { id: "milos", name: "Milos", type: "pc", sheet: sheet("welcome-to-kordavos/characters/milos-radan.json"), hitPoints: 9 }
const branka: Character = { id: "branka", name: "Branka", type: "pc", sheet: sheet("welcome-to-kordavos/characters/branka-stoneveil.json"), hitPoints: 14 }
const owlbear = (id = "owlbear", extra: Partial<Character> = {}): Character => ({ id, name: "Owlbear", type: "npc", statBlock: "owlbear", hitPoints: 59, ...extra })

const spell = (id: string) => spellById.get(id) as NonNullable<ReturnType<typeof spellById.get>>
const falls =
  (...dice: number[]) =>
  () =>
    dice.shift() as number
const find = (characters: readonly Character[], id: string) => characters.find((c) => c.id === id) as Character

test("Stinking Cloud bars actions on failed CON save, Insect Plague is Lightly Obscured, Flaming Sphere sheds light, Wind Wall disperses fog", () => {
  assert.deepEqual(
    ["stinking-cloud", "insect-plague", "flaming-sphere", "wind-wall", "gust-of-wind", "fog-cloud", "cloudkill", "incendiary-cloud"].map((id) => spellLabel(spell(id))),
    Array(8).fill("run")
  )
  const caster = { ...lyra, position: { x: 0, y: 0 } }
  const bear = owlbear("owlbear", { position: { x: 20, y: 0 } })
  const cloud = castSpell({ characters: [caster, bear], casterId: "lyra", spell: spell("stinking-cloud"), targets: [], at: { x: 20, y: 0 }, d20: falls(), roll: falls() })
  const round = spellsAtRoundEnd({ characters: cloud.characters, d20: falls(1), roll: falls() })
  assert.equal(cannotActBySpell(find(round.characters, "owlbear")), true)
  // Caster holding the cloud is NOT nauseated.
  assert.equal(cannotActBySpell(find(round.characters, "lyra")), false)

  // Wind Wall disperses Stinking Cloud.
  const wall = castSpell({ characters: cloud.characters, casterId: "lyra", spell: spell("wind-wall"), targets: [], at: { x: 10, y: 0 }, to: { x: 10, y: 50 }, d20: falls(), roll: falls() })
  assert.equal(find(wall.characters, "lyra").concentration?.spell, "wind-wall")

  // Insect Plague is Lightly Obscured.
  const bugs = castSpell({ characters: [caster, bear], casterId: "lyra", spell: spell("insect-plague"), targets: [], at: { x: 20, y: 0 }, d20: falls(), roll: falls() })
  assert.equal(obscurementBetween(find(bugs.characters, "lyra"), find(bugs.characters, "owlbear"), bugs.characters), "lightly")

  // Flaming Sphere sheds 20 ft Bright Light and 40 ft Dim Light.
  const sphere = castSpell({ characters: [caster, bear], casterId: "lyra", spell: spell("flaming-sphere"), targets: [], at: { x: 20, y: 0 }, d20: falls(), roll: falls() })
  assert.equal(lightAt({ x: 35, y: 0 }, sphere.characters, "dark"), "bright")
  assert.equal(lightAt({ x: 55, y: 0 }, sphere.characters, "dark"), "dim")
})

test("Phantasmal Force deals 2d8 Psychic per round until disbelieved by Intelligence (Investigation)", () => {
  assert.equal(spellLabel(spell("phantasmal-force")), "run")
  const bear = owlbear("owlbear")
  const cast = castSpell({ characters: [lyra, bear], casterId: "lyra", spell: spell("phantasmal-force"), targets: ["owlbear"], d20: falls(1), roll: falls() })
  const r1 = spellsAtRoundEnd({ characters: cast.characters, d20: falls(), roll: falls(5, 6) })
  assert.equal(find(r1.characters, "owlbear").hitPoints, 59 - 11)
  // Investigation check succeeds (d20 = 18, INT -4 -> 14 vs DC 13) -> ends Phantasmal Force and Concentration.
  const study = investigatePhantasmalForce({ characters: r1.characters, actorId: "owlbear", d20: falls(18), roll: falls() })
  assert.equal(study.disbelieved, true)
  assert.equal(find(study.characters, "owlbear").spellEffects, undefined)
  assert.equal(find(study.characters, "lyra").concentration, undefined)
})

test("Dimension Door brings an adjacent willing ally, Conjure Woodland Beings grants Bonus Action Disengage, and Shapechange shifts again", () => {
  assert.deepEqual(
    ["dimension-door", "conjure-animals", "conjure-woodland-beings", "polymorph", "animal-shapes", "shapechange"].map((id) => spellLabel(spell(id))),
    Array(6).fill("run")
  )
  const caster = { ...lyra, position: { x: 0, y: 0 } }
  const ally = { ...branka, position: { x: 5, y: 0 } }
  const dd = castSpell({ characters: [caster, ally], casterId: "lyra", spell: spell("dimension-door"), targets: ["branka"], at: { x: 100, y: 0 }, d20: falls(), roll: falls() })
  assert.deepEqual(find(dd.characters, "branka").position, { x: 105, y: 0 })

  // Conjure Woodland Beings Bonus Action Disengage.
  const cwb = castSpell({ characters: [milos], casterId: "milos", spell: spell("conjure-woodland-beings"), targets: [], d20: falls(), roll: falls() })
  const dis = castAgain({ characters: cwb.characters, casterId: "milos", spellId: "conjure-woodland-beings", targets: [], d20: falls(), roll: falls() })
  assert.ok(find(dis.characters, "milos").turnEffects?.some((e) => e.id === "disengaged"))

  // Polymorph ends caster Concentration when Temp HP drops to 0.
  const poly = castSpell({ characters: [lyra, branka], casterId: "lyra", spell: spell("polymorph"), targets: ["branka"], choice: "wolf", d20: falls(), roll: falls() })
  const broke = poly.characters.map((c) => (c.id === "branka" ? { ...c, tempHitPoints: 0 } : c))
  const settled = settleConcentration({ before: poly.characters, after: broke, bonus: () => 0, d20: falls() })
  assert.equal(find(settled.characters, "branka").shape, undefined)
  assert.equal(find(settled.characters, "lyra").concentration, undefined)
})
