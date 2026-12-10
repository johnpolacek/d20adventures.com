import assert from "node:assert/strict"
import { test } from "node:test"
import { takeAction, turnEffectWords } from "../../src/sheet/actions"
import { autoCreate, type CreationPick, createSheet } from "../../src/sheet/create"
import { atRoundStart } from "../../src/sheet/death"
import { enterCombat } from "../../src/sheet/encounter-mode"
import { rollInitiative, surprisedByAmbush } from "../../src/sheet/initiative"
import { prepareReady, readiedOf } from "../../src/sheet/ready"
import { attackWithReactions, hasReacted, moveWithReactions, triggerReadyActions } from "../../src/sheet/reactions"
import type { Sheet } from "../../src/sheet/sheet"
import { endConcentration } from "../../src/sheet/spell-effects"
import type { TurnCharacter } from "../../src/types/adventure"

const makeHero = (
  cls: "fighter" | "wizard" | "cleric" | "barbarian",
  id: string,
  name: string,
  overrides: Partial<Sheet> = {}
): TurnCharacter & { type: "pc"; sheet: Sheet } => {
  const pick = {
    class: cls,
    species: "human",
    background: cls === "wizard" || cls === "cleric" ? "sage" : "soldier",
  } as unknown as CreationPick
  const built = createSheet(pick, autoCreate(pick))
  if ("problems" in built) assert.fail(built.problems.join("; "))
  return {
    id,
    name,
    type: "pc",
    controlledBy: "player",
    isComplete: false,
    hitPoints: 20,
    healthPercent: 100,
    position: { x: 0, y: 0 },
    sheet: { ...built.sheet, ...overrides },
  } as unknown as TurnCharacter & { type: "pc"; sheet: Sheet }
}

const foeAt = (id: string, statBlock: string, hp = 25, at = { x: 15, y: 0 }): TurnCharacter =>
  ({
    id,
    name: id[0].toUpperCase() + id.slice(1),
    type: "npc",
    statBlock,
    side: "foe",
    hitPoints: hp,
    healthPercent: 100,
    isComplete: false,
    position: at,
  }) as unknown as TurnCharacter

test("Surprise gives Disadvantage on Initiative, cancels Advantage, and triggers on ambushes from hiding", () => {
  const bandit = foeAt("bandit", "bandit", 11, { x: 20, y: 0 })
  // Bandit has +1 Dex: normal roll with (18, 4) -> 19; Surprised -> min(18, 4) + 1 = 5.
  assert.equal(rollInitiative(bandit, 18, 4), 19)
  assert.equal(rollInitiative(bandit, 18, 4, { surprised: true }), 5)

  // Enhance Ability (Dex) gives Advantage on Initiative; Surprise cancels it to normal (keeps first die).
  const enhanced = makeHero("wizard", "lyra", "Lyra")
  enhanced.spellEffects = [{ spell: "enhance-ability", by: "lyra", choice: "dex" }]
  const baseBonus = rollInitiative(makeHero("wizard", "lyra2", "Lyra2"), 10) - 10
  assert.equal(rollInitiative(enhanced, 15, 3), 15 + baseBonus)
  assert.equal(rollInitiative(enhanced, 15, 3, { surprised: true }), 15 + baseBonus)
  assert.equal(rollInitiative(enhanced, 3, 15, { surprised: true }), 3 + baseBonus)

  // Hidden ambusher surprises enemies who cannot see them, but not enemies with Blindsight in range or when not Hidden.
  const rogue = makeHero("fighter", "poppen", "Poppen")
  assert.deepEqual(surprisedByAmbush([rogue, bandit], "poppen"), [])

  const hiddenRogue = { ...rogue, conditions: [{ id: "invisible" as const, span: "lasting" as const }] }
  const ambush = surprisedByAmbush([hiddenRogue, bandit], "poppen")
  assert.deepEqual(ambush, ["bandit"])

  // enterCombat passes surprised context into rollFor so surprised foes roll with Disadvantage.
  const combat = enterCombat(
    [hiddenRogue, bandit],
    (c, ctx) => rollInitiative(c, 16, 2, ctx),
    "poppen",
    { surprised: ambush }
  )
  assert.deepEqual(combat.surprised, ["bandit"])
  const banditInit = combat.characters.find((c) => c.id === "bandit")?.initiative
  const rogueInit = combat.characters.find((c) => c.id === "poppen")?.initiative
  assert.ok((rogueInit ?? 0) > (banditInit ?? 0))
  assert.equal(banditInit, 3) // min(16, 2) + 1
})

test("Ready action (attack): fires as a Reaction when an enemy approaches, spends Reaction, and lapses at next round", () => {
  const archer = makeHero("fighter", "branka", "Branka", { weapons: ["longbow"] })
  const bandit = foeAt("bandit", "bandit", 20, { x: 30, y: 0 })

  const readied = takeAction([archer, bandit], "branka", {
    action: "ready",
    ready: { kind: "attack", weapon: "longbow", trigger: "approaches" },
  })
  const waiting = readied.characters.find((c) => c.id === "branka")!
  assert.ok(readiedOf(waiting)?.kind === "attack")
  assert.match(turnEffectWords(waiting), /Ready \(longbow/)

  // Bandit moves from (30,0) to (15,0) -> triggers Branka's Readied Longbow attack!
  const moved = moveWithReactions({
    characters: readied.characters,
    moverId: "bandit",
    path: [{ x: 15, y: 0 }],
    ask: () => true,
    d20: () => 18,
    roll: () => 5,
  })
  const brankaAfter = moved.characters.find((c) => c.id === "branka")!
  const banditAfter = moved.characters.find((c) => c.id === "bandit")!
  assert.equal(hasReacted(brankaAfter), true)
  assert.equal(readiedOf(brankaAfter), undefined)
  assert.ok(banditAfter.hitPoints! < 20)
  assert.ok(moved.told.some((t) => t.spell === "Readied Action"))

  // If never triggered, atRoundStart clears the readied turnEffect cleanly.
  const nextRound = atRoundStart(waiting)
  assert.equal(readiedOf(nextRound), undefined)
})

test("Ready action (spell): requires Action casting time, spends slot + holds Concentration, dissipates if Concentration breaks, and releases without spending a second slot", () => {
  const wizard = makeHero("wizard", "lyra", "Lyra", { spells: ["magic-missile", "misty-step"], level: 3 })
  const bandit = foeAt("bandit", "bandit", 25, { x: 20, y: 0 })

  // Bonus Action spell (Misty Step) cannot be Readied.
  const bad = prepareReady({
    characters: [wizard, bandit],
    actorId: "lyra",
    ready: { kind: "spell", spell: "misty-step", slot: 2, trigger: "approaches" },
  })
  assert.match(bad.problem ?? "", /casting time of an Action/)

  // Action spell (Magic Missile) spends level 1 slot immediately and starts Concentration!
  const prep = prepareReady({
    characters: [wizard, bandit],
    actorId: "lyra",
    ready: { kind: "spell", spell: "magic-missile", slot: 1, trigger: "attacks" },
  })
  assert.equal(prep.problem, undefined)
  const holding = prep.characters.find((c) => c.id === "lyra")!
  assert.equal(holding.spellSlots?.[0], 1)
  assert.equal(holding.concentration?.spell, "magic-missile")
  assert.equal(readiedOf(holding)?.kind, "spell")

  // Branch A: If Concentration breaks before the trigger, the readied spell dissipates and does NOT fire!
  const broken = endConcentration(prep.characters, "lyra").characters
  assert.equal(readiedOf(broken.find((c) => c.id === "lyra")!), undefined)
  const afterBroken = triggerReadyActions({
    characters: broken,
    actorId: "bandit",
    event: "attacks",
    d20: () => 15,
    roll: () => 3,
    ask: () => true,
  })
  assert.equal(afterBroken.reactions.length, 0)

  // Branch B: Concentration holds; Bandit attacks an ally -> Magic Missile releases with NO second slot spent and clears temporary Concentration!
  const ally = makeHero("fighter", "branka", "Branka")
  ally.position = { x: 15, y: 0 }
  const attacked = attackWithReactions({
    characters: [...prep.characters, ally],
    attackerId: "bandit",
    targetId: "branka",
    weapon: "scimitar",
    dice: [5],
    roll: () => 3,
    ask: () => true,
  })
  assert.ok(attacked.reactions.some((r) => r.id === "ready" && r.text.includes("Magic Missile")))
  const lyraAfter = attacked.characters.find((c) => c.id === "lyra")!
  const banditAfter = attacked.characters.find((c) => c.id === "bandit")!
  assert.equal(lyraAfter.spellSlots?.[0], 1) // still only 1 slot spent!
  assert.equal(lyraAfter.concentration, undefined) // Magic Missile isn't a Concentration spell
  assert.ok(banditAfter.hitPoints! < 25)
})

test("Ready action (move): moves up to Speed away as a Reaction when triggered", () => {
  const hero = makeHero("fighter", "branka", "Branka")
  hero.position = { x: 0, y: 0 }
  const bandit = foeAt("bandit", "bandit", 20, { x: 20, y: 0 })

  const prep = prepareReady({
    characters: [hero, bandit],
    actorId: "branka",
    ready: { kind: "move", trigger: "approaches" },
  })
  const moved = moveWithReactions({
    characters: prep.characters,
    moverId: "bandit",
    path: [{ x: 10, y: 0 }],
    ask: () => true,
    d20: () => 10,
    roll: () => 3,
  })
  const brankaAfter = moved.characters.find((c) => c.id === "branka")!
  assert.equal(hasReacted(brankaAfter), true)
  assert.equal(brankaAfter.position?.x, -30)
})
