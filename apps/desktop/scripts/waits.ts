// How long a player sits waiting for the game master, worked out from a playtest's log.txt with no model call.
// A command's own time is not what the player feels. The app writes ahead while they read (src/play.tsx): a
// character's turn, and the end of the round on screen. So this replays the log against a player who reads at a steady
// pace and acts once they have read it all, and counts only the time with nothing left to read.

export type WaitKind = "reply" | "roll" | "character" | "round end"
export type Wait = { kind: WaitKind; felt: number; took: number; encounter?: string }
export type WaitStats = { n: number; median: number; p90: number; total: number }

// A little under the usual 200 words a minute, since the story is read with the scene playing beside it.
const WORDS_PER_SECOND = 140 / 60
const PARAGRAPH_SECONDS = 1.5
const reading = (text: string) => PARAGRAPH_SECONDS + (text.trim() || "a roll of the dice").split(/\s+/).length / WORDS_PER_SECOND

type Step = { kind: string; seconds: number; beats: string[]; roundEnded: boolean; encounter?: string }

/** The commands of a log in order, each with the beats it wrote. Commands that failed are left out. */
function steps(log: string): Step[] {
  const out: Step[] = []
  let current: Step | undefined
  let encounter: string | undefined
  for (const line of log.split("\n")) {
    const command = line.match(/^>> (\w+)/)
    if (command) {
      const time = line.match(/\[([\d.]+)s, \d+ beats?\]\s*$/)
      current = time ? { kind: command[1], seconds: Number(time[1]), beats: [], roundEnded: false, encounter } : undefined
      if (current) out.push(current)
      continue
    }
    const turn = line.match(/^=== TURN \d+ ([\w-]+)/)
    if (turn) {
      encounter = turn[1]
      if (current) current.roundEnded = true
      continue
    }
    const beat = line.match(/^\[(\w+)(?::[\w-]+)?\] ?(.*)$/)
    // The player's own words, and a walk, are not read.
    if (beat && current && beat[1] !== "reply" && beat[1] !== "move") current.beats.push(beat[2].replace(/ @\w+$/, ""))
  }
  return out
}

const PLAYED = new Set(["reply", "roll", "continue"])

/** Every wait a player of this log would have had, in seconds. */
export function waitsOf(log: string): Wait[] {
  const waits: Wait[] = []
  // When the last command was done, and when everything on screen has been read.
  let now = 0
  let read = 0
  for (const step of steps(log)) {
    if (!PLAYED.has(step.kind)) continue
    const acts = step.kind === "reply" || step.kind === "roll"
    if (acts) now = read = Math.max(now, read)
    const done = now + step.seconds
    const kind: WaitKind = acts ? (step.kind as "reply" | "roll") : step.roundEnded ? "round end" : "character"
    waits.push({ kind, felt: Math.max(0, done - read), took: step.seconds, encounter: step.encounter })
    now = done
    read = Math.max(read, done) + step.beats.reduce((sum, text) => sum + reading(text), 0)
  }
  return waits
}

const at = (sorted: number[], q: number) => sorted[Math.floor((sorted.length - 1) * q)] ?? 0
const round = (n: number) => Math.round(n * 10) / 10

export function waitStats(seconds: number[]): WaitStats {
  const sorted = [...seconds].sort((a, b) => a - b)
  return { n: sorted.length, median: round(at(sorted, 0.5)), p90: round(at(sorted, 0.9)), total: round(sorted.reduce((a, b) => a + b, 0)) }
}

export const WAIT_KINDS: WaitKind[] = ["reply", "roll", "character", "round end"]

/** The felt waits of each kind there was. */
export function waitsByKind(waits: Wait[]): Partial<Record<WaitKind, WaitStats>> {
  return Object.fromEntries(WAIT_KINDS.map((kind) => [kind, waits.filter((w) => w.kind === kind).map((w) => w.felt)] as const).filter(([, felt]) => felt.length).map(([kind, felt]) => [kind, waitStats(felt)]))
}
