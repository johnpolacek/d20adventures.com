import type { StoryBeat } from "../story/beats"
import type { SharedTranscriptV1 } from "./schema"

/**
 * Shape matching apps/desktop/scripts/round-sample.ts `SampledRound` so opted-in transcripts can be exported offline
 * for human review or manual `scene-judge` / `failure-sample` / `judge-labels` workflows without regex parsing.
 */
export type EvalSampledRound = {
  id: string
  adventure: string
  save: string
  order: number
  encounterId: string
  sceneRound?: number
  kind: "combat" | "social" | "exploration"
  story: StoryBeat[]
  characters: Array<{
    id: string
    name: string
    type: "pc" | "npc"
    controlledBy?: "ai"
  }>
  before?: StoryBeat[]
  scene?: string
}

/**
 * Shape matching packages/bench/src/details.ts `TranscriptEntry` so shared solo sessions can be compared side-by-side
 * with D20 Bench playthroughs without maintaining a separate text log parser.
 */
export type BenchTranscriptEntry =
  | { t: "turn"; n: number; encounter: string }
  | { t: "command"; kind: string; who?: string; text?: string; d20?: number; seconds: number; beats?: number; failed?: boolean }
  | { t: "beat"; kind: string; who?: string; text: string }
  | { t: "note"; text: string }

function roundKind(mode: "exploration" | "combat" | undefined, story: StoryBeat[]): "combat" | "social" | "exploration" {
  if (mode === "combat") return "combat"
  if (story.some((b) => b.kind === "roll" && Boolean(b.attack))) return "combat"
  if (story.some((b) => b.kind === "line" && !b.spell)) return "social"
  return "exploration"
}

export function transcriptToSampledRounds(transcript: SharedTranscriptV1): EvalSampledRound[] {
  const ordered = [...transcript.rounds].sort((a, b) => a.order - b.order)
  const chars = transcript.characters.map((c) => ({
    id: c.id,
    name: c.name,
    type: c.type,
    ...(c.controlledBy ? { controlledBy: c.controlledBy } : {}),
  }))

  let prevEncounter: string | null = null
  let prevStory: StoryBeat[] | undefined
  let sceneRound = 0

  return ordered.map((round) => {
    if (round.encounterId === prevEncounter) {
      sceneRound++
    } else {
      sceneRound = 1
      prevStory = undefined
    }
    const sampled: EvalSampledRound = {
      id: `${transcript.sessionId}:r${round.order}`,
      adventure: transcript.adventureId,
      save: transcript.saveId,
      order: round.order,
      encounterId: round.encounterId,
      sceneRound: round.sceneRound ?? sceneRound,
      kind: roundKind(round.mode, round.story),
      story: round.story,
      characters: chars,
      ...(prevStory && prevStory.length > 0 ? { before: prevStory } : {}),
      ...(round.encounterTitle ? { scene: round.encounterTitle } : {}),
    }
    prevEncounter = round.encounterId
    prevStory = round.story
    return sampled
  })
}

export function transcriptToBenchEntries(transcript: SharedTranscriptV1): BenchTranscriptEntry[] {
  const names = new Map(transcript.characters.map((c) => [c.id, c.name]))
  const nameOf = (id: string | undefined) => (id ? names.get(id) ?? id : undefined)
  const ordered = [...transcript.rounds].sort((a, b) => a.order - b.order)
  const entries: BenchTranscriptEntry[] = []
  const errorsByRound = new Map<number, NonNullable<SharedTranscriptV1["errorMarkers"]>>()
  for (const marker of transcript.errorMarkers ?? []) {
    if (marker.roundOrder !== undefined) {
      const list = errorsByRound.get(marker.roundOrder) ?? []
      list.push(marker)
      errorsByRound.set(marker.roundOrder, list)
    }
  }

  for (const round of ordered) {
    entries.push({ t: "turn", n: round.order, encounter: round.encounterId })
    const seconds = round.gmLatencyMs !== undefined ? Math.round((round.gmLatencyMs / 1000) * 10) / 10 : 0
    for (const beat of round.story) {
      if (beat.kind === "reply") {
        entries.push({
          t: "command",
          kind: "reply",
          who: nameOf(beat.character),
          text: beat.text,
          seconds,
        })
        continue
      }
      if (beat.kind === "roll") {
        entries.push({
          t: "beat",
          kind: "roll",
          who: beat.name || nameOf(beat.character),
          text: `${beat.check}: ${beat.total} vs ${beat.dc} (${beat.success ? "success" : "failure"})`,
        })
        continue
      }
      if (beat.kind === "line") {
        entries.push({ t: "beat", kind: "line", who: nameOf(beat.speaker), text: beat.text })
        continue
      }
      if (beat.kind === "action") {
        entries.push({ t: "beat", kind: "action", who: nameOf(beat.actor), text: beat.text })
        continue
      }
      if (beat.kind === "narration") {
        entries.push({ t: "beat", kind: "narration", text: beat.text })
        continue
      }
      if (beat.kind === "feature") {
        entries.push({ t: "beat", kind: "feature", who: nameOf(beat.character), text: `${beat.name}: ${beat.text}` })
      }
    }
    for (const marker of errorsByRound.get(round.order) ?? []) {
      entries.push({ t: "note", text: `[${marker.category}:${marker.code}] ${marker.message}` })
    }
  }
  return entries
}

export type RegressionScenarioFixture = {
  schemaVersion: 1
  source: "playtesting_redacted"
  adventureId: string
  settingId: string
  difficulty?: string
  provider: string
  model?: string
  effort?: string
  outcome: SharedTranscriptV1["outcome"]
  characters: SharedTranscriptV1["characters"]
  rounds: EvalSampledRound[]
  errorMarkers: NonNullable<SharedTranscriptV1["errorMarkers"]>
}

/**
 * Strips installation/session/save identifiers and replaces PC display names with neutral aliases (`Hero 1`, `Hero 2`)
 * so an interesting failure can be turned into a committed regression fixture without keeping identifying metadata.
 */
export function sanitizeTranscriptForRegression(transcript: SharedTranscriptV1): RegressionScenarioFixture {
  const pcAliases = new Map<string, { alias: string; original: string }>()
  let pcCount = 0
  const characters = transcript.characters.map((char) => {
    if (char.type !== "pc") return char
    pcCount++
    const alias = `Hero ${pcCount}`
    pcAliases.set(char.id, { alias, original: char.name })
    return { ...char, name: alias }
  })

  const replaceNames = (text: string) => {
    let out = text
    for (const { original, alias } of pcAliases.values()) {
      if (original.length < 2) continue
      const escaped = original.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
      out = out.replace(new RegExp(`\\b${escaped}\\b`, "g"), alias)
    }
    return out
  }

  const redactedTranscript: SharedTranscriptV1 = {
    ...transcript,
    sessionId: "redacted-session",
    installationId: "redacted-install",
    saveId: "redacted-save",
    characters,
    rounds: transcript.rounds.map((round) => ({
      ...round,
      startedAt: undefined,
      completedAt: undefined,
      story: round.story.map((beat) => {
        if (beat.kind === "narration" || beat.kind === "action" || beat.kind === "line" || beat.kind === "reply") {
          return { ...beat, text: replaceNames(beat.text) }
        }
        if (beat.kind === "feature") {
          return { ...beat, text: replaceNames(beat.text) }
        }
        if (beat.kind === "roll") {
          const alias = pcAliases.get(beat.character)?.alias
          return alias ? { ...beat, name: alias } : beat
        }
        return beat
      }),
    })),
  }

  return {
    schemaVersion: 1,
    source: "playtesting_redacted",
    adventureId: transcript.adventureId,
    settingId: transcript.settingId,
    ...(transcript.difficulty ? { difficulty: transcript.difficulty } : {}),
    provider: transcript.provider,
    ...(transcript.model ? { model: transcript.model } : {}),
    ...(transcript.effort ? { effort: transcript.effort } : {}),
    outcome: transcript.outcome,
    characters,
    rounds: transcriptToSampledRounds(redactedTranscript),
    errorMarkers: transcript.errorMarkers ?? [],
  }
}
