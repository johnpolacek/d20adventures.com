import { existsSync, readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

// The judge the scene judge's labels were checked against (judge-labels.json). Scene probes and the scene judge run as
// it unless told otherwise, so the judge measured is the judge used, not whatever the CLI calls its default today.
export const LABELS = fileURLToPath(new URL("./judge-labels.json", import.meta.url))
export const PINNED = { provider: "claude", model: "claude-opus-5-5", effort: "medium" }
export const pinnedJudge = (): typeof PINNED => (existsSync(LABELS) ? (JSON.parse(readFileSync(LABELS, "utf8")) as { judge?: typeof PINNED }).judge ?? PINNED : PINNED)
