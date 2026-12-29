import { z } from "zod"

// Where a player's note stands. `pnpm feedback assess` sorts it each morning, and John starts the fix.

export const STATUSES = ["new", "ready", "needs-you", "in-progress", "fixed", "shipped", "closed"] as const
export type Status = (typeof STATUSES)[number]

export const STATUS_LABELS: Record<Status, string> = {
  new: "New",
  ready: "Ready",
  "needs-you": "Needs You",
  "in-progress": "In Progress",
  fixed: "Fixed",
  shipped: "Shipped",
  closed: "Closed",
}

const text = (max: number) => z.string().trim().min(1).max(max)

/** What an agent decides about a note after reading it against the code. */
export const assessmentSchema = z
  .object({
    status: z.enum(["ready", "needs-you", "closed"]),
    type: z.enum(["bug", "content", "gm-behavior", "idea", "praise", "unclear"]),
    severity: z.enum(["high", "medium", "low"]),
    confidence: z.enum(["high", "medium", "low"]),
    summary: text(200),
    // The task for the agent that fixes it, in our own words.
    prompt: text(6000).optional(),
    // Why John is needed, or why it is closed.
    reason: text(1000).optional(),
  })
  .strict()
  .refine((a) => a.status !== "ready" || a.prompt, "A ready note needs a prompt.")
  .refine((a) => a.status === "ready" || a.reason, "Say why the note needs John or is closed.")
export type Assessment = z.infer<typeof assessmentSchema>

export const triageSchema = z.object({
  status: z.enum(STATUSES),
  updatedAt: z.number(),
  type: z.string().optional(),
  severity: z.string().optional(),
  confidence: z.string().optional(),
  summary: z.string().optional(),
  prompt: z.string().optional(),
  reason: z.string().optional(),
  commit: z.string().optional(),
})
export type Triage = z.infer<typeof triageSchema>

export const NEW: Triage = { status: "new", updatedAt: 0 }

export type Change =
  | { do: "assess"; assessment: Assessment }
  | { do: "start" }
  | { do: "needs-you"; reason: string }
  | { do: "fixed"; commit: string }
  | { do: "shipped" }
  | { do: "close"; reason: string }
  | { do: "resolve" }
  | { do: "reopen" }

const FROM: Record<Change["do"], readonly Status[]> = {
  assess: ["new", "ready", "needs-you"],
  start: ["ready"],
  "needs-you": ["ready", "in-progress"],
  fixed: ["in-progress"],
  shipped: ["fixed"],
  close: ["new", "ready", "needs-you", "in-progress"],
  resolve: ["new", "ready", "needs-you", "in-progress", "fixed"],
  reopen: ["in-progress", "fixed", "shipped", "closed"],
}

/** A note's triage after a change, or an error when it is not in a state that allows it. */
export function change(triage: Triage, step: Change, now = Date.now()): Triage {
  if (!FROM[step.do].includes(triage.status)) throw new Error(`A note that is ${STATUS_LABELS[triage.status]} cannot take “${step.do}”.`)
  switch (step.do) {
    case "assess":
      return { ...step.assessment, updatedAt: now }
    case "start":
      return { ...triage, status: "in-progress", updatedAt: now }
    case "needs-you":
      return { ...triage, status: "needs-you", reason: step.reason, updatedAt: now }
    case "fixed":
      return { ...triage, status: "fixed", commit: step.commit, updatedAt: now }
    case "shipped":
      return { ...triage, status: "shipped", updatedAt: now }
    case "close":
      return { ...triage, status: "closed", reason: step.reason, updatedAt: now }
    // John is done with it, from the admin page. What was found and the commit stay with it.
    case "resolve":
      return { ...triage, status: "closed", updatedAt: now }
    case "reopen": {
      const { commit: _commit, reason: _reason, ...rest } = triage
      return { ...rest, status: triage.prompt ? "ready" : "new", updatedAt: now }
    }
  }
}

/** Whether a note still wants work. */
export const isOpen = (status: Status) => status !== "shipped" && status !== "closed"

/** A note's short name: the start of its random id, with nothing of the player's account in it. */
export const refOf = (id: string) => id.split("-").slice(2).join("-").slice(0, 8)
