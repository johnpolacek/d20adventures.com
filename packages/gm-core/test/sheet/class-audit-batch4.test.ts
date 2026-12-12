import assert from "node:assert/strict"
import test from "node:test"
import { spellById } from "@d20/srd/spells"
import { attacksOf } from "../../src/sheet/attack"
import { statBlockById } from "../../src/sheet/blocks"
import { classSkipsMaterial, resolveChosenCast } from "../../src/sheet/class-rules"
import { autoCreate, type CreationPick, createSheet } from "../../src/sheet/create"
import { useBonusAction } from "../../src/sheet/features"
import { raisedTo } from "../../src/sheet/milestone"
import { attackWithReactions, hasReacted } from "../../src/sheet/reactions"
import { memorizeSpell } from "../../src/sheet/rest"
import type { Sheet } from "../../src/sheet/sheet"
import { flySpeedOf, speedOf, swimsFree } from "../../src/sheet/space"
import { breathesWater, spellEffectsAtRoundStart } from "../../src/sheet/spell-effects"
import { spellsAtRoundEnd } from "../../src/sheet/spell-rounds"
import { castSpell, spellcastingOf, spellsOf } from "../../src/sheet/spells"
import type { Character } from "../../src/types/character"

type Hero = Character & { id: string; sheet: Sheet }

function makeHero(pick: CreationPick, level: number, id: string, name: string, extra: Partial<Hero> = {}): Hero {
  const made = createSheet(pick, autoCreate(pick))
  if ("problems" in made) assert.fail(made.problems.join("; "))
  const base = { id, name, type: "pc", controlledBy: "ai", sheet: made.sheet, ...extra } as Hero
  return level > 1 ? ({ ...raisedTo(base, level), ...extra } as Hero) : base
}

function makeChainWarlock(level = 9): Hero {
  const base = makeHero({ class: "warlock", species: "human", background: "sage" } as unknown as CreationPick, level, "lock", "Vex", {
    hitPoints: 75,
    position: { x: 0, y: 0 },
  })
  return {
    ...base,
    sheet: {
      ...base.sheet,
      featurePicks: {
        ...base.sheet.featurePicks,
        "warlock-eldritch-invocations": [
          { option: "pact-of-the-chain" },
          { option: "investment-of-the-chain-master" },
          { option: "gift-of-the-depths" },
        ],
      },
    },
  }
}

test("Sorcerer Dragon Companion (L18): waives Material component and casts Summon Dragon without Concentration for 1 minute", () => {
  const sorc: Hero = {
    ...makeHero({ class: "sorcerer", species: "human", background: "sage" } as unknown as CreationPick, 18, "sorc", "Pyra", {
      hitPoints: 120,
      position: { x: 0, y: 0 },
    }),
    concentration: { spell: "haste" },
  }
  const sorc14 = makeHero({ class: "sorcerer", species: "human", background: "sage" } as unknown as CreationPick, 14, "sorc14", "Pyra14")
  const summonDragon = spellById.get("summon-dragon")!

  // Dragon Companion waives Summon Dragon's 500 GP costly Material component.
  assert.equal(classSkipsMaterial(sorc, summonDragon), true)
  assert.equal(classSkipsMaterial(sorc14, summonDragon), false)

  // Casting Summon Dragon with Dragon Companion no-Concentration choice keeps Haste concentration intact and summons Draconic Spirit for 10 rounds.
  const cast = resolveChosenCast({
    choices: { dragonCompanion: true },
    slot: 5,
    input: {
      characters: [sorc],
      casterId: sorc.id,
      spell: summonDragon,
      level: 5,
      targets: [],
      damageType: "fire",
      d20: () => 12,
      roll: () => 4,
    },
    resolve: (input) => castSpell(input),
  })

  const afterSorc = cast.characters.find((c) => c.id === sorc.id)!
  const spirit = cast.characters.find((c) => c.master?.summoned && c.master.spell === "summon-dragon")
  assert.ok(spirit, "Draconic Spirit should join the encounter")
  assert.equal(afterSorc.concentration?.spell, "haste", "existing Concentration on Haste must remain unbroken")
  const effect = afterSorc.spellEffects?.find((e) => e.spell === "summon-dragon")
  assert.equal(effect?.turns, 10, "non-Concentration Summon Dragon lasts 1 minute (10 rounds)")

  // After 10 rounds of round-start ticks, the effect expires and spellsAtRoundEnd dismisses the Draconic Spirit.
  let state = cast.characters
  for (let r = 0; r < 10; r++) {
    state = state.map((c) => spellEffectsAtRoundStart(c))
  }
  const afterRound = spellsAtRoundEnd({ characters: state, d20: () => 10, roll: () => 3 })
  const spiritAfter = afterRound.characters.find((c) => c.id === spirit.id)
  assert.equal(spiritAfter?.fled, true, "Draconic Spirit disappears once the 1-minute duration expires")
})

test("Sorcerer Dragon Wings (L14): grants 60 ft Fly Speed in 3D movement", () => {
  const sorc = makeHero({ class: "sorcerer", species: "human", background: "sage" } as unknown as CreationPick, 14, "sorc", "Pyra", {
    position: { x: 0, y: 0 },
  })
  assert.equal(flySpeedOf(sorc), 0)
  const used = useBonusAction({ characters: [sorc] as never[], actorId: sorc.id, feature: "draconic-sorcery-dragon-wings", roll: () => 4 })
  const winged = used.characters.find((c) => c.id === sorc.id) as Hero
  assert.equal(flySpeedOf(winged), 60)
  assert.equal(speedOf(winged), 60)
})

test("Warlock Contact Patron (L9): automatically succeeds on Contact Other Plane saving throw", () => {
  const warlock = makeChainWarlock(9)
  const contact = spellById.get("contact-other-plane")!

  const cast = castSpell({
    characters: [warlock],
    casterId: warlock.id,
    spell: contact,
    targets: [warlock.id],
    d20: () => 1,
    roll: () => 6,
  })

  const after = cast.characters.find((c) => c.id === warlock.id)!
  assert.equal(after.hitPoints, 75, "Contact Patron takes no Psychic damage even if d20 would be 1")
  assert.ok(!(after.conditions ?? []).some((c) => c.id === "incapacitated"), "Contact Patron is not Incapacitated")
  assert.ok(cast.facts.some((f) => f.includes("Contact Patron") && f.includes("automatically succeeds")))
})

test("Warlock Gift of the Depths (L5+): Swim Speed, underwater breathing, and Water Breathing free cast", () => {
  const warlock = makeChainWarlock(9)
  assert.equal(swimsFree(warlock), true)
  assert.equal(breathesWater(warlock), true)
  assert.ok(spellsOf(warlock).some((k) => k.spell.id === "water-breathing" && k.free === 1))
})

test("Warlock Pact of the Chain + Investment of the Chain Master: special forms, 40-ft Fly/Swim, Warlock DC, Quick Attack + Radiant/Necrotic retype, and Resistance Reaction", () => {
  const warlock = makeChainWarlock(9)
  const saveDc = spellcastingOf(warlock)!.saveDc
  const findFamiliar = spellById.get("find-familiar")!

  // 1. Pseudodragon special form keeps attacks, gets Warlock spell save DC on Sting, and gets 40-ft Swim Speed (already has 60-ft Fly).
  const castPseudo = castSpell({
    characters: [warlock],
    casterId: warlock.id,
    spell: findFamiliar,
    targets: [],
    choice: "pseudodragon",
    d20: () => 10,
    roll: () => 3,
  })
  const pseudo = castPseudo.characters.find((c) => c.master?.summoned && c.master.spell === "find-familiar")!
  assert.ok(pseudo, "Pseudodragon familiar summoned")
  const pseudoBlock = statBlockById(pseudo.statBlock)!
  assert.equal(pseudoBlock.name, "Pseudodragon")
  assert.equal(pseudoBlock.speed.fly, 60)
  assert.equal(pseudoBlock.speed.swim, 40)
  const sting = pseudoBlock.actions?.find((a) => a.name === "Sting")
  assert.equal(sting?.saves?.[0]?.dc, saveDc, "Investment of the Chain Master overrides Sting DC with Warlock spell save DC")
  assert.ok(attacksOf(pseudo).length > 0, "Chain familiar retains its attacks")

  // 2. Quasit special form gains 40-ft Fly Speed and Warlock save DC on Scare.
  const castQuasit = castSpell({
    characters: [warlock],
    casterId: warlock.id,
    spell: findFamiliar,
    targets: [],
    choice: "quasit",
    d20: () => 10,
    roll: () => 3,
  })
  const quasit = castQuasit.characters.find((c) => c.master?.summoned && c.master.spell === "find-familiar")!
  const quasitBlock = statBlockById(quasit.statBlock)!
  assert.equal(quasitBlock.speed.fly, 40, "Quasit gains 40-ft Fly Speed via Investment")
  assert.equal(quasitBlock.actions?.find((a) => a.name === "Scare")?.saves?.[0]?.dc, saveDc)

  // 3. Quick Attack Bonus Action commands the Pseudodragon to Bite a Shadow (vulnerable to Radiant, resists Piercing).
  const shadow: Character = { id: "foe", name: "Shadow", type: "npc", statBlock: "shadow", hitPoints: 27, position: { x: 5, y: 0 } }
  const placedPseudo: Character = { ...pseudo, position: { x: 0, y: 0 } }
  const quick = useBonusAction({
    characters: [warlock, placedPseudo, shadow] as never[],
    actorId: warlock.id,
    feature: "investment-quick-attack",
    target: shadow.id,
    roll: (sides) => (sides === 20 ? 18 : 4),
  })
  assert.ok(quick.use, "Quick Attack Bonus Action succeeds")
  assert.ok(quick.use?.fact.includes("radiant"), `Investment should retype Piercing to Radiant against Shadow: ${quick.use?.fact}`)
  const shadowAfter = quick.characters.find((c) => c.id === shadow.id)!
  assert.ok((shadowAfter.hitPoints ?? 27) < 27, "Shadow takes damage from familiar's Radiant Bite")

  // 4. Resistance Reaction: when an enemy hits the familiar, the Warlock uses their Reaction to halve the damage.
  const bandit: Character = { id: "bandit", name: "Bandit", type: "npc", statBlock: "bandit", hitPoints: 11, position: { x: 5, y: 0 } }
  const banditAttack = attacksOf(bandit)[0]!
  const hitFam = attackWithReactions({
    characters: [warlock, placedPseudo, bandit] as never[],
    attackerId: bandit.id,
    targetId: placedPseudo.id,
    weapon: banditAttack.id,
    dice: [18],
    mode: "normal",
    roll: () => 5,
    ask: (offer) => offer.id === "investment-resistance",
  })
  assert.ok(hitFam.reactions.some((r) => r.id === "investment-resistance"), "Warlock uses Investment of the Chain Master Resistance Reaction")
  assert.equal(hitFam.blow.taken, 3, "6 damage halved to 3 by Resistance Reaction")
  const spentWarlock = hitFam.characters.find((c) => c.id === warlock.id)!
  assert.equal(hasReacted(spentWarlock as never), true, "Warlock's Reaction is spent")
})

test("Wizard Memorize Spell (L5): swaps a prepared spell from spellbook", () => {
  const wizard = makeHero({ class: "wizard", species: "human", background: "sage" } as unknown as CreationPick, 5, "wiz", "Elara")
  const out = wizard.sheet.spells![0]!
  const into = (wizard.sheet.spellbook ?? []).find((id) => !wizard.sheet.spells?.includes(id)) ?? "thunderwave"
  const sheet: Sheet = { ...wizard.sheet, spellbook: [...new Set([...(wizard.sheet.spellbook ?? []), into])] }
  const swapped = memorizeSpell(sheet, out, into)
  assert.ok("sheet" in swapped, "Memorize Spell succeeds for a spell in the Wizard's spellbook")
  assert.ok(swapped.sheet.spells?.includes(into))
  assert.ok(!swapped.sheet.spells?.includes(out))
})
