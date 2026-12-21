// /designs: the design explorations behind the game, in Ledger. Each is a folder of standalone HTML in lab/*-designs
// that lays a choice side by side. `pnpm designs:sync` copies them to public/designs, so every link here opens a
// static file, and the page itself is written once at build from catalog.ts. It asks nothing of a server after that.

import type { Metadata } from "next"
import { LedgerShell } from "@/components/layout/ledger-page"
import { share } from "@/lib/share"
import { EXPLORATIONS, type DesignPage, type Exploration } from "./catalog"
import "./designs.css"

export const dynamic = "force-static"

export const metadata: Metadata = share({
  title: "Design Explorations",
  path: "/designs",
  description: "The design explorations behind D20 Adventures: standalone pages that lay each choice side by side, from the favicon to the lobby, with the one that shipped marked.",
})

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
const longDate = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number)
  return m && d ? `${MONTHS[m - 1]} ${d}, ${y}` : iso
}

const TAKES = EXPLORATIONS.reduce((sum, x) => sum + x.count, 0)
const PAGES = EXPLORATIONS.reduce((sum, x) => sum + 1 + (x.pages?.length ?? 0), 0)

/** An exploration's pages in their rounds: a page that names a round starts one, and the pages after it join it. */
function rounds(pages: DesignPage[]) {
  const out: { name?: string; pages: DesignPage[] }[] = []
  for (const p of pages) {
    if (p.round || out.length === 0) out.push({ name: p.round, pages: [] })
    out[out.length - 1].pages.push(p)
  }
  return out
}

/** One exploration: its picture, what it asked, what came of it, and a way into every page it holds. */
function Item({ x }: { x: Exploration }) {
  const at = (file: string) => `/designs/${x.slug}/${file}`
  const pages = x.pages ?? []
  return (
    <section className="ds-item" id={x.slug}>
      <div className="ds-lead">
        <a className="ds-shot" href={at(x.overview)} target="_blank" rel="noopener">
          <img src={at("preview.jpg")} width={800} height={500} alt={`${x.title}, all ${x.count} ${x.unit.toLowerCase()} side by side`} loading="lazy" />
        </a>
        <div className="ds-text">
          <h2>
            <a href={at(x.overview)} target="_blank" rel="noopener">
              {x.title}
            </a>
          </h2>
          <p className="ds-meta">
            <span>
              <time dateTime={x.date}>{longDate(x.date)}</time>
            </span>
            <span>
              {x.count} {x.unit}
            </span>
          </p>
          <p className="ds-problem">{x.problem}</p>
          {x.shipped && (
            <p className="ds-outcome">
              <span className="up-pill is-good">Shipped</span>
              {x.shipped}
            </p>
          )}
          {x.picked && (
            <p className="ds-outcome">
              <span className="up-pill is-accent">Picked</span>
              {x.picked}
            </p>
          )}
          {x.dropped && (
            <p className="ds-outcome">
              <span className="up-pill">Dropped</span>
              {x.dropped}
            </p>
          )}
          <a className="up-btn ds-open" href={at(x.overview)} target="_blank" rel="noopener">
            {pages.length > 0 ? "Open the Overview" : `Open All ${x.count} ${x.unit}`}
          </a>
        </div>
      </div>
      {x.options && (
        <ul className="ds-options" aria-label={`The ${x.unit.toLowerCase()} on the page`}>
          {x.options.map((name) => (
            <li key={name}>{name}</li>
          ))}
        </ul>
      )}
      {rounds(pages).map((round) => (
        <div key={round.pages[0].file}>
          {round.name && <h3 className="ds-round">{round.name}</h3>}
          <ul className="ds-pages">
            {round.pages.map((p) => (
              <li key={p.file}>
                <a href={at(p.file)} target="_blank" rel="noopener">
                  {p.thumb && <img src={at(p.thumb)} width={800} height={500} alt="" loading="lazy" />}
                  <b>{p.name}</b>
                  {p.note && <span>{p.note}</span>}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  )
}

export default function DesignsPage() {
  return (
    <LedgerShell>
      <div className="up-layout">
        <article className="up-main ds-main">
          <header className="up-title-block">
            <h1>Design Explorations</h1>
            <p className="up-meta">
              <span>
                {EXPLORATIONS.length} explorations, {TAKES} takes, {PAGES} pages you can open.
              </span>
            </p>
          </header>
          <div className="up-prose ds-intro">
            <p>
              Before a screen changes, we often lay the choices side by side as plain HTML and pick with our eyes. These are those pages, kept as they were made. Each one opens
              in a new tab, and most can be clicked, hovered and resized.
            </p>
            <p>They are sketches. The data in them is made up, some links go nowhere, and the game has moved on since. Where one direction shipped, it is marked. So is one where none did.</p>
          </div>
          <nav className="ds-jump" aria-label="Explorations">
            {EXPLORATIONS.map((x) => (
              <a key={x.slug} href={`#${x.slug}`}>
                {x.title}
              </a>
            ))}
          </nav>
          {EXPLORATIONS.map((x) => (
            <Item key={x.slug} x={x} />
          ))}
        </article>
      </div>
    </LedgerShell>
  )
}
