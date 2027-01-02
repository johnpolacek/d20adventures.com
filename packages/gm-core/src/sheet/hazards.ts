import { type AbilityId, type ConditionId, conditionIdSchema, type DamageTypeId, damageTypeIdSchema } from "@d20/srd"
import { itemName } from "./items"
import { carriesIlmarin } from "./party-pack"
import type { StoryBeat, StoryBy } from "../story/beats"
import type { WorldStateEffects } from "../story/world-state"
import { isDead, isDown, isIncapacitated, hasFled } from "../utils/turn-actors"
import { damageTaken, defensesOf, rollDamage } from "./attack"
import type { Check, CheckResult, Roller } from "./check"
import { checkName } from "./check"
import { formatCopper } from "./coins"
import { afterHarm, withDamage } from "./death"
import { adjustHazardDcForDifficulty, type DifficultyMode } from "./difficulty"
import type { ConditionChange } from "./harm"
import { applyStakes } from "./harm"
import {
  type DetectSkill,
  type EncounterHazards,
  type HazardLootEntry,
  type HazardRuntimeState,
  hazardKey,
  keyIdsOf,
  type LockDef,
  lockStatusOf,
  normalizeHazardState,
  propPromptLines,
  puzzlePromptLines,
  type SecretDef,
  secretStatusOf,
  type TrapDef,
  trapStatusOf,
} from "./hazards-state"
import { type Hider, passivePerception } from "./hiding"
import { typesTaken } from "./monster-traits"
import { damageOnSave } from "./save-rules"
import type { OwnedItem, PackEntry, Sheet } from "./sheet"
import type { Lighting } from "./sight"
import { type Castee, rollSave } from "./spells"
import type { Stake } from "./stakes"
import { carriesTool, toolById } from "./tools"

/**
 * Engine-tracked locks, traps, and hidden secrets (SRD 5.2.1 pp. 93–94, 199–200).
 *
 * Pure rules module: evaluates Passive Perception on entry, enforces trap-before-lock and tool ownership,
 * resolves lockpick / force / disarm / detect outcomes, springs traps with real SRD saves & damage,
 * and handles Detect Magic, Dispel Magic, and Knock interactions.
 */

export type HazardCharacter = Hider & {
  hitPoints?: number
  tempHitPoints?: number
  healthPercent?: number
  dead?: true
  fled?: true
  deathSaves?: { successes: number; failures: number; stable?: true }
  featureUses?: Record<string, number>
}

export type HazardActionKind =
  | "detect"
  | "pick"
  | "force"
  | "disarm"
  | "solve"
  | "inspect"
  | "open"
  | "close"
  | "loot"
  | "lock"
  | "unlock"
  | "pull"
  | "read"

export type HazardRef = {
  kind: "lock" | "trap" | "secret" | "trap-spring" | "puzzle"
  id: string
  action: string
  targetId?: string
}

export type HazardEvaluation =
  | { kind: "ruling"; ruling: { name: string; text: string } }
  | {
      kind: "auto-unlock" | "auto-lock"
      lock: LockDef
      state: HazardRuntimeState
      fact: string
      beat: StoryBeat
      worldEffects?: WorldStateEffects
      loot: HazardLootEntry[]
    }
  | {
      kind: "roll"
      check: Check
      dc: number
      rollType: string
      stakes?: Stake[]
      hazard: HazardRef
      /** Extra note when picking/forcing an armed trapped lock triggers the trap immediately. */
      springingTrap?: TrapDef
    }

const alertHero = (c: HazardCharacter): boolean => c.type === "pc" && !isDead(c) && !isDown(c) && !hasFled(c) && !isIncapacitated(c)

function carriesKey(character: { sheet?: Sheet }, keyItemId: string | undefined): boolean {
  if (!keyItemId || !character.sheet) return false
  return (
    (character.sheet.pack ?? []).some((entry) => entry.id === keyItemId && (entry.count ?? 1) > 0) ||
    (character.sheet.items ?? []).some((item) => item.id === keyItemId && (item.count ?? 1) > 0)
  )
}

function stakeFromTrap(trap: TrapDef, targetId: string): Stake[] {
  const stakes: Stake[] = []
  if (trap.effect.damage) {
    const parsedType = damageTypeIdSchema.safeParse(trap.effect.damage.type.toLowerCase())
    stakes.push({
      on: "failure",
      target: targetId,
      kind: "damage",
      dice: trap.effect.damage.dice,
      ...(parsedType.success ? { type: parsedType.data } : {}),
    })
  }
  if (trap.effect.condition) {
    const parsedCond = conditionIdSchema.safeParse(trap.effect.condition.id.toLowerCase())
    if (parsedCond.success) {
      stakes.push({
        on: "failure",
        target: targetId,
        kind: "condition",
        condition: parsedCond.data,
        ...(trap.effect.condition.span ? { span: trap.effect.condition.span } : {}),
      })
    }
  }
  return stakes
}

/**
 * Passive Perception sweep on encounter entry (or lighting change):
 * Checks every hidden secret and trap that can be spotted with Perception against living heroes'
 * `passivePerception(hero, characters, lighting)` (honoring Dim Light -5, Darkvision, Blinded, Exhaustion).
 */
export function passiveScan(args: {
  encounterId: string
  encounter: EncounterHazards | undefined
  characters: readonly HazardCharacter[]
  state?: Partial<HazardRuntimeState>
  lighting?: Lighting
}): {
  state: HazardRuntimeState
  beats: StoryBeat[]
  facts: string[]
  worldEffects: WorldStateEffects
  loot: HazardLootEntry[]
  lootAwards: { recipientId: string; entry: HazardLootEntry }[]
  foundSecrets: SecretDef[]
  detectedTraps: TrapDef[]
} {
  const next = normalizeHazardState(args.state)
  const beats: StoryBeat[] = []
  const facts: string[] = []
  const setFlags: Record<string, boolean> = {}
  const loot: HazardLootEntry[] = []
  const lootAwards: { recipientId: string; entry: HazardLootEntry }[] = []
  const foundSecrets: SecretDef[] = []
  const detectedTraps: TrapDef[] = []

  if (!args.encounter) return { state: next, beats, facts, worldEffects: {}, loot, lootAwards, foundSecrets, detectedTraps }
  const heroes = args.characters.filter(alertHero)
  if (!heroes.length) return { state: next, beats, facts, worldEffects: {}, loot, lootAwards, foundSecrets, detectedTraps }

  const bestSpotter = (dc: number) => {
    const scored = heroes
      .map((hero) => ({ hero, pp: passivePerception(hero, args.characters, args.lighting) }))
      .filter((entry) => entry.pp >= dc)
      .sort((a, b) => b.pp - a.pp)
    return scored[0]
  }

  for (const secret of args.encounter.secrets ?? []) {
    if (secretStatusOf(next, args.encounterId, secret.id) === "found") continue
    if (!secret.detectSkills.includes("perception")) continue
    const spotter = bestSpotter(secret.detectDc)
    if (!spotter) continue
    next.secrets[hazardKey(args.encounterId, secret.id)] = "found"
    foundSecrets.push(secret)
    if (secret.revealsFlag) setFlags[secret.revealsFlag] = true
    // Passive Perception only spots a hidden feature on entry — it never auto-pockets concealed loot before a hero inspects or takes it.
    const text = `${spotter.hero.name} notices ${secret.label} (Passive Perception ${spotter.pp} vs DC ${secret.detectDc}). ${secret.summary}`
    beats.push({ kind: "feature", by: { step: "intro", character: spotter.hero.id }, character: spotter.hero.id, name: "Passive Perception", sensed: "secret", text })
    facts.push(text)
  }

  for (const trap of args.encounter.traps ?? []) {
    if (trapStatusOf(next, args.encounterId, trap) !== "hidden") continue
    if (!trap.detectSkills.includes("perception")) continue
    // A trap concealed behind an undiscovered secret (e.g. a vault ward behind a hidden wine rack) cannot be spotted passively before the secret is found.
    const gatedByUnfoundSecret = (args.encounter.secrets ?? []).some(
      (secret) => secret.revealsTrapId === trap.id && secretStatusOf(next, args.encounterId, secret.id) !== "found"
    )
    if (gatedByUnfoundSecret) continue
    const spotter = bestSpotter(trap.detectDc)
    if (!spotter) continue
    next.traps[hazardKey(args.encounterId, trap.id)] = "detected"
    detectedTraps.push(trap)
    const text = `${spotter.hero.name} spots a trap: ${trap.label} (Passive Perception ${spotter.pp} vs DC ${trap.detectDc}).`
    beats.push({ kind: "feature", by: { step: "intro", character: spotter.hero.id }, character: spotter.hero.id, name: "Passive Perception", sensed: "trap", text })
    facts.push(text)
  }

  const worldEffects: WorldStateEffects = Object.keys(setFlags).length ? { setFlags } : {}
  return { state: next, beats, facts, worldEffects, loot, lootAwards, foundSecrets, detectedTraps }
}

function mergePackEntry(sheet: Sheet, entry: PackEntry): Sheet {
  const pack = [...(sheet.pack ?? [])]
  const idx = pack.findIndex((existing) => existing.kind === entry.kind && existing.id === entry.id)
  if (idx >= 0) {
    const existing = pack[idx]
    const nextCount = (existing.count ?? 1) + (entry.count ?? 1)
    pack[idx] = { ...existing, ...(nextCount > 1 ? { count: nextCount } : {}) }
  } else {
    pack.push({ ...entry })
  }
  return { ...sheet, pack }
}

/**
 * Grants loot revealed by a secret or unlocked lock (`HazardLootEntry[]`) to a hero's sheet,
 * updating copper, pack entries, or owned items and returning deterministic beats & facts.
 */
export function awardHazardLoot<T extends HazardCharacter>(args: {
  loot: readonly HazardLootEntry[]
  recipientId: string
  characters: readonly T[]
  by: StoryBy
}): {
  characters: T[]
  updatedHeroSheet?: Sheet
  beats: StoryBeat[]
  facts: string[]
} {
  if (!args.loot.length) return { characters: [...args.characters], beats: [], facts: [] }
  const recipient = args.characters.find((c) => c.id === args.recipientId)
  if (!recipient?.sheet) return { characters: [...args.characters], beats: [], facts: [] }
  let sheet = recipient.sheet
  const beats: StoryBeat[] = []
  const facts: string[] = []
  for (const entry of args.loot) {
    if (entry.copper) {
      sheet = { ...sheet, copper: (sheet.copper ?? 0) + entry.copper }
      const text = `${recipient.name} pockets ${formatCopper(entry.copper)}.`
      facts.push(text)
      beats.push({ kind: "feature", by: args.by, character: recipient.id, name: "Loot", text })
    } else if (entry.pack) {
      sheet = mergePackEntry(sheet, entry.pack)
      const label = entry.pack.name ?? entry.pack.id
      const text = `${recipient.name} takes ${label}.`
      facts.push(text)
      beats.push({ kind: "feature", by: args.by, character: recipient.id, name: "Loot", text })
    } else {
      const item: OwnedItem = {
        id: entry.id,
        ...(entry.variant ? { variant: entry.variant } : {}),
        ...(entry.base ? { base: entry.base } : {}),
      }
      sheet = { ...sheet, items: [...(sheet.items ?? []), item] }
      const text = `${recipient.name} claims ${itemName(item)}.`
      facts.push(text)
      beats.push({ kind: "feature", by: args.by, character: recipient.id, name: "Loot", text })
    }
  }
  const characters = args.characters.map((c) => (c.id === recipient.id ? ({ ...c, sheet } as T) : c))
  return { characters, updatedHeroSheet: sheet, beats, facts }
}

type WorldFlags = Readonly<Record<string, unknown>>

const knowsPassword = (lock: LockDef, flags: WorldFlags | undefined) => !!lock.passwordFlag && flags?.[lock.passwordFlag] === true

/**
 * Deterministic pre-roll evaluation for a hero interacting with an authored lock, trap, or secret.
 * Enforces:
 * - Key auto-unlock (no roll)
 * - Arcane Lock (only its password, Knock or Dispel Magic opens it)
 * - Trap-before-lock (picking/forcing a lock with an armed trap immediately springs the trap -> saving throw!)
 * - Tool ownership ("No Thieves' Tools")
 * - Metagaming guard ("Trap Not Detected" if disarming a still-hidden trap)
 * - Unbreakable lock guard ("Lock Cannot Be Forced")
 */
export function evaluateHazardAction(args: {
  encounterId: string
  encounter: EncounterHazards | undefined
  state?: Partial<HazardRuntimeState>
  character: HazardCharacter
  hazardId: string
  action: HazardActionKind
  skillHint?: DetectSkill
  difficulty?: DifficultyMode
  flags?: WorldFlags
}): HazardEvaluation | undefined {
  const { encounterId, encounter, character, hazardId, action } = args
  const dcFor = (dc: number) => adjustHazardDcForDifficulty(dc, args.difficulty)
  if (!encounter) return undefined
  const state = normalizeHazardState(args.state)
  const actorName = character.name ?? "They"

  const lock = encounter.locks?.find((l) => l.id === hazardId)
  if (lock) {
    const status = lockStatusOf(state, encounterId, lock.id)
    const ilmarin = carriesIlmarin(character)
    if (ilmarin && action === "lock") {
      if (status !== "unlocked") {
        return { kind: "ruling", ruling: { name: "Cannot Seal", text: `${lock.label} is already ${status}.` } }
      }
      for (const prop of encounter.props ?? []) {
        if (prop.lockId !== lock.id) continue
        const key = hazardKey(encounterId, prop.id)
        if (state.props?.[key]?.destroyed) return { kind: "ruling", ruling: { name: "Destroyed", text: `${prop.label} is destroyed.` } }
        state.props = { ...state.props, [key]: { ...state.props?.[key], open: false, locked: true } }
      }
      state.locks[hazardKey(encounterId, lock.id)] = "locked"
      const fact = `${actorName} seals ${lock.label} with the Key of Ilmarin.`
      return {
        kind: "auto-lock", lock, state, fact, loot: [],
        beat: { kind: "feature", by: { step: "reply", character: character.id }, character: character.id, name: lock.label, text: fact },
      }
    }
    if (status !== "locked") {
      return { kind: "ruling", ruling: { name: "Already Open", text: `${lock.label} is already ${status}.` } }
    }
    if (lock.arcaneLock && !(ilmarin && (action === "unlock" || action === "open"))) {
      if (!knowsPassword(lock, args.flags) || (action !== "unlock" && action !== "open")) {
        return {
          kind: "ruling",
          ruling: { name: "Arcane Lock", text: `Magic holds it shut. No key, pick or strength will open it, only its password or stronger magic.` },
        }
      }
      state.locks[hazardKey(encounterId, lock.id)] = "unlocked"
      const fact = `${actorName} speaks the password, and the Arcane Lock lets go. ${lock.label} is open.`
      return {
        kind: "auto-unlock", lock, state, fact,
        beat: { kind: "feature", by: { step: "reply", character: character.id }, character: character.id, name: lock.label, text: fact },
        ...(lock.unlocksFlag ? { worldEffects: { setFlags: { [lock.unlocksFlag]: true } } } : {}),
        loot: lock.loot ? [...lock.loot] : [],
      }
    }
    // Check if hero carries a matching key (lock.keyItemId, lock.keyItemIds, or a stolen key pocket for this lock).
    const keyPocket = encounter.pockets?.find((p) => p.kind === "key" && p.keyForLockId === lock.id)
    const lockKeys = [...keyIdsOf(lock), ...(keyPocket ? [keyPocket.id] : [])]
    const hasKey = (ilmarin && (action === "unlock" || action === "open")) || lockKeys.some((id) => carriesKey(character, id))
    if (hasKey && action !== "force") {
      state.locks[hazardKey(encounterId, lock.id)] = "unlocked"
      const fact = `${actorName} unlocks ${lock.label} with the key — no roll needed.`
      return {
        kind: "auto-unlock",
        lock,
        state,
        fact,
        beat: { kind: "feature", by: { step: "reply", character: character.id }, character: character.id, name: lock.label, text: fact },
        ...(lock.unlocksFlag ? { worldEffects: { setFlags: { [lock.unlocksFlag]: true } } } : {}),
        loot: lock.loot ? [...lock.loot] : [],
      }
    }
    // Trap-before-lock: if this lock has an armed trap, tampering (pick/force) springs it deterministically!
    if (lock.trapId && (action === "pick" || action === "force")) {
      const trap = encounter.traps?.find((t) => t.id === lock.trapId)
      if (trap) {
        const tStatus = trapStatusOf(state, encounterId, trap)
        if (tStatus === "hidden" || tStatus === "detected") {
          const saveCheck: Check = { kind: "save", ability: trap.effect.save }
          return {
            kind: "roll",
            check: saveCheck,
            dc: dcFor(trap.effect.dc),
            rollType: `${checkName(saveCheck)} (${trap.label})`,
            stakes: stakeFromTrap(trap, character.id),
            hazard: { kind: "trap-spring", id: trap.id, action: "spring" },
            springingTrap: trap,
          }
        }
      }
    }
    if (action === "pick") {
      if (character.sheet && !carriesTool(character, "thieves-tools")) {
        return {
          kind: "ruling",
          ruling: {
            name: "No Thieves' Tools",
            text: `${actorName} does not carry Thieves’ Tools, so they cannot pick ${lock.label}.`,
          },
        }
      }
      const check: Check = { kind: "tool", tool: "thieves-tools", skill: "sleight-of-hand" }
      return {
        kind: "roll",
        check,
        dc: dcFor(lock.dc),
        rollType: `${checkName(check)} — ${lock.label}`,
        hazard: { kind: "lock", id: lock.id, action: "pick" },
      }
    }
    if (action === "force") {
      if (lock.forceDc === undefined) {
        return {
          kind: "ruling",
          ruling: {
            name: "Lock Cannot Be Forced",
            text: `${lock.label} is too sturdy to break open by brute force; it needs Thieves’ Tools, a key, or magic.`,
          },
        }
      }
      const check: Check = { kind: "skill", skill: "athletics" }
      return {
        kind: "roll",
        check,
        dc: dcFor(lock.forceDc),
        rollType: `Athletics — Force ${lock.label}`,
        hazard: { kind: "lock", id: lock.id, action: "force" },
      }
    }
  }

  const trap = encounter.traps?.find((t) => t.id === hazardId)
  if (trap) {
    const status = trapStatusOf(state, encounterId, trap)
    if (action === "detect") {
      const gatedBySecret = (encounter.secrets ?? []).find(
        (secret) => secret.revealsTrapId === trap.id && secretStatusOf(state, encounterId, secret.id) !== "found"
      )
      if (gatedBySecret) {
        return {
          kind: "ruling",
          ruling: {
            name: "Nothing Found Yet",
            text: `${actorName} has not uncovered anything hidden there yet — search the area first.`,
          },
        }
      }
      if (status !== "hidden") {
        const statusPhrase = status === "detected" ? "spotted and ready to disarm" : status
        return { kind: "ruling", ruling: { name: "Trap Already Spotted", text: `${trap.label} is already ${statusPhrase}.` } }
      }
      const skill: DetectSkill = args.skillHint && trap.detectSkills.includes(args.skillHint) ? args.skillHint : trap.detectSkills[0]
      const check: Check = { kind: "skill", skill }
      return {
        kind: "roll",
        check,
        dc: dcFor(trap.detectDc),
        rollType: checkName(check),
        hazard: { kind: "trap", id: trap.id, action: "detect" },
      }
    }
    if (action === "disarm") {
      if (status === "hidden") {
        return {
          kind: "ruling",
          ruling: {
            name: "Trap Not Detected",
            text: `${actorName} has not detected any trap on ${trap.label} yet — search or examine it first.`,
          },
        }
      }
      if (status === "disarmed" || status === "sprung") {
        return { kind: "ruling", ruling: { name: "Trap Already Inert", text: `${trap.label} is already ${status}.` } }
      }
      if (trap.disarmTool) {
        if (character.sheet && !carriesTool(character, trap.disarmTool)) {
          const toolName = toolById.get(trap.disarmTool)?.name ?? trap.disarmTool
          const rulingName = trap.disarmTool === "thieves-tools" ? "No Thieves' Tools" : `No ${toolName}`
          return {
            kind: "ruling",
            ruling: {
              name: rulingName,
              text: `${actorName} does not carry ${toolName}, so they cannot disarm ${trap.label}.`,
            },
          }
        }
        const check: Check = { kind: "tool", tool: trap.disarmTool, skill: "sleight-of-hand" }
        return {
          kind: "roll",
          check,
          dc: dcFor(trap.disarmDc),
          rollType: `${checkName(check)} — Disarm ${trap.label}`,
          hazard: { kind: "trap", id: trap.id, action: "disarm" },
        }
      }
      const check: Check = { kind: "skill", skill: "sleight-of-hand" }
      return {
        kind: "roll",
        check,
        dc: dcFor(trap.disarmDc),
        rollType: `Sleight of Hand — Disarm ${trap.label}`,
        hazard: { kind: "trap", id: trap.id, action: "disarm" },
      }
    }
  }

  const secret = encounter.secrets?.find((s) => s.id === hazardId)
  if (secret) {
    if (secretStatusOf(state, encounterId, secret.id) === "found") {
      return { kind: "ruling", ruling: { name: "Already Found", text: `${secret.label} has already been uncovered.` } }
    }
    const skill: DetectSkill = args.skillHint && secret.detectSkills.includes(args.skillHint) ? args.skillHint : secret.detectSkills[0]
    const check: Check = { kind: "skill", skill }
    return {
      kind: "roll",
      check,
      dc: dcFor(secret.detectDc),
      rollType: checkName(check),
      hazard: { kind: "secret", id: secret.id, action: "detect" },
    }
  }

  return undefined
}

/**
 * Deterministically spring a trap (for example, on a failed disarm of a warded trap or room trigger):
 * rolls each target's SRD saving throw and applies damage/conditions via `rollSave()` and `applyStakes()`.
 */
export function springTrap<T extends HazardCharacter>(args: {
  encounterId: string
  trap: TrapDef
  targets: readonly T[]
  allCharacters: readonly T[]
  state?: Partial<HazardRuntimeState>
  d20: () => number
  roll: (sides: number) => number
  difficulty?: DifficultyMode
}): {
  characters: T[]
  state: HazardRuntimeState
  facts: string[]
  conditions: ConditionChange[]
  alertGuard: boolean
} {
  const state = normalizeHazardState(args.state)
  if (!args.trap.resets) {
    state.traps[hazardKey(args.encounterId, args.trap.id)] = "sprung"
  }
  let characters = [...args.allCharacters]
  const facts: string[] = [`${args.trap.label} springs!`]
  const conditions: ConditionChange[] = []
  const trapDc = adjustHazardDcForDifficulty(args.trap.effect.dc, args.difficulty)
  const saveAbility = args.trap.effect.save as AbilityId
  const parsedDmgType = args.trap.effect.damage ? damageTypeIdSchema.safeParse(args.trap.effect.damage.type.toLowerCase()) : undefined
  const dmgType: DamageTypeId = parsedDmgType?.success ? (parsedDmgType.data as DamageTypeId) : "bludgeoning"

  for (const target of args.targets) {
    if (isDead(target) || hasFled(target)) continue
    const live = characters.find((c) => c.id === target.id) ?? target
    const thrown = rollSave({
      target: live as unknown as Castee,
      ability: saveAbility,
      dc: trapDc,
      d20: args.d20,
      roll: args.roll,
      characters: characters as unknown as Castee[],
      stakes: {
        ...(args.trap.effect.damage ? { damage: 10 } : {}),
        ...(args.trap.effect.condition ? { conditions: [args.trap.effect.condition.id as ConditionId] } : {}),
      },
      ...(!(args.trap.detectMagic || args.trap.disarmSpell) ? { magical: false as const } : {}),
    })
    const success = thrown.success || Boolean(thrown.legendary)
    const half = Boolean(args.trap.effect.damage?.halfOnSuccess)
    const damageSpec = args.trap.effect.damage
    const rolled = damageSpec && (!success || half) ? rollDamage([{ dice: damageSpec.dice, type: dmgType }], args.roll) : undefined
    const defenses = rolled ? defensesOf(live) : undefined
    const settled = rolled && defenses ? damageOnSave(live, { ability: saveAbility, success, half }, damageTaken(rolled, defenses)) : undefined
    const dmgTaken = settled?.amount ?? 0
    if (dmgTaken > 0 && rolled && defenses) {
      const struck = withDamage(live as unknown as Parameters<typeof withDamage>[0], dmgTaken, { types: typesTaken(rolled, defenses) })
      characters = characters.map((c) => (c.id === live.id ? (afterHarm(struck.character) as T) : c))
    }
    const conditionStakes = !success ? stakeFromTrap(args.trap, live.id).filter((s) => s.kind !== "damage") : []
    let condFacts: string[] = []
    if (conditionStakes.length) {
      const applied = applyStakes({
        characters: characters as unknown as Parameters<typeof applyStakes>[0]["characters"],
        stakes: conditionStakes,
        outcome: "failure",
        roll: args.roll,
      })
      characters = applied.characters as unknown as T[]
      conditions.push(...applied.conditions)
      condFacts = applied.facts
    }
    const dmgWords = dmgTaken > 0 ? `${live.name} takes ${dmgTaken} ${dmgType} damage${settled?.evaded ? ` (halved by ${settled.evaded})` : ""}.` : ""
    const tail = [dmgWords, ...condFacts].filter(Boolean).join(" ")
    if (!success) {
      facts.push(`${live.name} fails the ${checkName({ kind: "save", ability: saveAbility })} (${thrown.total} vs DC ${trapDc}).${tail ? ` ${tail}` : ""}`)
    } else if (half && dmgTaken > 0) {
      facts.push(`${live.name} succeeds on the ${checkName({ kind: "save", ability: saveAbility })} (${thrown.total} vs DC ${trapDc}) and takes half damage. ${tail}`)
    } else {
      facts.push(
        `${live.name} succeeds on the ${checkName({ kind: "save", ability: saveAbility })} (${thrown.total} vs DC ${trapDc}) and avoids the harm${settled?.evaded ? ` (${settled.evaded})` : ""}.`
      )
    }
  }

  return { characters, state, facts, conditions, alertGuard: Boolean(args.trap.effect.alertGuard) }
}

/**
 * Post-roll hazard resolution: updates lock/trap/secret state after a hero's check or trap-spring save resolves.
 * Two heroes may be asked to roll at the same one. The first to settle it does so for both: a later roll changes
 * nothing, and its loot and flags are given once.
 */
export function hazardsAfterRoll<T extends HazardCharacter>(args: {
  encounterId: string
  encounter: EncounterHazards | undefined
  hazard: HazardRef | undefined
  characters: readonly T[]
  rollerId: string
  result: Pick<CheckResult, "total" | "success">
  state?: Partial<HazardRuntimeState>
  d20: () => number
  roll: (sides: number) => number
}): {
  characters: T[]
  state: HazardRuntimeState
  facts: string[]
  conditions: ConditionChange[]
  worldEffects: WorldStateEffects
  loot: HazardLootEntry[]
  alertGuard: boolean
  witnessedLock?: LockDef
} {
  const state = normalizeHazardState(args.state)
  const same = {
    characters: [...args.characters],
    state,
    facts: [] as string[],
    conditions: [] as ConditionChange[],
    worldEffects: {} as WorldStateEffects,
    loot: [] as HazardLootEntry[],
    alertGuard: false,
  }
  const { hazard, encounter, encounterId } = args
  if (!hazard || !encounter) return same
  const actor = args.characters.find((c) => c.id === args.rollerId)
  if (!actor) return same

  if (hazard.kind === "lock") {
    const lock = encounter.locks?.find((l) => l.id === hazard.id)
    if (!lock) return same
    const status = lockStatusOf(state, encounterId, lock.id)
    if (status !== "locked") return { ...same, facts: [`${lock.label} is already ${status}.`] }
    if (args.result.success) {
      const nextStatus = hazard.action === "force" ? "broken" : "unlocked"
      state.locks[hazardKey(encounterId, lock.id)] = nextStatus
      const worldEffects: WorldStateEffects = lock.unlocksFlag ? { setFlags: { [lock.unlocksFlag]: true } } : {}
      return {
        ...same,
        state,
        facts: [`${actor.name} ${nextStatus === "broken" ? "forces open" : "unlocks"} ${lock.label} (${args.result.total} vs DC ${hazard.action === "force" ? lock.forceDc : lock.dc}).`],
        worldEffects,
        loot: lock.loot ? [...lock.loot] : [],
        alertGuard: hazard.action === "force" && Boolean(lock.witnessedBy?.length),
        ...(lock.witnessedBy?.length ? { witnessedLock: lock } : {}),
      }
    }
    return {
      ...same,
      facts: [`${actor.name} fails to ${hazard.action === "force" ? "force" : "pick"} ${lock.label}; it remains locked.`],
      ...(lock.witnessedBy?.length ? { witnessedLock: lock } : {}),
    }
  }

  if (hazard.kind === "trap") {
    const trap = encounter.traps?.find((t) => t.id === hazard.id)
    if (!trap) return same
    const status = trapStatusOf(state, encounterId, trap)
    if (hazard.action === "detect" ? status !== "hidden" : status === "disarmed" || status === "sprung") {
      return { ...same, facts: [`${trap.label} is already ${status === "detected" ? "spotted" : status}.`] }
    }
    if (hazard.action === "detect") {
      if (args.result.success) {
        state.traps[hazardKey(encounterId, trap.id)] = "detected"
        return { ...same, state, facts: [`${actor.name} detects ${trap.label}.`] }
      }
      return { ...same, facts: [`${actor.name} does not spot any trap mechanism.`] }
    }
    if (hazard.action === "disarm") {
      if (args.result.success) {
        state.traps[hazardKey(encounterId, trap.id)] = "disarmed"
        return { ...same, state, facts: [`${actor.name} cleanly disarms ${trap.label}; it is now inert.`] }
      }
      if (trap.springOnFailedDisarm) {
        const sprung = springTrap({
          encounterId,
          trap,
          targets: [actor],
          allCharacters: args.characters,
          state,
          d20: args.d20,
          roll: args.roll,
        })
        return {
          ...same,
          characters: sprung.characters,
          state: sprung.state,
          facts: [`${actor.name} fails to disarm ${trap.label}, triggering it!`, ...sprung.facts],
          conditions: sprung.conditions,
          alertGuard: sprung.alertGuard,
        }
      }
      return { ...same, facts: [`${actor.name} fails to disarm ${trap.label}; it remains armed.`] }
    }
  }

  if (hazard.kind === "trap-spring") {
    const trap = encounter.traps?.find((t) => t.id === hazard.id)
    if (!trap) return same
    if (!trap.resets) state.traps[hazardKey(encounterId, trap.id)] = "sprung"
    const guardedLock = encounter.locks?.find((l) => l.trapId === trap.id && lockStatusOf(state, encounterId, l.id) === "locked")
    const lockNote = guardedLock
      ? ` ${guardedLock.label} remains locked until unlocked with a key, picked${guardedLock.forceDc !== undefined ? ", or forced" : ", or opened by magic"}.`
      : ""
    return {
      ...same,
      state,
      facts: [`${trap.label} discharges${trap.resets ? " and resets" : " and is now spent"}.${lockNote}`],
      alertGuard: Boolean(trap.effect.alertGuard),
    }
  }

  if (hazard.kind === "secret") {
    const secret = encounter.secrets?.find((s) => s.id === hazard.id)
    if (!secret) return same
    if (secretStatusOf(state, encounterId, secret.id) === "found") return { ...same, facts: [`${secret.label} has already been uncovered.`] }
    if (args.result.success) {
      state.secrets[hazardKey(encounterId, secret.id)] = "found"
      const worldEffects: WorldStateEffects = secret.revealsFlag ? { setFlags: { [secret.revealsFlag]: true } } : {}
      return {
        ...same,
        state,
        facts: [`${actor.name} uncovers ${secret.label}: ${secret.summary}`],
        worldEffects,
        loot: secret.revealsLoot ? [...secret.revealsLoot] : [],
      }
    }
    return { ...same, facts: [`${actor.name} finds nothing hidden there.`] }
  }

  return same
}

/**
 * Deterministic spell interactions with encounter hazards:
 * - `detect-magic`: reveals all `detectMagic: true` traps.
 * - `dispel-magic`: disarms `disarmSpell === "dispel-magic"` detected traps (or targeted trap), and ends an Arcane Lock unless cast on a creature.
 * - `knock`: unlocks a locked `LockDef` (and sets `alertGuard: true` for the 300-ft audible knock per SRD).
 */
export function hazardsAfterSpell(args: {
  encounterId: string
  encounter: EncounterHazards | undefined
  spellId: string
  casterName: string
  state?: Partial<HazardRuntimeState>
  targetHazardId?: string
  onCreature?: boolean
}): {
  state: HazardRuntimeState
  facts: string[]
  worldEffects: WorldStateEffects
  loot: HazardLootEntry[]
  alertGuard: boolean
} {
  const state = normalizeHazardState(args.state)
  const facts: string[] = []
  const setFlags: Record<string, boolean> = {}
  const loot: HazardLootEntry[] = []
  let alertGuard = false
  const { encounter, encounterId, spellId, casterName } = args
  if (!encounter) return { state, facts, worldEffects: {}, loot, alertGuard }

  if (spellId === "detect-magic") {
    for (const trap of encounter.traps ?? []) {
      if (!trap.detectMagic) continue
      if (trapStatusOf(state, encounterId, trap) === "hidden") {
        state.traps[hazardKey(encounterId, trap.id)] = "detected"
        facts.push(`${casterName}'s Detect Magic reveals an arcane ward: ${trap.label}.`)
      }
    }
  } else if (spellId === "dispel-magic") {
    for (const trap of encounter.traps ?? []) {
      if (trap.disarmSpell !== "dispel-magic") continue
      if (args.targetHazardId && trap.id !== args.targetHazardId) continue
      const status = trapStatusOf(state, encounterId, trap)
      if (status === "detected" || status === "hidden") {
        state.traps[hazardKey(encounterId, trap.id)] = "disarmed"
        facts.push(`${casterName}'s Dispel Magic unravels ${trap.label}; the ward is disarmed.`)
      }
    }
    const sealed = args.onCreature
      ? undefined
      : encounter.locks?.find((l) => l.arcaneLock && lockStatusOf(state, encounterId, l.id) === "locked" && (!args.targetHazardId || l.id === args.targetHazardId))
    if (sealed) {
      state.locks[hazardKey(encounterId, sealed.id)] = "unlocked"
      if (sealed.unlocksFlag) setFlags[sealed.unlocksFlag] = true
      if (sealed.loot?.length) loot.push(...sealed.loot)
      facts.push(`${casterName}'s Dispel Magic ends the Arcane Lock. ${sealed.label} is open.`)
    }
  } else if (spellId === "knock") {
    const targetLock = args.targetHazardId
      ? encounter.locks?.find((l) => l.id === args.targetHazardId)
      : encounter.locks?.find((l) => lockStatusOf(state, encounterId, l.id) === "locked")
    if (targetLock && lockStatusOf(state, encounterId, targetLock.id) === "locked") {
      state.locks[hazardKey(encounterId, targetLock.id)] = "unlocked"
      if (targetLock.unlocksFlag) setFlags[targetLock.unlocksFlag] = true
      if (targetLock.loot?.length) loot.push(...targetLock.loot)
      alertGuard = true
      facts.push(`${casterName}'s Knock unlocks ${targetLock.label} with a loud knock audible up to 300 feet away!`)
    }
  }

  return { state, facts, worldEffects: Object.keys(setFlags).length ? { setFlags } : {}, loot, alertGuard }
}

/**
 * Plain-English block describing active encounter locks, traps, and secrets for GM prompts.
 * Clearly distinguishes hidden mechanisms (not yet revealed to heroes) from spotted/disarmed/unlocked ones.
 */
export function hazardsWords(encounterId: string, encounter: EncounterHazards | undefined, state?: Partial<HazardRuntimeState>, flags?: WorldFlags): string {
  if (!encounter) return ""
  const lines: string[] = []
  for (const lock of encounter.locks ?? []) {
    const status = lockStatusOf(state, encounterId, lock.id)
    const trap = lock.trapId ? encounter.traps?.find((t) => t.id === lock.trapId) : undefined
    const trapNote = trap ? ` [warded by trap "${trap.id}", status: ${trapStatusOf(state, encounterId, trap)}]` : ""
    const opens = lock.arcaneLock && status !== "locked"
      ? "Its Arcane Lock is gone."
      : lock.arcaneLock
      ? `Sealed by Arcane Lock. No key, pick, tool or strength opens or breaks it, so give no check for trying. Only its password, Knock or Dispel Magic does. ${knowsPassword(lock, flags) ? 'The heroes know the password: when one speaks it or opens the lock with it, set "hazardAction" to "unlock".' : 'The heroes do not know the password, so no word they guess works. For any try to open it, set "hazardAction" to what they attempt.'}`
      : `Pick DC ${lock.dc} (Thieves' Tools)${lock.forceDc ? `, Force DC ${lock.forceDc} (Athletics)` : ", cannot be forced"}.`
    lines.push(
      `- Lock "${lock.id}" (${lock.label}): ${status}. ${opens}${trapNote}${lock.note ? ` ${lock.note}` : ""}`
    )
  }
  for (const trap of encounter.traps ?? []) {
    const status = trapStatusOf(state, encounterId, trap)
    const skills = trap.detectSkills.join("/")
    lines.push(
      `- Trap "${trap.id}" (${trap.label}): ${status}${status === "hidden" ? " (NOT YET DETECTED by heroes)" : ""}. Detect ${skills} DC ${trap.detectDc}${trap.detectMagic ? " or Detect Magic" : ""}; Disarm DC ${trap.disarmDc}${trap.disarmTool ? ` (${trap.disarmTool})` : ""}${trap.disarmSpell ? ` or ${trap.disarmSpell}` : ""}.`
    )
  }
  for (const secret of encounter.secrets ?? []) {
    const status = secretStatusOf(state, encounterId, secret.id)
    lines.push(
      `- Secret "${secret.id}" (${secret.label}): ${status}${status === "hidden" ? ` (NOT YET FOUND; detect ${secret.detectSkills.join("/")} DC ${secret.detectDc})` : ` — ${secret.summary}`}.`
    )
  }
  const pLines = puzzlePromptLines(encounterId, encounter, state)
  const propLines = propPromptLines(encounterId, encounter, state)
  lines.push(...pLines, ...propLines)
  const heading =
    pLines.length || propLines.length
      ? "SCENE LOCKS, TRAPS, SECRETS, PUZZLES & PROPS (engine-tracked):"
      : "SCENE LOCKS, TRAPS & SECRETS (engine-tracked):"
  return lines.length ? `${heading}\n${lines.join("\n")}` : ""
}
