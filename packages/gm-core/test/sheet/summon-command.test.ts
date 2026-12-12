import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { attackModesFromActions, checkModesFromActions } from "../../src/sheet/actions"
import { canCommandSummon, npcShouldAct, owedAnswer, spotlightActor, waitingOnHuman } from "../../src/sheet/encounter-mode"
import type { EncounterFloor } from "../../src/sheet/placement"
import type { Sheet } from "../../src/sheet/sheet"
import { castSpell, spellById } from "../../src/sheet/spells"
import {
  FAMILIAR_NO_ATTACK,
  resolveSummonCommand,
  summonCommandOptions,
} from "../../src/sheet/summoned"
import type { Concentration, SpellEffect, TurnEffect } from "../../src/sheet/turn-effect"
import type { Master } from "../../src/types/character"
import { slotOf, withSlot } from "../../src/sheet/turn-slot"
import { hasPendingAutonomousAction, isHumanOwnedSummon } from "../../src/utils/turn-actors"

const spell = (id: string) => spellById.get(id) as NonNullable<ReturnType<typeof spellById.get>>
const readSheet = (path: string) => (JSON.parse(readFileSync(new URL(`../../../../content/settings/realm-of-myr/adventures/${path}`, import.meta.url), "utf8")) as { sheet: Sheet }).sheet

type Character = {
  id: string
  name: string
  type: string
  userId?: string
  controlledBy?: "ai"
  sheet?: Sheet
  statBlock?: string
  hitPoints?: number
  healthPercent?: number
  initiative?: number
  isComplete?: boolean
  hasReplied?: boolean
  dead?: true
  fled?: true
  master?: Master
  position?: { x: number; y: number }
  spellEffects?: SpellEffect[]
  concentration?: Concentration
  turnEffects?: TurnEffect[]
  featureUses?: Record<string, number>
}

const lyra: Character = {
  id: "lyra",
  name: "Lyra",
  type: "pc",
  userId: "player-1",
  sheet: readSheet("covert-cargo/characters/1749159962941.json"),
  hitPoints: 6,
  healthPercent: 100,
  initiative: 12,
  isComplete: true,
  position: { x: 0, y: 0 },
}

const branka: Character = {
  id: "branka",
  name: "Branka",
  type: "pc",
  userId: "player-1",
  controlledBy: "ai",
  sheet: readSheet("welcome-to-kordavos/characters/branka-stoneveil.json"),
  hitPoints: 14,
  healthPercent: 100,
  initiative: 10,
  isComplete: false,
  position: { x: 5, y: 0 },
}

const bandit: Character = {
  id: "bandit",
  name: "Bandit",
  type: "npc",
  statBlock: "bandit",
  hitPoints: 11,
  healthPercent: 100,
  initiative: 8,
  isComplete: false,
  position: { x: 25, y: 0 },
}

const farBandit: Character = {
  id: "far-bandit",
  name: "Far Bandit",
  type: "npc",
  statBlock: "bandit",
  hitPoints: 11,
  healthPercent: 100,
  initiative: 7,
  isComplete: false,
  position: { x: 100, y: 0 },
}

const arenaFloor: EncounterFloor = {
  solids: [],
  doors: [],
  places: [
    { id: "arch", label: "the stone arch", at: { x: 15, y: 15 } },
    { id: "pillar", label: "the cracked pillar", at: { x: 40, y: 0 } },
  ],
  cast: [{ id: "bandit", at: { x: 25, y: 0 } }],
  party: [{ id: "p1", at: { x: 0, y: 0 } }],
  spare: [{ x: 5, y: 0 }],
  set: "courtyard",
}

const ones = () => 1
const ten = () => 10
const eighteen = () => 18

test("summonCommandOptions blocks familiar attacks per SRD 5.2.1 while offering Help, Move, Dodge, Dash, Disengage, Dismiss, and Auto", () => {
  const cast = castSpell({
    characters: [lyra, branka, bandit, farBandit],
    casterId: "lyra",
    spell: spell("find-familiar"),
    targets: [],
    choice: "owl-fey",
    d20: ten,
    roll: ones,
  })
  const fam = cast.characters.find((c) => c.master?.summoned)!
  const opts = summonCommandOptions(fam, cast.characters, arenaFloor)

  assert.equal(opts.canAttack, false)
  assert.equal(opts.attackBlockedReason, FAMILIAR_NO_ATTACK)
  assert.deepEqual(opts.attacks, [])
  assert.deepEqual(opts.blockActions, [])
  assert.equal(opts.companionKind, "familiar")
  assert.equal(opts.dismissToPocket, true)
  assert.equal(opts.canDismiss, true)
  assert.equal(opts.canRecall, false)
  assert.equal(opts.canDodge, true)
  assert.equal(opts.canDash, true)
  assert.equal(opts.canDisengage, true)
  assert.equal(opts.canAuto, true)
  // Owl has Fly 60 ft: Bandit at 25 ft is reachable for Help (Distract), Far Bandit at 100 ft is not.
  const helpAttacks = opts.help.filter((h) => h.kind === "attack")
  assert.deepEqual(
    helpAttacks.map((h) => [h.targetId, h.requiresMove]),
    [["bandit", true]]
  )
  // Owl is proficient in Perception and Stealth, so it can Help allies on those checks.
  const helpSkills = opts.help.filter((h) => h.kind === "check" && h.targetId === "lyra").map((h) => h.skill)
  assert.ok(helpSkills.includes("perception"))
  assert.ok(helpSkills.includes("stealth"))
  // Floor places appear in move options.
  assert.ok(opts.moves.some((m) => m.id === "arch" && m.kind === "place"))

  // Explicitly attempting to attack with a familiar is refused by the engine.
  const refused = resolveSummonCommand({
    characters: cast.characters,
    summonId: fam.id,
    command: { kind: "attack", weaponId: "talons", targetId: "bandit" },
    floor: arenaFloor,
  })
  assert.equal(refused.ok, false)
  if (!refused.ok) assert.equal(refused.problem, FAMILIAR_NO_ATTACK)
})

test("familiar Help flies within 5 ft of an enemy to grant Advantage on an ally's next attack, and Help assists proficient skill checks", () => {
  const cast = castSpell({
    characters: [lyra, branka, bandit, farBandit],
    casterId: "lyra",
    spell: spell("find-familiar"),
    targets: [],
    choice: "owl-fey",
    d20: ten,
    roll: ones,
  })
  const fam = cast.characters.find((c) => c.master?.summoned)!

  // Help against reachable Bandit moves Owl within 5 ft and applies "distracted".
  const helped = resolveSummonCommand({
    characters: cast.characters,
    summonId: fam.id,
    command: { kind: "help", targetId: "bandit" },
    floor: arenaFloor,
    inCombat: true,
  })
  assert.equal(helped.ok, true)
  if (helped.ok) {
    const afterFam = helped.characters.find((c) => c.id === fam.id)!
    const afterBandit = helped.characters.find((c) => c.id === "bandit")!
    assert.equal(afterFam.isComplete, true)
    assert.ok(afterFam.position && Math.hypot(afterFam.position.x - 25, afterFam.position.y) <= 6, "familiar moved adjacent to Bandit")
    assert.ok(afterBandit.turnEffects?.some((e) => e.id === "distracted" && e.by === fam.id))
    // Ally Branka now gets Advantage on her attack against Bandit.
    const modes = attackModesFromActions(branka as never, afterBandit as never, helped.characters as never)
    assert.ok(modes.some((m) => m.mode === "advantage" && m.from.includes(fam.name)))
  }

  // Help against Far Bandit (100 ft away, past Owl's 60 ft Fly + 5 ft reach) is rejected.
  const tooFar = resolveSummonCommand({
    characters: cast.characters,
    summonId: fam.id,
    command: { kind: "help", targetId: "far-bandit" },
    floor: arenaFloor,
    inCombat: true,
  })
  assert.equal(tooFar.ok, false)

  // Help an ally on a proficient skill check (Perception) grants Advantage; non-proficient skill (Athletics) is rejected.
  const assisted = resolveSummonCommand({
    characters: cast.characters,
    summonId: fam.id,
    command: { kind: "help", targetId: "lyra", skill: "perception" },
  })
  assert.equal(assisted.ok, true)
  if (assisted.ok) {
    const afterLyra = assisted.characters.find((c) => c.id === "lyra")!
    const modes = checkModesFromActions(afterLyra as never, { kind: "skill", skill: "perception" }, assisted.characters as never)
    assert.ok(modes.some((m) => m.mode === "advantage"))
  }

  const badSkill = resolveSummonCommand({
    characters: cast.characters,
    summonId: fam.id,
    command: { kind: "help", targetId: "lyra", skill: "athletics" },
  })
  assert.equal(badSkill.ok, false)
})

test("Move, Dash, Disengage, Dodge, Dismiss, and Recall commands resolve cleanly with SRD effects", () => {
  const cast = castSpell({
    characters: [lyra, bandit],
    casterId: "lyra",
    spell: spell("find-familiar"),
    targets: [],
    choice: "cat-fey",
    d20: ten,
    roll: ones,
  })
  const fam = cast.characters.find((c) => c.master?.summoned)!

  // Move toward a named floor place.
  const moved = resolveSummonCommand({
    characters: cast.characters,
    summonId: fam.id,
    command: { kind: "move", to: "arch" },
    floor: arenaFloor,
  })
  assert.equal(moved.ok, true)
  if (moved.ok) {
    assert.ok(moved.beats.some((b) => b.kind === "move"))
    assert.equal(moved.characters.find((c) => c.id === fam.id)?.isComplete, true)
  }

  // Dash moves up to 2x Speed (Cat 40 ft -> up to 80 ft).
  const dashed = resolveSummonCommand({
    characters: cast.characters,
    summonId: fam.id,
    command: { kind: "dash", to: "pillar" },
    floor: arenaFloor,
  })
  assert.equal(dashed.ok, true)
  if (dashed.ok) {
    const pos = dashed.characters.find((c) => c.id === fam.id)!.position!
    assert.ok(pos.x >= 35, `Cat Dashed toward pillar at x=40, landed at x=${pos.x}`)
  }

  // Disengage completes turn cleanly.
  const dis = resolveSummonCommand({
    characters: cast.characters,
    summonId: fam.id,
    command: { kind: "disengage", to: "arch" },
    floor: arenaFloor,
  })
  assert.equal(dis.ok, true)
  if (dis.ok) assert.match(dis.summary, /Disengages/)

  // Dodge imposes Disadvantage on attacks against the familiar.
  const dodged = resolveSummonCommand({
    characters: cast.characters,
    summonId: fam.id,
    command: { kind: "dodge" },
  })
  assert.equal(dodged.ok, true)
  if (dodged.ok) {
    const afterFam = dodged.characters.find((c) => c.id === fam.id)!
    const modes = attackModesFromActions(bandit as never, afterFam as never, dodged.characters as never)
    assert.ok(modes.some((m) => m.mode === "disadvantage"))
  }

  // Dismiss to pocket dimension & Recall back beside summoner.
  const tucked = resolveSummonCommand({
    characters: cast.characters,
    summonId: fam.id,
    command: { kind: "dismiss" },
  })
  assert.equal(tucked.ok, true)
  if (tucked.ok) {
    const optsWhileTucked = summonCommandOptions(tucked.characters.find((c) => c.id === fam.id)!, tucked.characters, arenaFloor)
    assert.equal(optsWhileTucked.dismissed, true)
    assert.equal(optsWhileTucked.canRecall, true)
    assert.equal(optsWhileTucked.canDodge, false)

    const back = resolveSummonCommand({
      characters: tucked.characters,
      summonId: fam.id,
      command: { kind: "recall" },
      floor: arenaFloor,
    })
    assert.equal(back.ok, true)
    if (back.ok) {
      assert.equal(back.characters.find((c) => c.id === fam.id)?.master?.dismissed, undefined)
      assert.ok(back.characters.find((c) => c.id === fam.id)?.position)
    }
  }
})

test("combat summons (Otherworldly Steed & Draconic Spirit) execute stat-block attacks, Multiattack, Breath Weapon, and Auto fallback", () => {
  // Find Steed attacks Bandit.
  const steedCast = castSpell({
    characters: [lyra, { ...bandit, position: { x: 10, y: 0 } }],
    casterId: "lyra",
    spell: spell("find-steed"),
    targets: [],
    level: 2,
    choice: "fey",
    d20: ten,
    roll: ones,
  })
  const steed = steedCast.characters.find((c) => c.master?.summoned)!
  const steedOpts = summonCommandOptions(steed, steedCast.characters, arenaFloor)
  assert.equal(steedOpts.canAttack, true)
  assert.equal(steedOpts.dismissToPocket, false)
  assert.equal(steedOpts.attacks[0]?.weaponId, "otherworldly-slam")

  const struck = resolveSummonCommand({
    characters: steedCast.characters,
    summonId: steed.id,
    command: { kind: "attack", weaponId: "otherworldly-slam", targetId: "bandit" },
    floor: arenaFloor,
    d20: eighteen,
    roll: () => 5,
    inCombat: true,
  })
  assert.equal(struck.ok, true)
  if (struck.ok) {
    assert.ok(struck.beats.some((b) => b.kind === "roll" && b.attack?.target === "bandit"))
    assert.ok((struck.characters.find((c) => c.id === "bandit")?.hitPoints ?? 11) < 11)
    assert.equal(struck.characters.find((c) => c.id === steed.id)?.isComplete, true)
  }

  // Summon Dragon executes Multiattack (2 Rends at slot 5) and offers Breath Weapon save action.
  const ogre: Character = { id: "ogre", name: "Ogre", type: "npc", statBlock: "ogre", hitPoints: 59, healthPercent: 100, initiative: 8, isComplete: false, position: { x: 10, y: 0 } }
  const dragonCast = castSpell({
    characters: [lyra, ogre],
    casterId: "lyra",
    spell: spell("summon-dragon"),
    targets: [],
    level: 5,
    choice: "fire",
    d20: ten,
    roll: ones,
  })
  const dragon = dragonCast.characters.find((c) => c.master?.summoned)!
  const dragonOpts = summonCommandOptions(dragon, dragonCast.characters, arenaFloor)
  assert.ok(dragonOpts.attacks.some((a) => a.weaponId === "rend"))
  assert.ok(dragonOpts.blockActions.some((a) => a.actionId === "breath-weapon"))

  const multi = resolveSummonCommand({
    characters: dragonCast.characters,
    summonId: dragon.id,
    command: { kind: "attack", weaponId: "rend", targetId: "ogre" },
    floor: arenaFloor,
    d20: eighteen,
    roll: () => 3,
    inCombat: true,
  })
  assert.equal(multi.ok, true)
  if (multi.ok) {
    const attackRolls = multi.beats.filter((b) => b.kind === "roll" && b.attack)
    assert.equal(attackRolls.length, 2, "Draconic Spirit at slot 5 makes 2 Rend attacks via Multiattack")
  }

  const breath = resolveSummonCommand({
    characters: dragonCast.characters,
    summonId: dragon.id,
    command: { kind: "action", actionId: "breath-weapon", targets: ["ogre"] },
    floor: arenaFloor,
    d20: ones,
    roll: () => 4,
    inCombat: true,
  })
  assert.equal(breath.ok, true)
  if (breath.ok) {
    assert.ok((breath.characters.find((c) => c.id === "ogre")?.hitPoints ?? 59) < 59)
  }

  // Auto fallback: Steed attacks nearest reachable enemy; Familiar Helps in combat; no foes -> Dodge.
  const autoSteed = resolveSummonCommand({
    characters: steedCast.characters,
    summonId: steed.id,
    command: { kind: "auto" },
    floor: arenaFloor,
    d20: eighteen,
    roll: () => 4,
    inCombat: true,
  })
  assert.equal(autoSteed.ok, true)
  if (autoSteed.ok) assert.ok(autoSteed.beats.some((b) => b.kind === "roll" && b.attack))

  const famCast = castSpell({
    characters: [lyra, bandit],
    casterId: "lyra",
    spell: spell("find-familiar"),
    targets: [],
    choice: "owl-fey",
    d20: ten,
    roll: ones,
  })
  const fam = famCast.characters.find((c) => c.master?.summoned)!
  const autoFamCombat = resolveSummonCommand({
    characters: famCast.characters,
    summonId: fam.id,
    command: { kind: "auto" },
    floor: arenaFloor,
    inCombat: true,
  })
  assert.equal(autoFamCombat.ok, true)
  if (autoFamCombat.ok) assert.ok(autoFamCombat.characters.find((c) => c.id === "bandit")?.turnEffects?.some((e) => e.id === "distracted"))

  const autoFamQuiet = resolveSummonCommand({
    characters: [lyra, fam],
    summonId: fam.id,
    command: { kind: "auto" },
    floor: arenaFloor,
    inCombat: false,
  })
  assert.equal(autoFamQuiet.ok, true)
  if (autoFamQuiet.ok) assert.ok(autoFamQuiet.characters.find((c) => c.id === fam.id)?.turnEffects?.some((e) => e.id === "dodging"))
})

test("turn ownership pauses for human-owned summons in combat, allows commanding outside combat, and keeps AI/enemy summons autonomous", () => {
  const humanFam = castSpell({
    characters: [lyra, branka, bandit],
    casterId: "lyra",
    spell: spell("find-familiar"),
    targets: [],
    choice: "owl-fey",
    d20: () => 15, // Initiative 16 -> acts before Bandit (8) and after Lyra (complete)
    roll: ones,
  }).characters
  const fam = withSlot(humanFam.find((c) => c.master?.summoned)!, { phase: "pending" })
  const round2 = humanFam.map((c) => (c.id === fam.id ? fam : c))

  assert.equal(slotOf(fam).phase, "pending")
  assert.equal(isHumanOwnedSummon(fam, round2), true)
  assert.equal(hasPendingAutonomousAction(fam, round2), false)

  // Combat turn: Lyra is complete, her Owl familiar is highest pending -> turn waits on human player.
  const combatTurn = { mode: "combat" as const, characters: round2.map((c) => (c.id === "lyra" ? { ...c, isComplete: true } : c)) }
  assert.equal(spotlightActor(combatTurn as never)?.id, fam.id)
  assert.equal(waitingOnHuman(combatTurn as never), true)
  assert.equal(canCommandSummon(combatTurn as never, fam.id)?.id, fam.id)
  assert.equal(canCommandSummon(combatTurn as never, "bandit"), undefined)

  // AI companion's summon stays autonomous (not human-owned).
  const aiWizard: Character = { ...lyra, id: "ai-wizard", name: "AI Wizard", controlledBy: "ai" }
  const aiCast = castSpell({
    characters: [lyra, aiWizard, bandit],
    casterId: "ai-wizard",
    spell: spell("find-familiar"),
    targets: [],
    choice: "owl-fey",
    d20: () => 15,
    roll: ones,
  }).characters
  const aiFam = withSlot(aiCast.find((c) => c.master?.summoned)!, { phase: "pending" })
  const aiRound2 = aiCast.map((c) => (c.id === aiFam.id ? aiFam : c))
  assert.equal(isHumanOwnedSummon(aiFam, aiRound2), false)
  assert.equal(hasPendingAutonomousAction(aiFam, aiRound2), true)
  const aiCombatTurn = { mode: "combat" as const, characters: aiRound2.map((c) => (c.id === "lyra" ? { ...c, isComplete: true } : c)) }
  assert.equal(canCommandSummon(aiCombatTurn as never, aiFam.id), undefined)

  // Exploration (Open Spotlight): human-owned familiar never hijacks owedAnswer or npcShouldAct, yet can be commanded freely!
  const innkeeper = { id: "innkeeper", name: "Innkeeper", type: "npc", side: "none" as const, initiative: 5, hitPoints: 4, healthPercent: 100, isComplete: false }
  const exploreTurn = {
    mode: "exploration" as const,
    story: [],
    characters: [
      { ...lyra, isComplete: true },
      { ...fam, isComplete: false },
      innkeeper,
    ],
  }
  assert.equal(owedAnswer(exploreTurn as never)?.id, "innkeeper", "human-owned familiar does not block innkeeper in Open Spotlight")
  assert.equal(
    npcShouldAct({ npc: fam as never, turn: exploreTurn as never, storySince: [] }),
    false,
    "human-owned familiar never hijacks lead NPC dialogue in exploration"
  )
  assert.equal(canCommandSummon(exploreTurn as never, fam.id, "open")?.id, fam.id, "player can command familiar outside combat")
})
