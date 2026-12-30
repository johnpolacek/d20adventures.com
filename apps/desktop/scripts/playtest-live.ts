import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import type { TurnRecord } from "@d20/gm-core"
import { decidePlaytesterTurn, detectSilentTurns, detectUnappliedDamage, getPlaytestPersona, personaWithGoal, PLAYTEST_PERSONA_IDS, type PlaytesterContext, type PlaytestPersona } from "@d20/gm-core/playtest"
import { isHidden } from "@d20/gm-core/sheet/conditions"
import { standingWords } from "@d20/gm-core/sheet/placement"
import { floorAt } from "../runtime/floor"
import { localLlm } from "../runtime/llm"
import { flushSessionCleanup } from "../runtime/sessions.mjs"
import { readSave, type Save } from "../runtime/store"
import { usageGate } from "./usage-gate"

// Drives the desktop app's live autopilot (`apps/desktop/src/autopilot.ts`, `live: true`) using an adaptive
// playtester persona. Reads `<dir>/turn.json`, generates the hero's next action via `decidePlaytesterTurn`,
// and writes `<dir>/reply.json` with `{ key, text }` so the 3D stage plays it live.
// `pnpm drop <encounter> --persona <id> --goal "..."` opens the app and does this in one command (drop.ts).
//
// Usage, for an app already running with D20_AUTOPILOT_DIR set:
//   pnpm --dir apps/desktop playtest:live --dir /tmp/d20-autopilot --persona munchkin [--goal "..."] [--save adventure.sqlite] [--provider claude] [--max-replies 40] [--dry-run]

export interface LiveTurnPayload {
  key: string
  actor?: { id: string; name: string }
  encounter?: string
  story?: string[]
  replies?: number
  at?: number
}

type Scene = Omit<PlaytesterContext, "persona" | "roundsInEncounter" | "recentReplies">
export type LiveAsk = (turn: TurnRecord, recentTurns: TurnRecord[], roundsInEncounter: number, recentReplies: string[], payload: LiveTurnPayload) => Promise<{ text: string; intent: string }>

export function liveTurnToRecord(payload: LiveTurnPayload, order: number): TurnRecord {
  const actorId = payload.actor?.id ?? "hero"
  const actorName = payload.actor?.name ?? "Hero"
  return {
    _id: payload.key,
    adventureId: "live-autopilot",
    encounterId: payload.encounter ?? "unknown",
    title: payload.encounter ?? "Current Scene",
    order,
    characters: [{ id: actorId, name: actorName, type: "pc" } as never],
    story: (payload.story ?? []).map((text) => ({ kind: "narration" as const, by: { step: "round" as const }, text })),
  }
}

/**
 * The turn the app waits on, as its save holds it: the hero with their gear and spells, who is here and how far away.
 * A foe in hiding is left out of the distances. None when the save does not hold that turn.
 */
export async function savedScene(save: Save | null, payload: LiveTurnPayload, premise?: string): Promise<Scene | undefined> {
  const turn = save?.turns.find((t) => payload.key.startsWith(`${t._id}:`))
  const hero = turn?.characters.find((c) => c.id === payload.actor?.id)
  if (!save || !turn || !hero) return undefined
  const floor = await floorAt(turn).catch(() => undefined)
  return {
    hero,
    turn,
    recentTurns: save.turns.filter((t) => t.order <= turn.order),
    premise: [premise, save.road].filter(Boolean).join("\n\n") || undefined,
    adventureSummary: save.adventure.adventureSummaryMarkdown,
    worldState: save.adventure.worldState,
    standing: (characters) => (floor ? standingWords(characters.filter((c) => c.type === "pc" || !isHidden(c)), floor) : undefined),
  }
}

/** What the save shows went wrong in play, found with no model called. */
export function playFaults(save: Save | null): string[] {
  const turns = save?.turns ?? []
  return [...detectSilentTurns(turns), ...detectUnappliedDamage(turns)].map((fault) => fault.detail)
}

// Tries at one turn before the player gives up, so an outage never leaves the window waiting without a word.
const TRIES = 3

export async function driveLiveBridge(opts: {
  dir: string
  persona: PlaytestPersona
  maxReplies: number
  pollMs?: number
  ask: LiveAsk
  log?: (line: string) => void
  signal?: AbortSignal
}): Promise<{ handled: number; stoppedBy: "done" | "max-replies" | "aborted" | "failed" }> {
  const pollMs = opts.pollMs ?? 400
  const turnFile = join(opts.dir, "turn.json")
  const replyFile = join(opts.dir, "reply.json")
  const doneFile = join(opts.dir, "done.json")
  const seen = new Set<string>()
  const askOf = (payload: LiveTurnPayload) => `${payload.key}@${payload.at ?? ""}`
  // The turn the app waits on, or none while the file is missing or half written.
  const asking = (): LiveTurnPayload | undefined => {
    if (!existsSync(turnFile)) return undefined
    try {
      const payload = JSON.parse(readFileSync(turnFile, "utf8")) as LiveTurnPayload
      return payload.key ? payload : undefined
    } catch {
      return undefined
    }
  }
  const recentTurns: TurnRecord[] = []
  // Each hero's own, since one player may take several.
  const replies: Record<string, string[]> = {}
  const encounterRounds: Record<string, number> = {}
  let handled = 0
  let failures = 0
  // The turn the last reply was for.
  let answered: string | undefined

  while (!opts.signal?.aborted) {
    if (existsSync(doneFile)) return { handled, stoppedBy: "done" }
    if (handled >= opts.maxReplies) return { handled, stoppedBy: "max-replies" }

    const payload = asking()
    if (payload && answered && existsSync(replyFile)) {
      // The app has asked again before taking the reply. For the same turn, that reply is its answer. For another, the
      // reply came too late to be played.
      if (answered === payload.key) seen.add(askOf(payload))
      else rmSync(replyFile, { force: true })
    }
    // The app asks for a turn again, under the same key, when the reply to it was refused.
    if (payload && !existsSync(replyFile) && !seen.has(askOf(payload))) {
      const enc = payload.encounter ?? "unknown"
      const turn = liveTurnToRecord(payload, handled + 1)
      const own = (replies[payload.actor?.id ?? ""] ??= [])
      try {
        const { text, intent } = await opts.ask(turn, [...recentTurns.slice(-4), turn], (encounterRounds[enc] ?? 0) + 1, own, payload)
        seen.add(askOf(payload))
        const now = asking()
        // Asked again while the move was chosen, the same turn is answered by it. A turn that has passed is not.
        if (now && now.key !== payload.key) continue
        if (now) seen.add(askOf(now))
        writeFileSync(replyFile, `${JSON.stringify({ key: payload.key, text })}\n`)
        answered = payload.key
        encounterRounds[enc] = (encounterRounds[enc] ?? 0) + 1
        recentTurns.push(turn)
        own.push(text)
        failures = 0
        handled++
        opts.log?.(`[live:${opts.persona.id}] #${handled} ${enc} (${intent}) -> ${text}`)
      } catch (err) {
        failures++
        opts.log?.(`[live:${opts.persona.id}] could not choose a move, try ${failures} of ${TRIES}: ${err instanceof Error ? err.message : String(err)}`)
        if (failures >= TRIES) return { handled, stoppedBy: "failed" }
      }
    }
    await new Promise((r) => setTimeout(r, pollMs))
  }
  return { handled, stoppedBy: "aborted" }
}

type Provider = Parameters<typeof localLlm>[0]

/** Plays a persona at the app's live bridge until the play is over, reading the save for what the hero knows. */
export async function playLive(opts: { dir: string; persona: PlaytestPersona; maxReplies: number; save?: string; premise?: string; provider?: Provider; model?: string; signal?: AbortSignal }) {
  mkdirSync(opts.dir, { recursive: true })
  const scratch = mkdtempSync(join(tmpdir(), "d20-live-player-"))
  const player = localLlm(opts.provider ?? "claude", scratch, undefined, true, opts.model, true, { effort: "low" })
  try {
    return await driveLiveBridge({
      dir: opts.dir,
      persona: opts.persona,
      maxReplies: opts.maxReplies,
      signal: opts.signal,
      log: (line) => console.log(line),
      ask: async (turn, recentTurns, roundsInEncounter, recentReplies, payload) => {
        const save = opts.save && existsSync(opts.save) ? readSave(opts.save) : null
        const scene = (await savedScene(save, payload, opts.premise)) ?? { hero: turn.characters[0], turn, recentTurns, premise: opts.premise }
        const res = await decidePlaytesterTurn(player.llm, { ...scene, persona: opts.persona, roundsInEncounter, recentReplies })
        return { text: res.text, intent: res.decision.intent }
      },
    })
  } finally {
    player.close()
    await flushSessionCleanup()
    rmSync(scratch, { recursive: true, force: true })
  }
}

async function main() {
  const argv = process.argv.slice(2)
  const opt = (k: string) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : undefined)
  const dir = resolve(opt("--dir") ?? process.env.D20_AUTOPILOT_DIR ?? "")
  if (!opt("--dir") && !process.env.D20_AUTOPILOT_DIR) {
    throw new Error(`Usage: playtest:live --dir <autopilotDir> --persona <${PLAYTEST_PERSONA_IDS.join("|")}> [--goal "..."] [--save adventure.sqlite] [--provider claude] [--max-replies 40] [--dry-run]`)
  }
  const persona = personaWithGoal(getPlaytestPersona(opt("--persona") ?? "faithful"), opt("--goal"))
  const provider = opt("--provider") ?? "claude"
  const model = opt("--model")
  const save = opt("--save") ? resolve(opt("--save")!) : undefined
  const maxReplies = Math.max(1, Number(opt("--max-replies") ?? 40))

  if (argv.includes("--dry-run")) {
    console.log(JSON.stringify({ mode: "dry-run", dir, persona: persona.id, provider, model: model ?? null, save: save ?? null, maxReplies }, null, 2))
    return
  }

  await usageGate(`live stage playtester: ${persona.name} (up to ${maxReplies} replies)`, { calls: maxReplies })
  console.log(`Watching ${dir} with persona "${persona.id}" (max ${maxReplies} replies)...`)
  const result = await playLive({ dir, persona, maxReplies, save, provider, model })
  console.log(`Finished live playtest: ${result.handled} replies (${result.stoppedBy}).`)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  void main().catch((error) => {
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
  })
}
