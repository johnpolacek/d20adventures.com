import { privateAudienceLabel } from "@d20/gm-core/host/private-view"
import { hitPointsOf } from "@d20/gm-core/sheet/hit-points"
import type { FeatureBeat, RollBeat, StoryBeat } from "@d20/gm-core/story/beats"
import { nameOf, storyNames, storyParagraphs } from "@d20/gm-core/story/render"
import type { Doc } from "@/convex/_generated/dataModel"

export type AdminChronicleEntry =
  | { kind: "reply"; actor: string; text: string }
  | { kind: "prose"; text: string; privateLabel?: string }
  | {
      kind: "roll"
      actor: string
      check: string
      formula: string
      target: string
      verdict: string
      success: boolean
      critical: boolean
      details: string[]
    }
  | { kind: "feature"; actor: string; name: string; text: string; details: string[] }

export type AdminRoundView = {
  id: string
  order: number
  title: string
  encounterId: string
  mode?: "exploration" | "combat"
  createdAt: number
  model?: string
  entries: AdminChronicleEntry[]
}

export type AdminSceneSection = {
  key: string
  encounterId: string
  title: string
  firstRound: number
  lastRound: number
  hadCombat: boolean
  rounds: AdminRoundView[]
}

export type AdminPartyMember = {
  id: string
  name: string
  subtitle?: string
  userId?: string
  aiControlled: boolean
  hp?: { current: number; maximum: number }
  healthPercent?: number
  status: "active" | "bloodied" | "unconscious" | "stable" | "dead" | "fled"
  conditions: string[]
  pending?: string
}

export type AdminWorldFact = {
  id: string
  text: string
  knowers: string[]
}

export type AdminAdventureSummary = {
  stats: {
    rounds: number
    scenes: number
    combatRounds: number
    playerInputs: number
    rolls: number
    rollsPassed: number
    criticalHits: number
    durationMs: number | null
    currentScene?: string
    pendingNote?: string
    models: string[]
  }
  party: AdminPartyMember[]
  scenes: AdminSceneSection[]
  world: {
    summaryMarkdown?: string
    deadNpcs: Array<{ id: string; name: string; encounter: string; round: number }>
    flags: Array<{ key: string; value: string }>
    attitudes: Array<{ name: string; attitude: string }>
    knowledge: AdminWorldFact[]
    crimes: Array<{ offender: string; offense: string; status: string; note?: string }>
  }
}

const SMALL_WORDS = new Set(["a", "an", "and", "of", "the", "to", "in", "on", "at", "by", "for"])

export function formatSlugTitle(slug: string): string {
  return slug
    .split(/[-_]+/)
    .filter(Boolean)
    .map((word, index) => (index > 0 && SMALL_WORDS.has(word) ? word : word[0].toUpperCase() + word.slice(1)))
    .join(" ")
}

export function formatDuration(ms: number | null): string {
  if (ms === null || ms < 0) return "—"
  const minutes = Math.round(ms / 60_000)
  if (minutes < 1) return "<1m"
  if (minutes < 60) return `${minutes}m`
  const hours = Math.floor(minutes / 60)
  const rem = minutes % 60
  if (hours < 24) return rem > 0 ? `${hours}h ${rem}m` : `${hours}h`
  const days = Math.floor(hours / 24)
  const remHours = hours % 24
  return remHours > 0 ? `${days}d ${remHours}h` : `${days}d`
}

function formatHarm(
  harm: RollBeat["harm"] | FeatureBeat["harm"],
  names: Record<string, string | undefined>
): string[] {
  if (!harm?.length) return []
  return harm.map((entry) => {
    const target = nameOf(names, entry.target)
    if (entry.kind === "healing") return `${target} regains ${entry.amount} HP`
    return `${target} takes ${entry.amount}${entry.type ? ` ${entry.type}` : ""} damage`
  })
}

function formatRollEntry(beat: RollBeat, names: Record<string, string | undefined>): AdminChronicleEntry {
  const critical = Boolean(beat.attack?.critical)
  const verdict = beat.deathSave?.fate
    ? beat.deathSave.fate === "revived"
      ? "Revived"
      : beat.deathSave.fate === "stable"
        ? "Stabilized"
        : "Dead"
    : beat.attack
      ? beat.success
        ? critical
          ? "Critical Hit"
          : "Hit"
        : "Miss"
      : beat.success
        ? "Success"
        : "Failure"

  const dicePart =
    beat.dice && beat.dice.length > 1
      ? `${beat.natural} (${beat.dice.join(", ")}${beat.mode ? ` · ${beat.mode === "advantage" ? "adv" : "dis"}` : ""})`
      : `${beat.natural}`
  const modPart = beat.modifier !== undefined ? ` ${beat.modifier < 0 ? "-" : "+"} ${Math.abs(beat.modifier)}` : ""
  const inspiredPart = beat.inspired ? ` + ${beat.inspired} (BI)` : ""
  const addsPart = (beat.adds ?? []).map((a) => ` ${a.amount < 0 ? "-" : "+"} ${Math.abs(a.amount)} (${a.from})`).join("")
  const formula =
    beat.modifier !== undefined || beat.inspired || (beat.adds?.length ?? 0) > 0
      ? `${dicePart}${modPart}${inspiredPart}${addsPart} = ${beat.total}`
      : `${dicePart}`

  const target = beat.attack ? `AC ${beat.dc} vs ${nameOf(names, beat.attack.target)}` : `DC ${beat.dc}`
  const details: string[] = []
  if (beat.attack && beat.success && beat.attack.taken !== undefined) {
    const types = beat.attack.damage?.map((d) => d.type).filter(Boolean) ?? []
    const typeLabel = types.length ? ` ${[...new Set(types)].join("/")}` : ""
    details.push(`${nameOf(names, beat.attack.target)} takes ${beat.attack.taken}${typeLabel} damage`)
  }
  details.push(...formatHarm(beat.harm, names))
  for (const cond of beat.conditions ?? []) {
    details.push(`${nameOf(names, cond.target)} is ${cond.ends ? "no longer " : ""}${formatSlugTitle(cond.condition)}`)
  }
  if (beat.deathSave && !beat.deathSave.fate) {
    details.push(`Death saves: ${beat.deathSave.successes} successes, ${beat.deathSave.failures} failures`)
  }

  return {
    kind: "roll",
    actor: beat.name || nameOf(names, beat.character),
    check: beat.concentration ? `Concentration (${beat.spell ?? beat.check})` : beat.check,
    formula,
    target,
    verdict,
    success: beat.success,
    critical,
    details,
  }
}

function formatPendingRoll(rollRequired: unknown): string | undefined {
  if (!rollRequired || typeof rollRequired !== "object") return undefined
  const roll = rollRequired as {
    rollType?: string
    dc?: number
    check?: { skill?: string; ability?: string }
    attack?: { target?: string; weapon?: string }
    deathSave?: boolean
  }
  if (roll.deathSave) return "Needs a Death Saving Throw"
  const label =
    roll.rollType ||
    (roll.check?.skill ? formatSlugTitle(roll.check.skill) : roll.check?.ability ? roll.check.ability.toUpperCase() : undefined) ||
    (roll.attack?.weapon ? `${formatSlugTitle(roll.attack.weapon)} attack` : undefined) ||
    "Roll"
  return typeof roll.dc === "number" ? `Waiting to roll ${label} (DC ${roll.dc})` : `Waiting to roll ${label}`
}

function describeCharacterClass(c: Doc<"turns">["characters"][number]): string | undefined {
  const sheet = c.sheet as
    | {
        level?: number
        classes?: Array<{ id?: string; level?: number }>
        class?: string
        species?: string
      }
    | undefined
  const parts: string[] = []
  const species = c.race || (sheet?.species ? formatSlugTitle(sheet.species) : undefined)
  if (species) parts.push(species)
  if (Array.isArray(sheet?.classes) && sheet.classes.length > 0) {
    parts.push(
      sheet.classes
        .filter((cls) => cls.id)
        .map((cls) => `${formatSlugTitle(cls.id!)}${cls.level ? ` ${cls.level}` : ""}`)
        .join(" / ")
    )
  } else if (sheet?.class) {
    parts.push(`${formatSlugTitle(sheet.class)}${sheet.level ? ` ${sheet.level}` : ""}`)
  } else if (c.archetype) {
    parts.push(c.archetype)
  }
  return parts.length ? parts.join(" · ") : undefined
}

export function buildAdminAdventureSummary(
  adventure: Doc<"adventures">,
  turns: readonly Doc<"turns">[]
): AdminAdventureSummary {
  const orderedTurns = [...turns].sort((a, b) => a.order - b.order)
  const allNames: Record<string, string | undefined> = {}
  for (const turn of orderedTurns) {
    Object.assign(allNames, storyNames(turn.characters))
  }

  let combatRounds = 0
  let playerInputs = 0
  let rolls = 0
  let rollsPassed = 0
  let criticalHits = 0
  const modelSet = new Set<string>()
  const scenes: AdminSceneSection[] = []

  for (const turn of orderedTurns) {
    if (turn.mode === "combat") combatRounds++
    if (turn.generatedBy?.model) modelSet.add(turn.generatedBy.model)

    const turnNames = { ...allNames, ...storyNames(turn.characters) }
    const entries: AdminChronicleEntry[] = []
    const beats = (turn.story ?? []) as StoryBeat[]

    if (beats.length > 0) {
      for (const paragraph of storyParagraphs(beats)) {
        const first = paragraph.beats[0]
        if (!first) continue
        if (first.kind === "reply") {
          playerInputs++
          entries.push({
            kind: "reply",
            actor: nameOf(turnNames, first.character),
            text: first.text,
          })
          continue
        }
        if (first.kind === "roll") {
          rolls++
          if (first.success) rollsPassed++
          if (first.attack?.critical) criticalHits++
          entries.push(formatRollEntry(first, turnNames))
          continue
        }
        if (first.kind === "feature") {
          entries.push({
            kind: "feature",
            actor: nameOf(turnNames, first.character),
            name: first.name,
            text: first.text,
            details: formatHarm(first.harm, turnNames),
          })
          continue
        }
        if (paragraph.text.trim()) {
          const privateLabel = privateAudienceLabel(paragraph.beats, turnNames)
          entries.push({
            kind: "prose",
            text: paragraph.text,
            ...(privateLabel ? { privateLabel } : {}),
          })
        }
      }
    } else {
      const legacyNarrative = (turn as { narrative?: string }).narrative
      if (typeof legacyNarrative === "string" && legacyNarrative.trim()) {
        for (const chunk of legacyNarrative.split(/\n{2,}/).map((s) => s.trim()).filter(Boolean)) {
          entries.push({ kind: "prose", text: chunk })
        }
      }
    }

    const roundView: AdminRoundView = {
      id: turn._id,
      order: turn.order,
      title: turn.title || formatSlugTitle(turn.encounterId),
      encounterId: turn.encounterId,
      mode: turn.mode,
      createdAt: turn.createdAt,
      model: turn.generatedBy?.model,
      entries,
    }

    const lastScene = scenes[scenes.length - 1]
    if (lastScene && lastScene.encounterId === turn.encounterId) {
      lastScene.lastRound = turn.order
      lastScene.hadCombat = lastScene.hadCombat || turn.mode === "combat"
      lastScene.rounds.push(roundView)
    } else {
      scenes.push({
        key: `${turn.encounterId}-${turn.order}`,
        encounterId: turn.encounterId,
        title: turn.title || formatSlugTitle(turn.encounterId),
        firstRound: turn.order,
        lastRound: turn.order,
        hadCombat: turn.mode === "combat",
        rounds: [roundView],
      })
    }
  }

  const latestTurn = orderedTurns[orderedTurns.length - 1]
  const party: AdminPartyMember[] = latestTurn
    ? latestTurn.characters
        .filter((c) => c.type === "pc")
        .map((c) => {
          const hp = hitPointsOf({
            name: c.name,
            type: c.type,
            sheet: c.sheet,
            statBlock: c.statBlock,
            hitPoints: c.hitPoints,
            healthPercent: c.healthPercent,
          })
          const conditions = (c.conditions ?? []).map((cond) => formatSlugTitle(cond.id))
          let status: AdminPartyMember["status"] = "active"
          if (c.dead) status = "dead"
          else if (c.fled) status = "fled"
          else if (hp && hp.current === 0) status = c.deathSaves?.stable ? "stable" : "unconscious"
          else if (c.healthPercent === 0) status = c.deathSaves?.stable ? "stable" : "unconscious"
          else if (hp && hp.current * 2 <= hp.maximum) status = "bloodied"
          else if (!hp && typeof c.healthPercent === "number" && c.healthPercent <= 50) status = "bloodied"

          return {
            id: c.id,
            name: c.name,
            subtitle: describeCharacterClass(c),
            userId: c.userId,
            aiControlled: c.controlledBy === "ai",
            hp,
            healthPercent: c.healthPercent,
            status,
            conditions,
            pending: formatPendingRoll(c.rollRequired),
          }
        })
    : (adventure.players ?? []).map((p) => {
        const shortId = p.characterId.split("/").pop()?.replace(/\.json$/i, "") ?? p.characterId
        return {
          id: p.characterId,
          name: formatSlugTitle(shortId),
          userId: p.userId,
          aiControlled: p.controlledBy === "ai",
          status: "active" as const,
          conditions: [],
        }
      })

  const pendingMember = party.find((m) => m.pending)
  let pendingNote: string | undefined
  if (adventure.status !== "completed") {
    if (pendingMember?.pending) {
      pendingNote = `${pendingMember.name}: ${pendingMember.pending}`
    } else if (latestTurn) {
      const waitingPc = latestTurn.characters.find((c) => c.type === "pc" && c.controlledBy !== "ai" && !c.isComplete && !c.dead && !c.fled)
      if (waitingPc) pendingNote = `Waiting on ${waitingPc.name}`
    } else {
      pendingNote = "Waiting in lobby (not started)"
    }
  }

  const endTimestamp = adventure.endedAt ?? latestTurn?.updatedAt ?? latestTurn?.createdAt ?? adventure.updatedAt
  const durationMs =
    typeof adventure.startedAt === "number" && typeof endTimestamp === "number" && endTimestamp >= adventure.startedAt
      ? endTimestamp - adventure.startedAt
      : null

  const worldState = adventure.worldState
  const deadNpcs = Object.entries(worldState?.deadNpcs ?? {}).map(([id, info]) => ({
    id,
    name: info.name ?? nameOf(allNames, id),
    encounter: formatSlugTitle(info.atEncounterId),
    round: info.round,
  }))
  const flags = Object.entries(worldState?.flags ?? {}).map(([key, value]) => ({
    key: formatSlugTitle(key),
    value: String(value),
  }))
  const attitudes = Object.entries(worldState?.attitudes ?? {}).map(([id, attitude]) => ({
    name: nameOf(allNames, id),
    attitude: formatSlugTitle(attitude),
  }))
  const knowledge: AdminWorldFact[] = (adventure.knowledge ?? []).map((fact) => ({
    id: fact.id,
    text: fact.text,
    knowers: (fact.knownBy ?? []).map((id) => nameOf(allNames, id)),
  }))
  const crimes = (adventure.crime?.incidents ?? []).map((incident) => ({
    offender: nameOf(allNames, incident.offenderId),
    offense: formatSlugTitle(incident.offense),
    status: formatSlugTitle(incident.status),
    note: incident.note,
  }))

  return {
    stats: {
      rounds: orderedTurns.length,
      scenes: new Set(orderedTurns.map((t) => t.encounterId)).size,
      combatRounds,
      playerInputs,
      rolls,
      rollsPassed,
      criticalHits,
      durationMs,
      currentScene: latestTurn ? latestTurn.title || formatSlugTitle(latestTurn.encounterId) : undefined,
      pendingNote,
      models: [...modelSet],
    },
    party,
    scenes,
    world: {
      summaryMarkdown: adventure.adventureSummaryMarkdown?.trim() || undefined,
      deadNpcs,
      flags,
      attitudes,
      knowledge,
      crimes,
    },
  }
}
