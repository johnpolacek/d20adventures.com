// The steps from the end of the web demo to its next adventure in the desktop app (plans/demo-to-desktop.md). The site
// keeps each one once a day for a signed-in player, and only counts it for anyone else (convex/demoSteps.ts). Convex
// reads this list too, so it imports nothing.

export const DEMO_STEPS = ["continue", "page", "no-tool", "copy", "download", "guide", "email", "email-open", "share", "combat"] as const
export type DemoStep = (typeof DEMO_STEPS)[number]

export const DEMO_STEP_LABELS: Record<DemoStep, string> = {
  continue: "Pressed Continue",
  page: "Saw Next Page",
  "no-tool": "Has No AI Tool",
  copy: "Copied Prompt",
  download: "Download Link",
  guide: "Opened Guide",
  email: "Emailed Link",
  "email-open": "Opened Email",
  share: "Asked a Friend",
  combat: "Combat Demo",
}

/** The steps a page view stands for: every view is `page`, and the address says when it came from the ending or the email. */
export function viewSteps(from: unknown): DemoStep[] {
  if (from === "ending") return ["continue", "page"]
  if (from === "email") return ["email-open", "page"]
  return ["page"]
}

/** How many of an email link a player may ask for in a day, and how long between two. */
export const EMAIL_LIMIT = { perDay: 3, gapMs: 30_000 }

/** Whether a player who last sent at `lastAt`, and `count` times today, may send another. */
export function mayEmail(sent: { count: number; lastAt: number } | null, now: number): boolean {
  return !sent || (sent.count < EMAIL_LIMIT.perDay && now - sent.lastAt >= EMAIL_LIMIT.gapMs)
}

/** Days a step is kept. */
export const STEP_DAYS = 180
