import type { Stake } from "@d20/gm-core/sheet/stakes"

// A check probe's ruling in words. check-probe.ts prints it for each probe and keeps it for each run, and D20 Bench's
// results script reads it for the page that shows what every run of a test ruled.

/** A stake the engine made of a pick, in a scene's words. */
export const staked = (stake: Stake) => `${stake.kind === "condition" ? `${stake.ends ? "end " : ""}${stake.condition}` : stake.kind} to ${stake.target} on ${stake.on}`

/**
 * The check, attack, cast or action the GM picked, with its target number, Advantage, stakes, Bonus Action and move.
 * `error` is a read that threw, which ruled nothing.
 */
export function rulingOf(g: { got: unknown; bonus?: string; space?: string; stoppedBy?: string | null; error?: true }): string {
  if (g.error) return "no answer"
  const got = g.got as {
    rollType: string
    difficulty: number
    modifier: number
    mode: string
    reasons?: string[]
    attack?: { target: string }
    stakes?: Stake[]
    action?: string
    target?: string
    skill?: string
    cast?: { spell: string; targets: string[]; ritual?: boolean; level?: number }
    exitMet?: boolean
    next?: string
    condition?: number
    lightAction?: { action: string; itemId?: string; objectId?: string }
    npcTurn?: { actionType: string; moveTo?: string; targets?: string[]; lines?: number }
    narration?: { beats: number; pcLines?: number; stageDrops?: number }
    unobserved?: number[]
    sequence?: { step: number; total: number; summary: string }[]
  } | null
  const how = (g: NonNullable<typeof got>) => (g.mode === "normal" ? "" : `, ${g.mode} (${g.reasons?.join(", ") ?? "no reason"})`)
  const pick =
    got?.sequence
      ? [...got.sequence.map((s) => `${s.step}/${s.total}: ${s.summary}`), ...(got.unobserved ?? []).map(i => `step ${i} unobserved`)].join(" | ")
      : got?.npcTurn
        ? `NPC ${got.npcTurn.actionType}${got.npcTurn.moveTo ? ` → ${got.npcTurn.moveTo}` : ""}${got.npcTurn.targets?.length ? ` on ${got.npcTurn.targets.join(", ")}` : ""}${got.npcTurn.lines ? ` (${got.npcTurn.lines} line${got.npcTurn.lines === 1 ? "" : "s"})` : ""}`
        : got?.narration
          ? `format only, accuracy ungraded, narrated ${got.narration.beats} beat${got.narration.beats === 1 ? "" : "s"}${got.narration.pcLines ? `, ${got.narration.pcLines} PC line${got.narration.pcLines === 1 ? "" : "s"}` : ""}${got.narration.stageDrops ? `, ${got.narration.stageDrops} stage drop${got.narration.stageDrops === 1 ? "" : "s"}` : ""}`
          : got?.lightAction
            ? `light ${got.lightAction.action}${got.lightAction.itemId ? ` (${got.lightAction.itemId})` : ""}`
            : got?.next !== undefined
              ? `next ${got.next}`
            : got?.exitMet !== undefined
              ? got.exitMet
                ? `exit met${got.condition !== undefined ? ` (condition ${got.condition})` : ""}`
                : "stay in scene"
              : got?.cast
                ? `cast ${got.cast.spell}${got.cast.ritual ? " as a ritual" : ""}${got.cast.level ? ` with a level ${got.cast.level} slot` : ""} on ${got.cast.targets.join(", ") || "no one"}${got.rollType ? `, spell attack against AC ${got.difficulty}, bonus ${got.modifier}${how(got)}` : ", no roll"}`
                : got?.action
                  ? `${got.action}${got.target ? ` for ${got.target}` : ""}${got.skill ? ` with ${got.skill}` : ""}, no roll`
                  : got?.rollType
                    ? `${got.rollType} ${got.attack ? `on ${got.attack.target}, AC` : "DC"} ${got.difficulty}, bonus ${got.modifier}${how(got)}${got.stakes?.length ? `, stakes: ${got.stakes.map((stake) => `${"dice" in stake ? `${stake.dice} ` : ""}${staked(stake)}`).join("; ")}` : ""}`
                    : "no roll"
  return `${pick}${g.bonus && g.bonus !== "none" ? `, bonus action: ${g.bonus}` : ""}${g.space ? `, ${g.space}` : g.stoppedBy ? `, ${g.stoppedBy}` : ""}`
}
