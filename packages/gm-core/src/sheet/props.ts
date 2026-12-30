import { carriesIlmarin } from "./party-pack"
import type { StoryBeat, StoryBy } from "../story/beats"
import type { WorldStateEffects } from "../story/world-state"
import { hasFled, isDead } from "../utils/turn-actors"
import type { ConditionChange } from "./harm"
import { awardHazardLoot, type HazardCharacter, springTrap } from "./hazards"
import {
  type EncounterHazards,
  type HazardLootEntry,
  type HazardRuntimeState,
  hazardKey,
  keyIdsOf,
  lockStatusOf,
  normalizeHazardState,
  type PropDef,
  type PropState,
  propPromptLines,
  propStateOf,
  trapStatusOf,
} from "./hazards-state"
import type { Sheet } from "./sheet"

/**
 * Engine-tracked interactive props: doors, chests, levers, and books (`open`, `close`, `loot`, `lock`, `unlock`, `pull`, `read`).
 *
 * Pure rules module: enforces lock state, key ownership, trap-on-open/pull springing, one-time chest looting,
 * lever activation of linked doors/locks, book reading text & flags, and hotspot reveals deterministically.
 */

export type PropActionKind = "open" | "close" | "loot" | "lock" | "unlock" | "pull" | "read"

export type PropAttempt = {
  propId: string
  action: PropActionKind
}

export type PropEvaluation =
  | { kind: "ruling"; ruling: { name: string; text: string } }
  | { kind: "prop-attempt"; prop: PropDef; attempt: PropAttempt }

function carriesPropKey(character: { sheet?: Sheet }, encounter: EncounterHazards, prop: PropDef): boolean {
  const sheet = character.sheet
  if (!sheet) return false
  if (carriesIlmarin(character)) return true
  const linkedLock = prop.lockId ? encounter.locks?.find((l) => l.id === prop.lockId) : undefined
  const keyPocket = prop.lockId ? encounter.pockets?.find((p) => p.kind === "key" && p.keyForLockId === prop.lockId) : undefined
  const keyIds = [...keyIdsOf(prop), ...keyIdsOf(linkedLock), ...(keyPocket ? [keyPocket.id] : [])]
  if (!keyIds.length) return false
  return keyIds.some(
    (keyId) =>
      (sheet.pack ?? []).some((entry) => entry.id === keyId && (entry.count ?? 1) > 0) ||
      (sheet.items ?? []).some((item) => item.id === keyId && (item.count ?? 1) > 0)
  )
}

function keyRequiredForProp(encounter: EncounterHazards, prop: PropDef): boolean {
  const linkedLock = prop.lockId ? encounter.locks?.find((l) => l.id === prop.lockId) : undefined
  return keyIdsOf(prop).length > 0 || keyIdsOf(linkedLock).length > 0
}

function writePropState(state: HazardRuntimeState, encounterId: string, propId: string, nextProp: PropState): HazardRuntimeState {
  return {
    ...state,
    props: {
      ...(state.props ?? {}),
      [hazardKey(encounterId, propId)]: nextProp,
    },
  }
}

function maybeSpringPropTrap<T extends HazardCharacter>(args: {
  encounterId: string
  encounter: EncounterHazards
  prop: PropDef
  actor: T
  characters: readonly T[]
  state: HazardRuntimeState
  d20: () => number
  roll: (sides: number) => number
}): {
  characters: T[]
  state: HazardRuntimeState
  facts: string[]
  conditions: ConditionChange[]
  alertGuard: boolean
} {
  const same = {
    characters: [...args.characters],
    state: args.state,
    facts: [] as string[],
    conditions: [] as ConditionChange[],
    alertGuard: false,
  }
  const linkedLock = args.prop.lockId ? args.encounter.locks?.find((l) => l.id === args.prop.lockId) : undefined
  const trapId = args.prop.trapId ?? linkedLock?.trapId
  if (!trapId) return same
  const trap = args.encounter.traps?.find((t) => t.id === trapId)
  if (!trap) return same
  const tStatus = trapStatusOf(args.state, args.encounterId, trap)
  if (tStatus === "disarmed") return same
  if (tStatus === "sprung" && !trap.resets) return same
  const targets =
    trap.effect.area === "room"
      ? args.characters.filter((c) => c.type === "pc" && !isDead(c) && !hasFled(c))
      : [args.actor]
  return springTrap({
    encounterId: args.encounterId,
    trap,
    targets: targets.length ? targets : [args.actor],
    allCharacters: args.characters,
    state: args.state,
    d20: args.d20,
    roll: args.roll,
  })
}

/**
 * Deterministic pre-action evaluation for a hero interacting with an authored door, chest, lever, or book.
 * Refuses invalid/blocked interactions cleanly (locked doors without key, double-looted chests, broken locks, etc.).
 */
export function evaluatePropAction(args: {
  encounterId: string
  encounter: EncounterHazards | undefined
  state?: Partial<HazardRuntimeState>
  character: HazardCharacter
  propId: string
  action: PropActionKind
}): PropEvaluation | undefined {
  const { encounterId, encounter, character, propId, action } = args
  if (!encounter?.props?.length) return undefined
  const prop = encounter.props.find((p) => p.id === propId)
  if (!prop) return undefined
  const state = normalizeHazardState(args.state)
  const st = propStateOf(state, encounterId, prop)
  const actorName = character.name ?? "They"
  const hasKey = carriesPropKey(character, encounter, prop)

  if (action === "open") {
    if (prop.kind !== "door" && prop.kind !== "chest") {
      return { kind: "ruling", ruling: { name: "Cannot Open", text: `${prop.label} cannot be opened.` } }
    }
    if (st.destroyed) {
      return { kind: "ruling", ruling: { name: "Destroyed", text: `${prop.label} has already been smashed open.` } }
    }
    if (st.open) {
      return { kind: "ruling", ruling: { name: "Already Open", text: `${prop.label} is already open.` } }
    }
    if (st.locked && !hasKey) {
      const lock = prop.lockId ? encounter.locks?.find((l) => l.id === prop.lockId) : undefined
      const ways = !lock || lock.forceDc !== undefined ? "unlock it with a key, pick the lock, or force it open" : "unlock it with a key, pick the lock, or use magic"
      return {
        kind: "ruling",
        ruling: {
          name: "Locked",
          text: `${prop.label} is locked — ${actorName} must ${ways} first.`,
        },
      }
    }
    return { kind: "prop-attempt", prop, attempt: { propId: prop.id, action: "open" } }
  }

  if (action === "close") {
    if (prop.kind !== "door" && prop.kind !== "chest") {
      return { kind: "ruling", ruling: { name: "Cannot Close", text: `${prop.label} cannot be closed.` } }
    }
    if (st.destroyed) {
      return { kind: "ruling", ruling: { name: "Destroyed", text: `${prop.label} has been smashed and can no longer be closed.` } }
    }
    if (!st.open) {
      return { kind: "ruling", ruling: { name: "Already Closed", text: `${prop.label} is already closed.` } }
    }
    return { kind: "prop-attempt", prop, attempt: { propId: prop.id, action: "close" } }
  }

  if (action === "lock") {
    if (prop.kind !== "door" && prop.kind !== "chest") {
      return { kind: "ruling", ruling: { name: "Cannot Lock", text: `${prop.label} has no lock.` } }
    }
    if (st.destroyed) {
      return { kind: "ruling", ruling: { name: "Destroyed", text: `${prop.label} has been smashed and can no longer be locked.` } }
    }
    if (st.locked) {
      return { kind: "ruling", ruling: { name: "Already Locked", text: `${prop.label} is already locked.` } }
    }
    if (prop.lockId && lockStatusOf(state, encounterId, prop.lockId) === "broken") {
      return { kind: "ruling", ruling: { name: "Lock Broken", text: `${prop.label}'s lock was broken and can no longer be locked.` } }
    }
    if (keyRequiredForProp(encounter, prop) && !hasKey) {
      return { kind: "ruling", ruling: { name: "No Key", text: `${actorName} does not carry the key to lock ${prop.label}.` } }
    }
    return { kind: "prop-attempt", prop, attempt: { propId: prop.id, action: "lock" } }
  }

  if (action === "unlock") {
    if (prop.kind !== "door" && prop.kind !== "chest") {
      return { kind: "ruling", ruling: { name: "Cannot Unlock", text: `${prop.label} has no lock.` } }
    }
    if (!st.locked) {
      return { kind: "ruling", ruling: { name: "Already Unlocked", text: `${prop.label} is already unlocked.` } }
    }
    if (!hasKey) {
      const lock = prop.lockId ? encounter.locks?.find((l) => l.id === prop.lockId) : undefined
      const ways = !lock || lock.forceDc !== undefined ? "picking or forcing the lock" : "picking the lock or using magic"
      return {
        kind: "ruling",
        ruling: {
          name: "Locked",
          text: `${actorName} does not carry the key for ${prop.label} — try ${ways} instead.`,
        },
      }
    }
    return { kind: "prop-attempt", prop, attempt: { propId: prop.id, action: "unlock" } }
  }

  if (action === "loot") {
    if (!prop.loot?.length) {
      return { kind: "ruling", ruling: { name: "Nothing to Loot", text: `${prop.label} holds nothing to take.` } }
    }
    if (st.looted) {
      return { kind: "ruling", ruling: { name: "Already Looted", text: `${prop.label} has already been emptied.` } }
    }
    if ((prop.kind === "chest" || prop.kind === "door") && st.locked && !hasKey) {
      const lock = prop.lockId ? encounter.locks?.find((l) => l.id === prop.lockId) : undefined
      const ways = !lock || lock.forceDc !== undefined ? "unlock, pick, or force it open" : "unlock, pick, or open it with magic"
      return {
        kind: "ruling",
        ruling: {
          name: "Locked",
          text: `${prop.label} is locked — ${actorName} must ${ways} before looting it.`,
        },
      }
    }
    return { kind: "prop-attempt", prop, attempt: { propId: prop.id, action: "loot" } }
  }

  if (action === "pull") {
    if (prop.kind !== "lever") {
      return { kind: "ruling", ruling: { name: "Cannot Pull", text: `${prop.label} is not a lever or latch.` } }
    }
    if (st.destroyed) {
      return { kind: "ruling", ruling: { name: "Destroyed", text: `${prop.label} is broken and can no longer be pulled.` } }
    }
    if (st.pulled && !prop.toggleable) {
      return { kind: "ruling", ruling: { name: "Already Pulled", text: `${prop.label} has already been pulled.` } }
    }
    return { kind: "prop-attempt", prop, attempt: { propId: prop.id, action: "pull" } }
  }

  // read
  if (prop.kind !== "book" || !prop.readText) {
    return { kind: "ruling", ruling: { name: "Nothing to Read", text: `${prop.label} has nothing written to read.` } }
  }
  if (st.destroyed) {
    return { kind: "ruling", ruling: { name: "Destroyed", text: `${prop.label} has been destroyed and can no longer be read.` } }
  }
  return { kind: "prop-attempt", prop, attempt: { propId: prop.id, action: "read" } }
}

/**
 * Deterministic prop resolution: updates open/closed/locked/looted/pulled/read state, syncs linked locks,
 * springs armed traps on open/pull, activates linked doors/locks from levers, awards chest loot once, and sets flags.
 */
export function resolvePropAttempt<T extends HazardCharacter>(args: {
  encounterId: string
  encounter: EncounterHazards | undefined
  attempt: PropAttempt
  actorId: string
  characters: readonly T[]
  state?: Partial<HazardRuntimeState>
  d20: () => number
  roll: (sides: number) => number
  by: StoryBy
}): {
  characters: T[]
  state: HazardRuntimeState
  beats: StoryBeat[]
  facts: string[]
  conditions: ConditionChange[]
  worldEffects: WorldStateEffects
  loot: HazardLootEntry[]
  alertGuard: boolean
  updatedHeroSheet?: Sheet
} {
  let state = normalizeHazardState(args.state)
  let characters = [...args.characters]
  const empty = {
    characters,
    state,
    beats: [] as StoryBeat[],
    facts: [] as string[],
    conditions: [] as ConditionChange[],
    worldEffects: {} as WorldStateEffects,
    loot: [] as HazardLootEntry[],
    alertGuard: false,
  }
  const { encounter, encounterId, attempt } = args
  if (!encounter?.props?.length) return empty
  const prop = encounter.props.find((p) => p.id === attempt.propId)
  if (!prop) return empty
  const actor = characters.find((c) => c.id === args.actorId)
  if (!actor) return empty

  const st = propStateOf(state, encounterId, prop)
  // Smashed since the hero chose it, by a beat taken beside theirs: only what it held can still be taken.
  if (st.destroyed && attempt.action !== "loot") return empty
  const setFlags: Record<string, boolean> = {}
  const beats: StoryBeat[] = []
  const facts: string[] = []
  const conditions: ConditionChange[] = []
  let alertGuard = false
  let updatedHeroSheet: Sheet | undefined
  let loot: HazardLootEntry[] = []

  const beat = (text: string): StoryBeat => ({
    kind: "feature",
    by: args.by,
    character: actor.id,
    name: prop.label,
    text,
  })

  const unlockLinked = () => {
    if (!prop.lockId) return
    state = { ...state, locks: { ...state.locks, [hazardKey(encounterId, prop.lockId)]: "unlocked" } }
    const linkedLock = encounter.locks?.find((l) => l.id === prop.lockId)
    if (linkedLock?.unlocksFlag) setFlags[linkedLock.unlocksFlag] = true
  }

  const runTrapIfArmed = (bypassedLockTamper = false) => {
    if (bypassedLockTamper && !prop.trapId) {
      const linkedLock = prop.lockId ? encounter.locks?.find((l) => l.id === prop.lockId) : undefined
      const lockTrap = linkedLock?.trapId ? encounter.traps?.find((t) => t.id === linkedLock.trapId) : undefined
      if (lockTrap?.trigger === "tamper") return
    }
    const sprung = maybeSpringPropTrap({
      encounterId,
      encounter,
      prop,
      actor,
      characters,
      state,
      d20: args.d20,
      roll: args.roll,
    })
    characters = sprung.characters
    state = sprung.state
    conditions.push(...sprung.conditions)
    if (sprung.alertGuard) alertGuard = true
    for (const tf of sprung.facts) {
      facts.push(tf)
      beats.push(beat(tf))
    }
  }

  if (attempt.action === "open") {
    const unlockedWithKey = st.locked && carriesPropKey(actor, encounter, prop)
    if (st.locked && !unlockedWithKey) return empty
    if (unlockedWithKey) unlockLinked()
    runTrapIfArmed(unlockedWithKey)
    state = writePropState(state, encounterId, prop.id, { ...st, open: true, locked: false })
    if (prop.setsFlag) setFlags[prop.setsFlag] = true
    const text = unlockedWithKey
      ? `${actor.name} unlocks ${prop.label} with the key and opens it.`
      : `${actor.name} opens ${prop.label}.`
    facts.unshift(text)
    beats.unshift(beat(text))
  } else if (attempt.action === "close") {
    state = writePropState(state, encounterId, prop.id, { ...st, open: false })
    const text = `${actor.name} closes ${prop.label}.`
    facts.push(text)
    beats.push(beat(text))
  } else if (attempt.action === "lock") {
    if (prop.lockId) {
      state = { ...state, locks: { ...state.locks, [hazardKey(encounterId, prop.lockId)]: "locked" } }
    }
    state = writePropState(state, encounterId, prop.id, { ...st, open: false, locked: true })
    const text = st.open ? `${actor.name} closes and locks ${prop.label}.` : `${actor.name} locks ${prop.label}.`
    facts.push(text)
    beats.push(beat(text))
  } else if (attempt.action === "unlock") {
    if (!carriesPropKey(actor, encounter, prop)) return empty
    unlockLinked()
    state = writePropState(state, encounterId, prop.id, { ...st, locked: false })
    const text = `${actor.name} unlocks ${prop.label} with the key.`
    facts.push(text)
    beats.push(beat(text))
  } else if (attempt.action === "loot") {
    if (!prop.loot?.length || st.looted) return empty
    const unlockedWithKey = st.locked && carriesPropKey(actor, encounter, prop)
    if (st.locked && !unlockedWithKey) return empty
    if (unlockedWithKey) unlockLinked()
    if (!st.open) runTrapIfArmed(unlockedWithKey)
    state = writePropState(state, encounterId, prop.id, { ...st, open: true, locked: false, looted: true })
    if (prop.setsFlag) setFlags[prop.setsFlag] = true
    const openNote = unlockedWithKey
      ? `${actor.name} unlocks, opens, and loots ${prop.label}.`
      : !st.open
        ? `${actor.name} opens and loots ${prop.label}.`
        : `${actor.name} loots ${prop.label}.`
    facts.unshift(openNote)
    beats.unshift(beat(openNote))
    loot = [...prop.loot]
    const awarded = awardHazardLoot({
      loot,
      recipientId: actor.id,
      characters,
      by: args.by,
    })
    characters = awarded.characters
    if (awarded.updatedHeroSheet) updatedHeroSheet = awarded.updatedHeroSheet
    facts.push(...awarded.facts)
    beats.push(...awarded.beats)
  } else if (attempt.action === "pull") {
    const nextPulled = prop.toggleable ? !st.pulled : true
    runTrapIfArmed()
    state = writePropState(state, encounterId, prop.id, { ...st, pulled: nextPulled })
    const extraNotes: string[] = []
    if (nextPulled && prop.unlocksLockId) {
      state = { ...state, locks: { ...state.locks, [hazardKey(encounterId, prop.unlocksLockId)]: "unlocked" } }
      const linkedLock = encounter.locks?.find((l) => l.id === prop.unlocksLockId)
      if (linkedLock) {
        extraNotes.push(`${linkedLock.label} unlocks.`)
        if (linkedLock.unlocksFlag) setFlags[linkedLock.unlocksFlag] = true
      }
    }
    if (nextPulled && prop.activatesPropId) {
      const targetProp = encounter.props.find((p) => p.id === prop.activatesPropId)
      if (targetProp) {
        const targetCur = propStateOf(state, encounterId, targetProp)
        if (targetProp.lockId) {
          state = { ...state, locks: { ...state.locks, [hazardKey(encounterId, targetProp.lockId)]: "unlocked" } }
        }
        state = writePropState(state, encounterId, targetProp.id, { ...targetCur, open: true, locked: false })
        extraNotes.push(`${targetProp.label} swings open.`)
        if (targetProp.setsFlag) setFlags[targetProp.setsFlag] = true
      }
    }
    if (nextPulled && prop.setsFlag) setFlags[prop.setsFlag] = true
    const verb = nextPulled ? "pulls" : "resets"
    const text = `${actor.name} ${verb} ${prop.label}.${extraNotes.length ? ` ${extraNotes.join(" ")}` : ""}`
    facts.unshift(text)
    beats.unshift(beat(text))
  } else if (attempt.action === "read") {
    if (!prop.readText) return empty
    const firstRead = !st.read
    state = writePropState(state, encounterId, prop.id, { ...st, read: true, ...(prop.loot?.length ? { looted: true } : {}) })
    if (firstRead && prop.setsFlag) setFlags[prop.setsFlag] = true
    const text = `${actor.name} reads ${prop.label}: ${prop.readText}`
    facts.push(text)
    beats.push(beat(text))
    if (firstRead && prop.loot?.length && !st.looted) {
      loot = [...prop.loot]
      const awarded = awardHazardLoot({
        loot,
        recipientId: actor.id,
        characters,
        by: args.by,
      })
      characters = awarded.characters
      if (awarded.updatedHeroSheet) updatedHeroSheet = awarded.updatedHeroSheet
      facts.push(...awarded.facts)
      beats.push(...awarded.beats)
    }
  }

  return {
    characters,
    state,
    beats,
    facts,
    conditions,
    worldEffects: Object.keys(setFlags).length ? { setFlags } : {},
    loot,
    alertGuard,
    ...(updatedHeroSheet ? { updatedHeroSheet } : {}),
  }
}

export { propPromptLines }
