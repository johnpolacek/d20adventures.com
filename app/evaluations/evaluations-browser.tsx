"use client"

import { useDeferredValue, useMemo, useState } from "react"
import { Button } from "@d20/ui/button"
import { Input } from "@d20/ui/input"
import type { Evaluation } from "./catalog"

const REPO = "https://github.com/johnpolacek/d20adventures.com"

type Tone = "good" | "accent" | "warn" | "plain"

// Each status as the public reads it. "rejected" reads as Not a Fit: the tool did not fit our limits, which says nothing of its worth.
const STATUSES: Record<string, { label: string; tone: Tone; blurb: string }> = {
  adopted: { label: "Adopted", tone: "good", blurb: "In daily use: in the game, the asset pipeline, or how we build." },
  partially_adopted: { label: "Partly Adopted", tone: "good", blurb: "We took a technique, an algorithm, some assets or one piece, not the whole tool." },
  trialed: { label: "Trialed", tone: "accent", blurb: "Tried in a real spike or benchmark. Kept on record, not used in play." },
  parked: { label: "Parked", tone: "warn", blurb: "Promising, and saved for later: a future need, new hardware or a milestone." },
  reference_only: { label: "Reference", tone: "plain", blurb: "Read for ideas, patterns or benchmarks. Never meant as a dependency." },
  superseded: { label: "Superseded", tone: "plain", blurb: "Used for a while, then replaced by another tool or approach." },
  rejected: { label: "Not a Fit", tone: "plain", blurb: "Looked at closely, but it did not fit our hardware, licenses, budget or pipeline when we checked." },
}

const CATEGORIES: Record<string, string> = {
  "3d-generation": "3D Generation",
  "3d-rigging-motion": "Rigging & Motion",
  "3d-mesh-retopo-uv": "Mesh, Retopo & UV",
  "3d-blender-authoring": "Blender",
  "3d-rendering-vfx-stage": "Rendering & VFX",
  "3d-trees-terrain-assets": "Trees, Terrain & Assets",
  "ai-models-llms": "AI Models",
  "ai-image-generation": "Image Generation",
  "ai-agents-dev-tooling": "Agents & Dev Tools",
  "audio-voice-tts": "Audio & Voice",
  "ui-motion-design": "UI & Motion",
  "game-engines-rpg-systems": "Engines & RPG Systems",
  "web-infra-data-auth": "Web Infrastructure",
  "skills-mcps-workflows": "Skills & MCP Servers",
}

const KINDS: Record<string, string> = {
  "asset-pack": "Asset Pack",
  "spec-reference": "Spec",
  addon: "Add-on",
  mcp: "MCP Server",
}

const titleCase = (slug: string) => slug.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
const statusOf = (s: string) => STATUSES[s] ?? { label: titleCase(s), tone: "plain" as Tone, blurb: "" }
const categoryOf = (c: string) => CATEGORIES[c] ?? titleCase(c)
const kindOf = (k: string) => KINDS[k] ?? titleCase(k)

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
const shortDate = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number)
  return m && d ? `${MONTHS[m - 1]} ${d}, ${y}` : iso
}
const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "")
  } catch {
    return url
  }
}
const repoLink = (path: string) => `${REPO}/${path.endsWith("/") ? "tree" : "blob"}/main/${path.replace(/\/$/, "")}`

const ALL = "all"
const STATUS_TABS = Object.keys(STATUSES)

export function EvaluationsBrowser({ items }: { items: Evaluation[] }) {
  const [status, setStatus] = useState(ALL)
  const [category, setCategory] = useState(ALL)
  const [query, setQuery] = useState("")
  const deferredQuery = useDeferredValue(query)

  // Each item's searchable text, lowercased once.
  const haystacks = useMemo(() => new Map(items.map((it) => [it.id, [it.name, ...it.aliases, it.summary, it.verdict, ...it.tags].join("\n").toLowerCase()])), [items])

  const categories = useMemo(() => {
    const seen = [...new Set(items.map((it) => it.category))]
    const order = Object.keys(CATEGORIES)
    return seen.sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99))
  }, [items])

  // Items that match the search, then each filter in turn. A tab counts what the category and search leave, and a
  // category counts what the tab and search leave, so every number says what a click would show.
  const searched = useMemo(() => {
    const words = deferredQuery.toLowerCase().split(/\s+/).filter(Boolean)
    if (!words.length) return items
    return items.filter((it) => {
      const hay = haystacks.get(it.id) ?? ""
      return words.every((w) => hay.includes(w))
    })
  }, [items, haystacks, deferredQuery])

  const inCategory = useMemo(() => (category === ALL ? searched : searched.filter((it) => it.category === category)), [searched, category])
  const inStatus = useMemo(() => (status === ALL ? searched : searched.filter((it) => it.status === status)), [searched, status])
  const shown = useMemo(() => (status === ALL ? inCategory : inCategory.filter((it) => it.status === status)), [inCategory, status])

  const statusCounts = useMemo(() => countBy(inCategory, (it) => it.status), [inCategory])
  const categoryCounts = useMemo(() => countBy(inStatus, (it) => it.category), [inStatus])

  const filtered = status !== ALL || category !== ALL || query.trim() !== ""
  const reset = () => {
    setStatus(ALL)
    setCategory(ALL)
    setQuery("")
  }

  return (
    <section className="ev-browser" aria-label="Evaluations">
      <div className="ev-search">
        <Input
          plain
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by name, tag or verdict"
          aria-label="Search evaluations"
          className="up-field"
          autoComplete="off"
          spellCheck={false}
        />
      </div>

      <div className="up-tabs ev-tabs" role="tablist" aria-label="Status">
        <Button variant="plain" role="tab" aria-selected={status === ALL} onClick={() => setStatus(ALL)}>
          All<span className="up-count">{inCategory.length}</span>
        </Button>
        {STATUS_TABS.map((s) => (
          <Button key={s} variant="plain" role="tab" aria-selected={status === s} onClick={() => setStatus(s)}>
            {statusOf(s).label}
            <span className="up-count">{statusCounts.get(s) ?? 0}</span>
          </Button>
        ))}
      </div>
      {status !== ALL && <p className="ev-blurb">{statusOf(status).blurb}</p>}

      <div className="up-chips ev-chips" role="group" aria-label="Category">
        <Button variant="plain" className="up-chip" aria-pressed={category === ALL} onClick={() => setCategory(ALL)}>
          All Categories
        </Button>
        {categories.map((c) => (
          <Button key={c} variant="plain" className="up-chip" aria-pressed={category === c} onClick={() => setCategory(c)}>
            {categoryOf(c)}
            <span className="ev-chip-count">{categoryCounts.get(c) ?? 0}</span>
          </Button>
        ))}
      </div>

      <p className="ev-result" aria-live="polite">
        {shown.length === items.length ? `Showing all ${items.length}` : `Showing ${shown.length} of ${items.length}`}
        {filtered && (
          <Button variant="plain" className="ev-reset" onClick={reset}>
            Clear Filters
          </Button>
        )}
      </p>

      {shown.length ? (
        <ol className="ev-list">
          {shown.map((it) => (
            <EvaluationCard key={it.id} item={it} />
          ))}
        </ol>
      ) : (
        <div className="ev-empty">
          <p>Nothing matches these filters.</p>
          <Button variant="plain" className="up-btn" onClick={reset}>
            Clear Filters
          </Button>
        </div>
      )}
    </section>
  )
}

function countBy<T>(list: T[], key: (item: T) => string) {
  const counts = new Map<string, number>()
  for (const item of list) counts.set(key(item), (counts.get(key(item)) ?? 0) + 1)
  return counts
}

function EvaluationCard({ item }: { item: Evaluation }) {
  const status = statusOf(item.status)
  const { credit } = item
  const hasCredit = credit.author || credit.handle || credit.foundVia || credit.attribution || credit.updates.length || credit.onLicenses
  const hasMore = item.adoptedParts.length || item.whereUsed.length || hasCredit || item.aliases.length || item.tags.length

  return (
    <li className="ev-card" id={item.id}>
      <header className="ev-head">
        <h3>
          {item.href ? (
            <a href={item.href} target="_blank" rel="noopener noreferrer">
              {item.name}
              <span className="ev-ext" aria-hidden>
                ↗
              </span>
            </a>
          ) : (
            item.name
          )}
        </h3>
        <span className={status.tone === "plain" ? "up-pill" : `up-pill is-${status.tone}`}>{status.label}</span>
      </header>

      <p className="ev-meta">
        <span>{categoryOf(item.category)}</span>
        <span>{kindOf(item.kind)}</span>
        {item.lastEvaluated && <span>Reviewed {shortDate(item.lastEvaluated)}</span>}
      </p>

      <p className="ev-summary">{item.summary}</p>

      <div className="ev-verdict">
        <p className="ev-label">Our Verdict</p>
        <p>{item.verdict}</p>
      </div>

      {(item.license || item.cost) && (
        <dl className="ev-facts">
          {item.license && (
            <div>
              <dt>License</dt>
              <dd>{item.license}</dd>
            </div>
          )}
          {item.cost && (
            <div>
              <dt>Cost</dt>
              <dd>{item.cost}</dd>
            </div>
          )}
        </dl>
      )}

      {hasMore ? (
        <details className="ev-more">
          <summary>More Details</summary>

          {item.adoptedParts.length > 0 && (
            <div className="ev-section">
              <p className="ev-label">What We Use</p>
              <ul className="ev-bullets">
                {item.adoptedParts.map((part) => (
                  <li key={part}>{part}</li>
                ))}
              </ul>
            </div>
          )}

          {item.whereUsed.length > 0 && (
            <div className="ev-section">
              <p className="ev-label">Where It Lives in Our Code</p>
              <ul className="ev-paths">
                {item.whereUsed.map((path) => (
                  <li key={path}>
                    <a href={repoLink(path)} target="_blank" rel="noopener noreferrer">
                      {path}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {hasCredit ? (
            <div className="ev-section">
              <p className="ev-label">Credit</p>
              <dl className="ev-credit">
                {(credit.author || credit.handle) && (
                  <div>
                    <dt>Made By</dt>
                    <dd>
                      {credit.author}
                      {credit.author && credit.handle && " "}
                      {credit.handle && <span className="ev-handle">{credit.handle}</span>}
                    </dd>
                  </div>
                )}
                {credit.attribution && (
                  <div>
                    <dt>Attribution</dt>
                    <dd>{credit.attribution}</dd>
                  </div>
                )}
                {credit.foundVia && (
                  <div>
                    <dt>Found Via</dt>
                    <dd>
                      <a href={credit.foundVia} target="_blank" rel="noopener noreferrer">
                        {hostOf(credit.foundVia)}
                      </a>
                    </dd>
                  </div>
                )}
                {(credit.updates.length > 0 || credit.onLicenses) && (
                  <div>
                    <dt>Credited In</dt>
                    <dd className="ev-credited">
                      {credit.onLicenses && <a href="/licenses">Licenses</a>}
                      {credit.updates.map(({ slug, title }) => (
                        <a key={slug} href={`/updates/${slug}`}>
                          {title}
                        </a>
                      ))}
                    </dd>
                  </div>
                )}
              </dl>
            </div>
          ) : null}

          {item.repo && (
            <p className="ev-section">
              <a href={`https://github.com/${item.repo}`} target="_blank" rel="noopener noreferrer">
                {item.repo} on GitHub
              </a>
            </p>
          )}

          {item.aliases.length > 0 && (
            <p className="ev-section ev-small">
              <span className="ev-label-inline">Also Known As</span> {item.aliases.join(", ")}
            </p>
          )}

          {item.tags.length > 0 && (
            <p className="ev-tags">
              {item.tags.map((tag) => (
                <span key={tag} className="up-pill">
                  {tag}
                </span>
              ))}
            </p>
          )}
        </details>
      ) : null}
    </li>
  )
}
