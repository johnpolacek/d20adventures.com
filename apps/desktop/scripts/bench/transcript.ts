import type { TranscriptEntry } from "@d20/bench"

// A playtest's log.txt read into the lines D20 Bench shows for a run (playtest.ts writes the log, and
// packages/bench/src/details.ts names each kind of line). The log is text we write, so it is read by its own shapes:
//   >> reply: Thalbern shoots. [3.2s, 2 beats]     a command, its seconds and the beats it brought back
//   >> roll d20 19/9 [4.1s, 2 beats]               a scripted roll
//   >> reply FAILED [1.0s] message                 a command that threw
//   === TURN 2 owlbear-confrontation               a new round
//   ##### going on to covert-cargo                 the plan's next adventure
//   [line:wollandora] Will you go? @stones         a story beat, who it is by, and the place it is staged at
//      roll asked of thalbern: Longbow DC 13 +5    the roll the GM asked for
//      (hero 9% health, level 2 owed)              the hero's health, or (id 100%, id 80%) for a party

const pct = (s: string) => (s === "?" ? null : Number(s))

/** `hero` is the plan's own hero, whom a solo log calls "hero". */
export function parseLog(log: string, hero: string): TranscriptEntry[] {
  const out: TranscriptEntry[] = []
  let health = ""
  for (const raw of log.split("\n")) {
    const line = raw.trimEnd()
    if (!line.trim()) continue
    const last = out.at(-1)

    const turn = /^=== TURN (\d+) (\S+)$/.exec(line)
    if (turn) {
      out.push({ t: "turn", n: Number(turn[1]), encounter: turn[2] })
      continue
    }
    const chapter = /^##### going on to (\S+)$/.exec(line)
    if (chapter) {
      out.push({ t: "chapter", adventure: chapter[1] })
      continue
    }
    const failed = /^>> (\S+)(.*?) FAILED \[([\d.]+)s\] ?(.*)$/.exec(line)
    if (failed) {
      out.push({ t: "command", kind: failed[1], seconds: Number(failed[3]), failed: failed[4] || "failed" })
      continue
    }
    const command = /^>> (\S+?)(?:: (.*?))?(?: d20 (\S+))? \[([\d.]+)s(?:, (\d+) beats)?\]$/.exec(line)
    if (command) {
      const [, kind, text, d20, seconds, beats] = command
      out.push({ t: "command", kind, ...(text ? { text } : {}), ...(d20 ? { d20 } : {}), seconds: Number(seconds), ...(beats !== undefined ? { beats: Number(beats) } : {}) })
      continue
    }
    const beat = /^\[([a-z-]+)(?::([^\]]*))?\] ?(.*)$/.exec(line)
    if (beat) {
      const [, kind, who] = beat
      const text = beat[3].replace(/ @[\w-]+$/, "").trim()
      // The reply beat is the command over again. It names who sent it, which a solo log's command does not.
      if (kind === "reply" && last?.t === "command" && last.kind === "reply") {
        if (who) last.who = who
        continue
      }
      // A move with nothing told of it is a figure crossing the stage.
      if (!text) continue
      out.push({ t: "beat", kind, ...(who ? { who } : {}), text })
      continue
    }
    const ask = /^ {3}roll asked of (\S+): (.*)$/.exec(line)
    if (ask) {
      out.push({ t: "ask", who: ask[1], text: ask[2] })
      continue
    }
    const status = /^ {3}\((.*)\)$/.exec(line)
    if (status) {
      // Printed before every step. Kept only where it changed.
      if (status[1] === health) continue
      health = status[1]
      const solo = /^hero (\S+)% health(?:, level (\d+) owed)?$/.exec(status[1])
      const of = solo
        ? [{ who: hero, percent: pct(solo[1]), ...(solo[2] ? { levelDue: Number(solo[2]) } : {}) }]
        : status[1].split(", ").flatMap((part) => {
            const one = /^(\S+) (\S+)%$/.exec(part)
            return one ? [{ who: one[1], percent: pct(one[2]) }] : []
          })
      out.push(of.length ? { t: "health", of } : { t: "note", text: status[1] })
      continue
    }
    // A beat's text may run over lines. Anything else is kept as it stands.
    if (last?.t === "beat" && !/^(>>|!!| {3})/.test(line)) last.text += `\n${line}`
    else out.push({ t: "note", text: line.trim() })
  }
  return out
}
