// The public evaluation catalog, read from docs/evaluations.json when /evaluations is prerendered. It keeps only what the
// page shows: no session ids, session titles or other internal notes reach the browser.

import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

/** One evaluated tool as the page shows it. */
export type Evaluation = {
  id: string
  name: string
  /** Its own site, or its GitHub repo when it has no site. */
  href: string | null
  /** The GitHub repo (`owner/name`), when it differs from `href`. */
  repo: string | null
  status: string
  category: string
  kind: string
  license: string | null
  cost: string | null
  summary: string
  verdict: string
  adoptedParts: string[]
  /** Paths in this repo, each a file or a folder (ending in `/`). */
  whereUsed: string[]
  aliases: string[]
  tags: string[]
  lastEvaluated: string | null
  credit: { author: string | null; handle: string | null; foundVia: string | null; attribution: string | null; updates: { slug: string; title: string }[]; onLicenses: boolean }
}

export type Catalog = { updatedAt: string; items: Evaluation[] }

type RawItem = {
  id: string
  name: string
  aliases?: string[]
  category: string
  kind: string
  url: string | null
  repo: string | null
  license: string | null
  cost: string | null
  status: string
  lastEvaluated: string | null
  summary: string
  verdict: string
  adoptedParts?: string[]
  whereUsed?: string[]
  tags?: string[]
  credit?: { author?: string | null; handle?: string | null; discoveredVia?: string | null; attribution?: string | null; creditedInUpdates?: string[]; creditedOnLicenses?: boolean }
}

// Adopted first, then the rest from most to least used. Within a status, by name.
const STATUS_ORDER = ["adopted", "partially_adopted", "trialed", "parked", "reference_only", "superseded", "rejected"]

const httpUrl = (value: string | null | undefined) => (value && /^https?:\/\//.test(value) ? value : null)
const text = (value: string | null | undefined) => (value && value.trim() ? value.trim() : null)

// A verdict of a tool that did not fit opens with "Rejected". The page says "Skipped", in the same sentence.
const softVerdict = (status: string, verdict: string) => (status === "rejected" ? verdict.replace(/^Rejected\b/, "Skipped") : verdict)

// A path is linked only when it is a file or folder in this repo. Paths on someone's own machine are dropped. The
// check runs only at prerender, so the ignore comment keeps Turbopack from tracing the whole repo into the output.
function repoPaths(paths: string[] = []): string[] {
  const root = process.cwd()
  return paths.filter((p) => p && !p.startsWith("~") && !p.startsWith("/") && !p.includes("..") && existsSync(join(/*turbopackIgnore: true*/ root, p)))
}

// The title of a post on /updates, from its frontmatter, or null when there is no such post.
const titles = new Map<string, string | null>()
function updateTitle(slug: string): string | null {
  if (!/^[a-z0-9-]+$/.test(slug)) return null
  if (!titles.has(slug)) {
    const file = join(process.cwd(), "content/updates", `${slug}.md`)
    const head = existsSync(file) ? readFileSync(file, "utf8").slice(0, 2000) : ""
    const title = head.match(/^title:\s*"?(.+?)"?\s*$/m)?.[1] ?? null
    titles.set(slug, title)
  }
  return titles.get(slug) ?? null
}

export function loadCatalog(): Catalog {
  const doc = JSON.parse(readFileSync(join(process.cwd(), "docs/evaluations.json"), "utf8")) as { updatedAt: string; items: RawItem[] }
  const rank = (status: string) => {
    const i = STATUS_ORDER.indexOf(status)
    return i < 0 ? STATUS_ORDER.length : i
  }
  const items = doc.items
    .map((item): Evaluation => {
      const repo = item.repo && /^[\w.-]+\/[\w.-]+$/.test(item.repo) ? item.repo : null
      const repoUrl = repo ? `https://github.com/${repo}` : null
      const href = httpUrl(item.url) ?? repoUrl
      return {
        id: item.id,
        name: item.name,
        href,
        repo: repoUrl && href?.toLowerCase() !== repoUrl.toLowerCase() ? repo : null,
        status: item.status,
        category: item.category,
        kind: item.kind,
        license: text(item.license),
        cost: text(item.cost),
        summary: item.summary,
        verdict: softVerdict(item.status, item.verdict),
        adoptedParts: item.adoptedParts ?? [],
        whereUsed: repoPaths(item.whereUsed),
        aliases: item.aliases ?? [],
        tags: item.tags ?? [],
        lastEvaluated: text(item.lastEvaluated),
        credit: {
          author: text(item.credit?.author),
          handle: text(item.credit?.handle),
          foundVia: httpUrl(item.credit?.discoveredVia),
          attribution: text(item.credit?.attribution),
          updates: (item.credit?.creditedInUpdates ?? []).flatMap((slug) => {
            const title = updateTitle(slug)
            return title ? [{ slug, title }] : []
          }),
          onLicenses: item.credit?.creditedOnLicenses === true,
        },
      }
    })
    .sort((a, b) => rank(a.status) - rank(b.status) || a.name.localeCompare(b.name, "en", { sensitivity: "base" }))
  return { updatedAt: doc.updatedAt, items }
}
