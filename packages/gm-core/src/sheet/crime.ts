import type { ObjectKind, StoryBeat } from "../story/beats"
import {
  type CrimeIncident,
  type CrimeOffense,
  type CrimeRuntimeState,
  normalizeCrimeState,
} from "../story/crime-state"
import { evaluateCondition, shiftAttitude, type WorldState, type WorldStateEffects, normalizeWorldState, clampFaction } from "../story/world-state"
import { hasFled, isDead, isDown, isIncapacitated } from "../utils/turn-actors"
import type { Check, CheckResult, Roller } from "./check"
import { formatCopper } from "./coins"
import { isHidden } from "./conditions"
import {
  type EncounterHazards,
  type HazardRuntimeState,
  hazardKey,
  isPocketStolen,
  normalizeHazardState,
  type PocketItemDef,
} from "./hazards-state"
import { type Hider, passivePerception } from "./hiding"
import type { PartyPack } from "./party-pack"
import type { OwnedItem, PackEntry, Sheet } from "./sheet"
import { sideOf } from "./sides"
import { canSee, type Lighting, type SightCreature } from "./sight"
import { between, type Standing } from "./space"

const listed = (names: readonly string[]) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : (names[0] ?? ""))

/**
 * Pickpocketing, NPC carried pockets, witness detection, and caught-by-guards resolution (SRD 5.2.1).
 *
 * Pure engine module: zero LLM math, zero free-text inspection.
 */

export type CrimeCharacter = Hider &
  SightCreature &
  Standing & {
    dead?: true
    fled?: true
    yielded?: true
    hitPoints?: number
    healthPercent?: number
  }

export const PETTY_FINE_CP = 500 // 5 gp
export const MAJOR_FINE_CP = 2500 // 25 gp

const alertNpc = (c: CrimeCharacter): boolean =>
  c.type === "npc" && !isDead(c) && !isDown(c) && !hasFled(c) && !isIncapacitated(c) && sideOf(c) !== "party"

export type PickpocketEvaluation =
  | { kind: "ruling"; ruling: { name: string; text: string } }
  | {
      kind: "roll"
      check: Check
      dc: number
      rollType: string
      reasons: { mode: "advantage" | "disadvantage"; from: string }[]
      pocket: PocketItemDef
      target: CrimeCharacter
      hazard: { kind: "pickpocket"; id: string; action: "pickpocket"; targetId: string }
    }

/** What the thief is seen to have in hand. */
const pocketObject = (pocket: PocketItemDef): ObjectKind => pocket.heldObject ?? (pocket.kind === "key" ? "key" : "pouch")

/** List all still-stealable pockets on currently living, present NPCs (honoring any world-state `requires` gate). */
export function activePocketsOf(
  encounterId: string,
  encounter: EncounterHazards | undefined,
  state: Partial<HazardRuntimeState> | undefined,
  present: readonly CrimeCharacter[],
  worldState?: Partial<WorldState>
): PocketItemDef[] {
  if (!encounter?.pockets?.length) return []
  const liveNpcs = new Set(present.filter((c) => c.type === "npc" && !isDead(c) && !hasFled(c)).map((c) => c.id))
  return encounter.pockets.filter(
    (p) =>
      liveNpcs.has(p.npcId) &&
      !isPocketStolen(state, p.sharedFrom ?? encounterId, p.id) &&
      evaluateCondition(worldState, p.requires)
  )
}

/**
 * Deterministic pre-roll evaluation for a hero attempting to pickpocket an NPC.
 * Refuses off-floor ("Nothing to Steal") if the NPC has no stealable pockets or the item was already taken.
 */
export function evaluatePickpocket(args: {
  encounterId: string
  encounter: EncounterHazards | undefined
  state?: Partial<HazardRuntimeState>
  actor: CrimeCharacter
  targetId?: string
  pocketId?: string
  present: readonly CrimeCharacter[]
  lighting?: Lighting
  /** True when the hero has already moved adjacent or no floor plan is active. */
  movedAt?: { x: number; y: number }
  worldState?: Partial<WorldState>
}): PickpocketEvaluation {
  const { encounterId, encounter, state, actor, targetId, pocketId, present, lighting, worldState } = args
  const active = activePocketsOf(encounterId, encounter, state, present, worldState)
  const pocket =
    pocketId ? active.find((p) => p.id === pocketId && (!targetId || p.npcId === targetId)) : active.find((p) => p.npcId === targetId)
  if (!pocket) {
    const targetName = targetId ? (present.find((c) => c.id === targetId)?.name ?? "them") : "anyone here"
    return {
      kind: "ruling",
      ruling: {
        name: "Nothing to Steal",
        text: `${actor.name} finds nothing liftable on ${targetName}.`,
      },
    }
  }
  const target = present.find((c) => c.id === pocket.npcId && !isDead(c) && !hasFled(c))
  if (!target) {
    return {
      kind: "ruling",
      ruling: { name: "Nothing to Steal", text: "The target is no longer here." },
    }
  }
  // If both have floor positions, require being within reach (or moving within reach; allow slight 7.5 ft cushion).
  const actorPos = args.movedAt ?? actor.position
  if (actorPos && target.position && between(actorPos, target.position) > 7.5) {
    return {
      kind: "ruling",
      ruling: {
        name: "Out of Reach",
        text: `${actor.name} is too far from ${target.name} to pick their pocket without closing in first.`,
      },
    }
  }

  const targetPP = passivePerception(target, present, lighting)
  const dc = Math.max(pocket.dc ?? 10, targetPP)
  const reasons: { mode: "advantage" | "disadvantage"; from: string }[] = []
  if (isHidden(actor)) {
    reasons.push({ mode: "advantage", from: "Hidden" })
  }
  return {
    kind: "roll",
    check: { kind: "skill", skill: "sleight-of-hand" },
    dc,
    rollType: `Sleight of Hand — Pickpocket ${target.name}`,
    reasons,
    pocket,
    target,
    hazard: { kind: "pickpocket", id: pocket.id, action: "pickpocket", targetId: target.id },
  }
}

function addPackEntry(sheet: Sheet, entry: PackEntry): Sheet {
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

function transferPocketToSheet(sheet: Sheet, pocket: PocketItemDef): Sheet {
  if (pocket.kind === "copper" && pocket.copper) {
    return { ...sheet, copper: (sheet.copper ?? 0) + pocket.copper }
  }
  if (pocket.kind === "pack" && pocket.packEntry) {
    return addPackEntry(sheet, pocket.packEntry)
  }
  if (pocket.kind === "key") {
    return addPackEntry(sheet, {
      id: pocket.id,
      kind: "custom",
      name: pocket.name,
      description: pocket.note ?? "Stolen key.",
    })
  }
  if (pocket.kind === "magic" && pocket.item) {
    return { ...sheet, items: [...(sheet.items ?? []), { ...(pocket.item as OwnedItem) }] }
  }
  return addPackEntry(sheet, {
    id: pocket.id,
    kind: "custom",
    name: pocket.name,
    description: pocket.note,
  })
}

function removePocketFromSheet(sheet: Sheet, pocketId: string): Sheet {
  if (!sheet.pack?.length) return sheet
  const idx = sheet.pack.findIndex((entry) => entry.id === pocketId)
  if (idx < 0) return sheet
  const pack = [...sheet.pack]
  const entry = pack[idx]
  if ((entry.count ?? 1) > 1) {
    const nextCount = (entry.count ?? 1) - 1
    pack[idx] = nextCount > 1 ? { ...entry, count: nextCount } : { id: entry.id, kind: entry.kind, ...(entry.name ? { name: entry.name } : {}), ...(entry.description ? { description: entry.description } : {}), ...(entry.valueCp !== undefined ? { valueCp: entry.valueCp } : {}) }
  } else {
    pack.splice(idx, 1)
  }
  const { pack: _old, ...rest } = sheet
  return pack.length ? { ...rest, pack } : rest
}

/**
 * Post-roll pickpocket resolution:
 * - On success: transfers item/coin/key to actor's sheet, marks pocket stolen, sets stolenFlag, and scans onlookers.
 * - On failure: target catches the attempt immediately, recording a CrimeIncident and shifting attitudes down.
 */
export function resolvePickpocketAfterRoll<T extends CrimeCharacter>(args: {
  encounterId: string
  encounter: EncounterHazards | undefined
  pocketId: string
  actorId: string
  characters: readonly T[]
  result: Pick<CheckResult, "total" | "success">
  hazards?: Partial<HazardRuntimeState>
  crime?: Partial<CrimeRuntimeState>
  worldState?: Partial<WorldState>
  lighting?: Lighting
  round?: number
  factionId?: string
}): {
  characters: T[]
  hazards: HazardRuntimeState
  crime: CrimeRuntimeState
  worldState: WorldState
  worldEffects: WorldStateEffects
  facts: string[]
  beats: StoryBeat[]
  incident?: CrimeIncident
  updatedHeroSheet?: Sheet
} {
  const hazards = normalizeHazardState(args.hazards)
  const crime = normalizeCrimeState(args.crime)
  const worldState = normalizeWorldState(args.worldState)
  const facts: string[] = []
  const beats: StoryBeat[] = []
  const setFlags: Record<string, boolean> = {}
  let characters = [...args.characters]
  let updatedHeroSheet: Sheet | undefined

  const pocket = args.encounter?.pockets?.find((p) => p.id === args.pocketId)
  const actor = characters.find((c) => c.id === args.actorId)
  const target = pocket ? characters.find((c) => c.id === pocket.npcId) : undefined
  if (!pocket || !actor || !target) {
    return { characters, hazards, crime, worldState, worldEffects: {}, facts, beats }
  }

  const key = hazardKey(pocket.sharedFrom ?? args.encounterId, pocket.id)
  if (args.result.success && !hazards.stolen.includes(key)) {
    hazards.stolen.push(key)
    if (actor.sheet) {
      updatedHeroSheet = transferPocketToSheet(actor.sheet, pocket)
      characters = characters.map((c) => (c.id === actor.id ? ({ ...c, sheet: updatedHeroSheet } as T) : c))
    }
    if (pocket.stolenFlag) {
      setFlags[pocket.stolenFlag] = true
      worldState.flags[pocket.stolenFlag] = true
    }
    const gained = pocket.kind === "copper" && pocket.copper ? `${pocket.name} (${formatCopper(pocket.copper)})` : pocket.name
    const text = `${actor.name} lifts ${gained} from ${target.name} unnoticed by them.`
    facts.push(text)
    beats.push({ kind: "feature", by: { step: "roll", character: actor.id }, character: actor.id, name: "Pickpocket", text, target: target.id, ...(pocket.heldObject ? { stolenObject: pocket.heldObject } : {}), theft: { object: pocketObject(pocket) } })
  } else if (!args.result.success) {
    facts.push(`${actor.name} fails to lift ${pocket.name} from ${target.name}; ${target.name} catches their hand in the act!`)
    beats.push({ kind: "feature", by: { step: "roll", character: actor.id }, character: target.id, name: "Caught", text: `${target.name} catches ${actor.name}'s hand in the act.`, target: actor.id, theft: { caught: true } })
  }

  // Witness scan: on failure, target always catches the thief; on success, alert seeing onlookers whose Passive Perception > roll total spot it.
  const witnesses: CrimeCharacter[] = []
  for (const npc of characters) {
    if (!alertNpc(npc)) continue
    if (npc.id === target.id) {
      if (!args.result.success) witnesses.push(npc)
      continue
    }
    if (!canSee(npc, actor, characters, args.lighting)) continue
    if (!args.result.success || passivePerception(npc, characters, args.lighting) > args.result.total) {
      witnesses.push(npc)
    }
  }

  // A clean lift is the thief's own secret: the rest of the table is not told.
  if (!witnesses.length) for (const beat of beats) if (beat.kind === "feature") beat.private = true

  let incident: CrimeIncident | undefined
  if (witnesses.length > 0) {
    const fineCp = pocket.severity === "major" ? MAJOR_FINE_CP : PETTY_FINE_CP
    incident = {
      id: `crime-${args.encounterId}-${pocket.id}-${crime.incidents.length + 1}`,
      encounterId: args.encounterId,
      offenderId: actor.id,
      offense: "theft",
      targetId: target.id,
      pocketId: args.result.success ? pocket.id : undefined,
      witnessIds: witnesses.map((w) => w.id),
      fineCp,
      status: "confronted",
      ...(args.round !== undefined ? { guardArrivesRound: args.round + 1 } : {}),
      note: args.result.success ? `Witnesses spotted ${actor.name} lifting ${pocket.name}.` : `${target.name} caught ${actor.name} reaching for ${pocket.name}.`,
    }
    crime.incidents.push(incident)
    for (const w of witnesses) {
      worldState.attitudes[w.id] = shiftAttitude(worldState.attitudes[w.id], "down")
    }
    if (args.factionId) {
      worldState.factions[args.factionId] = clampFaction((worldState.factions[args.factionId] ?? 0) - (pocket.severity === "major" ? 15 : 10))
    }
    const witnessNames = listed(witnesses.map((w) => w.name))
    const alertText = `Witness alert: ${witnessNames} ${witnesses.length === 1 ? "spots the theft and raises" : "spot the theft and raise"} the alarm!`
    facts.push(alertText)
    // The one robbed has already been told of, as "Caught".
    if (args.result.success || witnesses.some((w) => w.id !== target.id))
      beats.push({ kind: "feature", by: { step: "roll", character: actor.id }, character: (witnesses.find((w) => w.id !== target.id) ?? witnesses[0]).id, name: "Witness", text: alertText, target: actor.id })
  }

  const worldEffects: WorldStateEffects = Object.keys(setFlags).length ? { setFlags } : {}
  return { characters, hazards, crime, worldState, worldEffects, facts, beats, incident, updatedHeroSheet }
}

/**
 * Record a witnessed non-pickpocket crime (lockpicking, forcing a lock, trespass, or springing an alarm ward).
 */
export function recordWitnessedCrime(args: {
  encounterId: string
  offenderId: string
  offense: CrimeOffense
  targetId?: string
  characters: readonly CrimeCharacter[]
  witnessedBy?: readonly string[]
  alertGuard?: boolean
  lighting?: Lighting
  crime?: Partial<CrimeRuntimeState>
  worldState?: Partial<WorldState>
  round?: number
  severity?: "petty" | "major"
  factionId?: string
  note?: string
}): {
  crime: CrimeRuntimeState
  worldState: WorldState
  incident?: CrimeIncident
  facts: string[]
  beats: StoryBeat[]
} {
  const crime = normalizeCrimeState(args.crime)
  const worldState = normalizeWorldState(args.worldState)
  const actor = args.characters.find((c) => c.id === args.offenderId)
  if (!actor) return { crime, worldState, facts: [], beats: [] }

  const candidateNpcs = args.characters.filter((c) => {
    if (!alertNpc(c)) return false
    if (args.witnessedBy?.length) return args.witnessedBy.includes(c.id)
    return true
  })
  const witnesses = candidateNpcs.filter((npc) => args.alertGuard || canSee(npc, actor, args.characters, args.lighting))
  if (!witnesses.length && !args.alertGuard) return { crime, worldState, facts: [], beats: [] }

  const severity = args.severity ?? (args.offense === "tampering" || args.alertGuard ? "major" : "petty")
  const fineCp = severity === "major" ? MAJOR_FINE_CP : PETTY_FINE_CP
  const incident: CrimeIncident = {
    id: `crime-${args.encounterId}-${args.offense}-${crime.incidents.length + 1}`,
    encounterId: args.encounterId,
    offenderId: actor.id,
    offense: args.offense,
    ...(args.targetId ? { targetId: args.targetId } : {}),
    witnessIds: witnesses.map((w) => w.id),
    fineCp,
    status: args.alertGuard ? "reported" : "confronted",
    ...(args.round !== undefined ? { guardArrivesRound: args.round + 1 } : {}),
    ...(args.note ? { note: args.note } : {}),
  }
  crime.incidents.push(incident)
  for (const w of witnesses) {
    worldState.attitudes[w.id] = shiftAttitude(worldState.attitudes[w.id], "down")
  }
  if (args.factionId) {
    worldState.factions[args.factionId] = clampFaction((worldState.factions[args.factionId] ?? 0) - 10)
  }
  const text = witnesses.length
    ? `Witness alert: ${listed(witnesses.map((w) => w.name))} ${witnesses.length === 1 ? "sees" : "see"} ${actor.name} (${args.offense}) and ${witnesses.length === 1 ? "calls" : "call"} the guard!`
    : `Alarm raised: the noise alerts the guards, who are closing in!`
  const beats: StoryBeat[] = [
    { kind: "feature", by: { step: "roll", character: actor.id }, character: witnesses[0]?.id ?? actor.id, name: "Alarm", text, target: actor.id },
  ]
  return { crime, worldState, incident, facts: [text], beats }
}

export type CrimeResolutionResult =
  | { ok: false; reason: string }
  | {
      ok: true
      sheet: Sheet
      partyPack?: PartyPack
      crime: CrimeRuntimeState
      fact: string
      transitionTo?: string
    }

/**
 * Deterministic resolution when caught by watch/guards:
 * - `pay-fine`: deducts `fineCp` from hero or Party Pack copper, confiscates stolen pocket item if carried, clears incident.
 * - `bribe`: deducts `bribeCp` (half fine on passed Persuasion or full fine outright), clears incident as `"bribed"`.
 * - `talk-down`: requires Persuasion/Deception success against DC 15 (petty) / DC 18 (major); clears incident as `"talked-down"`.
 * - `surrender`: sets incident to `"jailed"`, records `returnEncounterId`, and transitions to `jailEncounterId` (e.g. `kordavos-watchhouse-cell`).
 * - `post-bail`: pays bail from the watchhouse cell, clears `"jailed"` status to `"fined"`, and transitions back to `returnEncounterId`.
 */
export function resolveCrimeResponse(args: {
  incidentId?: string
  action: "pay-fine" | "bribe" | "talk-down" | "surrender" | "post-bail"
  sheet: Sheet
  partyPack?: PartyPack
  payFrom?: "hero" | "party"
  crime?: Partial<CrimeRuntimeState>
  rollSuccess?: boolean
  bribeDiscount?: boolean
  jailEncounterId?: string
  currentEncounterId?: string
}): CrimeResolutionResult {
  const crime = normalizeCrimeState(args.crime)
  // Bail frees one who is held. Everything else answers the watch while the crime is still open. One already settled is
  // never settled, or paid for, again.
  const answerable = (status: CrimeIncident["status"]) => (args.action === "post-bail" ? status === "jailed" : status === "reported" || status === "confronted")
  const idx = crime.incidents.findIndex((i) => answerable(i.status) && (!args.incidentId || i.id === args.incidentId))
  if (idx < 0) return { ok: false, reason: "No active crime incident to resolve." }
  const incident = crime.incidents[idx]
  const payFrom = args.payFrom ?? "hero"

  const deductCopper = (amountCp: number): { ok: true; sheet: Sheet; partyPack?: PartyPack } | { ok: false; reason: string } => {
    if (payFrom === "party") {
      const pack = args.partyPack ?? { copper: 0, gear: [], items: [] }
      if (pack.copper < amountCp) return { ok: false, reason: `Not enough coin in Party Pack (need ${formatCopper(amountCp)}, have ${formatCopper(pack.copper)}).` }
      return { ok: true, sheet: args.sheet, partyPack: { ...pack, copper: pack.copper - amountCp } }
    }
    const have = args.sheet.copper ?? 0
    if (have < amountCp) return { ok: false, reason: `Not enough coin (need ${formatCopper(amountCp)}, have ${formatCopper(have)}).` }
    return { ok: true, sheet: { ...args.sheet, copper: have - amountCp }, partyPack: args.partyPack }
  }

  if (args.action === "pay-fine" || args.action === "post-bail") {
    const paid = deductCopper(incident.fineCp)
    if (!paid.ok) return paid
    const nextSheet = incident.pocketId ? removePocketFromSheet(paid.sheet, incident.pocketId) : paid.sheet
    crime.incidents[idx] = { ...incident, status: "fined" }
    const returnTo = args.action === "post-bail" ? crime.returnEncounterId : undefined
    if (returnTo) delete crime.returnEncounterId
    return {
      ok: true,
      sheet: nextSheet,
      partyPack: paid.partyPack,
      crime,
      fact:
        args.action === "post-bail"
          ? `Bail paid (${formatCopper(incident.fineCp)}); the watch releases the party.`
          : `Fine paid (${formatCopper(incident.fineCp)})${incident.pocketId ? " and the stolen item is confiscated" : ""}; the watch stands down.`,
      ...(returnTo ? { transitionTo: returnTo } : {}),
    }
  }

  if (args.action === "bribe") {
    const bribeCp = args.bribeDiscount ? Math.max(100, Math.floor(incident.fineCp / 2)) : incident.fineCp
    const paid = deductCopper(bribeCp)
    if (!paid.ok) return paid
    crime.incidents[idx] = { ...incident, status: "bribed" }
    return {
      ok: true,
      sheet: paid.sheet,
      partyPack: paid.partyPack,
      crime,
      fact: `A quiet bribe of ${formatCopper(bribeCp)} changes hands, and the guard looks the other way.`,
    }
  }

  if (args.action === "talk-down") {
    if (!args.rollSuccess) {
      return { ok: false, reason: "The guard does not buy the excuse." }
    }
    crime.incidents[idx] = { ...incident, status: "talked-down" }
    return {
      ok: true,
      sheet: args.sheet,
      partyPack: args.partyPack,
      crime,
      fact: "Silver-tongued diplomacy cools tempers; the watch lets it go with a stern warning.",
    }
  }

  // surrender -> jailed
  const nextSheet = incident.pocketId ? removePocketFromSheet(args.sheet, incident.pocketId) : args.sheet
  crime.incidents[idx] = { ...incident, status: "jailed" }
  if (args.currentEncounterId) crime.returnEncounterId = args.currentEncounterId
  return {
    ok: true,
    sheet: nextSheet,
    partyPack: args.partyPack,
    crime,
    fact: "The watch takes the offender into custody and locks them in the watchhouse cell.",
    ...(args.jailEncounterId ? { transitionTo: args.jailEncounterId } : {}),
  }
}

/** Prompt block listing pickpocketable carried items on present NPCs. */
export function pocketsWords(
  encounterId: string,
  encounter: EncounterHazards | undefined,
  state: Partial<HazardRuntimeState> | undefined,
  present: readonly CrimeCharacter[],
  worldState?: Partial<WorldState>
): string {
  const active = activePocketsOf(encounterId, encounter, state, present, worldState)
  if (!active.length) return ""
  const nameOf = (id: string) => present.find((c) => c.id === id)?.name ?? id
  const lines = active.map(
    (p) => `- Pocket "${p.id}" on ${p.npcId} (${nameOf(p.npcId)}): ${p.name}${p.copper ? ` (${formatCopper(p.copper)})` : ""}${p.keyForLockId ? ` [key for lock "${p.keyForLockId}"]` : ""} (${p.severity}).`
  )
  return `CARRIED NPC POCKETS (pickpocketable with Sleight of Hand):\n${lines.join("\n")}`
}
