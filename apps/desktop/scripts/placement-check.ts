import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import type { TurnRecord } from "@d20/gm-core"
import { misplacedLine } from "@d20/gm-core/sheet/misplaced"
import { type EncounterFloor, spotWords, standingWords } from "@d20/gm-core/sheet/placement"
import type { Point } from "@d20/gm-core/sheet/space"
import { hasText, type StoryBeat } from "@d20/gm-core/story/beats"
import { nameOf, type StoryNames, scriptLine } from "@d20/gm-core/story/render"
import { z } from "zod"
import { encounterFloor } from "../runtime/floor"
import { schemaLlm } from "../runtime/llm"
import { createSession, flushSessionCleanup } from "../runtime/sessions.mjs"
import { newlyMisplaced, stoodAt } from "../runtime/spot-watch"
import { pinnedJudge } from "./judge-pin"
import { loadPack, pool, readSave, type Round, roundsOf } from "./scene-judge"
import { JUDGE_TRACE, judgeCost, probeCost, usageGate } from "./usage-gate"

// Where a saved game left everyone, round by round.
// pnpm --dir apps/desktop placement:check <save.sqlite|.json|.json.gz> [...] [--rounds 3-9]
//   Reads, with no model calls, whom each round left standing where no one should (@d20/gm-core/sheet/misplaced).
// pnpm --dir apps/desktop placement:check <save> --judge [--rounds 3-9] [--jobs 2] [--out report.json] [--yes]
//   Also asks Claude, one fresh session a round, where the story's words put someone the game does not have them. It is
//   apart from the scene judge's seven questions, whose agreement with its labels holds only for the prompt they were
//   measured on. No labels hold this one yet, so read its findings and trust no count of them.
// --prompt prints what it would read, with no model call.

type Character = TurnRecord["characters"][number]
const at = (characters: readonly Character[], places: ReadonlyMap<string, Point>) => characters.flatMap((c) => (places.has(c.id) ? [{ ...c, position: places.get(c.id) }] : [])) as Character[]

/** The round as a script with every move the game made in it, and where each one stood as it opened and as it closed. */
export function placedScript(round: Round, whole: EncounterFloor): string {
  // Its windows, ways and fires are for one choosing a route.
  const floor: EncounterFloor = { ...whole, links: undefined, connectors: undefined, hazards: undefined }
  const names: StoryNames = Object.fromEntries(round.characters.map((c) => [c.id, c.name]))
  const moves = round.story.filter((beat) => beat.kind === "move")
  const places = new Map<string, Point>()
  for (const c of round.characters) {
    const from = moves.find((beat) => beat.character === c.id)?.path[0] ?? (c.position as Point | undefined)
    if (from) places.set(c.id, from)
  }
  const opened = standingWords(at(round.characters, places), floor) ?? "No one has a place."
  const lines: string[] = []
  let last: StoryBeat | undefined
  for (const beat of round.story) {
    if (!hasText(beat) && beat.kind !== "move") continue
    if (!last || last.by.step !== beat.by.step || last.by.character !== beat.by.character)
      lines.push("", beat.by.step === "intro" ? "The scene's intro:" : beat.by.step === "round" ? "The end of the round:" : `${nameOf(names, beat.by.character ?? "")}:`)
    last = beat
    if (beat.kind !== "move") {
      lines.push(scriptLine(beat, names))
      continue
    }
    const to = beat.path.at(-1) as Point
    places.set(beat.character, to)
    const mover = round.characters.find((c) => c.id === beat.character)
    lines.push(`[The game moves ${nameOf(names, beat.character)}${mover ? `, now ${spotWords({ ...mover, position: to } as Character, floor) ?? "elsewhere"}` : ""}]`)
  }
  return `# Where everyone stood as the round opened, in feet\n\n${opened}\n\n# The round\n${lines.join("\n")}\n\n# Where everyone stood as the round closed, in feet\n\n${standingWords(at(round.characters, places), floor) ?? "No one has a place."}`
}

const findingsSchema = z.object({
  findings: z.array(z.object({ who: z.string(), quote: z.string(), told: z.string(), stood: z.string(), why: z.string() })),
})
type Findings = z.infer<typeof findingsSchema>["findings"]

const SYSTEM = "You compare the story of a tabletop game's round with the game's own record of where each figure stood. Use only the supplied text. Do not use tools. Follow the requested output format exactly."

const TASK = `# Task

The player sees figures standing on a 3D stage where the game's record says, while the story is read to them. Find each place where the words and the figures disagree, so that what is told could not be what is seen. A move in square brackets is made as its own part of the round is read, so it holds for every line under the same name, those above it too.

It is a finding when the words, as something that happened:
- put someone at, in, on, behind or beside a thing, a door or a person, and the record has them over 10 feet from it at that moment
- have someone cross the scene, leave it, step aboard, step back or come up to another, and no line in square brackets moves them and the record does not already have them there
- have someone touch, grab, hand something to or whisper to someone or something over 10 feet away
- keep someone where they were, when the game moved them away

It is not a finding when:
- the words are a player's own, or say what someone means, tries, offers or is told to do
- someone leans, turns, crouches, looks, gestures, shifts their weight or takes a step or two
- the words are loose about a distance under 10 feet, or no named place is near enough to say
- the one told of has no place in the record, or is told of as out of sight or offstage
- a voice, a missile or a spell crosses the distance

For each finding give who, the round's own words, where the words put them ("told"), where the record has them ("stood"), and why in one sentence. No findings is the usual answer.`

export const placementPrompt = (round: Round, floor: EncounterFloor): string => `${placedScript(round, floor)}\n\n${TASK}`

async function judgePlaces(rounds: { round: Round; floor: EncounterFloor }[], jobs: number, onEach: (order: number, found: Findings | string) => void) {
  const { provider, model, effort } = pinnedJudge()
  const cwd = mkdtempSync(join(tmpdir(), "placement-judge-"))
  try {
    return await pool(rounds, jobs, async ({ round, floor }) => {
      const session = createSession(provider, cwd, SYSTEM, model, effort)
      try {
        const ask = async (prompt: string) => {
          const result = await session.ask(prompt)
          if (result.failed || !result.text.trim()) throw new Error(`${provider} could not finish the judgement.`)
          return result.text.trim()
        }
        const { findings } = (await schemaLlm(ask).generateObject({ schema: findingsSchema, prompt: placementPrompt(round, floor) })).object as z.infer<typeof findingsSchema>
        onEach(round.order, findings)
        return { order: round.order, encounterId: round.encounterId, findings }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        onEach(round.order, message)
        return { order: round.order, encounterId: round.encounterId, error: message }
      } finally {
        session.close()
      }
    })
  } finally {
    await flushSessionCleanup()
    rmSync(cwd, { recursive: true, force: true })
  }
}

async function main() {
  const argv = process.argv.slice(2)
  const say = (line: string) => process.stdout.write(`${line}\n`)
  const opt = (k: string) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : undefined)
  const valued = new Set(["--rounds", "--jobs", "--out", "--budget", "--max-calls", "--session"])
  const files = argv.filter((arg, i) => !arg.startsWith("--") && !valued.has(argv[i - 1]))
  if (!files.length) throw new Error("Usage: placement:check <save.sqlite|.json|.json.gz> [...] [--rounds 3-9] [--judge | --prompt]")
  const [from, to] = (opt("--rounds") ?? "1-9999").split("-").map(Number)
  const inside = (order: number) => order >= from && order <= (to ?? from)
  let found = 0
  const asked: { round: Round; floor: EncounterFloor }[] = []
  for (const file of files) {
    const save = readSave(resolve(file))
    // A creator's or internal adventure brings its own floors.
    loadPack(save.adventure.planId)
    let before: TurnRecord | undefined
    const turns = [...save.turns].sort((a, b) => a.order - b.order)
    if (!argv.includes("--prompt"))
      for (const turn of turns) {
        for (const spot of inside(turn.order) ? await newlyMisplaced(stoodAt(before), stoodAt(turn)!) : []) {
          found++
          say(`${files.length > 1 ? `${file} ` : ""}round ${turn.order} ${turn.encounterId}: ${misplacedLine(spot)}`)
        }
        before = turn
      }
    for (const round of roundsOf(save).filter((r) => inside(r.order))) {
      const floor = await encounterFloor(round.encounterId)
      if (floor) asked.push({ round, floor })
    }
  }
  if (argv.includes("--prompt")) return say(asked.map(({ round, floor }) => placementPrompt(round, floor)).join(`\n\n${"=".repeat(80)}\n\n`))
  say(`${found} misplaced in ${files.length} ${files.length === 1 ? "save" : "saves"}`)
  if (found) process.exitCode = 1
  if (!argv.includes("--judge")) return
  const each = judgeCost() ?? probeCost()
  await usageGate(
    `placement judge: ${asked.length} rounds`,
    each ? { calls: asked.length, fresh: each.fresh * asked.length, cached: each.cached * asked.length } : { calls: asked.length }
  )
  process.env.D20_GM_TRACE ??= JUDGE_TRACE
  const judged = await judgePlaces(asked, Number(opt("--jobs") ?? 2), (order, result) => {
    if (typeof result === "string") return say(`R${order} ERROR ${result}`)
    say(`R${order} ${result.length ? `${result.length} disagree` : "agrees"}`)
    for (const f of result) say(`  ${f.who}: "${f.quote}" told ${f.told}, stood ${f.stood}. ${f.why}`)
  })
  if (opt("--out")) writeFileSync(resolve(opt("--out")!), `${JSON.stringify(judged, null, 2)}\n`)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  // Core debugging must not flood the report.
  console.log = console.warn = () => {}
  main().catch((error) => {
    process.stderr.write(`${error instanceof Error ? error.message : error}\n`)
    process.exit(1)
  })
}
