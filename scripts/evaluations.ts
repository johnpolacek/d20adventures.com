/**
 * CLI for querying, auditing, and maintaining docs/evaluations.json.
 *
 * Commands:
 *   pnpm evals:lookup <query> [--category=<cat>] [--json]
 *   pnpm evals:uncredited [--since=YYYY-MM-DD] [--all] [--json]
 *   pnpm evals:mark-credited <update-slug> <id> [id...]
 *   pnpm evals:check [--fix-counts]
 */
import fs from "node:fs"
import path from "node:path"

const REPO_ROOT = path.resolve(import.meta.dirname, "..")
const CATALOG_PATH = path.join(REPO_ROOT, "docs", "evaluations.json")

const VALID_CATEGORIES = [
  "3d-generation",
  "3d-rigging-motion",
  "3d-mesh-retopo-uv",
  "3d-blender-authoring",
  "3d-rendering-vfx-stage",
  "3d-trees-terrain-assets",
  "ai-models-llms",
  "ai-image-generation",
  "ai-agents-dev-tooling",
  "audio-voice-tts",
  "ui-motion-design",
  "game-engines-rpg-systems",
  "web-infra-data-auth",
  "skills-mcps-workflows",
] as const

const VALID_KINDS = [
  "library",
  "tool",
  "model",
  "service",
  "mcp",
  "skill",
  "addon",
  "asset-pack",
  "engine",
  "framework",
  "spec-reference",
] as const

const VALID_STATUSES = [
  "adopted",
  "partially_adopted",
  "trialed",
  "parked",
  "rejected",
  "superseded",
  "reference_only",
] as const

const STATUS_RANK: Record<string, number> = {
  adopted: 6,
  partially_adopted: 5,
  superseded: 4,
  trialed: 3,
  parked: 2,
  rejected: 1,
  reference_only: 0,
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const ID_RE = /^[a-z0-9][a-z0-9-]*$/
const HANDLE_RE = /^@[A-Za-z0-9_]+$/

type SessionSource = { cli: "antigravity" | "claude" | "codex"; date: string | null; sessionId: string; title: string }
type DocSource = { doc: string }
type EvaluationCredit = {
  author: string | null
  handle: string | null
  discoveredVia: string | null
  attribution: string | null
  updateCredit: "pending" | "credited" | "not_applicable"
  creditedInUpdates: string[]
  creditedOnLicenses: boolean
}
type EvaluationItem = {
  id: string
  name: string
  aliases: string[]
  category: string
  kind: string
  url: string | null
  repo: string | null
  license: string | null
  cost: string | null
  status: string
  firstEvaluated: string | null
  lastEvaluated: string | null
  summary: string
  verdict: string
  adoptedParts: string[]
  whereUsed: string[]
  tags: string[]
  sources: Array<SessionSource | DocSource>
  credit: EvaluationCredit
}
type EvaluationsDoc = {
  $schema?: string
  version: number
  updatedAt: string
  description: string
  coverage: {
    antigravitySessionsScanned?: number
    claudeSessionsScanned?: number
    codexSessionsScanned?: number
    totalSessionsScanned?: number
    repoDocsScanned?: boolean
    totalEvaluatedItems: number
    byStatus: Record<string, number>
    byCategory: Record<string, number>
    maintenanceRule?: string
  }
  statuses: Record<string, string>
  categories: string[]
  items: EvaluationItem[]
}

function readCatalog(): EvaluationsDoc {
  return JSON.parse(fs.readFileSync(CATALOG_PATH, "utf8")) as EvaluationsDoc
}

function writeCatalog(doc: EvaluationsDoc): void {
  fs.writeFileSync(CATALOG_PATH, JSON.stringify(doc, null, 2) + "\n", "utf8")
}

function todayLocalIso(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, "0")
  const d = String(now.getDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

function normalizeQuery(raw: string): { raw: string; needle: string; repoSlug: string | null } {
  const trimmed = raw.trim()
  const low = trimmed.toLowerCase().replace(/\/+$/, "")
  const ghMatch = low.match(/(?:github\.com|huggingface\.co|git\.patch\.gg)\/([a-z0-9_.-]+\/[a-z0-9_.-]+)/)
  const repoSlug = ghMatch ? ghMatch[1].replace(/\.git$/, "") : null
  const needle = repoSlug ?? low.replace(/^https?:\/\/(www\.)?/, "")
  return { raw: trimmed, needle, repoSlug }
}

function scoreItem(it: EvaluationItem, needle: string, repoSlug: string | null): number {
  const id = it.id.toLowerCase()
  const name = it.name.toLowerCase()
  const repo = (it.repo ?? "").toLowerCase()
  const url = (it.url ?? "").toLowerCase()
  const aliases = it.aliases.map((a) => a.toLowerCase())
  const tags = it.tags.map((t) => t.toLowerCase())

  if (repoSlug && (repo === repoSlug || aliases.includes(repoSlug) || url.includes(repoSlug))) return 100
  if (id === needle || name === needle || repo === needle || aliases.includes(needle)) return 95
  if (url && needle.length >= 4 && url.includes(needle)) return 85
  if (id.includes(needle) || name.includes(needle) || repo.includes(needle)) return 70
  if (aliases.some((a) => a.includes(needle))) return 65
  if (tags.some((t) => t === needle || t.includes(needle))) return 50
  if (it.category.toLowerCase().includes(needle)) return 40
  if (it.summary.toLowerCase().includes(needle) || it.verdict.toLowerCase().includes(needle)) return 25
  return 0
}

function formatItem(it: EvaluationItem): string {
  const lines = [
    `[${it.status.toUpperCase()}] ${it.name} (${it.id})`,
    `  category: ${it.category} | kind: ${it.kind} | evaluated: ${it.firstEvaluated ?? "?"} .. ${it.lastEvaluated ?? "?"}`,
  ]
  if (it.url || it.repo) lines.push(`  source:   ${it.url ?? ""}${it.repo ? ` (repo: ${it.repo})` : ""}`.trimEnd())
  if (it.license || it.cost) lines.push(`  terms:    license=${it.license ?? "unknown"} | cost=${it.cost ?? "unknown"}`)
  lines.push(`  summary:  ${it.summary}`)
  lines.push(`  verdict:  ${it.verdict}`)
  if (it.adoptedParts.length) lines.push(`  adopted:  ${it.adoptedParts.join("; ")}`)
  if (it.whereUsed.length) lines.push(`  used in:  ${it.whereUsed.join(", ")}`)
  const c = it.credit
  if (c) {
    const bits = [
      c.author ? `author=${c.author}` : null,
      c.handle ? `handle=${c.handle}` : null,
      c.discoveredVia ? `via=${c.discoveredVia}` : null,
      c.attribution ? `attribution="${c.attribution}"` : null,
      `updateCredit=${c.updateCredit}`,
      `updates=[${c.creditedInUpdates.join(", ")}]`,
      `licenses=${c.creditedOnLicenses ? "yes" : "no"}`,
    ].filter(Boolean)
    lines.push(`  credit:   ${bits.join(" | ")}`)
  }
  return lines.join("\n")
}

function runLookup(args: string[]): void {
  const jsonMode = args.includes("--json")
  const catArg = args.find((a) => a.startsWith("--category="))?.slice("--category=".length)
  const queryParts = args.filter((a) => !a.startsWith("--"))
  const doc = readCatalog()

  if (!queryParts.length && !catArg) {
    console.error("Usage: pnpm evals:lookup <url-or-name> [--category=<cat>] [--json]")
    process.exit(1)
  }

  const query = queryParts.join(" ")
  const { needle, repoSlug } = normalizeQuery(query)

  const scored = query
    ? doc.items
        .map((item) => ({ item, score: scoreItem(item, needle, repoSlug) }))
        .filter((x) => x.score > 0 && (!catArg || x.item.category === catArg))
        .sort((a, b) => b.score - a.score || (STATUS_RANK[b.item.status] ?? 0) - (STATUS_RANK[a.item.status] ?? 0))
    : doc.items
        .filter((item) => item.category === catArg)
        .map((item) => ({ item, score: 50 }))

  const exactHits = scored.filter((x) => x.score >= 70).map((x) => x.item)
  const related = scored.slice(0, 12).map((x) => x.item)

  // Surface same-category adopted/partially_adopted baseline tools to compare against
  const targetCat = catArg ?? exactHits[0]?.category ?? related[0]?.category ?? null
  const categoryBaseline = targetCat
    ? doc.items.filter(
        (it) =>
          it.category === targetCat &&
          (it.status === "adopted" || it.status === "partially_adopted") &&
          !exactHits.some((e) => e.id === it.id),
      )
    : []

  if (jsonMode) {
    console.log(
      JSON.stringify(
        {
          query,
          exactMatchCount: exactHits.length,
          matches: related,
          categoryBaseline: { category: targetCat, items: categoryBaseline.map((i) => ({ id: i.id, name: i.name, status: i.status, summary: i.summary })) },
        },
        null,
        2,
      ),
    )
    return
  }

  if (exactHits.length > 0) {
    console.log(`Found ${exactHits.length} direct match(es) in docs/evaluations.json:\n`)
    for (const it of exactHits) {
      console.log(formatItem(it))
      console.log()
    }
  } else if (related.length > 0) {
    console.log(`No exact match for "${query}". Closest related entries (${related.length}):\n`)
    for (const it of related.slice(0, 8)) {
      console.log(formatItem(it))
      console.log()
    }
  } else {
    console.log(`No matches for "${query}" in docs/evaluations.json (293+ catalog entries checked).`)
  }

  if (categoryBaseline.length > 0) {
    console.log(`Active baseline in category "${targetCat}" (${categoryBaseline.length} adopted / partially_adopted):`)
    for (const it of categoryBaseline) {
      console.log(`  - [${it.status}] ${it.name} (${it.id}): ${it.summary}`)
    }
  }
}

function needsAttributionFlag(it: EvaluationItem): boolean {
  const lic = (it.license ?? "").toLowerCase()
  if (!lic) return false
  return /\b(mit|apache|cc[\s-]?by|gpl|agpl|attribution|hi3d|llama)\b/.test(lic)
}

function runUncredited(args: string[]): void {
  const jsonMode = args.includes("--json")
  const allMode = args.includes("--all")
  const sinceArg = args.find((a) => a.startsWith("--since="))?.slice("--since=".length)
  const doc = readCatalog()

  const eligible = doc.items.filter((it) => {
    if (allMode) {
      if (it.status !== "adopted" && it.status !== "partially_adopted" && it.status !== "trialed") return false
      if ((it.credit?.creditedInUpdates ?? []).length > 0) return false
      if (sinceArg && it.lastEvaluated && it.lastEvaluated < sinceArg) return false
      return true
    }
    if (it.credit?.updateCredit !== "pending") return false
    if (sinceArg && it.lastEvaluated && it.lastEvaluated < sinceArg) return false
    return true
  })

  if (jsonMode) {
    console.log(
      JSON.stringify(
        {
          mode: allMode ? "all" : "pending",
          since: sinceArg ?? null,
          count: eligible.length,
          items: eligible.map((it) => ({
            id: it.id,
            name: it.name,
            status: it.status,
            lastEvaluated: it.lastEvaluated,
            url: it.url,
            repo: it.repo,
            license: it.license,
            credit: it.credit,
            whereUsed: it.whereUsed,
            needsLicenseCheck: needsAttributionFlag(it) && !it.credit.creditedOnLicenses,
          })),
        },
        null,
        2,
      ),
    )
    return
  }

  console.log(
    allMode
      ? `All uncredited adopted/partially_adopted/trialed items${sinceArg ? ` (since ${sinceArg})` : ""}: ${eligible.length}\n`
      : `Pending /updates credits (updateCredit == "pending"${sinceArg ? `, since ${sinceArg}` : ""}): ${eligible.length}\n`,
  )
  if (eligible.length === 0) {
    console.log("None — no pending /updates credits.")
    return
  }
  for (const it of eligible) {
    const licFlag = needsAttributionFlag(it) && !it.credit.creditedOnLicenses ? " [check /licenses]" : ""
    console.log(`- ${it.name} (${it.id}) [${it.status}, ${it.lastEvaluated ?? "undated"}]${licFlag}`)
    console.log(`  source: ${it.url ?? it.repo ?? "(none)"} | license: ${it.license ?? "unknown"}`)
    console.log(
      `  credit: author=${it.credit.author ?? "unknown"} | handle=${it.credit.handle ?? "unverified"} | via=${it.credit.discoveredVia ?? "none"}`,
    )
    if (it.credit.attribution) console.log(`  attribution: ${it.credit.attribution}`)
    if (it.whereUsed.length) console.log(`  whereUsed: ${it.whereUsed.join(", ")}`)
  }
}

function recomputeCoverage(doc: EvaluationsDoc): {
  totalEvaluatedItems: number
  byStatus: Record<string, number>
  byCategory: Record<string, number>
} {
  const statusCounts: Record<string, number> = {}
  const catCounts: Record<string, number> = {}
  for (const it of doc.items) {
    statusCounts[it.status] = (statusCounts[it.status] ?? 0) + 1
    catCounts[it.category] = (catCounts[it.category] ?? 0) + 1
  }
  const byStatus: Record<string, number> = {}
  for (const s of Object.keys(statusCounts).sort((a, b) => (STATUS_RANK[b] ?? 0) - (STATUS_RANK[a] ?? 0))) {
    byStatus[s] = statusCounts[s]
  }
  const byCategory: Record<string, number> = {}
  for (const c of VALID_CATEGORIES) {
    if (catCounts[c]) byCategory[c] = catCounts[c]
  }
  return { totalEvaluatedItems: doc.items.length, byStatus, byCategory }
}

function validateCatalog(doc: EvaluationsDoc): string[] {
  const errors: string[] = []
  if (doc.version !== 1) errors.push(`version must be 1, got ${doc.version}`)
  if (!DATE_RE.test(doc.updatedAt)) errors.push(`invalid updatedAt: ${doc.updatedAt}`)
  if (!Array.isArray(doc.items)) {
    errors.push("items must be an array")
    return errors
  }

  const seenIds = new Set<string>()
  const seenRepos = new Map<string, string>()

  for (const it of doc.items) {
    if (!it.id || !ID_RE.test(it.id)) errors.push(`invalid kebab id: ${it.id}`)
    if (seenIds.has(it.id)) errors.push(`duplicate id: ${it.id}`)
    seenIds.add(it.id)

    if (!it.name?.trim()) errors.push(`missing name on ${it.id}`)
    if (!it.summary?.trim()) errors.push(`missing summary on ${it.id}`)
    if (!it.verdict?.trim()) errors.push(`missing verdict on ${it.id}`)
    if (!VALID_CATEGORIES.includes(it.category as (typeof VALID_CATEGORIES)[number])) {
      errors.push(`invalid category "${it.category}" on ${it.id}`)
    }
    if (!VALID_KINDS.includes(it.kind as (typeof VALID_KINDS)[number])) {
      errors.push(`invalid kind "${it.kind}" on ${it.id}`)
    }
    if (!VALID_STATUSES.includes(it.status as (typeof VALID_STATUSES)[number])) {
      errors.push(`invalid status "${it.status}" on ${it.id}`)
    }
    if (it.repo) {
      const r = it.repo.toLowerCase().trim()
      if (seenRepos.has(r)) errors.push(`duplicate repo "${it.repo}" on ${it.id} and ${seenRepos.get(r)}`)
      else seenRepos.set(r, it.id)
    }
    if (it.firstEvaluated !== null && !DATE_RE.test(it.firstEvaluated)) {
      errors.push(`invalid firstEvaluated "${it.firstEvaluated}" on ${it.id}`)
    }
    if (it.lastEvaluated !== null && !DATE_RE.test(it.lastEvaluated)) {
      errors.push(`invalid lastEvaluated "${it.lastEvaluated}" on ${it.id}`)
    }
    if (it.firstEvaluated && it.lastEvaluated && it.firstEvaluated > it.lastEvaluated) {
      errors.push(`firstEvaluated > lastEvaluated on ${it.id}`)
    }
    if (!Array.isArray(it.sources) || it.sources.length === 0) {
      errors.push(`missing sources on ${it.id}`)
    }
    if (!it.credit || typeof it.credit !== "object") {
      errors.push(`missing credit object on ${it.id}`)
    } else {
      if (it.credit.handle !== null && !HANDLE_RE.test(it.credit.handle)) {
        errors.push(`invalid credit.handle "${it.credit.handle}" on ${it.id} (must start with @)`)
      }
      if (!["pending", "credited", "not_applicable"].includes(it.credit.updateCredit)) {
        errors.push(`invalid credit.updateCredit "${it.credit.updateCredit}" on ${it.id}`)
      }
      if (!Array.isArray(it.credit.creditedInUpdates)) {
        errors.push(`credit.creditedInUpdates must be an array on ${it.id}`)
      }
      if (it.credit.updateCredit === "credited" && it.credit.creditedInUpdates.length === 0) {
        errors.push(`credit.updateCredit is "credited" but creditedInUpdates is empty on ${it.id}`)
      }
      if (typeof it.credit.creditedOnLicenses !== "boolean") {
        errors.push(`credit.creditedOnLicenses must be boolean on ${it.id}`)
      }
    }
  }

  const expected = recomputeCoverage(doc)
  if (doc.coverage.totalEvaluatedItems !== expected.totalEvaluatedItems) {
    errors.push(
      `coverage.totalEvaluatedItems is ${doc.coverage.totalEvaluatedItems}, expected ${expected.totalEvaluatedItems} (run: pnpm evals:check --fix-counts)`,
    )
  }
  if (JSON.stringify(doc.coverage.byStatus) !== JSON.stringify(expected.byStatus)) {
    errors.push(`coverage.byStatus out of sync (run: pnpm evals:check --fix-counts)`)
  }
  if (JSON.stringify(doc.coverage.byCategory) !== JSON.stringify(expected.byCategory)) {
    errors.push(`coverage.byCategory out of sync (run: pnpm evals:check --fix-counts)`)
  }

  return errors
}

function sortAndFixCounts(doc: EvaluationsDoc): void {
  const catIndex = new Map<string, number>(VALID_CATEGORIES.map((c, i) => [c, i]))
  doc.items.sort((a, b) => {
    const ca = catIndex.get(a.category) ?? 99
    const cb = catIndex.get(b.category) ?? 99
    if (ca !== cb) return ca - cb
    const sa = STATUS_RANK[a.status] ?? 0
    const sb = STATUS_RANK[b.status] ?? 0
    if (sa !== sb) return sb - sa
    return a.name.toLowerCase().localeCompare(b.name.toLowerCase())
  })
  const expected = recomputeCoverage(doc)
  doc.coverage.totalEvaluatedItems = expected.totalEvaluatedItems
  doc.coverage.byStatus = expected.byStatus
  doc.coverage.byCategory = expected.byCategory
  doc.updatedAt = todayLocalIso()
}

function runCheck(args: string[]): void {
  const fixCounts = args.includes("--fix-counts")
  const doc = readCatalog()
  if (fixCounts) {
    sortAndFixCounts(doc)
    writeCatalog(doc)
  }
  const errors = validateCatalog(doc)
  if (errors.length > 0) {
    console.error(`docs/evaluations.json failed validation (${errors.length} error(s)):`)
    for (const e of errors) console.error(`  - ${e}`)
    process.exit(1)
  }
  console.log(`evaluations.json OK (${doc.items.length} items, ${Object.keys(doc.coverage.byCategory).length} categories)`)
}

function runMarkCredited(args: string[]): void {
  const [rawSlug, ...ids] = args.filter((a) => !a.startsWith("--"))
  if (!rawSlug || ids.length === 0) {
    console.error("Usage: pnpm evals:mark-credited <update-MM-DD-YYYY> <id> [id...]")
    process.exit(1)
  }
  const slug = rawSlug.replace(/\.md$/, "")
  const doc = readCatalog()
  const byId = new Map(doc.items.map((it) => [it.id, it]))
  const missing: string[] = []
  let changed = 0
  for (const id of ids) {
    const it = byId.get(id)
    if (!it) {
      missing.push(id)
      continue
    }
    if (!it.credit.creditedInUpdates.includes(slug)) {
      it.credit.creditedInUpdates = [...it.credit.creditedInUpdates, slug].sort()
      changed++
    }
    it.credit.updateCredit = "credited"
  }
  if (missing.length > 0) {
    console.error(`Unknown evaluation id(s): ${missing.join(", ")}`)
    process.exit(1)
  }
  sortAndFixCounts(doc)
  const errors = validateCatalog(doc)
  if (errors.length > 0) {
    console.error("Validation failed after marking credited:", errors)
    process.exit(1)
  }
  writeCatalog(doc)
  console.log(`Marked ${changed} item(s) credited in "${slug}" (${ids.join(", ")}).`)
}

const [cmd, ...rest] = process.argv.slice(2)
switch (cmd) {
  case "lookup":
  case "find":
  case "search":
    runLookup(rest)
    break
  case "uncredited":
    runUncredited(rest)
    break
  case "mark-credited":
    runMarkCredited(rest)
    break
  case "check":
    runCheck(rest)
    break
  default:
    console.error(
      "Usage: tsx scripts/evaluations.ts <lookup|uncredited|mark-credited|check> [args...]",
    )
    process.exit(1)
}
