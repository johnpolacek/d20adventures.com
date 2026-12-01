// Design exploration "Compendium", round two of the Atlas: everything in the Realm of Myr gets a page, and the hub
// becomes a front door.
//
//   /dev/realm/atlas-compendium                         the hub: the realm, the way into the adventures, three ways in
//   /dev/realm/atlas-compendium/lands                   the lands, by region
//   /dev/realm/atlas-compendium/lands/kordavos          a land: its lore, its organizations, the peoples from it
//   /dev/realm/atlas-compendium/organizations[/slug]    the organizations, and one: where it sits, who else is there
//   /dev/realm/atlas-compendium/peoples[/id]            the peoples, and one: where they come from, what species
//   /dev/realm/atlas-compendium/ways                    Technology and Magic
//
// Gated to development: notFound() elsewhere.

import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import type { CSSProperties, ReactNode } from "react"
import { buttonClassName, buttonStyle } from "@d20/ui/button"
import Image from "@d20/ui/native-image"
import { Heading } from "@d20/ui/typography/heading"
import { textShadow, textShadowSpread } from "@d20/ui/typography/styles"
import { cn } from "@d20/ui/utils"
import { partyLabel } from "@/components/views/adventure-preview"
import { isDev } from "@/lib/auth-utils"
import { picture } from "@/lib/images"
import { getCachedSettingAdventures } from "@/lib/setting-cache"
import { getLocalWikiAdventureDefinition } from "@/lib/wiki-adventures/local-runtime"
import type { AdventurePlan } from "@/types/adventure-plan"
import { CompendiumNav } from "../compendium-nav"
import {
  BASE,
  type Compendium,
  type Entry,
  type Folk,
  type Land,
  type NavPlace,
  type Org,
  REGIONS,
  SECTIONS,
  SETTING_ID,
  type SectionId,
  imageOf,
  loadCompendium,
  navModel,
  neighbors,
  paragraphs,
  short,
} from "../data"
import { EntryCard, EntryRow, Hero, Kicker, LandFeature, Panel, Pager, Prose, Rule, SectionHead } from "../parts"

type Props = { params: Promise<{ path?: string[] }> }

type View = { section: null } | { section: "ways" } | { section: Exclude<SectionId, "ways">; entry?: Entry }

function resolve(c: Compendium, parts: string[] | undefined): View | null {
  const [section, id, ...rest] = parts ?? []
  if (!section) return { section: null }
  if (rest.length) return null
  if (section === "ways") return id ? null : { section: "ways" }
  if (section !== "lands" && section !== "organizations" && section !== "peoples") return null
  if (!id) return { section }
  const list: Entry[] = section === "lands" ? c.lands : section === "organizations" ? c.orgs : c.peoples
  const entry = list.find((e) => e.slug === id)
  return entry ? { section, entry } : null
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const c = await loadCompendium().catch(() => null)
  if (!c) return {}
  const view = resolve(c, (await props.params).path)
  if (!view) return {}
  const label = view.section === null ? null : view.section === "ways" ? "The Ways of Myr" : "entry" in view && view.entry ? view.entry.name : SECTIONS.find((s) => s.id === view.section)!.label
  return { title: label ? `${label} | ${c.setting.name}` : c.setting.name }
}

export default async function CompendiumPage(props: Props) {
  if (!isDev()) notFound()
  const c = await loadCompendium()
  const view = resolve(c, (await props.params).path)
  if (!view) notFound()

  const model = navModel(c)
  let place: NavPlace
  if (view.section === null) place = { section: null, title: c.setting.name }
  else if (view.section === "ways") place = { section: "ways", title: "The Ways of Myr" }
  else if (view.entry) {
    const { prev, next } = neighbors(c, view.entry)
    place = { section: view.section, entry: view.entry.href, title: view.entry.name, prev: { name: prev.name, href: prev.href }, next: { name: next.name, href: next.href } }
  } else place = { section: view.section, title: SECTIONS.find((s) => s.id === view.section)!.label }

  return (
    <div className="fade-in relative flex min-h-screen flex-col">
      <CompendiumNav model={model} place={place} />
      {view.section === null ? (
        <Hub c={c} />
      ) : view.section === "ways" ? (
        <Ways c={c} />
      ) : !view.entry ? (
        <Index c={c} section={view.section} />
      ) : view.entry.kind === "lands" ? (
        <LandPage c={c} land={view.entry} />
      ) : view.entry.kind === "organizations" ? (
        <OrgPage c={c} org={view.entry} />
      ) : (
        <PeoplePage c={c} folk={view.entry} />
      )}
    </div>
  )
}

// ---------------------------------------------------------------- the hub

async function Hub({ c }: { c: Compendium }) {
  const { setting } = c
  let featured: AdventurePlan | undefined
  let adventureCount = 0
  try {
    const published = (await getCachedSettingAdventures(SETTING_ID)).filter((a) => !a.draft)
    adventureCount = published.length
    featured = published.find((a) => getLocalWikiAdventureDefinition(SETTING_ID, a.id)?.featured) ?? published[0]
  } catch {
    // The hub stands without its adventure, behind the plain link.
  }
  const adventuresHref = `/settings/${SETTING_ID}/play`
  const [lede, ...rest] = paragraphs(setting.description)

  const ways = [
    { section: SECTIONS[0], count: c.lands.length, line: "From the frontier where adventures begin to the far elven realms.", entries: c.lands as Entry[] },
    { section: SECTIONS[1], count: c.orgs.length, line: "The faiths, clans and orders that hold power, and where each one sits.", entries: c.orgs as Entry[] },
    { section: SECTIONS[2], count: c.peoples.length, line: "The folk a hero can come from: their homelands, species and names.", entries: c.peoples as Entry[] },
  ]

  return (
    <>
      <Hero image={setting.image} alt={setting.name} size="hub">
        <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
          <Kicker center className="enter-fade mb-3 [--i:2]">
            A Setting for Fifth Edition
          </Kicker>
          <Heading variant="h1" className="enter-rise text-5xl sm:text-7xl [--i:3]" style={textShadowSpread}>
            {setting.name}
          </Heading>
          <p className="enter-rise mt-4 max-w-2xl text-base text-white/90 sm:text-xl [--i:5]" style={textShadowSpread}>
            {lede}
          </p>
          <div className="enter-rise mt-7 flex flex-wrap items-center justify-center gap-3 [--i:7]">
            <Link href={adventuresHref} className={buttonClassName("epic")} style={buttonStyle("epic")}>
              Go to Adventures
            </Link>
          </div>
        </div>
      </Hero>

      {/* Three ways in. Each card opens its index, and its first names open their pages. */}
      <section aria-labelledby="ways-in" className="relative z-10 px-4 pt-8 sm:pt-10">
        <div className="mx-auto max-w-6xl">
          <h2 id="ways-in" className="sr-only">
            Explore the Realm
          </h2>
          <ul className="grid gap-3 sm:gap-5 md:grid-cols-3">
            {ways.map((w, i) => (
              <li key={w.section.id} className="enter-rise flex flex-col" style={{ "--i": 8 + i } as CSSProperties}>
                <WayCard {...w} />
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* The rest of the realm in its own words, beside the way into its adventures. */}
      <section className="px-4 py-12 sm:py-16">
        <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[minmax(0,1fr)_25rem] lg:gap-14">
          <div>
            <Kicker className="mb-4">The Realm</Kicker>
            <Prose text={rest.join("\n\n")} lead />
            <Link href={`${BASE}/ways`} className="group mt-8 flex items-center justify-between gap-4 rounded-xl border border-white/12 bg-white/[0.03] px-5 py-4 transition-[border-color,background-color] duration-500 ease-max hover:border-white/30 hover:bg-white/5">
              <span>
                <span className="block font-mono text-3xs uppercase tracking-label text-accent-400/90">The Ways of Myr</span>
                <span className="mt-1 block font-display text-lg font-bold text-white transition-colors duration-500 ease-max group-hover:text-accent-200">Technology and Magic</span>
              </span>
              <span aria-hidden className="font-display text-xl text-accent-300">→</span>
            </Link>
          </div>
          {featured && (
            <div className="max-lg:order-first">
              <Kicker className="mb-4">Begin Here</Kicker>
              <Link href={`/settings/${SETTING_ID}/${featured.id}`} className="group hover-ring block overflow-hidden rounded-xl border border-white/15 bg-black hover:border-white/30">
                <div className="relative aspect-[16/9]">
                  <Image {...picture(featured.image, "(min-width: 1024px) 400px, 100vw")} alt="" fill loading="lazy" className="object-cover transition-[scale] duration-1000 ease-max group-hover:scale-[1.03]" />
                  <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black to-transparent" />
                </div>
                <div className="flex flex-col items-start gap-3 px-5 pb-6">
                  <span className="rounded bg-white/10 px-2 py-1 font-mono text-3xs text-white">{partyLabel(featured.party)}</span>
                  <Heading variant="h3" as="h3" style={textShadow}>
                    {featured.title}
                  </Heading>
                  <p className="line-clamp-3 text-base text-zinc-300">{featured.teaser || featured.overview}</p>
                  <span className={cn(buttonClassName("epic", "sm"), "pointer-events-none mt-1")} style={buttonStyle("epic", "sm")}>
                    View Adventure
                  </span>
                </div>
              </Link>
              {adventureCount > 1 && (
                <Link href={adventuresHref} className="mt-4 block text-center font-display text-sm font-bold uppercase tracking-label text-accent-300 transition-colors duration-500 ease-max hover:text-white">
                  All {adventureCount} Adventures →
                </Link>
              )}
            </div>
          )}
        </div>
      </section>
    </>
  )
}

function WayCard({ section, count, line, entries }: { section: (typeof SECTIONS)[number]; count: number; line: string; entries: Entry[] }) {
  // Three pictures from the section, side by side; a people wears its homeland's, so take distinct ones.
  const images = [...new Set(entries.map(imageOf).filter((x): x is string => Boolean(x)))].slice(0, 3)
  const named = entries.slice(0, 2)
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-xl border border-white/15 bg-black">
      <Link href={section.href} className="group relative block">
        <div className="relative grid h-24 grid-cols-3 gap-px bg-white/10 sm:h-36">
          {images.map((src) => (
            <div key={src} className="relative overflow-hidden">
              <Image {...picture(src, "(min-width: 768px) 12vw, 33vw")} alt="" fill loading="lazy" className="object-cover transition-[scale] duration-1000 ease-max group-hover:scale-110" />
            </div>
          ))}
          <div className="absolute inset-0 bg-gradient-to-t from-black via-black/30 to-transparent" />
        </div>
        <div className="relative -mt-8 flex items-end justify-between gap-3 px-5">
          <span>
            <span className="block font-display text-4xl font-bold leading-none text-accent-300" style={textShadowSpread}>
              {count}
            </span>
            <span className="mt-1 block font-display text-2xl font-bold text-white transition-colors duration-500 ease-max group-hover:text-accent-200" style={textShadow}>
              {section.label}
            </span>
          </span>
          <span aria-hidden className="pb-1 font-display text-xl text-accent-300 transition-transform duration-500 ease-max">
            →
          </span>
        </div>
        <p className="px-5 pt-2 text-sm text-white/65">{line}</p>
      </Link>
      <p className="mt-auto px-5 pb-5 pt-3 font-display text-sm text-white/45">
        {named.map((e) => (
          <span key={e.slug}>
            <Link href={e.href} className="text-white/80 underline decoration-white/20 underline-offset-4 transition-colors duration-500 ease-max hover:text-accent-300 hover:decoration-accent-400">
              {e.name}
            </Link>
            {", "}
          </span>
        ))}
        <Link href={section.href} className="text-white/55 transition-colors duration-500 ease-max hover:text-accent-300">
          and {count - named.length} more
        </Link>
      </p>
    </div>
  )
}

// ---------------------------------------------------------------- an index

function Index({ c, section }: { c: Compendium; section: Exclude<SectionId, "ways"> }) {
  const s = SECTIONS.find((x) => x.id === section)!
  const intro =
    section === "lands"
      ? `${c.lands.length} lands, from the frontier where adventures begin to realms far from home.`
      : section === "organizations"
        ? `${c.orgs.length} faiths, clans and orders, each with its seat in one of the lands.`
        : `${c.peoples.length} peoples a hero can come from, each with its homeland and the species born to it.`

  const groups: { title: string; href?: string; blurb?: string; entries: Entry[] }[] =
    section === "lands"
      ? REGIONS.map((r) => ({ title: r.name, blurb: r.blurb, entries: c.lands.filter((l) => l.region === r.name) })).filter((g) => g.entries.length)
      : section === "organizations"
        ? c.lands.filter((l) => l.orgs.length).map((l) => ({ title: `In ${l.name}`, href: l.href, entries: l.orgs }))
        : [{ title: "", entries: c.peoples }]

  let n = 0
  return (
    <>
      <header className="border-b border-white/10 bg-gradient-to-b from-white/[0.04] to-transparent px-4 pb-8 pt-8 sm:pb-10 sm:pt-12">
        <div className="mx-auto max-w-6xl">
          <Kicker className="enter-fade mb-3">The Compendium of {c.setting.name}</Kicker>
          <Heading variant="h1" className="enter-rise [--i:2]" style={textShadowSpread}>
            {s.label}
          </Heading>
          <p className="enter-rise mt-3 max-w-2xl text-lg text-white/70 [--i:3]">{intro}</p>
          <ul className="enter-rise mt-6 flex flex-wrap gap-2 [--i:4]">
            {SECTIONS.filter((x) => x.id !== section).map((x) => (
              <li key={x.id}>
                <Link href={x.href} className="block rounded-full border border-white/15 px-3.5 py-1.5 font-display text-sm text-white/70 transition-colors duration-500 ease-max hover:border-accent-400/60 hover:text-accent-200">
                  {x.label} →
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </header>
      <div className="px-4 pb-20">
        <div className="mx-auto max-w-6xl">
          {groups.map((g) => (
            <section key={g.title || "all"} className="mt-10 sm:mt-14">
              {g.title && (
                <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-white/10 pb-3">
                  <Heading variant="h3" as="h2">
                    {g.href ? (
                      <Link href={g.href} className="transition-colors duration-500 ease-max hover:text-white">
                        {g.title}
                      </Link>
                    ) : (
                      g.title
                    )}
                  </Heading>
                  {g.blurb && <p className="text-sm text-white/50">{g.blurb}</p>}
                </div>
              )}
              <ul className={cn("grid gap-2.5 sm:grid-cols-2 sm:gap-4 lg:gap-5", section === "lands" ? "lg:grid-cols-4" : section === "peoples" ? "lg:grid-cols-5" : "lg:grid-cols-2")}>
                {g.entries.map((e) => (
                  <li key={e.slug} className={cn(section === "lands" && g.entries.length === 1 && "sm:col-span-2")}>
                    <EntryCard entry={e} i={n++} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </>
  )
}

// ---------------------------------------------------------------- an entry's frame

/** The page of one entry: a picture with its title, the lore, and a side panel of what it connects to. */
function EntryFrame({ c, entry, kicker, lede, aside, children }: { c: Compendium; entry: Entry; kicker: ReactNode; lede?: ReactNode; aside: ReactNode; children: ReactNode }) {
  const { prev, next } = neighbors(c, entry)
  return (
    <>
      <Hero image={imageOf(entry)} alt={entry.name} dim={entry.kind === "peoples"}>
        <div className="mx-auto flex max-w-6xl flex-col items-start">
          <Kicker className="enter-fade mb-3 [--i:2]">{kicker}</Kicker>
          <Heading variant="h1" className="enter-rise text-[1.75rem] min-[400px]:text-4xl sm:text-6xl [--i:3]" style={textShadowSpread}>
            {entry.name}
          </Heading>
          {lede && <div className="enter-rise mt-4 max-w-2xl [--i:5]">{lede}</div>}
        </div>
      </Hero>
      <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:py-16 lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-14">
        <article className="min-w-0 max-w-[42rem]">{children}</article>
        <aside className="mt-14 lg:mt-0">
          <div className="space-y-4 lg:sticky lg:top-32">{aside}</div>
        </aside>
      </div>
      <Pager prev={prev} next={next} section={entry.kind} />
    </>
  )
}

function Part({ title, kicker, id, children }: { title: string; kicker: string; id: string; children: ReactNode }) {
  return (
    <section className="mt-14">
      <SectionHead kicker={kicker} title={title} id={id} className="mb-5" />
      {children}
    </section>
  )
}

/** Links to an entry's neighbors, as a line of names under its title. */
function LinkLine({ label, entries }: { label: string; entries: Entry[] }) {
  if (!entries.length) return null
  return (
    <p className="flex flex-wrap items-baseline gap-x-4 gap-y-1 font-display text-base text-white/85 sm:gap-x-3 sm:text-lg" style={textShadow}>
      <span className="font-mono text-3xs uppercase tracking-label text-white/55 max-sm:basis-full">{label}</span>
      {entries.map((e, i) => (
        <span key={e.slug} className="flex items-baseline gap-3">
          {i > 0 && (
            <span aria-hidden className="hidden text-accent-400/60 sm:inline">
              ·
            </span>
          )}
          <Link href={e.href} className="underline decoration-white/25 underline-offset-4 transition-colors duration-500 ease-max hover:text-accent-300 hover:decoration-accent-400">
            {e.name}
          </Link>
        </span>
      ))}
    </p>
  )
}

// ---------------------------------------------------------------- a land

function LandPage({ c, land }: { c: Compendium; land: Land }) {
  const { location } = land
  const nearby = c.lands.filter((l) => l.region === land.region && l !== land)
  return (
    <EntryFrame
      c={c}
      entry={land}
      kicker={`Land · ${land.region}`}
      lede={
        <div className="space-y-2">
          <LinkLine label="Organizations" entries={land.orgs} />
          <LinkLine label="Peoples" entries={land.peoples} />
        </div>
      }
      aside={
        <>
          {land.orgs.length > 0 && (
            <Panel title={`Organizations in ${short(land.name)}`}>
              {land.orgs.map((o) => (
                <EntryRow key={o.slug} entry={o} note={o.peoples.length ? o.peoples.map((p) => p.name).join(" · ") : "Organization"} />
              ))}
            </Panel>
          )}
          {land.peoples.length > 0 && (
            <Panel title={land.peoples.length === 1 ? "The People From Here" : "Peoples From Here"}>
              {land.peoples.map((p) => (
                <EntryRow key={p.slug} entry={p} />
              ))}
            </Panel>
          )}
          {nearby.length > 0 && (
            <Panel title={`Also ${land.region}`} href={`${BASE}/lands`} hrefLabel="All Lands">
              {nearby.map((l) => (
                <EntryRow key={l.slug} entry={l} note={[l.orgs.length && `${l.orgs.length} Org.`, l.peoples.length && `${l.peoples.length} ${l.peoples.length === 1 ? "People" : "Peoples"}`].filter(Boolean).join(" · ") || "Land"} />
              ))}
            </Panel>
          )}
        </>
      }
    >
      <Prose text={location.description} lead />
      {location.history && (
        <Part kicker="What Came Before" title="History" id="history">
          <Prose text={location.history} />
        </Part>
      )}
      {location.inhabitants && (
        <Part kicker="Who Lives Here" title="Inhabitants" id="inhabitants">
          <Prose text={location.inhabitants} />
        </Part>
      )}
    </EntryFrame>
  )
}

// ---------------------------------------------------------------- an organization

function OrgPage({ c, org }: { c: Compendium; org: Org }) {
  const others = org.seat.orgs.filter((o) => o !== org)
  const peoplesHere = org.seat.peoples.filter((p) => !org.peoples.includes(p))
  return (
    <EntryFrame
      c={c}
      entry={org}
      kicker={
        <>
          Organization ·{" "}
          <Link href={org.seat.href} className="text-accent-200 underline decoration-accent-400/40 underline-offset-4 hover:text-white">
            {org.seat.name}
          </Link>
        </>
      }
      lede={
        <div className="space-y-2">
          <LinkLine label="Seat" entries={[org.seat]} />
          <LinkLine label={org.peoples.length === 1 ? "People" : "Peoples"} entries={org.peoples} />
        </div>
      }
      aside={
        <>
          <LandFeature land={org.seat} label="Its Seat" />
          {org.peoples.length > 0 && (
            <Panel title={org.peoples.length === 1 ? "Its People" : "Its Peoples"}>
              {org.peoples.map((p) => (
                <EntryRow key={p.slug} entry={p} />
              ))}
            </Panel>
          )}
          {(others.length > 0 || peoplesHere.length > 0) && (
            <Panel title={`Also in ${short(org.seat.name)}`}>
              {others.map((o) => (
                <EntryRow key={o.slug} entry={o} note="Organization" />
              ))}
              {peoplesHere.map((p) => (
                <EntryRow key={p.slug} entry={p} note={`People · ${p.people.species.join(" · ")}`} />
              ))}
            </Panel>
          )}
        </>
      }
    >
      <Prose text={org.org.description} lead />
    </EntryFrame>
  )
}

// ---------------------------------------------------------------- a people

function PeoplePage({ c, folk }: { c: Compendium; folk: Folk }) {
  const { people, home } = folk
  const neighbours = home ? home.peoples.filter((p) => p !== folk) : []
  return (
    <EntryFrame
      c={c}
      entry={folk}
      kicker={
        home ? (
          <>
            People · From{" "}
            <Link href={home.href} className="text-accent-200 underline decoration-accent-400/40 underline-offset-4 hover:text-white">
              {home.name}
            </Link>
          </>
        ) : (
          "People"
        )
      }
      lede={
        <div className="flex flex-col items-start gap-3">
          <ul className="flex flex-wrap gap-2" aria-label="Species">
            {people.species.map((s) => (
              <li key={s} className="rounded-full border border-accent-400/40 bg-black/50 px-3 py-1 font-display text-sm font-bold text-accent-200">
                {s}
              </li>
            ))}
          </ul>
          <p className="text-base text-white/90 sm:text-lg" style={textShadow}>
            {people.summary}
          </p>
        </div>
      }
      aside={
        <>
          {home && <LandFeature land={home} label="Their Homeland" />}
          {folk.orgs.length > 0 && (
            <Panel title={folk.orgs.length === 1 ? "Their Organization" : "Their Organizations"}>
              {folk.orgs.map((o) => (
                <EntryRow key={o.slug} entry={o} />
              ))}
            </Panel>
          )}
          {neighbours.length > 0 && home && (
            <Panel title={`Also From ${short(home.name)}`}>
              {neighbours.map((p) => (
                <EntryRow key={p.slug} entry={p} />
              ))}
            </Panel>
          )}
        </>
      }
    >
      <Prose text={people.lore} lead />
      <Part kicker="Where a Hero Grows Up" title="Homes" id="homes">
        <ul className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
          {people.homes.map((h) => (
            <li key={h} className="flex items-baseline gap-3 text-lg text-white/85">
              <span aria-hidden className="text-accent-400/70">
                ✦
              </span>
              <span className="first-letter:uppercase">{h}</span>
            </li>
          ))}
        </ul>
      </Part>
      <Part kicker="How They Sound" title="Names" id="names">
        <p className="text-lg leading-relaxed text-white/85 first-letter:uppercase">{people.names}</p>
      </Part>
    </EntryFrame>
  )
}

// ---------------------------------------------------------------- the ways of Myr

function Ways({ c }: { c: Compendium }) {
  const { setting } = c
  return (
    <>
      <Hero image={setting.image} alt={setting.name} size="index" dim>
        <div className="mx-auto max-w-6xl">
          <Kicker className="enter-fade mb-3 [--i:2]">How the World Works</Kicker>
          <Heading variant="h1" className="enter-rise [--i:3]" style={textShadowSpread}>
            The Ways of Myr
          </Heading>
        </div>
      </Hero>
      <div className="mx-auto grid w-full max-w-6xl gap-14 px-4 py-12 sm:py-16 md:grid-cols-2 md:gap-16">
        {setting.technology && (
          <section>
            <SectionHead kicker="Forge and Field" title="Technology" id="technology" />
            <Prose text={setting.technology} lead />
          </section>
        )}
        {setting.magic && (
          <section>
            <SectionHead kicker="Spell and Prayer" title="Magic" id="magic" />
            <Prose text={setting.magic} lead />
          </section>
        )}
      </div>
      <Rule />
      <nav aria-label="Explore the Realm" className="px-4 py-12">
        <ul className="mx-auto flex max-w-6xl flex-wrap justify-center gap-3">
          {SECTIONS.filter((s) => s.id !== "ways").map((s) => (
            <li key={s.id}>
              <Link href={s.href} className={buttonClassName("ring")} style={buttonStyle("ring")}>
                {s.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </>
  )
}
