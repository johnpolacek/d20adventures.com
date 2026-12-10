import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import type { TurnRecord } from "@d20/gm-core"
import { decidePlaytesterTurn, getPlaytestPersona, PLAYTEST_PERSONA_IDS, type PlaytestPersona } from "@d20/gm-core/playtest"
import { localLlm } from "../runtime/llm"
import { flushSessionCleanup } from "../runtime/sessions.mjs"
import { usageGate } from "./usage-gate"

// Drives the desktop app's live autopilot (`apps/desktop/src/autopilot.ts`, `live: true`) using an adaptive
// playtester persona. Reads `<dir>/turn.json`, generates the hero's next action via `decidePlaytesterTurn`,
// and writes `<dir>/reply.json` with `{ key, text }` so the 3D stage plays it live.
//
// Usage:
//   pnpm --dir apps/desktop playtest:live --dir /tmp/d20-autopilot --persona munchkin [--provider claude] [--max-replies 40] [--dry-run]

export interface LiveTurnPayload {
  key: string
  actor?: { id: string; name: string }
  encounter?: string
  story?: string[]
  replies?: number
  at?: number
}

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

export async function driveLiveBridge(opts: {
  dir: string
  persona: PlaytestPersona
  maxReplies: number
  pollMs?: number
  ask: (turn: TurnRecord, recentTurns: TurnRecord[], roundsInEncounter: number, recentReplies: string[]) => Promise<{ text: string; intent: string }>
  log?: (line: string) => void
  signal?: AbortSignal
}): Promise<{ handled: number; stoppedBy: "done" | "max-replies" | "aborted" }> {
  const pollMs = opts.pollMs ?? 400
  const turnFile = join(opts.dir, "turn.json")
  const replyFile = join(opts.dir, "reply.json")
  const doneFile = join(opts.dir, "done.json")
  const seenKeys = new Set<string>()
  const recentTurns: TurnRecord[] = []
  const recentReplies: string[] = []
  const encounterRounds: Record<string, number> = {}
  let handled = 0

  while (!opts.signal?.aborted) {
    if (existsSync(doneFile)) return { handled, stoppedBy: "done" }
    if (handled >= opts.maxReplies) return { handled, stoppedBy: "max-replies" }

    if (existsSync(turnFile) && !existsSync(replyFile)) {
      try {
        const payload = JSON.parse(readFileSync(turnFile, "utf8")) as LiveTurnPayload
        if (payload.key && !seenKeys.has(payload.key)) {
          seenKeys.add(payload.key)
          const enc = payload.encounter ?? "unknown"
          encounterRounds[enc] = (encounterRounds[enc] ?? 0) + 1
          const turn = liveTurnToRecord(payload, handled + 1)
          recentTurns.push(turn)
          if (recentTurns.length > 5) recentTurns.shift()

          const { text, intent } = await opts.ask(turn, recentTurns, encounterRounds[enc], recentReplies)
          recentReplies.push(text)
          writeFileSync(replyFile, `${JSON.stringify({ key: payload.key, text })}\n`)
          handled++
          opts.log?.(`[live:${opts.persona.id}] #${handled} ${enc} (${intent}) -> ${text}`)
        }
      } catch (err) {
        opts.log?.(`[live:${opts.persona.id}] read/reply error: ${err instanceof Error ? err.message : String(err)}`)
      }
    }
    await new Promise((r) => setTimeout(r, pollMs))
  }
  return { handled, stoppedBy: "aborted" }
}

async function main() {
  const argv = process.argv.slice(2)
  const opt = (k: string) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : undefined)
  const dir = resolve(opt("--dir") ?? process.env.D20_AUTOPILOT_DIR ?? "")
  if (!opt("--dir") && !process.env.D20_AUTOPILOT_DIR) {
    throw new Error(`Usage: playtest:live --dir <autopilotDir> --persona <${PLAYTEST_PERSONA_IDS.join("|")}> [--provider claude] [--max-replies 40] [--dry-run]`)
  }
  const persona = getPlaytestPersona(opt("--persona") ?? "faithful")
  const provider = (opt("--provider") ?? "claude") as "claude" | "codex" | "grok" | "antigravity" | "opencode"
  const model = opt("--model")
  const maxReplies = Math.max(1, Number(opt("--max-replies") ?? 40))

  if (argv.includes("--dry-run")) {
    console.log(JSON.stringify({ mode: "dry-run", dir, persona: persona.id, provider, model: model ?? null, maxReplies }, null, 2))
    return
  }

  await usageGate(`live stage playtester: ${persona.name} (up to ${maxReplies} replies)`, { calls: maxReplies })
  mkdirSync(dir, { recursive: true })
  const scratch = mkdtempSync(join(tmpdir(), "d20-live-player-"))
  const player = localLlm(provider, scratch, undefined, true, model, true, { effort: "low" })
  try {
    console.log(`Watching ${dir} with persona "${persona.id}" (max ${maxReplies} replies)...`)
    const result = await driveLiveBridge({
      dir,
      persona,
      maxReplies,
      log: (line) => console.log(line),
      ask: async (turn, recentTurns, roundsInEncounter, recentReplies) => {
        const res = await decidePlaytesterTurn(player.llm, {
          persona,
          hero: turn.characters[0],
          turn,
          recentTurns,
          roundsInEncounter,
          recentReplies,
        })
        return { text: res.text, intent: res.decision.intent }
      },
    })
    console.log(`Finished live playtest: ${result.handled} replies (${result.stoppedBy}).`)
  } finally {
    player.close()
    await flushSessionCleanup()
    rmSync(scratch, { recursive: true, force: true })
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  void main().catch((error) => {
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
  })
}
