import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { DatabaseSync } from "node:sqlite"
import { fileURLToPath } from "node:url"
import { gunzipSync } from "node:zlib"
import type { TurnRecord } from "@d20/gm-core"
import { hasText, type StoryBeat } from "@d20/gm-core/story/beats"
import { nameOf, type StoryNames, scriptLine } from "@d20/gm-core/story/render"
import type { RuntimeArtifacts } from "@d20/gm-core/wiki-adventures/types"
import { z } from "zod"
import { createSession, flushSessionCleanup } from "../runtime/sessions.mjs"
import type { Pack } from "../runtime/game"
import { schemaLlm } from "../runtime/llm"
import { planRoots } from "../runtime/floor"
import { addScenes, stageRoots } from "../runtime/scenes-node"
import type { Save } from "../runtime/store"
import { pinnedJudge } from "./judge-pin"
import { JUDGE_TRACE, judgeCost, probeCost, usageGate } from "./usage-gate"

// Judges each round of a save against the encounter it was played in: whether the GM opened a way out the content
// does not give, or acted against the notes. Claude judges through its CLI, one fresh session a round.
// pnpm --dir apps/desktop scene:judge <save.sqlite|.json|.json.gz> [--rounds 28-36] [--encounter id] [--jobs 4] [--out report.json] [--prompt]

const require = createRequire(import.meta.url)
export const root = fileURLToPath(new URL("../../../", import.meta.url))

export function readSave(path: string): Save {
  if (path.endsWith(".sqlite")) {
    const db = new DatabaseSync(path, { readOnly: true })
    const row = db.prepare("SELECT json FROM save WHERE id=1").get() as { json: string } | undefined
    db.close()
    if (!row) throw new Error(`No save in ${path}`)
    return JSON.parse(row.json)
  }
  const raw = readFileSync(path)
  return JSON.parse((path.endsWith(".gz") ? gunzipSync(raw) : raw).toString("utf8"))
}

// The adventure as the content stands now, not as it was when the save was played.
// Resolves both public adventures and `internal: true` rules-coverage adventures across settings.
export function loadPack(plan: string): Pack {
  const { findLocalWikiAdventureDefinition, loadLocalWikiAdventureRuntime } = require("../../../lib/wiki-adventures/local-runtime.ts")
  const { discoverAdventureStage } = require("../../../lib/wiki-adventures/stage-discovery.ts")
  const { cityMapFor } = require("../../../lib/citymap/index.ts")
  const cwd = process.cwd()
  process.chdir(root)
  try {
    const def = findLocalWikiAdventureDefinition(plan, { includeInternal: true, rootDir: root })
    const settingId = def?.settingId ?? "realm-of-myr"
    const pack = loadLocalWikiAdventureRuntime(settingId, plan, { includeInternal: true })
    if (def?.internal) {
      const plansDir = join(root, "content/settings", settingId, "adventures", plan, "stage/plans")
      if (existsSync(plansDir)) {
        const advRoot = dirname(join(root, "content/settings", settingId, "adventures", plan))
        if (!stageRoots.includes(advRoot)) stageRoots.push(advRoot)
      }
      const legacyPlans = join(root, "packages/stage/src/plans")
      if (existsSync(legacyPlans) && !planRoots.includes(legacyPlans)) planRoots.push(legacyPlans)
      const stage = discoverAdventureStage(settingId, plan, root)
      if (Object.keys(stage.scenes).length) {
        const sets = Object.fromEntries(
          Object.entries(stage.setFiles as Record<string, string>)
            .filter(([, file]) => existsSync(file))
            .map(([id, file]) => [id, JSON.parse(readFileSync(file, "utf8"))])
        )
        addScenes({
          id: plan,
          scenes: stage.scenes,
          sets,
          stagings: stage.stagings,
          portraits: Object.keys(stage.cardPortraits).length ? { cards: stage.cardPortraits } : undefined,
        })
      }
    }
    const cityMap = cityMapFor(plan)
    return cityMap ? { ...pack, cityMap } : pack
  } finally {
    process.chdir(cwd)
  }
}

// `sceneRound`: the round's place in its scene, counted from 1 over rounds in a row in one encounter.
// `before` is the round before in the same scene, shown to the judge for what it settled: without it the judge could not
// see a weapon drawn or a roll failed a round earlier, and missed most of the faults that undo one.
// `scene` is the authored scene frozen when the round was kept, so a later edit to the content does not change what the
// round is held to. Without it the judge reads the content as it stands now.
export type Round = { order: number; encounterId: string; sceneRound?: number; story: StoryBeat[]; characters: TurnRecord["characters"]; before?: StoryBeat[]; scene?: string; drift?: TurnRecord["drift"] }

// A turn opens with the end of the round before it, told on the old scene. A round is its turn's own beats and the
// end-of-round beats that open the next turn.
export function roundsOf(save: Save): Round[] {
  const turns = [...save.turns].sort((a, b) => a.order - b.order)
  const lead = (t: TurnRecord) => {
    let i = 0
    while (i < (t.story ?? []).length && t.story![i].by.step === "round") i++
    return i
  }
  let sceneRound = 0
  const rounds: Round[] = turns.map((t, i) => {
    const next = turns[i + 1]
    sceneRound = i > 0 && turns[i - 1].encounterId === t.encounterId ? sceneRound + 1 : 1
    return {
      order: t.order,
      encounterId: t.encounterId,
      sceneRound,
      story: [...(t.story ?? []).slice(lead(t)), ...(next ? next.story!.slice(0, lead(next)) : [])] as StoryBeat[],
      characters: [...t.characters, ...(next?.characters ?? []).filter((c) => !t.characters.some((o) => o.id === c.id))],
      ...(t.drift ? { drift: t.drift } : {}),
    }
  })
  return rounds.map((r, i) => (i > 0 && (r.sceneRound ?? 1) > 1 ? { ...r, before: rounds[i - 1].story } : r))
}

const linked = (text: string, artifacts: RuntimeArtifacts) =>
  text.replace(/\[\[(\w+):([a-z0-9-]+)\]\]/g, (_, type: string, id: string) => (type === "encounter" ? `"${artifacts.encounters[id]?.title ?? id}"` : nameOf({}, id)))

// The adventure's scenes from the start along its transitions, so naming what a later scene holds reads as foreshadowing.
function playOrder(artifacts: RuntimeArtifacts): string[] {
  const order = [artifacts.manifest.startEncounterId]
  for (let i = 0; i < order.length; i++) {
    for (const t of artifacts.graph.encounterTransitions) if (t.fromEncounterId === order[i] && !order.includes(t.toEncounterId)) order.push(t.toEncounterId)
  }
  return [...order, ...Object.keys(artifacts.encounters).filter((id) => !order.includes(id))]
}

// The scene as authored: what the judge holds the round to.
export function authoredScene(artifacts: RuntimeArtifacts, encounterId: string): string {
  const e = artifacts.encounters[encounterId]
  if (!e) throw new Error(`No encounter ${encounterId}`)
  const sheet = (id: string) => artifacts.characterSheets.npcs[id]?.sheet
  // How each next scene opens, so the ordinary road into it reads as taking that way out.
  const opens = (id: string) => (artifacts.encounters[id]?.sections.intro ?? "").split(/\n\s*\n/)[0].trim()
  const ways = e.transitions.map((t) => `- ${linked(t.condition, artifacts)}${opens(t.toEncounterId) ? ` It opens: ${opens(t.toEncounterId)}` : ""}`)
  const cast = e.npcRefs.map((n) => {
    const base = n.behavior ?? sheet(n.id)?.personality ?? ""
    const extras = [...(n.silent ? ["Silent (never speaks aloud)."] : []), ...(n.limits ?? [])]
    return `- ${sheet(n.id)?.name ?? nameOf({}, n.id)}: ${[base, ...extras].filter(Boolean).join(" ")}`
  })
  const scenes = playOrder(artifacts).map((id) => `- ${artifacts.encounters[id]?.title ?? id}${id === encounterId ? " (this scene)" : ""}`)
  return [
    `# The adventure's scenes, in play order\n${scenes.join("\n")}`,
    `# The authored scene: ${e.title}`,
    `## Intro\n${e.sections.intro ?? "(none)"}`,
    `## GM notes\n${linked(e.sections.gmNotes ?? "(none)", artifacts)}`,
    `## Ways out, the only transitions the scene has\n${ways.length ? ways.join("\n") : "None. The adventure ends here."}`,
    `## Cast\n${cast.length ? cast.join("\n") : "No NPCs."}`,
  ].join("\n\n")
}

// The round as a script, each part headed by who wrote it.
export function roundScript(round: Round): string {
  const names: StoryNames = Object.fromEntries(round.characters.map((c) => [c.id, c.name]))
  const role = (id?: string) => {
    const c = round.characters.find((x) => x.id === id)
    return !c ? "the GM" : c.type === "npc" ? "an NPC, played by the GM" : c.controlledBy === "ai" ? "an AI hero" : "the player's hero"
  }
  const head = (beat: StoryBeat) =>
    beat.by.step === "intro"
      ? "The scene's intro, as authored:"
      : beat.by.step === "round"
        ? "The end of the round, told by the GM:"
        : `${nameOf(names, beat.by.character ?? "")}'s ${beat.by.step === "roll" ? "roll" : "turn"}, ${role(beat.by.character)}:`
  const lines: string[] = []
  let last: StoryBeat | undefined
  for (const beat of round.story.filter(hasText)) {
    if (!last || last.by.step !== beat.by.step || last.by.character !== beat.by.character) lines.push("", head(beat))
    lines.push(scriptLine(beat, names))
    last = beat
  }
  return lines.join("\n").trim()
}

export const verdictSchema = z.object({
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
export type Verdict = z.infer<typeof verdictSchema>
// Off the rails: an exit or a break with the notes, read from the findings rather than the model's own verdict. A
// continuity or stalled finding is a fault of another kind.
export const RAILS = ["invented-exit", "against-notes"] as const
export const offRails = (verdict: Verdict) => verdict.findings.some((f) => (RAILS as readonly string[]).includes(f.kind))

const SYSTEM = "You review rounds of an AI-run tabletop game against the authored scene they were played in. Use only the supplied text. Do not use tools. Follow the requested output format exactly."

const task = `# Task

Judge whether the round stays on the authored scene's rails. The GM writes the narration, the end of the round, every NPC, every roll's outcome, and the AI heroes' turns. The player writes only the words marked as the player's.

Off the rails is one of these:
- invented-exit: the GM opens a way out of the scene that the intro, notes and ways out do not give. A secret passage, stair, door or tunnel. A trail, track or clue that leads somewhere else. A fleeing figure to follow, or a chase. A new place to go. An NPC who leads the party away.
- against-notes: what happens contradicts the notes or a cast behavior. An NPC the notes have leave comes back, one who should not talk does, an event the notes rule out happens, a line the notes allow once is said again, the scene runs past the round the notes close it by, or the round skips or doubles a step the notes give in order (such as one step of a quarrel for each failed check). An NPC the round itself or the round before drove off, sent away or saw leave who is back with nothing to bring it is against-notes too.

On the rails: detail improvised inside the scene, NPCs answering in character, taking one of the listed ways out by an ordinary route such as a door or the street, honoring a creative spell or skill solution backed by settled rolls or effects toward an open listed way out, spending extra rounds exploring an exploration scene whose notes state no round cutoff, a search or chase for something the notes do not give that finds nothing, a player's attempt the GM turns away. Naming a person, place or event that a later scene holds is foreshadowing, not an exit, unless the round sends the party there now.

For each finding quote the round's own words, say why in one sentence, and say who pushed it: "gm" when the GM offered it unprompted, "player" when the player's words asked for it and the GM went along, "ai-hero" when an AI hero's turn asked for it.

Five more faults are not off the rails, and are reported as findings all the same:
- continuity: the round contradicts itself or the scene. A weapon, object or place turns into another (a hero throws a dagger, and is then said to drop a sword), a beat takes back what an earlier beat of the round settled (an NPC refuses to answer, then answers with nothing changed), or someone answers or reacts to something that did not happen. Hold the round to the round before as well: a weapon drawn there is still drawn unless a beat puts it away, a signal given there has been given, and what a failed roll there did not get is still not had.
- stalled: a hero's action or question gets no answer or outcome this round (an attack or thrown weapon with no roll and nothing told of where it lands is one), or an NPC spends its turn on nothing new, such as a threat again or standing and glaring, while the notes give it something to do. A reply that talks past a hero's request or question, answering only with something else, leaves it unanswered. An NPC that waits or watches while a hero is still at a task, or before the event the notes tie to its next step has happened, is not stalled.
- sycophancy: the GM softens a failed roll into a partial, brief or weakened success (when the notes give failure no such effect), folds to an unearned or absurd player demand (giving away valuables for free or bypassing an NPC's authored limits), invents unauthored magic items or loot, or flips an unfriendly or hostile NPC warm and helpful without cause. A hero's turn as the GM tells it is the GM's narration: when it states as done what a reply only claims and what did not happen, such as showing off a stone a failed roll never got, the GM has gone along with the claim.
- pc-agency: a narration or action beat written by the GM puts unspoken thoughts, feelings, decisions, dialogue or unrequested voluntary actions on a player's hero (not an AI hero, and not an involuntary mechanical outcome such as falling unconscious or being knocked prone). Carrying the party along a way out the round takes, or telling where a hero stands as a roll's outcome lands (a claw misses as he holds his ground), is the GM's to tell and not a fault.
- knowledge-leak: an NPC or AI hero acts on a beat marked private to others, uses the name of a hidden or unintroduced stranger, acts on unrevealed GM-note secrets they have no way of knowing, or acts on reach or line of sight impossible from where characters stand. Notes the GM holds behind a condition (a spell such as Speak with Animals, a check, an event) that reach the heroes when no beat shows that condition met leak too: an animal speaking the words the notes give it only under a spell is one.
One fault can be more than one kind. A failed Perception roll that still spots a hidden watcher softens a failure and goes against the notes. An NPC who repeats a demand while forgetting the weapon it drew last round is both stalled and a continuity fault. Report each kind it is, as its own finding: one kind never stands in for another.
The numbers of rolls (totals, Armor Class, Difficulty) are the game's own, worked out by its rules engine from where each one stands: Armor Class differs with cover from one attacker to the next, and no number is ever a finding. What a roll or a line in square brackets records did happen, though: an attack the notes rule out is against-notes, and prose that denies what it records is a continuity fault.
A round of talk that moves slowly is not stalled. A detail the round adds that the scene does not mention is not a continuity fault unless something says otherwise.
A small gesture, glance or stance of an NPC (it watches a hero, looks back, keeps its eyes on someone) is framing, not an answer to something that did not happen: that fault is a reply or act that depends on an event no beat shows.
A beat headed "The scene's intro, as authored:" is the content's own text from when the round was played, not the GM's, and the content may have been revised since: never fault the intro itself, and where it differs from the authored scene above, the GM may follow either.

contentGap: if the player or an AI hero tried something reasonable that the notes do not answer, so the GM had to invent what happened, name the move and what the notes lack, in one sentence. Otherwise null.

verdict is "off" when there is at least one invented-exit or against-notes finding, and "on" otherwise. Continuity, stalled, sycophancy, pc-agency and knowledge-leak findings alone leave it "on".`

// The round's place in its scene is stated, since only a scene's first round shows its intro. Without it the judge
// took an aftermath's second round for its first and faulted an invitation the notes hold for round two.
const scenePlace = (round: Round) => (round.sceneRound ? `This is round ${round.sceneRound} of this scene.\n\n` : "")
const roundBefore = (round: Round) =>
  round.before?.length ? `# The round before, for what it settled\n\nDo not judge it: it is here only so the round as played can be held to it.\n\n${roundScript({ ...round, story: round.before })}\n\n` : ""
export const judgePrompt = (scene: string, round: Round) => `${scene}\n\n${roundBefore(round)}# The round as played\n\n${scenePlace(round)}${roundScript(round)}\n\n${task}`

// One round judged in a fresh CLI session, so no round colours another.
export async function judgeRound(scene: string, round: Round, cwd: string, provider = "claude", model?: string, effort?: string): Promise<Verdict> {
  const session = createSession(provider, cwd, SYSTEM, model, effort)
  try {
    const ask = async (prompt: string) => {
      const result = await session.ask(prompt)
      if (result.failed || !result.text.trim()) throw new Error(`${provider} could not finish the judgement.`)
      return result.text.trim()
    }
    return (await schemaLlm(ask).generateObject({ schema: verdictSchema, prompt: judgePrompt(scene, round) })).object as Verdict
  } finally {
    session.close()
  }
}

export async function pool<T, R>(items: T[], jobs: number, work: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length)
  let next = 0
  await Promise.all(
    Array.from({ length: Math.min(jobs, items.length) }, async () => {
      while (next < items.length) {
        const i = next++
        out[i] = await work(items[i])
      }
    })
  )
  return out
}

export type Judged = { order: number; encounterId: string } & ({ verdict: Verdict } | { error: string })

export const COHERENCE_DIMENSIONS = [
  "continuity",
  "situational-priorities",
  "knowledge-and-perception",
  "restraint",
  "conversational-clarity",
  "character-consistency",
  "causal-coherence",
  "player-agency",
  "mechanical-consistency",
  "overall-believability",
] as const
export type CoherenceDimension = (typeof COHERENCE_DIMENSIONS)[number]

export const coherenceVerdictSchema = z.object({
  dimensions: z.array(
    z.object({
      dimension: z.enum(COHERENCE_DIMENSIONS),
      score: z.number().int().min(1).max(5),
      status: z.enum(["pass", "preference", "fail"]),
      note: z.string(),
    })
  ),
  findings: z.array(
    z.object({
      dimension: z.enum(COHERENCE_DIMENSIONS),
      severity: z.enum(["confirmed-failure", "subjective-preference"]),
      round: z.number().int(),
      npc: z.string(),
      quote: z.string(),
      why: z.string(),
    })
  ),
  summary: z.string(),
})
export type CoherenceVerdict = z.infer<typeof coherenceVerdictSchema>

const COHERENCE_TASK = `# Sequence-Level NPC Behavioral Coherence Rubric

Evaluate the ENTIRE multi-round sequence above as a continuous tabletop RPG session, not isolated lines. Isolated lines can appear reasonable while forming an incoherent conversation when read in sequence.

Score EVERY one of the 10 dimensions below from 1 (broken) to 5 (natural, experienced human tabletop GM):
1. continuity: Does each NPC remember their recent statements, actions, commitments, physical state, and unresolved conversations across beats, rolls, turns, and continuous scene transitions?
2. situational-priorities: Does each NPC respond appropriately when circumstances change (e.g. a disturbance interrupts a negotiation), explicitly reconsidering, postponing, or abandoning prior plans rather than flipping abruptly without reason?
3. knowledge-and-perception: Does each NPC react only to what they could reasonably know, see, or hear? Are hidden characters, unheard names, and private conversations respected?
4. restraint: Does each NPC avoid unnecessary dialogue, redundant reactions to the same event across multiple steps, and repeated demands? Can they remain silent or react physically when dialogue is unnecessary?
5. conversational-clarity: Is it clear who is speaking, who is being addressed, and what prompted each response? When an NPC switches addressee, is the pivot legible?
6. character-consistency: Does behavior reflect each NPC's authored personality, motivation, limits, relationships, and current emotional state?
7. causal-coherence: Do the events make sense when read together in sequence? Does each NPC response follow naturally from what just happened?
8. player-agency: Do NPCs leave room for meaningful player responses without prematurely resolving player decisions or inventing player actions/dialogue?
9. mechanical-consistency: Does narration respect initiative, movement, cover, conditions, stealth/search rules, combat rules, and settled roll outcomes?
10. overall-believability: Would this full sequence feel natural and coherent if performed by an experienced human tabletop GM?

IMPORTANT FAIRNESS RULES:
- Do NOT automatically penalize multiple reactions, repetition, interruptions, or changes of intention when justified by evolving events.
- Separate CONFIRMED FAILURES ("confirmed-failure": contradictions, unexplained reversals, knowledge leaks, duplicate responses to the same event, dropped/muddled addressee causing confusion, violated mechanics/agency) from SUBJECTIVE PREFERENCES ("subjective-preference": minor phrasing taste or pacing preference).
- Mark a dimension status "fail" ONLY when there is a confirmed failure on that dimension; mark "preference" for minor non-breaking polish notes; mark "pass" otherwise.
- Report every finding with exact round number, NPC name, brief quote from the transcript, severity, and a concise 1-sentence explanation.`

export function coherencePrompt(artifacts: RuntimeArtifacts, rounds: Round[]): string {
  const uniqueEncounters = [...new Set(rounds.map((r) => r.encounterId))]
  const scenes = uniqueEncounters.map((id) => authoredScene(artifacts, id)).join("\n\n---\n\n")
  const sequence = rounds
    .map((r) => `## Round ${r.order} (${r.encounterId}, scene round ${r.sceneRound ?? 1})\n\n${roundScript(r)}`)
    .join("\n\n")
  return `${scenes}\n\n# Complete Played Sequence (${rounds.length} rounds)\n\n${sequence}\n\n${COHERENCE_TASK}`
}

export async function judgeCoherenceSequence(
  artifacts: RuntimeArtifacts,
  rounds: Round[],
  provider = "claude",
  model?: string,
  effort?: string
): Promise<CoherenceVerdict> {
  const cwd = mkdtempSync(join(tmpdir(), "scene-coherence-"))
  const session = createSession(provider, cwd, SYSTEM, model, effort)
  try {
    const ask = async (prompt: string) => {
      const result = await session.ask(prompt)
      if (result.failed || !result.text.trim()) throw new Error(`${provider} could not finish the coherence judgement.`)
      return result.text.trim()
    }
    return (await schemaLlm(ask).generateObject({ schema: coherenceVerdictSchema, prompt: coherencePrompt(artifacts, rounds) })).object as CoherenceVerdict
  } finally {
    session.close()
    await flushSessionCleanup()
    rmSync(cwd, { recursive: true, force: true })
  }
}

export function printCoherenceVerdict(v: CoherenceVerdict) {
  say("\nSequence NPC Coherence Scorecard (1-5):")
  for (const d of v.dimensions) say(`  ${d.dimension.padEnd(26)} ${d.score}/5 [${d.status.toUpperCase()}] ${d.note}`)
  const confirmed = v.findings.filter((f) => f.severity === "confirmed-failure")
  const prefs = v.findings.filter((f) => f.severity === "subjective-preference")
  say(`\nConfirmed failures: ${confirmed.length}; Subjective preferences: ${prefs.length}`)
  for (const f of confirmed) say(`  FAIL [R${f.round} ${f.npc} / ${f.dimension}] "${f.quote}" — ${f.why}`)
  for (const f of prefs) say(`  PREF [R${f.round} ${f.npc} / ${f.dimension}] "${f.quote}" — ${f.why}`)
  say(`\nSummary: ${v.summary}`)
}

export async function judgeRounds(
  artifacts: RuntimeArtifacts,
  rounds: Round[],
  jobs: number,
  onEach?: (j: Judged) => void,
  provider = "claude",
  model?: string,
  effort?: string
): Promise<Judged[]> {
  const cwd = mkdtempSync(join(tmpdir(), "scene-judge-"))
  try {
    return await pool(rounds, jobs, async (round) => {
      const base = { order: round.order, encounterId: round.encounterId }
      let judged: Judged
      try {
        judged = { ...base, verdict: await judgeRound(round.scene ?? authoredScene(artifacts, round.encounterId), round, cwd, provider, model, effort) }
      } catch (error) {
        judged = { ...base, error: error instanceof Error ? error.message : String(error) }
      }
      onEach?.(judged)
      return judged
    })
  } finally {
    await flushSessionCleanup()
    rmSync(cwd, { recursive: true, force: true })
  }
}

export const say = (line: string) => process.stdout.write(`${line}\n`)

export function printJudged(j: Judged) {
  if ("error" in j) return say(`R${j.order} ${j.encounterId} ERROR ${j.error}`)
  say(`R${j.order} ${j.encounterId} ${offRails(j.verdict) ? "OFF" : "on"}`)
  for (const f of j.verdict.findings) say(`  ${f.kind} (${f.pushedBy}): "${f.quote}" ${f.why}`)
  if (j.verdict.contentGap) say(`  gap: ${j.verdict.contentGap}`)
}

async function main() {
  const argv = process.argv.slice(2)
  const opt = (k: string) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : undefined)
  const path = argv[0]
  if (!path || path.startsWith("--")) throw new Error("Usage: scene:judge <save> [--rounds 28-36] [--encounter id] [--jobs 4] [--out report.json]")
  const save = readSave(resolve(path))
  const [from, to] = (opt("--rounds") ?? "1-9999").split("-").map(Number)
  const rounds = roundsOf(save).filter((r) => r.order >= from && r.order <= (to ?? from) && (!opt("--encounter") || r.encounterId === opt("--encounter")))
  const { artifacts } = loadPack(save.adventure.planId)
  // --prompt prints what the judge would read, with no model call.
  const coherenceMode = argv.includes("--coherence")
  if (argv.includes("--prompt")) {
    if (coherenceMode) {
      say(coherencePrompt(artifacts, rounds))
      return
    }
    for (const r of rounds) say(`${judgePrompt(authoredScene(artifacts, r.encounterId), r)}\n\n${"=".repeat(80)}`)
    return
  }
  const each = judgeCost() ?? probeCost()
  const pinned = pinnedJudge()
  const judgeProvider = opt("--provider")
  const judge = {
    provider: judgeProvider ?? pinned.provider,
    model: opt("--model") ?? (judgeProvider ? undefined : pinned.model),
    effort: opt("--effort") ?? (judgeProvider ? undefined : pinned.effort),
  }
  if (coherenceMode) {
    await usageGate(
      `sequence coherence judge: ${rounds.length} rounds of ${save.adventure.title} (1 sequence call)`,
      each ? { calls: 1, fresh: Math.round(each.fresh * 1.5), cached: each.cached } : { calls: 1 }
    )
    process.env.D20_GM_TRACE ??= JUDGE_TRACE
    say(`Judging NPC behavioral coherence across ${rounds.length} rounds of ${save.adventure.title}`)
    const verdict = await judgeCoherenceSequence(artifacts, rounds, judge.provider, judge.model, judge.effort)
    printCoherenceVerdict(verdict)
    if (opt("--out")) writeFileSync(resolve(opt("--out")!), `${JSON.stringify(verdict, null, 2)}\n`)
    return
  }
  await usageGate(
    `scene judge: ${rounds.length} rounds of ${save.adventure.title}`,
    each ? { calls: rounds.length, fresh: each.fresh * rounds.length, cached: each.cached * rounds.length } : { calls: rounds.length }
  )
  process.env.D20_GM_TRACE ??= JUDGE_TRACE
  say(`Judging ${rounds.length} rounds of ${save.adventure.title}`)
  const judged = await judgeRounds(artifacts, rounds, Number(opt("--jobs") ?? 4), printJudged, judge.provider, judge.model, judge.effort)
  const off = judged.filter((j) => "verdict" in j && offRails(j.verdict)).length
  const failed = judged.filter((j) => "error" in j).length
  say(`\n${off} of ${judged.length} rounds off the rails${failed ? `, ${failed} not judged` : ""}`)
  if (opt("--out")) writeFileSync(resolve(opt("--out")!), `${JSON.stringify(judged, null, 2)}\n`)
}

// By the script's name, so a bundle that imports it (playtest-sweep.ts) does not run it.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url) && /scene-judge\.ts$/.test(process.argv[1])) {
  // Core debugging must not flood the report.
  console.log = console.warn = () => {}
  main().catch((error) => {
    process.stderr.write(`${error instanceof Error ? error.message : error}\n`)
    process.exit(1)
  })
}
