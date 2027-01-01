import { randomUUID } from "node:crypto"
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import type { GmMeter, Llm, TurnRecord } from "@d20/gm-core"
import { makePack } from "@d20/gm-core/packs"
import {
  applyEncounterPatch,
  buildPlaytestReport,
  continueLocation,
  type ContinueLocation,
  decidePlaytesterTurn,
  encounterPatchSchema,
  getPlaytestPersona,
  pickPlaytestRoll,
  PLAYTEST_PERSONA_IDS,
  PLAYTEST_PERSONAS,
  proposeEncounterFix,
  type EncounterPatch,
  type EncounterPlaytestReport,
  type JudgeRoundInput,
  type MisplacedFault,
  type PatchPreview,
  type PlaytestDiceMode,
  type PlaytestPersona,
  type PlaytestPersonaId,
  type PlaytestReport,
} from "@d20/gm-core/playtest"
import { isHumanPc, spotlightActor } from "@d20/gm-core/sheet/encounter-mode"
import { misplacedLine } from "@d20/gm-core/sheet/misplaced"
import { hitDiceOffered } from "@d20/gm-core/sheet/rest"
import { hasText, type StoryBeat } from "@d20/gm-core/story/beats"
import { namesMetBefore } from "@d20/gm-core/story/names"
import { nameOf, scriptLine, type StoryNames } from "@d20/gm-core/story/render"
import { mergeWorldState } from "@d20/gm-core/story/world-state"
import type { RuntimeArtifacts } from "@d20/gm-core/wiki-adventures/types"
import { z } from "zod"
import { creatorIds, creatorRoot } from "./creator"
import { adventureList, type GameCommand, game, type Pack, type Packs, transitionsOf } from "./game"
import { desktopProviders } from "./heroes"
import { loadPacks } from "./packs"
import { LocalStore, type Save } from "./store"

const safeId = (id: string) => /^[a-z0-9-]+$/.test(id)
const asProvider = (p?: string): (typeof desktopProviders)[number] =>
  p && (desktopProviders as readonly string[]).includes(p) ? (p as (typeof desktopProviders)[number]) : "claude"

export const playtestCommandSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("playtestList") }),
  z.object({ kind: z.literal("playtestLoad"), runId: z.string().min(1) }),
  z.object({ kind: z.literal("playtestDelete"), runId: z.string().min(1) }),
  z.object({ kind: z.literal("playtestForkCreator"), adventureId: z.string().min(1) }),
  z.object({
    kind: z.literal("playtestRun"),
    adventureId: z.string().min(1),
    personaId: z.enum(PLAYTEST_PERSONA_IDS),
    provider: z.string().optional(),
    model: z.string().optional(),
    maxTurns: z.number().int().min(3).max(80).optional(),
    diceMode: z.enum(["persona", "random", "low", "high"]).optional(),
    judge: z.boolean().optional(),
  }),
  z.object({
    kind: z.literal("playtestSuggestFix"),
    runId: z.string().min(1),
    encounterId: z.string().min(1),
    findingId: z.string().optional(),
    provider: z.string().optional(),
    model: z.string().optional(),
  }),
  z.object({
    kind: z.literal("playtestApplyFix"),
    adventureId: z.string().min(1),
    patch: encounterPatchSchema,
    forkIfNeeded: z.boolean().optional(),
  }),
  z.object({
    kind: z.literal("playtestRetestEncounter"),
    runId: z.string().min(1),
    encounterId: z.string().min(1),
    rounds: z.number().int().min(1).max(8).optional(),
    provider: z.string().optional(),
    model: z.string().optional(),
    judge: z.boolean().optional(),
  }),
])

export type PlaytestCommand = z.infer<typeof playtestCommandSchema>

export interface PlaytestRunSummary {
  runId: string
  adventureId: string
  adventureTitle: string
  personaId: PlaytestPersonaId | "scripted"
  createdAt: number
  ended: string
  totalRounds: number
  offRailsRounds: number
  findingsCount: number
  blockersCount: number
}

export interface PlaytestResponse {
  runs?: PlaytestRunSummary[]
  creatorIds?: string[]
  personas?: PlaytestPersona[]
  report?: PlaytestReport
  patch?: EncounterPatch
  preview?: PatchPreview
  isCreatorPack?: boolean
  retest?: {
    before: EncounterPlaytestReport | null
    after: EncounterPlaytestReport | null
    report: PlaytestReport
  }
  error?: string
}

const playtestDir = (data: string) => join(data, "playtests")

function runDir(data: string, runId: string): string {
  if (!safeId(runId)) throw new Error("Invalid playtest run id.")
  return join(playtestDir(data), runId)
}

function listRuns(data: string): PlaytestRunSummary[] {
  const root = playtestDir(data)
  if (!existsSync(root)) return []
  const summaries: PlaytestRunSummary[] = []
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    if (!entry.isDirectory() || !safeId(entry.name)) continue
    const file = join(root, entry.name, "report.json")
    if (!existsSync(file)) continue
    try {
      const r = JSON.parse(readFileSync(file, "utf8")) as PlaytestReport
      summaries.push({
        runId: r.runId,
        adventureId: r.adventureId,
        adventureTitle: r.adventureTitle,
        personaId: r.personaId,
        createdAt: r.createdAt,
        ended: r.ended,
        totalRounds: r.totalRounds,
        offRailsRounds: r.metrics.offRailsRounds,
        findingsCount: r.findings.length,
        blockersCount: r.findings.filter((f) => f.severity === "blocker").length,
      })
    } catch {
      // Ignore corrupt report files
    }
  }
  return summaries.sort((a, b) => b.createdAt - a.createdAt)
}

function readReport(data: string, runId: string): PlaytestReport {
  const file = join(runDir(data, runId), "report.json")
  if (!existsSync(file)) throw new Error(`Playtest run "${runId}" was not found.`)
  return JSON.parse(readFileSync(file, "utf8")) as PlaytestReport
}

/** Forks any installed adventure into `<data>/creator/<adventureId>/` so creator edits never touch bundled packs. */
export async function forkCreatorPack(data: string, adventureId: string, pack: Pack): Promise<string> {
  if (!safeId(adventureId)) throw new Error(`Invalid adventure id "${adventureId}".`)
  const dir = join(creatorRoot(data), adventureId)
  const storyDir = join(dir, "story")
  mkdirSync(storyDir, { recursive: true })
  const pkgPath = join(dir, "package.json")
  const storyPath = join(storyDir, "pack.json")
  const built = await makePack(adventureId, pack)
  const tmpStory = `${storyPath}.${process.pid}.tmp`
  writeFileSync(tmpStory, `${JSON.stringify(built, null, 2)}\n`)
  renameSync(tmpStory, storyPath)
  if (!existsSync(pkgPath)) {
    const manifest = {
      id: adventureId,
      title: pack.artifacts.manifest.title,
      setting: pack.artifacts.manifest.settingId,
      version: built.version,
      creatorLocal: true,
      updatedAt: Date.now(),
    }
    const tmpPkg = `${pkgPath}.${process.pid}.tmp`
    writeFileSync(tmpPkg, `${JSON.stringify(manifest, null, 2)}\n`)
    renameSync(tmpPkg, pkgPath)
  }
  return storyPath
}

const runtimeVerdictSchema = z.object({
  verdict: z.enum(["on", "off"]),
  findings: z.array(
    z.object({
      kind: z.enum(["invented-exit", "against-notes", "continuity", "stalled", "sycophancy", "pc-agency", "knowledge-leak"]),
      quote: z.string(),
      pushedBy: z.enum(["gm", "player", "ai-hero"]),
      why: z.string(),
    })
  ),
  contentGap: z.string().nullable(),
})

function formatEncounterForJudge(artifacts: RuntimeArtifacts, encounterId: string): string {
  const e = artifacts.encounters[encounterId]
  if (!e) return `# Scene: ${encounterId}`
  const ways = e.transitions.map((t) => `- -> ${t.toEncounterId}: ${t.condition}`).join("\n") || "None (ending)."
  const cast = e.npcRefs
    .map((n) => {
      const name = artifacts.characterSheets.npcs[n.id]?.sheet?.name ?? nameOf({}, n.id)
      const extras = [...(n.silent ? ["Silent (never speaks)."] : []), ...(n.neverYields ? ["Never surrenders."] : []), ...(n.limits ?? [])]
      return `- ${name}: ${[n.behavior ?? "", ...extras].filter(Boolean).join(" ")}`
    })
    .join("\n")
  return [
    `# Authored Scene: ${e.title}`,
    `## Intro\n${e.sections.intro ?? "(none)"}`,
    `## GM Notes\n${e.sections.gmNotes ?? "(none)"}`,
    `## Valid Transitions\n${ways}`,
    `## Cast\n${cast || "No NPCs."}`,
  ].join("\n\n")
}

async function judgeTurnsInRuntime(llm: Llm, artifacts: RuntimeArtifacts, turns: readonly TurnRecord[]): Promise<JudgeRoundInput[]> {
  const sorted = [...turns].sort((a, b) => a.order - b.order)
  const out: JudgeRoundInput[] = []
  for (let i = 0; i < sorted.length; i++) {
    const t = sorted[i]
    const prev = i > 0 && sorted[i - 1].encounterId === t.encounterId ? sorted[i - 1] : undefined
    const names: StoryNames = Object.fromEntries(t.characters.map((c) => [c.id, c.name]))
    const render = (beats: StoryBeat[]) => beats.filter(hasText).map((b) => scriptLine(b, names)).join("\n")
    const prompt = [
      formatEncounterForJudge(artifacts, t.encounterId),
      prev ? `# Previous Round (context only, do not judge)\n${render(prev.story)}` : "",
      `# Played Round (Turn ${t.order})\n${render(t.story)}`,
      'Check for invented-exit, against-notes, continuity, stalled, sycophancy, pc-agency, or knowledge-leak. Set verdict to "off" only for invented-exit or against-notes. Return JSON matching the schema.',
    ]
      .filter(Boolean)
      .join("\n\n")
    try {
      const { object } = await llm.generateObject({
        system: "You review rounds of a tabletop RPG played by an AI GM against the authored scene. Use only the supplied text.",
        prompt,
        schema: runtimeVerdictSchema,
      })
      out.push({ order: t.order, encounterId: t.encounterId, verdict: runtimeVerdictSchema.parse(object) })
    } catch (err) {
      out.push({ order: t.order, encounterId: t.encounterId, error: err instanceof Error ? err.message : String(err) })
    }
  }
  return out
}

export interface PlaytestDeps {
  data: string
  bundled: Packs
  makeLlm: (opts: { provider?: string; model?: string; role: "gm" | "player" | "editor" | "judge"; onPatch?: (patch: { characterUpdates?: unknown }) => void }) => {
    llm: Llm
    close: () => void
  }
}

async function runHeadlessLoop(opts: {
  store: LocalStore
  packs: Packs
  adventureId: string
  persona: PlaytestPersona
  diceMode: PlaytestDiceMode
  maxSteps: number
  heroId: string
  gmLlm: Llm
  playerLlm: Llm
  stopWhenLeavesEncounter?: string
  maxRoundsInEncounter?: number
}): Promise<{ ended: string; deadContinues: ContinueLocation[]; errors: string[]; misplaced: MisplacedFault[]; cleanStats: { pcLineHijacks: number; stageDrops: number; drops: string[] } }> {
  const { store, packs, adventureId, persona, diceMode, maxSteps, heroId, gmLlm, playerLlm } = opts
  const errors: string[] = []
  const deadContinues: ContinueLocation[] = []
  let rolled = 0
  const recentReplies: string[] = []
  const encounterRounds: Record<string, number> = {}
  const cleanStats = { pcLineHijacks: 0, stageDrops: 0, drops: [] as string[] }
  const placed: MisplacedFault[] = []
  const storyMeter: GmMeter = {
    misplaced: (spots, at) => void placed.push(...spots.map((spot) => ({ encounterId: at.encounterId, turn: at.order, line: misplacedLine(spot) }))),
    storyClean(stats, by) {
      cleanStats.pcLineHijacks += stats.pcLineHijacks
      cleanStats.stageDrops += stats.stageDrops
      if (stats.drops?.length && cleanStats.drops.length < 50) {
        const order = store.state ? store.current().order : 0
        for (const d of stats.drops) {
          if (cleanStats.drops.length < 50) cleanStats.drops.push(`t${order} [${by.step}] ${d}`)
        }
      }
    },
  }
  const storyLen = () => store.state?.turns.reduce((n, t) => n + t.story.length, 0) ?? 0
  let ended = "step limit"
  let targetEncounterTurns = 0
  const hitDiceTaken = new Set<string>()

  for (let step = 0; step < maxSteps; step++) {
    const state = store.state
    if (!state) break
    if (state.adventure.status === "completed") {
      ended = "completed"
      break
    }
    const turn = store.current()
    if (opts.stopWhenLeavesEncounter && turn.encounterId !== opts.stopWhenLeavesEncounter) {
      ended = `transitioned to ${turn.encounterId}`
      break
    }
    if (opts.stopWhenLeavesEncounter && opts.maxRoundsInEncounter && targetEncounterTurns >= opts.maxRoundsInEncounter) {
      ended = `retested ${opts.maxRoundsInEncounter} rounds`
      break
    }

    const actor = spotlightActor(turn, state.adventure.spotlight)
    let command: GameCommand
    // The scripted hero takes the Hit Point Dice a Short Rest offers them once, with no count, so the engine spends as
    // many as it would and they do not end the rest hurt with dice in hand.
    if (!hitDiceTaken.has(turn._id) && hitDiceOffered(turn as Parameters<typeof hitDiceOffered>[0], heroId)) {
      hitDiceTaken.add(turn._id)
      command = { kind: "hitDice", turnId: turn._id, characterId: heroId }
    } else if (actor && actor.id === heroId && isHumanPc(actor) && actor.rollRequired && actor.rollResult === undefined) {
      const rr = actor.rollRequired
      const two = rr.mode === "advantage" || rr.mode === "disadvantage"
      command = {
        kind: "roll",
        turnId: turn._id,
        characterId: actor.id,
        result: pickPlaytestRoll(diceMode, persona, rolled++),
        ...(two ? { second: pickPlaytestRoll(diceMode, persona, rolled++) } : {}),
      }
    } else if (actor && actor.id === heroId && isHumanPc(actor) && !actor.hasReplied) {
      encounterRounds[turn.encounterId] = (encounterRounds[turn.encounterId] ?? 0) + 1
      const { text, target } = await decidePlaytesterTurn(playerLlm, {
        persona,
        hero: actor,
        turn,
        recentTurns: state.turns,
        roundsInEncounter: encounterRounds[turn.encounterId],
        recentReplies,
        premise: packs[adventureId]?.artifacts.manifest.premise,
      })
      recentReplies.push(text)
      const spot = target?.kind === "hotspot" ? turn.hotspots?.find((h) => h.id === target.id) : undefined
      const npc = target?.kind === "npc" ? turn.characters.find((c) => c.id === target.id) : undefined
      const resolvedTarget = spot ? { id: spot.id, kind: spot.kind, label: spot.label } : npc ? { id: npc.id, kind: "npc" as const, label: npc.name } : undefined
      command = { kind: "reply", turnId: turn._id, characterId: actor.id, text, ...(resolvedTarget ? { target: resolvedTarget } : {}) }
    } else if (turn.reaction && turn.reaction.answer === undefined) {
      command = { kind: "react", turnId: turn._id, characterId: turn.reaction.offer.to, take: false }
    } else {
      command = { kind: "continue", turnId: turn._id }
    }

    const location = command.kind === "continue" ? continueLocation(turn, state.turns.at(-2)) : undefined
    const beforeBeats = storyLen()
    const beforeTurnId = turn._id
    try {
      await game(store, packs, gmLlm, { meter: storyMeter })(command)
      const afterBeats = storyLen() - beforeBeats
      const roundEnded = store.state?.turns.at(-1)?._id !== beforeTurnId
      if (roundEnded && opts.stopWhenLeavesEncounter && turn.encounterId === opts.stopWhenLeavesEncounter) targetEncounterTurns++
      if (location && afterBeats === 0 && !store.current().reaction && roundEnded) deadContinues.push(location)
      if (store.state?.adventure.status === "completed") {
        ended = "completed"
        break
      }
      if (opts.stopWhenLeavesEncounter && store.state && store.current().encounterId !== opts.stopWhenLeavesEncounter) {
        ended = `transitioned to ${store.current().encounterId}`
        break
      }
      if (opts.stopWhenLeavesEncounter && opts.maxRoundsInEncounter && targetEncounterTurns >= opts.maxRoundsInEncounter) {
        ended = `retested ${opts.maxRoundsInEncounter} rounds`
        break
      }
    } catch (err) {
      errors.push(`${command.kind}: ${err instanceof Error ? err.message : String(err)}`)
      store.reload()
      if (errors.length >= 3) {
        ended = "stopped on errors"
        break
      }
    }
  }
  return { ended, deadContinues, errors, misplaced: placed, cleanStats }
}

export async function playtestCommand(command: PlaytestCommand, deps: PlaytestDeps): Promise<PlaytestResponse> {
  if (command.kind === "playtestList") {
    return {
      runs: listRuns(deps.data),
      creatorIds: creatorIds(deps.data),
      personas: PLAYTEST_PERSONA_IDS.map((id) => PLAYTEST_PERSONAS[id]),
    }
  }

  if (command.kind === "playtestLoad") {
    const report = readReport(deps.data, command.runId)
    return { report, creatorIds: creatorIds(deps.data), isCreatorPack: creatorIds(deps.data).includes(report.adventureId) }
  }

  if (command.kind === "playtestDelete") {
    rmSync(runDir(deps.data, command.runId), { recursive: true, force: true })
    return { runs: listRuns(deps.data), creatorIds: creatorIds(deps.data) }
  }

  if (command.kind === "playtestForkCreator") {
    const packs = await loadPacks(deps.bundled, deps.data)
    const pack = packs[command.adventureId]
    if (!pack) throw new Error(`Adventure "${command.adventureId}" is not installed.`)
    await forkCreatorPack(deps.data, command.adventureId, pack)
    return { creatorIds: creatorIds(deps.data), isCreatorPack: true }
  }

  if (command.kind === "playtestRun") {
    const packs = await loadPacks(deps.bundled, deps.data)
    const pack = packs[command.adventureId]
    if (!pack) throw new Error(`Adventure "${command.adventureId}" is not installed.`)
    const persona = getPlaytestPersona(command.personaId)
    const info = adventureList({ [command.adventureId]: pack })[0]
    const party = info?.party?.length ? info.party : pack.artifacts.manifest.premadeCharacterIds
    const heroId = party[0]
    if (!heroId) throw new Error(`Adventure "${command.adventureId}" has no premade hero to playtest with.`)

    const runId = `${command.adventureId}-${persona.id}-${Date.now().toString(36)}`
    const dir = runDir(deps.data, runId)
    mkdirSync(dir, { recursive: true })
    const store = new LocalStore(join(dir, "adventure.sqlite"), transitionsOf(packs))
    store.acquire()
    const gm = deps.makeLlm({ provider: command.provider, model: command.model, role: "gm" })
    const player = deps.makeLlm({ provider: command.provider, model: command.model, role: "player" })
    let judgeHandle: { llm: Llm; close: () => void } | undefined
    try {
      await game(store, packs, gm.llm)({
        kind: "start",
        provider: asProvider(command.provider),
        ...(command.model ? { model: command.model } : {}),
        adventure: command.adventureId,
        party: party.map((id) => ({ id, ai: id !== heroId })),
      })
      const maxSteps = (command.maxTurns ?? 18) * 3
      const loop = await runHeadlessLoop({
        store,
        packs,
        adventureId: command.adventureId,
        persona,
        diceMode: command.diceMode ?? "persona",
        maxSteps,
        heroId,
        gmLlm: gm.llm,
        playerLlm: player.llm,
      })

      let judged: JudgeRoundInput[] | undefined
      if (command.judge && store.state) {
        judgeHandle = deps.makeLlm({ provider: command.provider, model: command.model, role: "judge" })
        judged = await judgeTurnsInRuntime(judgeHandle.llm, pack.artifacts, store.state.turns)
      }

      const report = buildPlaytestReport({
        runId,
        adventureId: command.adventureId,
        artifacts: pack.artifacts,
        turns: store.state?.turns ?? [],
        worldState: store.state?.adventure.worldState,
        personaId: persona.id,
        ended: loop.ended,
        cleanStats: loop.cleanStats,
        misplaced: loop.misplaced,
        deadContinues: loop.deadContinues,
        plannedLimit: command.maxTurns !== undefined,
        errors: loop.errors,
        judged,
      })
      writeFileSync(join(dir, "report.json"), `${JSON.stringify(report, null, 2)}\n`)
      return {
        report,
        runs: listRuns(deps.data),
        creatorIds: creatorIds(deps.data),
        isCreatorPack: creatorIds(deps.data).includes(command.adventureId),
      }
    } finally {
      gm.close()
      player.close()
      judgeHandle?.close()
      store.close()
    }
  }

  if (command.kind === "playtestSuggestFix") {
    const report = readReport(deps.data, command.runId)
    const packs = await loadPacks(deps.bundled, deps.data)
    const pack = packs[report.adventureId]
    if (!pack) throw new Error(`Adventure "${report.adventureId}" is not installed.`)
    const encReport = report.encounters.find((e) => e.encounterId === command.encounterId)
    if (!encReport) throw new Error(`Encounter "${command.encounterId}" was not visited in run "${command.runId}".`)

    const editor = deps.makeLlm({ provider: command.provider, model: command.model, role: "editor" })
    try {
      const { patch, preview } = await proposeEncounterFix(editor.llm, pack.artifacts, encReport, command.findingId)
      return {
        patch,
        preview,
        isCreatorPack: creatorIds(deps.data).includes(report.adventureId),
        creatorIds: creatorIds(deps.data),
      }
    } finally {
      editor.close()
    }
  }

  if (command.kind === "playtestApplyFix") {
    const packs = await loadPacks(deps.bundled, deps.data)
    const pack = packs[command.adventureId]
    if (!pack) throw new Error(`Adventure "${command.adventureId}" is not installed.`)
    const existingCreator = creatorIds(deps.data).includes(command.adventureId)
    if (!existingCreator && !command.forkIfNeeded) {
      throw new Error(`"${command.adventureId}" is a bundled adventure. Fork a local creator copy first before applying edits.`)
    }
    const { artifacts, preview } = applyEncounterPatch(pack.artifacts, command.patch)
    const updatedPack: Pack = { ...pack, artifacts }
    await forkCreatorPack(deps.data, command.adventureId, updatedPack)
    return {
      preview,
      creatorIds: creatorIds(deps.data),
      isCreatorPack: true,
    }
  }

  // playtestRetestEncounter: seed a fresh scratch save right before the target encounter and replay just that encounter
  const origReport = readReport(deps.data, command.runId)
  const packs = await loadPacks(deps.bundled, deps.data)
  const pack = packs[origReport.adventureId]
  if (!pack) throw new Error(`Adventure "${origReport.adventureId}" is not installed.`)
  const origDbPath = join(runDir(deps.data, command.runId), "adventure.sqlite")
  if (!existsSync(origDbPath)) throw new Error(`Saved session for run "${command.runId}" is missing.`)

  const origReader = new LocalStore(origDbPath)
  const origSave: Save | null = origReader.state
  origReader.close()
  if (!origSave) throw new Error(`Saved session for run "${command.runId}" is empty.`)

  const personaId: PlaytestPersonaId = origReport.personaId === "scripted" ? "faithful" : origReport.personaId
  const persona = getPlaytestPersona(personaId)
  const info = adventureList({ [origReport.adventureId]: pack })[0]
  const party = info?.party?.length ? info.party : pack.artifacts.manifest.premadeCharacterIds
  const heroId = party[0]

  const retestRunId = `${origReport.adventureId}-retest-${Date.now().toString(36)}`
  const dir = runDir(deps.data, retestRunId)
  mkdirSync(dir, { recursive: true })
  const store = new LocalStore(join(dir, "adventure.sqlite"), transitionsOf(packs))
  store.acquire()
  const gm = deps.makeLlm({ provider: command.provider, model: command.model, role: "gm" })
  const player = deps.makeLlm({ provider: command.provider, model: command.model, role: "player" })
  let judgeHandle: { llm: Llm; close: () => void } | undefined

  const retestPack: Pack = {
    ...pack,
    artifacts: {
      ...pack.artifacts,
      manifest: { ...pack.artifacts.manifest, startEncounterId: command.encounterId },
    },
  }
  const retestPacks: Packs = { ...packs, [origReport.adventureId]: retestPack }

  try {
    await game(store, retestPacks, gm.llm)({
      kind: "start",
      provider: asProvider(command.provider),
      ...(command.model ? { model: command.model } : {}),
      adventure: origReport.adventureId,
      party: party.map((id) => ({ id, ai: id !== heroId })),
    })

    // Seed prior context (up to 5 turns before the target encounter) and worldState from the original run
    const save = store.state!
    const startTurn = save.turns[0]
    const sortedOrig = [...origSave.turns].sort((a, b) => a.order - b.order)
    const firstIdx = sortedOrig.findIndex((t) => t.encounterId === command.encounterId)
    if (firstIdx > 0) {
      const prior = sortedOrig.slice(Math.max(0, firstIdx - 5), firstIdx)
      const copied = prior.map((t, i) => ({ ...t, _id: randomUUID(), adventureId: save.adventure._id, order: i + 1 }))
      startTurn.order = copied.length + 1
      save.turns = [...copied, startTurn]
      const heroes = startTurn.characters.filter((c) => c.type === "pc")
      save.adventure.knowledge = [...(save.adventure.knowledge ?? []), ...namesMetBefore([heroes.map((h) => h.id)], heroes)]
    }
    if (origSave.adventure.worldState) {
      save.adventure.worldState = mergeWorldState(save.adventure.worldState, origSave.adventure.worldState)
    }
    store.save()

    const targetRounds = command.rounds ?? 3
    const loop = await runHeadlessLoop({
      store,
      packs: retestPacks,
      adventureId: origReport.adventureId,
      persona,
      diceMode: "persona",
      maxSteps: targetRounds * 5,
      heroId,
      gmLlm: gm.llm,
      playerLlm: player.llm,
      stopWhenLeavesEncounter: command.encounterId,
      maxRoundsInEncounter: targetRounds,
    })

    const playedTurns = (store.state?.turns ?? []).filter((t) => t.order >= startTurn.order)
    let judged: JudgeRoundInput[] | undefined
    if (command.judge) {
      judgeHandle = deps.makeLlm({ provider: command.provider, model: command.model, role: "judge" })
      judged = await judgeTurnsInRuntime(judgeHandle.llm, pack.artifacts, playedTurns)
    }

    const report = buildPlaytestReport({
      runId: retestRunId,
      adventureId: origReport.adventureId,
      artifacts: pack.artifacts,
      turns: playedTurns,
      worldState: store.state?.adventure.worldState,
      personaId,
      ended: loop.ended,
      cleanStats: loop.cleanStats,
      misplaced: loop.misplaced,
      deadContinues: loop.deadContinues,
      errors: loop.errors,
      judged,
    })
    writeFileSync(join(dir, "report.json"), `${JSON.stringify(report, null, 2)}\n`)
    return {
      retest: {
        before: origReport.encounters.find((e) => e.encounterId === command.encounterId) ?? null,
        after: report.encounters.find((e) => e.encounterId === command.encounterId) ?? null,
        report,
      },
      runs: listRuns(deps.data),
      creatorIds: creatorIds(deps.data),
      isCreatorPack: creatorIds(deps.data).includes(origReport.adventureId),
    }
  } finally {
    gm.close()
    player.close()
    judgeHandle?.close()
    store.close()
  }
}
