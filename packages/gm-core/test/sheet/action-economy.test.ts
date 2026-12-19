import assert from "node:assert/strict"
import { test } from "node:test"
import { buildNpcActionContext, buildNpcActionPrompt, buildNpcOutcomePrompt } from "../../src/services/npc-turn-generation-service"
import { createAiPcTurnService } from "../../src/services/ai-pc-turn-service"
import { useBonusAction } from "../../src/sheet/features"
import type { GmPorts } from "../../src/ports"
import { createRollRequirementService } from "../../src/services/roll-requirement-service"
import { autoCreate, type CreationPick, createSheet } from "../../src/sheet/create"
import type { Sheet } from "../../src/sheet/sheet"
import type { TurnCharacter } from "../../src/types/adventure"

const makeHero = (cls: "fighter" | "cleric", id: string, name: string): TurnCharacter & { type: "pc"; sheet: Sheet } => {
  const pick = { class: cls, species: "human", background: "soldier" } as unknown as CreationPick
  const built = createSheet(pick, autoCreate(pick))
  if ("problems" in built) assert.fail(built.problems.join("; "))
  const sheet: Sheet =
    cls === "cleric"
      ? { ...built.sheet, spells: Array.from(new Set([...(built.sheet.spells ?? []), "cure-wounds", "healing-word"])) }
      : { ...built.sheet, weapons: Array.from(new Set([...(built.sheet.weapons ?? []), "longsword"])) }
  return {
    id,
    name,
    type: "pc",
    controlledBy: "player",
    isComplete: false,
    hitPoints: 12,
    healthPercent: 100,
    sheet,
  } as unknown as TurnCharacter & { type: "pc"; sheet: Sheet }
}

const bandit = (): TurnCharacter =>
  ({
    id: "bandit",
    name: "Bandit",
    type: "npc",
    statBlock: "bandit",
    side: "foe",
    hitPoints: 11,
    healthPercent: 100,
    isComplete: false,
  }) as unknown as TurnCharacter

const makeService = (object: unknown) => {
  const prompts: string[] = []
  const ports = {
    llm: {
      generateObject: async ({ prompt }: { prompt: string }) => {
        prompts.push(prompt)
        return { object }
      },
      generateText: async () => ({ text: "" }),
    },
  } as unknown as GmPorts
  return { service: createRollRequirementService(ports), prompts }
}

test("When actionUsed is true, an Attack action is refused with Action Already Used", async () => {
  const fighter = { ...makeHero("fighter", "branka", "Branka"), actionUsed: true }
  const { service, prompts } = makeService({ check: "attack", weapon: "longsword", target: "bandit" })
  const out = await service.readAction("Branka swings at the bandit.", fighter, {
    encounterInstructions: "A fight in the alley.",
    narrativeContext: "Bandits block the alley.",
    present: [fighter, bandit()],
    encounterMode: "combat",
  })
  assert.equal(out.roll, null)
  assert.equal(out.ruling?.name, "Action Already Used")
  assert.ok(prompts[0]?.includes("Spent This Turn: Action"))
})

test("When actionUsed is true, an Action spell is refused while a Bonus Action spell is still allowed", async () => {
  const cleric = { ...makeHero("cleric", "milos", "Milos"), actionUsed: true }
  const ally = { ...makeHero("fighter", "branka", "Branka"), hitPoints: 5, healthPercent: 40 }

  const actionSpell = makeService({ check: "cast", spell: "cure-wounds", target: "branka" })
  const refused = await actionSpell.service.readAction("Milos casts Cure Wounds on Branka.", cleric, {
    encounterInstructions: "A fight in the alley.",
    narrativeContext: "Bandits block the alley.",
    present: [cleric, ally, bandit()],
    encounterMode: "combat",
  })
  assert.equal(refused.roll, null)
  assert.equal(refused.ruling?.name, "Action Already Used")

  const bonusSpell = makeService({ check: "cast", spell: "healing-word", target: "branka" })
  const allowed = await bonusSpell.service.readAction("Milos casts Healing Word on Branka.", cleric, {
    encounterInstructions: "A fight in the alley.",
    narrativeContext: "Bandits block the alley.",
    present: [cleric, ally, bandit()],
    encounterMode: "combat",
  })
  assert.equal(allowed.ruling, undefined)
  assert.equal(allowed.cast?.cast.spell, "healing-word")
})

test("When bonusActionUsed is true, Bonus Action features are withheld while an Action attack still works", async () => {
  const fighter = { ...makeHero("fighter", "branka", "Branka"), bonusActionUsed: true }
  const { service, prompts } = makeService({
    check: "attack",
    weapon: "longsword",
    target: "bandit",
    bonus: { feature: "second-wind" },
  })
  const out = await service.readAction("Branka catches her breath and swings at the bandit.", fighter, {
    encounterInstructions: "A fight in the alley.",
    narrativeContext: "Bandits block the alley.",
    present: [fighter, bandit()],
    encounterMode: "combat",
  })
  assert.ok(prompts[0]?.includes("Spent This Turn: Bonus Action"))
  assert.equal(out.bonus, undefined)
  assert.ok(out.roll && "attack" in out.roll && out.roll.attack.target === "bandit")
})

test("When neither Action nor Bonus Action is spent, Spent This Turn is omitted from Character Context", async () => {
  const fighter = makeHero("fighter", "branka", "Branka")
  const { service, prompts } = makeService({ check: "none" })
  await service.readAction("Branka studies the alley.", fighter, {
    encounterInstructions: "A fight in the alley.",
    narrativeContext: "Bandits block the alley.",
    present: [fighter, bandit()],
    encounterMode: "combat",
  })
  assert.equal(prompts[0]?.includes("Spent This Turn:"), false)
})

test("Refusing a known 1-minute+ spell with check: none and spellNamed still emits Too Long For A Fight in combat", async () => {
  const wizardBase = makeHero("cleric", "lyra", "Lyra")
  const caster = {
    ...wizardBase,
    sheet: { ...wizardBase.sheet, spells: Array.from(new Set([...(wizardBase.sheet.spells ?? []), "identify"])) },
  }
  const combatRefusal = await makeService({ check: "none", spellNamed: "Identify" }).service.readAction("Lyra casts Identify on the crate.", caster, {
    encounterInstructions: "A fight.",
    narrativeContext: "Bandits attack.",
    present: [caster, bandit()],
    encounterMode: "combat",
  })
  assert.equal(combatRefusal.ruling?.name, "Too Long For A Fight")

  const fightFlagRefusal = await makeService({ check: "none", spellNamed: "Identify", fight: true }).service.readAction("Lyra casts Identify on the crate.", caster, {
    encounterInstructions: "A fight.",
    narrativeContext: "Bandits attack.",
    present: [caster, bandit()],
  })
  assert.equal(fightFlagRefusal.ruling?.name, "Too Long For A Fight")

  const peaceful = await makeService({ check: "none", spellNamed: "Identify", fight: false }).service.readAction("Lyra casts Identify on the crate.", caster, {
    encounterInstructions: "A quiet room.",
    narrativeContext: "No enemies nearby.",
    present: [caster],
  })
  assert.equal(peaceful.ruling, undefined)
})

test("a companion or allied NPC can administer only the fallen hero's own healing potion within reach", async () => {
  const patient = { ...makeHero("fighter", "branka", "Branka"), hitPoints: 0, healthPercent: 0, position: { x: 0, y: 0 } }
  patient.sheet.items = [{ id: "potions-of-healing", variant: "Potion of Healing (greater)" }]
  const companion = { ...makeHero("cleric", "milos", "Milos"), controlledBy: "ai" as const, position: { x: 4, y: 0 } }
  const ally = { ...bandit(), side: "party" as const, position: { x: 4, y: 0 } }
  const feature = "administer-potion-of-healing-greater"
  for (const actor of [companion, ally]) {
    const present = [actor, patient]
    const { service, prompts } = makeService({ check: "none", bonus: feature, bonusTarget: patient.id })
    const reading = await service.readAction("I give Branka her own potion.", actor, { present })
    assert.ok(prompts[0].includes(feature))
    assert.deepEqual(reading.bonus, { feature, target: patient.id })
    const use = (who: TurnCharacter, target: TurnCharacter) => useBonusAction({ characters: [who, target], actorId: who.id, feature, target: target.id, roll: () => 1 })
    const done = use(actor, patient)
    assert.equal(done.characters[1].hitPoints, 8)
    assert.equal(done.characters[1].sheet?.items, undefined)
    assert.deepEqual(done.characters[0], actor)
    assert.equal(use({ ...actor, position: { x: 10, y: 0 } }, patient).use, undefined)
    assert.equal(use(actor, { ...patient, dead: true }).use, undefined)
    assert.equal(use(actor, { ...patient, hitPoints: 1, healthPercent: 10 }).use, undefined)
    assert.equal(use(bandit(), patient).use, undefined)
  }
  const turn = { id: "test", encounterId: "alley", title: "Alley", adventureId: "test", story: [], characters: [ally, patient] }
  const ctx = buildNpcActionContext({ turn, npc: ally })
  const npcPrompt = buildNpcActionPrompt({ ...ctx, npc: ally, scene: { cast: [ally, patient] } })
  assert.ok(npcPrompt.includes("Potion of Healing (greater)"))
  assert.ok(!npcPrompt.includes("should be ignored"))
  const prompts: string[] = []
  const ports = { llm: { generateObject: async ({ prompt }: { prompt: string }) => {
    prompts.push(prompt)
    return { object: { beats: [{ kind: "action", who: companion.id, text: "Milos approaches." }] } }
  } }, content: { loadPlan: async () => undefined, isWikiAdventure: () => false, loadWikiRuntime: async () => undefined } } as unknown as GmPorts
  await createAiPcTurnService(ports).generateAiPcIntent({ character: companion, allCharacters: [companion, patient], narrative: "", scene: { cast: [companion, patient] } })
  for (const phrase of ["Disengage", "Hide only", "Potion of Healing (greater)"]) assert.ok(prompts[0].includes(phrase))
})

test("NPC narration distinguishes measured breath targets from the intended targets", () => {
  const people = [makeHero("cleric", "milos", "Milos"), makeHero("fighter", "branka", "Branka")]
  const prompt = buildNpcOutcomePrompt({ contextString: "", npcDetails: "", playerCharacters: people, npcName: "Drake", actionSummary: "Breathes on both heroes.",
    rollType: "Poison Breath", result: 0, difficulty: 11, success: true, scene: { cast: people }, spell: { name: "Poison Breath", targets: ["Milos"], facts: [] } })
  assert.ok(prompt.includes("in the effect: Milos. Outside the effect: Branka."))
})
