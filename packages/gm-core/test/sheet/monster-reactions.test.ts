import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { monsters } from "@d20/srd/monsters"
import { hasCondition } from "../../src/sheet/conditions"
import {
  attackWithReactions,
  checkWithReactions,
  monsterReactions,
  monsterReactionsOnTurnEnd,
  monsterReactionsOnTurnStart,
  moveWithReactions,
} from "../../src/sheet/reactions"
import type { Sheet } from "../../src/sheet/sheet"
import { combatStatsOf } from "../../src/sheet/stat-block"

const falls =
  (...dice: number[]) =>
  () => {
    if (!dice.length) throw new Error("No die left to roll.")
    return dice.shift() as number
  }

const fighterSheet: Sheet = {
  class: "fighter",
  level: 3,
  subclass: "champion",
  species: "human",
  background: "acolyte",
  abilityScores: { str: 16, dex: 14, con: 14, int: 10, wis: 12, cha: 10 },
  classSkills: ["athletics", "perception"],
  weapons: ["longsword", "longbow"],
  weaponMasteries: ["longsword", "longbow"],
}

const hero = (pos?: { x: number; y: number }, hp = 28): {
  id: string
  name: string
  type: "pc"
  sheet: Sheet
  hitPoints: number
  position?: { x: number; y: number }
  turnEffects?: readonly { id: string; by: string; turns: number }[]
  featureUses?: Record<string, number>
} => ({
  id: "hero",
  name: "Branka",
  type: "pc" as const,
  sheet: fighterSheet,
  hitPoints: hp,
  ...(pos ? { position: pos } : {}),
})

const npc = (id: string, statBlock: string, hp: number, pos?: { x: number; y: number }, side?: "party" | "none"): {
  id: string
  name: string
  type: "npc"
  statBlock: string
  hitPoints: number
  position?: { x: number; y: number }
  side?: "party" | "none"
  turnEffects?: readonly { id: string; by: string; turns: number }[]
  featureUses?: Record<string, number>
} => ({
  id,
  name: id,
  type: "npc" as const,
  statBlock,
  hitPoints: hp,
  ...(pos ? { position: pos } : {}),
  ...(side ? { side } : {}),
})

describe("All 24 SRD 5.2.1 Monster Stat-Block Reactions", () => {
  it("parses every single one of the 24 SRD 5.2.1 monster reactions", () => {
    let total = 0
    let covered = 0
    const missing: string[] = []
    for (const m of monsters) {
      if (!m.reactions?.length) continue
      total += m.reactions.length
      const parsed = monsterReactions({ id: m.id, type: "npc", statBlock: m.id })
      covered += parsed.length
      if (parsed.length < m.reactions.length) missing.push(`${m.id}: ${m.reactions.map((r) => r.name).join(", ")}`)
    }
    assert.deepEqual(missing, [])
    assert.equal(total, 24)
    assert.equal(covered, 24)
  })

  it("Pirate Captain — Riposte adds +3 AC and counter-attacks with Rapier when the hit turns into a miss", () => {
    const h = hero({ x: 0, y: 0 }, 28)
    // Pirate Captain AC 17 -> Riposte raises AC to 20. Hero attack +5: d20=13 -> 18 hits 17, misses 20!
    // Counter-attack Rapier: d20=18 (hits hero AC 12), 2d8+4=13 dmg!
    const cap = npc("pirate", "pirate-captain", 84, { x: 5, y: 0 })
    const res = attackWithReactions({
      characters: [h, cap],
      attackerId: "hero",
      targetId: "pirate",
      weapon: "longsword",
      dice: [13],
      roll: falls(18, 5, 4),
      ask: () => true,
    })
    assert.equal(res.blow.roll.hit, false)
    assert.ok(res.reactions.some((r) => r.id === "riposte" && r.text.includes("ripostes!")))
    assert.ok((res.characters.find((c) => c.id === "hero")?.hitPoints ?? 28) < 28)
  })

  it("Goblin Boss — Redirect Attack swaps places with a Small/Medium ally within 5 ft", () => {
    const h = hero({ x: 0, y: 0 })
    const boss = npc("boss", "goblin-boss", 21, { x: 5, y: 0 })
    const grunt = npc("grunt", "goblin-warrior", 10, { x: 5, y: 5 })
    const res = attackWithReactions({
      characters: [h, boss, grunt],
      attackerId: "hero",
      targetId: "boss",
      weapon: "longsword",
      dice: [16],
      roll: falls(5),
      ask: () => true,
    })
    assert.equal(res.target.id, "grunt")
    assert.equal(res.characters.find((c) => c.id === "boss")?.hitPoints, 21)
    assert.deepEqual(res.characters.find((c) => c.id === "boss")?.position, { x: 5, y: 5 })
    assert.deepEqual(res.characters.find((c) => c.id === "grunt")?.position, { x: 5, y: 0 })
    assert.ok(res.reactions.some((r) => r.id === "redirect-attack"))
  })

  it("Shield Guardian — Protection grants +5 AC to an ally within 5 ft (turning a hit into a miss and lasting until next turn)", () => {
    const h = hero({ x: 0, y: 0 })
    const wizard = npc("mage", "mage", 40, { x: 5, y: 0 }) // AC 15
    const guard = npc("guard", "shield-guardian", 142, { x: 5, y: 5 })
    // Hero rolls 12 + 5 = 17 (hits Mage AC 15, misses 20 with Protection)
    const res = attackWithReactions({
      characters: [h, wizard, guard],
      attackerId: "hero",
      targetId: "mage",
      weapon: "longsword",
      dice: [12],
      roll: falls(5),
      ask: (offer) => offer.id === "protection",
    })
    assert.equal(res.blow.roll.hit, false)
    assert.ok(res.reactions.some((r) => r.id === "protection"))
    const protectedMage = res.characters.find((c) => c.id === "mage")!
    assert.equal(combatStatsOf(protectedMage)?.armorClass, 20)
  })

  it("Mummy Lord — Whirlwind of Sand adds +2 AC, teleports away, and Blinds nearby enemies at destination", () => {
    const h = hero({ x: 0, y: 0 })
    const bystander = { ...hero({ x: 35, y: 0 }), id: "ally", name: "Ally" }
    const mummy = npc("mummy", "mummy-lord", 187, { x: 5, y: 0 }) // AC 17 -> +2 = 19
    // Hero rolls 13 + 5 = 18 (hits 17, misses 19!)
    const res = attackWithReactions({
      characters: [h, bystander, mummy],
      attackerId: "hero",
      targetId: "mummy",
      weapon: "longsword",
      dice: [13],
      roll: falls(5),
      ask: () => true,
    })
    assert.equal(res.blow.roll.hit, false)
    assert.ok(res.reactions.some((r) => r.id === "whirlwind-of-sand"))
    const movedMummy = res.characters.find((c) => c.id === "mummy")!
    assert.deepEqual(movedMummy.position, { x: 35, y: 0 })
    assert.equal(hasCondition(res.characters.find((c) => c.id === "ally")!, "blinded"), true)
  })

  it("Stone Giant — Deflect Missile reduces ranged Piercing damage by 1d10+6 and redirects Force damage when reduced to 0", () => {
    const h = hero({ x: 0, y: 0 }, 28)
    const giant = npc("giant", "stone-giant", 126, { x: 30, y: 0 })
    // Hero shoots Longbow (+4): d20=15 -> 19 hits AC 17; damage 1d8=3 (+2 Dex = 5).
    // Deflect Missile rolls 1d10=8 (+6 = 14) -> reduces 5 to 0!
    // Redirect: hero DEX save d20=5 (+2 = 7 < 17) -> fails -> takes 1d10+6 (roll 4 -> 10 Force damage)!
    const res = attackWithReactions({
      characters: [h, giant],
      attackerId: "hero",
      targetId: "giant",
      weapon: "longbow",
      dice: [15],
      roll: falls(3, 8, 5, 4),
      ask: () => true,
    })
    assert.equal(res.blow.taken, 0)
    assert.equal(res.characters.find((c) => c.id === "giant")?.hitPoints, 126)
    assert.equal(res.characters.find((c) => c.id === "hero")?.hitPoints, 18)
    assert.ok(res.reactions.some((r) => r.id === "deflect-missile"))
  })

  it("Rust Monster — Reflexive Antennae forces a DC 11 DEX save on hit", () => {
    const h = hero({ x: 0, y: 0 })
    const rust = npc("rust", "rust-monster", 33, { x: 5, y: 0 })
    // Hit (d20=15): 1d8=4 (+3 = 7 dmg). Antennae DEX save: d20=4 (+2 = 6 < 11) -> corrodes!
    const res = attackWithReactions({
      characters: [h, rust],
      attackerId: "hero",
      targetId: "rust",
      weapon: "longsword",
      dice: [15],
      roll: falls(4, 4),
      ask: () => true,
    })
    assert.ok(res.reactions.some((r) => r.id === "reflexive-antennae" && r.text.includes("corrodes")))
    assert.ok(res.characters.find((c) => c.id === "hero")?.turnEffects?.some((e) => e.id === "corroded"))
  })

  it("Black Pudding & Ochre Jelly — Split divides HP on Bloodied or Slashing hit (even through Slashing immunity)", () => {
    const h = hero({ x: 0, y: 0 })
    const jelly = npc("jelly", "ochre-jelly", 30, { x: 5, y: 0 }) // max HP 52; 30 > 26, hit for 6 -> 24 <= 26 (Bloodied!)
    const res = attackWithReactions({
      characters: [h, jelly],
      attackerId: "hero",
      targetId: "jelly",
      weapon: "longbow",
      dice: [15],
      roll: falls(4), // 4 + 2 = 6 piercing -> 24 HP -> Bloodied -> splits into two 12 HP oozes!
      ask: () => true,
    })
    assert.ok(res.reactions.some((r) => r.id === "split"))
    assert.equal(res.characters.length, 3)
    assert.equal(res.characters.find((c) => c.id === "jelly")?.hitPoints, 12)
    assert.equal(res.characters.find((c) => c.id === "jelly-split-1")?.hitPoints, 12)

    // Black Pudding hit with Slashing (Longsword): Immune -> 0 dmg taken, yet Slashing still triggers Split!
    const pudding = npc("pudding", "black-pudding", 64, { x: 5, y: 0 })
    const slash = attackWithReactions({
      characters: [h, pudding],
      attackerId: "hero",
      targetId: "pudding",
      weapon: "longsword",
      dice: [15],
      roll: falls(4),
      ask: () => true,
    })
    assert.equal(slash.blow.taken, 0)
    assert.ok(slash.reactions.some((r) => r.id === "split"))
    assert.equal(slash.characters.length, 3)
    assert.equal(slash.characters.find((c) => c.id === "pudding")?.hitPoints, 32)
    assert.equal(slash.characters.find((c) => c.id === "pudding-split-1")?.hitPoints, 32)
  })

  it("Giant Octopus (damaged underwater) & Octopus (turn end underwater) — Ink Cloud spends 1/day use and swims away", () => {
    const h = hero({ x: 0, y: 0 })
    const gOcto = npc("gocto", "giant-octopus", 45, { x: 5, y: 0 })
    const res = attackWithReactions({
      characters: [h, gOcto],
      attackerId: "hero",
      targetId: "gocto",
      weapon: "longsword",
      dice: [15],
      roll: falls(4),
      underwater: true,
      ask: () => true,
    })
    assert.ok(res.reactions.some((r) => r.id === "ink-cloud"))
    assert.equal(res.characters.find((c) => c.id === "gocto")?.featureUses?.["Ink Cloud"], 1)
    assert.deepEqual(res.characters.find((c) => c.id === "gocto")?.position, { x: 65, y: 0 }) // 5 + 60 ft Swim Speed

    const octo = npc("octo", "octopus", 3, { x: 5, y: 0 })
    const endRes = monsterReactionsOnTurnEnd({
      characters: [h, octo],
      actorId: "hero",
      underwater: true,
      ask: () => true,
    })
    assert.ok(endRes.reactions.some((r) => r.id === "ink-cloud"))
    assert.deepEqual(endRes.characters.find((c) => c.id === "octo")?.position, { x: 35, y: 0 }) // 5 + 30 ft Swim Speed
  })

  it("Chain Devil — Unnerving Gaze forces DC 15 WIS save at turn start (Frightened on fail, 24h immune on save)", () => {
    const h = hero({ x: 0, y: 0 })
    const devil = npc("devil", "chain-devil", 85, { x: 20, y: 0 })
    // Fail save: d20=5 + 1 = 6 < 15 -> Frightened
    const failed = monsterReactionsOnTurnStart({
      characters: [h, devil],
      actorId: "hero",
      d20: falls(5),
      roll: falls(),
      ask: () => true,
    })
    assert.equal(hasCondition(failed.characters.find((c) => c.id === "hero")!, "frightened"), true)

    // Pass save: d20=18 + 1 = 19 >= 15 -> immune to this devil's gaze!
    const passed = monsterReactionsOnTurnStart({
      characters: [h, devil],
      actorId: "hero",
      d20: falls(18),
      roll: falls(),
      ask: () => true,
    })
    assert.equal(hasCondition(passed.characters.find((c) => c.id === "hero")!, "frightened"), false)
    assert.ok(passed.characters.find((c) => c.id === "hero")?.turnEffects?.some((e) => e.id === "gaze-immune:devil"))
  })

  it("Nalfeshnee (Pursuit) and Shrieker Fungus (Shriek) trigger on moveWithReactions", () => {
    const h = hero({ x: 0, y: 0 })
    const nalf = npc("nalf", "nalfeshnee", 184, { x: 60, y: 0 })
    const shrieker = npc("shrieker", "shrieker-fungus", 13, { x: 25, y: 0 })
    const moved = moveWithReactions({
      characters: [h, nalf, shrieker],
      moverId: "hero",
      path: [{ x: 10, y: 0 }],
      d20: falls(10),
      roll: falls(4),
      ask: () => true,
    })
    assert.ok(moved.told.some((t) => t.spell === "Pursuit"))
    assert.ok(moved.told.some((t) => t.spell === "Shriek"))
    // Nalfeshnee teleported right beside hero (within 10 ft of x=10)
    const nalfPos = moved.characters.find((c) => c.id === "nalf")!.position!
    assert.ok(Math.hypot(nalfPos.x - 10, nalfPos.y) <= 10)
  })

  it("Sphinx of Wonder — Burst of Ingenuity adds +2 to a failed check/save of an ally within 30 ft (2/Long Rest)", () => {
    const h = hero({ x: 0, y: 0 })
    const sphinx = npc("sphinx", "sphinx-of-wonder", 24, { x: 10, y: 0 }, "party")
    const res = checkWithReactions({
      characters: [h, sphinx],
      rollerId: "hero",
      result: { dice: [11], natural: 11, bonus: 3, total: 14, dc: 15, success: false, mode: "normal" },
      roll: falls(),
      ask: () => true,
    })
    assert.equal(res.result.total, 16)
    assert.equal(res.result.success, true)
    assert.equal(res.reactions[0]?.id, "burst-of-ingenuity")
    assert.equal(res.characters.find((c) => c.id === "sphinx")?.featureUses?.["Burst of Ingenuity"], 1)
  })
})
