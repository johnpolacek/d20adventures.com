import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { spotlightActor } from "@d20/gm-core/sheet/encounter-mode"
import { diceStreams, setDiceSource } from "@d20/gm-core/utils/game-utils"
import { game, type GameCommand, type Packs, transitionsOf } from "../../apps/desktop/runtime/game"
import { schemaLlm } from "../../apps/desktop/runtime/llm"
import { LocalStore } from "../../apps/desktop/runtime/store"

// How long the game master's instructions are in every encounter, with no model call. The first round of each is played
// by the app's own runtime against a stand-in that gives the smallest answer its schema allows. A longer prompt is
// slower and costs the player more, and one line added to a shared rule is sent in every encounter.

type Schema = { [key: string]: unknown; $defs?: Record<string, Schema>; properties?: Record<string, Schema>; required?: string[]; items?: Schema; anyOf?: Schema[]; oneOf?: Schema[]; allOf?: Schema[] }
const PROSE = "The moment passes."

/** The smallest answer a schema allows. An encounter it must name is the one being played, so the story stays put. */
function smallest(schema: Schema, encounter: string, root = schema, name = ""): unknown {
  const go = (s: Schema, as = name) => smallest(s, encounter, root, as)
  if (typeof schema.$ref === "string") return go(root.$defs![schema.$ref.split("/").pop()!])
  if ("const" in schema) return schema.const
  if (Array.isArray(schema.enum)) return schema.enum[0]
  if ("default" in schema) return schema.default
  const ways = schema.anyOf ?? schema.oneOf
  if (ways) return ways.some((w) => w.type === "null") ? null : go(ways[0])
  if (schema.allOf) return Object.assign({}, ...schema.allOf.map((s) => go(s)))
  const type = Array.isArray(schema.type) ? (schema.type.includes("null") ? "null" : schema.type[0]) : schema.type
  if (type === "object") return Object.fromEntries((schema.required ?? []).map((key) => [key, go(schema.properties![key], key)]))
  if (type === "array") return Array.from({ length: Number(schema.minItems ?? 0) }, () => go(schema.items!))
  if (type === "string") return /encounter/i.test(name) ? encounter : PROSE
  if (type === "integer" || type === "number") return Math.max(Number(schema.minimum ?? 0), 0)
  return type === "boolean" ? false : null
}

export type PromptKind = "reply" | "character" | "round end"
/** The longest prompt of each kind in an encounter's first round, in characters. */
export type PromptRow = Partial<Record<PromptKind, number>>

export async function measurePrompts(packs: Packs): Promise<Record<string, PromptRow>> {
  const rows: Record<string, PromptRow> = {}
  const dir = mkdtempSync(join(tmpdir(), "d20-perf-prompts-"))
  // The game master's code logs each prompt it builds.
  const { log } = console
  console.log = () => {}
  try {
    for (const [adventure, pack] of Object.entries(packs)) {
      const { encounters, manifest } = pack.artifacts
      for (const encounter of Object.keys(encounters)) rows[`${adventure}/${encounter}`] = await firstRound(packs, adventure, encounter, manifest.premadeCharacterIds[0], dir)
    }
  } finally {
    console.log = log
    setDiceSource()
    rmSync(dir, { recursive: true, force: true })
  }
  return rows
}

async function firstRound(packs: Packs, adventure: string, encounter: string, hero: string, dir: string) {
  const row: PromptRow = {}
  let kind: PromptKind = "reply"
  const llm = schemaLlm(async (prompt, options) => {
    const schema = options?.jsonSchema as Schema | undefined
    const k = schema?.properties?.adventurePatch ? "round end" : kind
    row[k] = Math.max(row[k] ?? 0, prompt.length)
    return schema ? JSON.stringify(smallest(schema, encounter)) : PROSE
  })
  // The same dice every time, so who acts first, and so what is asked, never changes between two runs.
  const dice = diceStreams("perf")
  const store = new LocalStore(join(dir, `${adventure}-${encounter}.sqlite`), transitionsOf(packs))
  store.acquire()
  try {
    const play = game(store, packs, llm, { dropIn: true })
    const send = (command: GameCommand) => {
      setDiceSource(dice(encounter, command.kind))
      kind = command.kind === "continue" ? "character" : "reply"
      return play(command)
    }
    await send({ kind: "start", provider: "claude", adventure, party: [{ id: hero, ai: false }], dropIn: { encounter } })
    const first = store.current()._id
    // A round is a dozen steps at most. One that does not end is a fault in the stand-in's answers, not in the game.
    for (let i = 0; store.current()._id === first; i++) {
      if (i > 60) throw new Error(`The first round of ${encounter} did not end.`)
      const turn = store.current()
      const me = turn.characters.find((c) => c.id === hero)!
      const at = { turnId: first, characterId: hero }
      if (turn.reaction && turn.reaction.answer === undefined) await send({ kind: "react", turnId: first, characterId: turn.reaction.offer.to, take: false })
      else if (spotlightActor(turn, store.state?.adventure.spotlight)?.id !== hero) await send({ kind: "continue", turnId: first })
      else if (me.rollRequired && me.rollResult === undefined) await send({ kind: "roll", ...at, result: 12 })
      else if (!me.hasReplied) await send({ kind: "reply", ...at, text: "I look around the place and take in who is here." })
      else await send({ kind: "continue", turnId: first })
    }
  } finally {
    store.close()
  }
  return row
}

export const readPacks = (resources: string) => JSON.parse(readFileSync(join(resources, "packs.json"), "utf8")) as Packs
