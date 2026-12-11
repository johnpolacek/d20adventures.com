import assert from "node:assert/strict"
import { test } from "node:test"
import { monsters } from "@d20/srd/monsters"
import { attackModesFromActions, movementEffects } from "../../src/sheet/actions"
import { attacksOf, strike } from "../../src/sheet/attack"
import { attackRequirement } from "../../src/sheet/attack-roll"
import type { ConditionEntry } from "../../src/sheet/condition-entry"
import { withDamage } from "../../src/sheet/death"
import { bonusActionsOf, useBonusAction } from "../../src/sheet/features"
import { hasRiders, readRiders } from "../../src/sheet/hit-riders"
import { readLegendaryActions } from "../../src/sheet/legendary-actions"
import { readMonsterReactions } from "../../src/sheet/monster-reactions"
import { checkRegurgitation } from "../../src/sheet/monster-rounds"
import { canReact } from "../../src/sheet/reactions"
import { roundTurns } from "../../src/sheet/spell-rounds"
import { spellcastingFor, spellsOf } from "../../src/sheet/spells"
import { combatStatsOf } from "../../src/sheet/stat-block"
import { readBlockAction, readBlockBonus, useBlockAction } from "../../src/sheet/stat-block-actions"
import type { TurnEffect } from "../../src/sheet/turn-effect"

type Actor = {
  id: string
  name: string
  type: string
  statBlock: string
  hitPoints?: number
  tempHitPoints?: number
  position?: { x: number; y: number }
  conditions?: ConditionEntry[]
  turnEffects?: TurnEffect[]
  featureUses?: Record<string, number>
  concentration?: { spell: string }
  spellEffects?: { spell: string; by: string; away?: true; at?: { x: number; y: number } }[]
  master?: { id: string; spell: string; side: "party" | "foe" | "none"; summoned?: true }
  side?: "party" | "none"
  dead?: true
  isComplete?: boolean
}

const npc = (id: string, statBlock: string, more: Partial<Actor> = {}): Actor => ({
  id,
  name: id[0].toUpperCase() + id.slice(1),
  type: "npc",
  statBlock,
  ...more,
})
const find = (list: readonly unknown[], id: string) => (list as Actor[]).find((c) => c.id === id) as Actor
const falls =
  (...dice: number[]) =>
  () =>
    dice.shift() ?? assert.fail("out of dice")

test("SRD 5.2.1 monster coverage floor: 100% of special actions, bonus actions, hit riders, legendary actions, and reactions across all 330 monsters", () => {
  assert.equal(monsters.length, 330)

  let specialTotal = 0
  let specialRead = 0
  let bonusTotal = 0
  let bonusRead = 0
  let riderTotal = 0
  let riderRead = 0
  let legendaryTotal = 0
  let legendaryRead = 0
  let reactionTotal = 0
  let reactionRead = 0

  for (const m of monsters) {
    for (const a of m.actions ?? []) {
      const act = readBlockAction(a)
      if (act !== undefined) {
        specialTotal++
        if (!("unread" in act)) specialRead++
      }
      if (hasRiders(a)) {
        riderTotal++
        if (!("unread" in readRiders(a))) riderRead++
      }
    }
    for (const b of m.bonusActions ?? []) {
      bonusTotal++
      if (!("unread" in readBlockBonus(b))) bonusRead++
    }
    const leg = readLegendaryActions(m)
    if (leg && !("unread" in leg)) {
      legendaryTotal += leg.options.length + leg.skipped.length
      legendaryRead += leg.options.length
    }
    const rx = readMonsterReactions({ type: "npc", statBlock: m.id })
    reactionTotal += (m.reactions ?? []).length
    reactionRead += rx.length
  }

  assert.deepEqual([specialRead, specialTotal], [146, 146])
  assert.deepEqual([bonusRead, bonusTotal], [76, 76])
  assert.deepEqual([riderRead, riderTotal], [101, 101])
  assert.deepEqual([legendaryRead, legendaryTotal], [82, 82])
  assert.deepEqual([reactionRead, reactionTotal], [24, 24])
})

test("Family 1: Constrict, Boulder Toss size-gated Prone, Chain Devil pull, Bulette Deadly Leap, Kraken Fling", () => {
  // Behir Constrict: damage + Grappled + Restrained
  const behir = npc("behir", "behir", { position: { x: 0, y: 0 } })
  const ogre = npc("ogre", "ogre", { hitPoints: 68, position: { x: 5, y: 0 } })
  const constricted = useBlockAction({ characters: [behir, ogre], actorId: "behir", action: "constrict", targets: ["ogre"], d20: falls(2), roll: falls(1, 1, 1, 1, 1) })
  const afterOgre = find(constricted.characters, "ogre")
  assert.ok(afterOgre.conditions?.some((c) => c.id === "grappled"))
  assert.ok(afterOgre.conditions?.some((c) => c.id === "restrained"))

  // Chain Devil Conjure Infernal Chain: Restrained + pulls up to 30 ft toward devil
  const devil = npc("devil", "chain-devil", { position: { x: 0, y: 0 } })
  const guard = npc("guard", "guard", { hitPoints: 20, position: { x: 40, y: 0 } })
  const chained = useBlockAction({ characters: [devil, guard], actorId: "devil", action: "conjure-infernal-chain", targets: ["guard"], d20: falls(2), roll: falls(1, 1) })
  const pulledGuard = find(chained.characters, "guard")
  assert.equal(pulledGuard.position?.x, 10)
  assert.ok(pulledGuard.conditions?.some((c) => c.id === "restrained"))

  // Bulette Deadly Leap: on success, half damage (3 of 6) + pushed 5 ft away (Scout has 16 HP -> 13)
  const bulette = npc("bulette", "bulette", { position: { x: 0, y: 0 } })
  const scout = npc("scout", "scout", { hitPoints: 16, position: { x: 5, y: 0 } })
  const leaped = useBlockAction({ characters: [bulette, scout], actorId: "bulette", action: "deadly-leap", targets: ["scout"], d20: falls(19), roll: falls(2, 2, 2) })
  assert.equal(find(leaped.characters, "scout").hitPoints, 13)
  assert.equal(find(leaped.characters, "scout").position?.x, 10)

  // Giant Ape Boulder Toss: Gargantuan target takes damage but is NOT knocked Prone (Large or smaller only)
  const ape = npc("ape", "giant-ape", { position: { x: 0, y: 0 } })
  const tarrasque = npc("tar", "tarrasque", { hitPoints: 600, position: { x: 30, y: 0 } })
  const tossed = useBlockAction({ characters: [ape, tarrasque], actorId: "ape", action: "boulder-toss", targets: ["tar"], d20: falls(2), roll: () => 2 })
  assert.ok(!find(tossed.characters, "tar").conditions?.some((c) => c.id === "prone"))
})

test("Family 2: multi-stage breaths/gazes, slowing/weakening breaths, 24h immunity, repeating saves, Sphinx Roar", () => {
  // Brass Dragon Sleep Breath: Stage 1 Incapacitated -> Stage 2 Unconscious -> wakes on damage
  const brass = npc("brass", "brass-dragon-wyrmling")
  const ogre = npc("ogre", "ogre", { hitPoints: 68 })
  const s1 = useBlockAction({ characters: [brass, ogre], actorId: "brass", action: "sleep-breath", targets: ["ogre"], d20: falls(2), roll: falls() })
  assert.ok(find(s1.characters, "ogre").conditions?.some((c) => c.id === "incapacitated"))
  const s2 = roundTurns({ characters: s1.characters as never[], d20: falls(2), roll: () => 1 })
  assert.ok(find(s2.characters, "ogre").conditions?.some((c) => c.id === "unconscious"))
  const woken = withDamage(find(s2.characters, "ogre") as Parameters<typeof withDamage>[0], 2)
  assert.ok(!woken.character.conditions?.some((c) => c.id === "unconscious"))

  // Gorgon Petrifying Breath: Stage 1 Restrained -> Stage 2 Petrified
  const gorgon = npc("gorgon", "gorgon")
  const g1 = useBlockAction({ characters: [gorgon, ogre], actorId: "gorgon", action: "petrifying-breath", targets: ["ogre"], d20: falls(2), roll: falls() })
  assert.ok(find(g1.characters, "ogre").conditions?.some((c) => c.id === "restrained"))
  const g2 = roundTurns({ characters: g1.characters as never[], d20: falls(2), roll: () => 1 })
  assert.ok(find(g2.characters, "ogre").conditions?.some((c) => c.id === "petrified"))

  // Copper Dragon Slowing Breath: blocks Reactions & halves Speed
  const copper = npc("copper", "copper-dragon-wyrmling")
  const slowed = useBlockAction({ characters: [copper, ogre], actorId: "copper", action: "slowing-breath", targets: ["ogre"], d20: falls(2), roll: falls() })
  const slowOgre = find(slowed.characters, "ogre")
  assert.equal(canReact(slowOgre as Parameters<typeof canReact>[0]), false)
  assert.equal(movementEffects(slowOgre).halved, true)

  // Gold Dragon Weakening Breath: STR Disadvantage + subtracts 1d4 on damage roll + excludes already affected
  const gold = npc("gold", "gold-dragon-wyrmling")
  const weak = useBlockAction({ characters: [gold, ogre], actorId: "gold", action: "weakening-breath", targets: ["ogre"], d20: falls(2), roll: falls() })
  const weakOgre = find(weak.characters, "ogre")
  assert.ok(attackModesFromActions(weakOgre as never, gold as never, [weakOgre as never, gold as never], attacksOf(weakOgre)[0]).some((m) => m.mode === "disadvantage" && m.from === "Weakening Breath"))

  // Ghost Horrific Visage: success grants 24h immunity so a second use skips the target
  const ghost = npc("ghost", "ghost")
  const saved = useBlockAction({ characters: [ghost, ogre], actorId: "ghost", action: "horrific-visage", targets: ["ogre"], d20: falls(19), roll: falls(1, 1) })
  const immuneOgre = find(saved.characters, "ogre")
  assert.ok(immuneOgre.turnEffects?.some((e) => e.id === "immune-24h:horrific-visage"))
  const retry = useBlockAction({ characters: [ghost, immuneOgre], actorId: "ghost", action: "horrific-visage", targets: ["ogre"], d20: falls(1), roll: falls(1, 1) })
  assert.equal(retry.targets.length, 0)

  // Sphinx of Valor 3-stage Roar sequence: 1st Frightened, 2nd Paralyzed, 3rd Thunder + Prone
  const sphinx = npc("sphinx", "sphinx-of-valor")
  const ally = npc("hero", "ogre", { hitPoints: 68, side: "party" })
  const r1 = useBlockAction({ characters: [sphinx, ally], actorId: "sphinx", action: "roar", targets: ["hero"], d20: falls(2), roll: falls() })
  assert.ok(find(r1.characters, "hero").conditions?.some((c) => c.id === "frightened"))
  const r2 = useBlockAction({ characters: r1.characters, actorId: "sphinx", action: "roar", targets: ["hero"], d20: falls(2), roll: falls() })
  assert.ok(find(r2.characters, "hero").conditions?.some((c) => c.id === "paralyzed"))
  const r3 = useBlockAction({ characters: r2.characters, actorId: "sphinx", action: "roar", targets: ["hero"], d20: falls(2), roll: () => 2 })
  assert.ok(find(r3.characters, "hero").conditions?.some((c) => c.id === "prone"))
  assert.ok(r3.harm[0]!.amount > 0)
})

test("Family 3: Swallow (Giant Frog auto-disgorge + Behir regurgitation), Engulf, and Web + Reel", () => {
  // Giant Frog Swallow: swallows Small Grappled target, bars Bite, deals 2d4 Acid & disgorges Prone after 1 turn (Goblin Warrior has 10 HP -> 6)
  const frog = npc("frog", "giant-frog", { hitPoints: 18, position: { x: 0, y: 0 } })
  const goblin = npc("goblin", "goblin-warrior", { hitPoints: 10, position: { x: 5, y: 0 }, conditions: [{ id: "grappled", source: "frog", attack: "bite" }] })
  const swallowed = useBlockAction({ characters: [frog, goblin], actorId: "frog", action: "swallow", targets: ["goblin"], d20: falls(), roll: falls() })
  const inside = find(swallowed.characters, "goblin")
  assert.ok(inside.conditions?.some((c) => c.id === "blinded"))
  assert.ok(inside.conditions?.some((c) => c.id === "restrained"))
  assert.ok(!inside.conditions?.some((c) => c.id === "grappled"))
  const biteCheck = attackRequirement({ character: frog, target: inside, attack: attacksOf(frog)[0], present: swallowed.characters as never[] })
  assert.ok("ruling" in biteCheck)
  const afterTurn = roundTurns({ characters: swallowed.characters as never[], d20: falls(), roll: falls(2, 2) })
  const disgorged = find(afterTurn.characters, "goblin")
  assert.equal(disgorged.hitPoints, 6)
  assert.ok(disgorged.conditions?.some((c) => c.id === "prone"))
  assert.ok(!disgorged.turnEffects?.some((e) => e.id.startsWith("swallowed:")))

  // Behir Swallow (Bonus Action) + Regurgitation on >= 30 inside damage failing DC 14 CON save
  const behir = npc("behir", "behir", { hitPoints: 168 })
  const knight = npc("knight", "ogre", { hitPoints: 68, conditions: [{ id: "grappled", source: "behir" }] })
  const behirSwallow = useBonusAction({ characters: [behir, knight] as never[], actorId: "behir", feature: "swallow", target: "knight", roll: falls(2) })
  assert.ok(find(behirSwallow.characters, "knight").turnEffects?.some((e) => e.id.startsWith("swallowed:")))
  const regurg = checkRegurgitation({ characters: behirSwallow.characters as never[], swallowerId: "behir", damageFromInside: 35, d20: falls(2), roll: falls() })
  assert.deepEqual(regurg.regurgitated, ["knight"])
  assert.ok(find(regurg.characters, "knight").conditions?.some((c) => c.id === "prone"))

  // Ettercap Web Strand + Reel Bonus Action
  const ettercap = npc("ett", "ettercap", { position: { x: 0, y: 0 } })
  const prey = npc("prey", "ogre", { hitPoints: 68, position: { x: 30, y: 0 } })
  const webbed = useBlockAction({ characters: [ettercap, prey], actorId: "ett", action: "web-strand", targets: ["prey"], d20: falls(2), roll: falls() })
  assert.ok(find(webbed.characters, "prey").conditions?.some((c) => c.id === "restrained"))
  const reeled = useBonusAction({ characters: webbed.characters as never[], actorId: "ett", feature: "reel", target: "prey", roll: falls() })
  assert.equal(find(reeled.characters, "prey").position?.x, 5)
})

test("Family 4: Vampire Bite max-HP drain & heal, Sea Hag/Solar HP thresholds, Consume Life, Ghost Possession", () => {
  // Vampire Bite: reduces HP max by Necrotic taken and heals Vampire by that exact amount
  const vamp = npc("vamp", "vampire", { hitPoints: 100 })
  const victim = npc("victim", "ogre", { hitPoints: 68, conditions: [{ id: "grappled", source: "vamp" }] })
  const maxBefore = combatStatsOf(victim)!.hitPointMaximum
  const bit = useBlockAction({ characters: [vamp, victim], actorId: "vamp", action: "bite", targets: ["victim"], d20: falls(2), roll: falls(2, 3, 3, 3) })
  // Piercing = 2 + 4 = 6; Necrotic = 3 + 3 + 3 = 9
  assert.equal(combatStatsOf(find(bit.characters, "victim"))!.hitPointMaximum, maxBefore - 9)
  assert.equal(find(bit.characters, "vamp").hitPoints, 109)

  // Sea Hag Death Glare: Frightened target with <= 20 HP drops to 0
  const hag = npc("hag", "sea-hag")
  const scared = npc("bandit", "bandit", { hitPoints: 11, conditions: [{ id: "frightened", source: "hag" }] })
  const glared = useBlockAction({ characters: [hag, scared], actorId: "hag", action: "death-glare", targets: ["bandit"], d20: falls(2), roll: falls() })
  assert.equal(find(glared.characters, "bandit").hitPoints, 0)

  // Solar Slaying Bow: <= 100 HP dies outright
  const solar = npc("solar", "solar")
  const foe = npc("foe", "ogre", { hitPoints: 68 })
  const slain = useBlockAction({ characters: [solar, foe], actorId: "solar", action: "slaying-bow", targets: ["foe"], d20: falls(2), roll: falls() })
  assert.equal(find(slain.characters, "foe").dead, true)

  // Will-o'-Wisp Consume Life Bonus Action: kills 0-HP living creature (Troll downed at 0 HP) and heals wisp
  const wisp = npc("wisp", "will-o-wisp", { hitPoints: 10 })
  const downedTroll = npc("troll", "troll", { hitPoints: 0 })
  const consumed = useBonusAction({ characters: [wisp, downedTroll] as never[], actorId: "wisp", feature: "consume-life", target: "troll", roll: falls(2, 3, 3, 3) })
  assert.equal(find(consumed.characters, "troll").dead, true)
  assert.equal(find(consumed.characters, "wisp").hitPoints, 19)

  // Ghost Possession: target Incapacitated + possessed, Ghost vanishes (`away: true`)
  const ghost = npc("ghost", "ghost")
  const guard = npc("guard", "guard", { hitPoints: 11 })
  const poss = useBlockAction({ characters: [ghost, guard], actorId: "ghost", action: "possession", targets: ["guard"], d20: falls(2), roll: falls() })
  assert.ok(find(poss.characters, "guard").conditions?.some((c) => c.id === "incapacitated"))
  assert.ok(find(poss.characters, "ghost").spellEffects?.some((e) => e.away === true))
})

test("Family 5 & Bonus Actions: own-ability spells, War Cry, Darkness Aura, Rust Antennae, Animate Trees, Create Specter, Shape-Shift", () => {
  // Own-ability Bonus Action spells: Stone Golem Slow (CON DC 17), Drider Web (WIS DC 14), Vampire Charm Person (CHA DC 17)
  const golem = npc("golem", "stone-golem")
  assert.ok(spellsOf(golem as never).some((s) => s.spell.id === "slow" && s.bonusAction))
  assert.equal(spellcastingFor(golem as never, "slow")?.saveDc, 17)
  const drider = npc("drider", "drider")
  assert.equal(spellcastingFor(drider as never, "web")?.saveDc, 14)

  // Frost Giant War Cry: grants 2d10 + 5 Temp HP + Advantage on attack rolls
  const giant = npc("giant", "frost-giant", { hitPoints: 138 })
  const cried = useBonusAction({ characters: [giant] as never[], actorId: "giant", feature: "war-cry", target: "giant", roll: falls(5, 5) })
  const buffedGiant = find(cried.characters, "giant")
  assert.equal(buffedGiant.tempHitPoints, 15)
  assert.ok(attackModesFromActions(buffedGiant as never, npc("foe", "ogre") as never).some((m) => m.mode === "advantage" && m.from === "War Cry"))

  // Darkmantle Darkness Aura: Concentration + darkness spellEffect
  const dm = npc("dm", "darkmantle", { position: { x: 10, y: 10 } })
  const dark = useBlockAction({ characters: [dm], actorId: "dm", action: "darkness-aura", targets: [], d20: falls(), roll: falls() })
  assert.equal(find(dark.characters, "dm").concentration?.spell, "darkness")

  // Rust Monster Antennae: -1 AC corrosion reflected in combatStatsOf
  const rust = npc("rust", "rust-monster")
  const guard = npc("guard", "guard", { hitPoints: 11 })
  const acBefore = combatStatsOf(guard)!.armorClass
  const corroded = useBlockAction({ characters: [rust, guard], actorId: "rust", action: "antennae", targets: ["guard"], d20: falls(2), roll: falls() })
  assert.equal(combatStatsOf(find(corroded.characters, "guard"))!.armorClass, acBefore - 1)

  // Treant Animate Trees: spawns 2 Treant allies
  const treant = npc("treant", "treant")
  const trees = useBlockAction({ characters: [treant], actorId: "treant", action: "animate-trees", targets: [], d20: falls(), roll: falls() })
  assert.equal(trees.characters.length, 3)

  // Wraith Create Specter: raises Specter from dead Humanoid
  const wraith = npc("wraith", "wraith")
  const corpse = npc("corpse", "guard", { hitPoints: 0, dead: true })
  const raised = useBlockAction({ characters: [wraith, corpse], actorId: "wraith", action: "create-specter", targets: ["corpse"], d20: falls(), roll: falls() })
  assert.equal(raised.characters.length, 3)
  assert.equal((raised.characters[2] as Actor).statBlock, "specter")

  // Werewolf Shape-Shift Bonus Action toggles form cleanly
  const werewolf = npc("ww", "werewolf")
  assert.ok(bonusActionsOf(werewolf as never).some((a) => a.id === "shape-shift"))
  const shifted = useBonusAction({ characters: [werewolf] as never[], actorId: "ww", feature: "shape-shift", roll: falls() })
  assert.ok(find(shifted.characters, "ww").turnEffects?.some((e) => e.id.startsWith("shape-shift:")))
  const back = useBonusAction({ characters: shifted.characters as never[], actorId: "ww", feature: "shape-shift", roll: falls() })
  assert.ok(!find(back.characters, "ww").turnEffects?.some((e) => e.id.startsWith("shape-shift:")))

  // Sprite Heart Sight: Fiend automatically fails
  const sprite = npc("sprite", "sprite")
  const imp = npc("imp", "imp")
  const sensed = useBlockAction({ characters: [sprite, imp], actorId: "sprite", action: "heart-sight", targets: ["imp"], d20: falls(), roll: falls() })
  assert.equal(sensed.saves[0]!.success, false)
})
