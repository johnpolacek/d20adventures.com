// Local commands and hosted jobs both carry errors as strings. Only send this
// public message across that boundary, never the provider's account details.
export const GM_USAGE_LIMIT = "The Game Master reached its usage limit."
const CLAUDE_WINDOW = "Claude reached its five-hour usage limit."
export const claudeWindowLimited = (message) => typeof message === "string" && message.startsWith(CLAUDE_WINDOW)
export const isUsageLimit = (message) => message === GM_USAGE_LIMIT || claudeWindowLimited(message)

export class UsageLimitError extends Error {
  fatal = true // A fresh session on the same account won't help.
  constructor(info = {}) {
    super(GM_USAGE_LIMIT)
    if (info.rateLimitType === "five_hour") {
      this.message = CLAUDE_WINDOW
      const reset = new Date(info.resetsAt * 1000)
      if (reset.getTime() > Date.now()) {
        this.message += ` It resets at ${reset.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}.`
      }
    }
  }
}

// Fallback for providers which only describe the refusal in an error field.
export function reportsUsageLimit(detail) {
  return typeof detail === "string" && /usage[ _-]?limit|rate[ _-]?limit|insufficient_quota|quota (?:exceeded|exhausted)|exceeded (?:your |the )?(?:current )?quota|(?:hit|reached) your (?:\w+ )?limit|too many requests|\b429\b/i.test(detail)
}
