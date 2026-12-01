// Design exploration "Regions" for the setting page, round two of the Atlas: a short hub for the realm and a page for
// each land, with the lands grouped by where they lie from the adventures and tied to their organizations and peoples.
//
//   /dev/realm/atlas-regions              the hub: the realm, its regions and their lands, the peoples, the ways of Myr
//   /dev/realm/atlas-regions/kordavos     a land: its description, History, Inhabitants, peoples, organizations, next door
//
// Gated to development: notFound() elsewhere.

import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import type { CSSProperties, ReactNode } from "react"
import { buttonClassName, buttonStyle } from "@d20/ui/button"
import Image from "@d20/ui/native-image"
import { Heading } from "@d20/ui/typography/heading"
import { Ornament } from "@d20/ui/typography/ornament"
import { dropCap, textShadow, textShadowSpread } from "@d20/ui/typography/styles"
import { cn } from "@d20/ui/utils"
import { partyLabel } from "@/components/views/adventure-preview"
import { isDev } from "@/lib/auth-utils"
import { picture, pictureAt } from "@/lib/images"
import { getCachedSetting, getCachedSettingAdventures } from "@/lib/setting-cache"
import { getLocalWikiAdventureDefinition } from "@/lib/wiki-adventures/local-runtime"
import type { AdventurePlan } from "@/types/adventure-plan"
import type { Organization, Setting } from "@/types/setting"
import { RealmNav } from "../realm-nav"
import { BASE, SETTING_ID, buildWorld, firstSentence, paragraphs, slug, type Folk, type Land, type NavRegion, type RegionView, type World } from "../regions"

type Props = { params: Promise<{ slug?: string[] }> }

export async function generateMetadata(props: Props): Promise<Metadata> {
  const setting = await getCachedSetting(SETTING_ID).catch(() => null)
  if (!setting) return {}
  const parts = (await props.params).slug
  const land = parts?.length === 1 ? setting.locations.find((l) => slug(l.name) === parts[0]) : undefined
  return { title: land ? `${land.name} | ${setting.name}` : setting.name }
}

export default async function RegionsPage(props: Props) {
  if (!isDev()) notFound()
  const setting = await getCachedSetting(SETTING_ID)
  const world = buildWorld(setting)
  const parts = (await props.params).slug
  if (parts && parts.length > 1) notFound()
  const land = parts?.length ? world.lands.find((l) => l.slug === parts[0]) : null
  if (land === undefined) notFound()

  const nav: NavRegion[] = world.regions.map((r) => ({
    id: r.id,
    name: r.name,
    tagline: r.tagline,
    href: r.href,
    lands: r.lands.map((l) => ({ name: l.name, slug: l.slug, href: l.href, thumb: pictureAt(l.location.image, 40) })),
  }))
  const here = land ? { region: land.region.id, land: land.slug, neighbors: land.neighbors.map((n) => ({ slug: n.land.slug, way: n.way })) } : null

  return (
    <div className="fade-in relative flex min-h-screen flex-col">
      <RealmNav realm={setting.name} hub={BASE} regions={nav} here={here} />
      {land ? <LandPage setting={setting} world={world} land={land} /> : <Hub setting={setting} world={world} />}
    </div>
  )
}

// ---------------------------------------------------------------- shared parts

function Prose({ text, lead, className }: { text: string; lead?: boolean; className?: string }) {
  return (
    <div className={cn("space-y-5 text-lg leading-relaxed text-white/85", className)}>
      {paragraphs(text).map((p, i) => (
        <p key={i} className={cn(i === 0 && lead && cn(dropCap, "text-white"))}>
          {p}
        </p>
      ))}
    </div>
  )
}

function Eyebrow({ children, center, className }: { children: ReactNode; center?: boolean; className?: string }) {
  return (
    <Heading variant="h6" className={cn("mb-2 flex items-center gap-3 text-accent-400/80", center && "justify-center", className)}>
      <span className="h-px w-8 bg-accent-400/50" />
      {children}
      {center && <span className="h-px w-8 bg-accent-400/50" />}
    </Heading>
  )
}

function SectionTitle({ eyebrow, title, id, className }: { eyebrow: ReactNode; title: string; id?: string; className?: string }) {
  return (
    <div className={cn("mb-8", className)}>
      <Eyebrow>{eyebrow}</Eyebrow>
      <Heading variant="h2" id={id} className="scroll-mt-32" style={textShadow}>
        {title}
      </Heading>
    </div>
  )
}

function Hero({ image, alt, children }: { image: string; alt: string; children: ReactNode }) {
  return (
    <header className="relative h-[56svh] max-h-[600px] min-h-[400px] w-full overflow-hidden">
      <Image {...picture(image)} alt={alt} fill priority className="object-cover" />
      <div className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/50 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 h-3/4 bg-gradient-to-t from-black via-black/60 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 px-4 pb-8 sm:pb-12">{children}</div>
    </header>
  )
}

function Rule() {
  return <div aria-hidden className="mx-auto h-px w-full max-w-6xl bg-gradient-to-r from-transparent via-white/15 to-transparent" />
}

const cardFrame =
  "group relative overflow-hidden rounded-xl border border-white/15 bg-black ring-[6px] ring-black transition-[box-shadow,border-color] duration-1000 ease-max hover:border-white/30 hover:ring-8 hover:ring-primary-500"

/** A short labeled line of names: "Peoples  Valkaran · Asterian". */
function Tagline({ label, names, className }: { label: string; names: string[]; className?: string }) {
  if (!names.length) return null
  return (
    <span className={cn("flex items-baseline gap-2", className)}>
      <span className="shrink-0 font-mono text-3xs uppercase tracking-label text-white/45">{label}</span>
      <span className="min-w-0 font-display text-sm text-accent-200">{names.join(" · ")}</span>
    </span>
  )
}

const bare = (name: string) => name.replace(/^The /, "")

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

// ---------------------------------------------------------------- the hub

async function Hub({ setting, world }: { setting: Setting; world: World }) {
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
  const peoples = [...world.peoples].sort((a, b) => world.lands.findIndex((l) => l.name === a.home?.name) - world.lands.findIndex((l) => l.name === b.home?.name))

  return (
    <>
      <Hero image={setting.image} alt={setting.name}>
        <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
          <Heading variant="h6" className="enter-fade mb-3 text-accent-300/90 [--i:2]" style={textShadow}>
            A Setting for Fifth Edition
          </Heading>
          <Heading variant="h1" className="enter-rise text-4xl sm:text-6xl [--i:3]" style={textShadowSpread}>
            {setting.name}
          </Heading>
          <div className="enter-rise mt-7 flex flex-wrap items-center justify-center gap-3 sm:gap-4 [--i:6]">
            <Link href={adventuresHref} className={buttonClassName("epic")} style={buttonStyle("epic")}>
              Go to Adventures
            </Link>
            <a href="#lands" className={buttonClassName("ring")} style={buttonStyle("ring")}>
              Explore the Lands
            </a>
          </div>
        </div>
      </Hero>

      {/* The realm, in its own words. */}
      <section className="mx-auto w-full max-w-[74rem] px-4 py-14 sm:py-20 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,40rem)] lg:gap-16">
        <div>
          <SectionTitle eyebrow="The Realm" title="A World of Old Forests and Fallen Kingdoms" />
          <div className="mb-10 grid grid-cols-4 gap-2 border-y border-white/10 py-5 text-center lg:mb-0 lg:max-w-md lg:text-left">
            <Stat value={world.regions.length} label="Regions" href="#lands" />
            <Stat value={world.lands.length} label="Lands" href="#lands" />
            <Stat value={world.orgCount} label="Organizations" href="#lands" />
            <Stat value={world.peoples.length} label="Peoples" href="#peoples" />
          </div>
        </div>
        <Prose text={setting.description} lead className="lg:pt-8" />
      </section>

      {featured && (
        <section aria-labelledby="adventures" className="px-4 pb-14 sm:pb-20">
          <div className="mx-auto max-w-6xl">
            <Link href={`/settings/${SETTING_ID}/${featured.id}`} className="group block">
              <div className="relative overflow-hidden rounded-xl border border-white/15 bg-black ring-[6px] ring-black transition-[box-shadow,border-color] duration-1000 ease-max group-hover:border-white/25 group-hover:ring-8 group-hover:ring-primary-500 md:flex md:min-h-[340px]">
                <div className="relative aspect-[16/8] md:aspect-auto md:w-3/5">
                  <Image {...picture(featured.image, "(min-width: 768px) 60vw, 100vw")} alt={featured.title} fill loading="lazy" className="object-cover transition-[scale] duration-1000 ease-max group-hover:scale-[1.03]" />
                  <div className="absolute inset-y-0 right-0 hidden w-1/3 bg-gradient-to-l from-black to-transparent md:block" />
                  <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black to-transparent md:hidden" />
                </div>
                <div className="relative flex flex-col items-center justify-center gap-3 px-5 pb-7 text-center md:w-2/5 md:gap-4 md:px-10 md:py-10">
                  <Heading variant="h6" id="adventures" className="text-accent-400">
                    Begin Here · In the March
                  </Heading>
                  <Heading variant="h2" as="h3" style={textShadow}>
                    {featured.title}
                  </Heading>
                  <span className="rounded bg-white/10 px-2 py-1 font-mono text-3xs text-white">{partyLabel(featured.party)}</span>
                  <p className="line-clamp-3 text-base text-zinc-300 md:line-clamp-4">{featured.teaser || featured.overview}</p>
                  <span className={cn(buttonClassName("epic", "sm"), "pointer-events-none mt-1")} style={buttonStyle("epic", "sm")}>
                    View Adventure
                  </span>
                </div>
              </div>
            </Link>
            {adventureCount > 1 && (
              <div className="mt-8 flex justify-center">
                <Link href={adventuresHref} className={buttonClassName("caps")} style={buttonStyle("caps")}>
                  All {adventureCount} Adventures in {setting.name}
                </Link>
              </div>
            )}
          </div>
        </section>
      )}

      <Rule />

      {/* The shape of the world: three regions, from the March outward. */}
      <section className="px-4 pt-14 sm:pt-20">
        <div className="mx-auto max-w-6xl">
          <SectionTitle eyebrow={`${count(world.regions.length, "Region", "Regions")} · ${count(world.lands.length, "Land", "Lands")}`} title="The Lands of Myr" id="lands" />
          <RegionMap regions={world.regions} />
        </div>
      </section>

      {world.regions.map((region, i) => (
        <RegionSection key={region.id} region={region} index={i} last={i === world.regions.length - 1} />
      ))}

      <Rule />

      {/* The peoples a hero can come from, as the hero creator offers them, each tied to its homeland. */}
      <section className="px-4 py-14 sm:py-20">
        <div className="mx-auto max-w-6xl">
          <SectionTitle eyebrow="Where Heroes Come From" title="Peoples of Myr" id="peoples" />
          <ul className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-white/10 bg-white/10 sm:grid-cols-2 lg:grid-cols-5">
            {peoples.map((people) => (
              <li key={people.id} className="flex items-center gap-3 bg-black px-4 py-3 sm:flex-col sm:items-stretch sm:gap-1.5 sm:p-5">
                <span className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-none">
                  <span className="font-display text-base font-bold leading-tight text-accent-200 sm:text-lg">{people.name}</span>
                  <span className="font-mono text-3xs uppercase tracking-label text-white/50">{people.species.join(" · ")}</span>
                </span>
                {/* On a phone the summary waits on the homeland's page, to keep the hub short. */}
                <p className="hidden text-sm leading-relaxed text-white/80 sm:block">{people.summary}</p>
                {people.home && (
                  <Link href={people.home.href} className="max-w-[45%] shrink-0 text-right font-display text-sm leading-snug text-accent-300 transition-colors duration-500 ease-max hover:text-white sm:mt-auto sm:max-w-none sm:pt-2 sm:text-left">
                    <span className="hidden font-mono text-3xs uppercase tracking-label text-white/45 sm:block">Homeland</span>
                    {people.home.name.replace(/^The /, "")}&nbsp;→
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {(setting.technology || setting.magic) && (
        <>
          <Rule />
          <section className="px-4 py-14 sm:py-20">
            <div className="mx-auto max-w-6xl">
              <SectionTitle eyebrow="How the World Works" title="The Ways of Myr" id="ways" />
              <div className="grid gap-10 md:grid-cols-2 md:gap-16">
                {setting.technology && (
                  <div>
                    <Heading variant="h3" className="mb-4">
                      Technology
                    </Heading>
                    <Prose text={setting.technology} className="text-base sm:text-lg" />
                  </div>
                )}
                {setting.magic && (
                  <div>
                    <Heading variant="h3" className="mb-4">
                      Magic
                    </Heading>
                    <Prose text={setting.magic} className="text-base sm:text-lg" />
                  </div>
                )}
              </div>
            </div>
          </section>
        </>
      )}

      <div className="px-4 pb-24 text-center">
        <Ornament className="mb-10" />
        <Link href={adventuresHref} className={buttonClassName("epic")} style={buttonStyle("epic")}>
          Go to Adventures
        </Link>
      </div>
    </>
  )
}

function Stat({ value, label, href }: { value: number; label: string; href: string }) {
  return (
    <a href={href} className="group block min-w-0">
      <span className="block font-display text-2xl font-bold text-accent-300 transition-colors duration-500 ease-max group-hover:text-white sm:text-3xl">{value}</span>
      <span className="block font-mono text-3xs uppercase tracking-label text-white/50 max-sm:tracking-normal">{label}</span>
    </a>
  )
}

/** The regions side by side, nearest first, on a road that runs from the March to the far realms. */
function RegionMap({ regions }: { regions: RegionView[] }) {
  return (
    <ol className="relative grid gap-3 md:grid-cols-3 md:gap-0">
      {/* The road: down the left edge on a phone, across the top on a wide screen. */}
      <span aria-hidden className="absolute bottom-6 left-[11px] top-6 w-px bg-gradient-to-b from-accent-400 via-accent-400/40 to-accent-400/10 md:inset-x-6 md:bottom-auto md:left-6 md:top-[11px] md:h-px md:w-auto md:bg-gradient-to-r" />
      {regions.map((r, i) => (
        <li key={r.id} className="enter-rise relative pl-9 md:pl-0 md:pr-6" style={{ "--i": i + 2 } as CSSProperties}>
          <span aria-hidden className={cn("absolute left-0 top-1 flex size-[23px] items-center justify-center rounded-full border bg-black md:relative md:top-0 md:mb-4", i === 0 ? "border-accent-400" : "border-white/25")}>
            <span className={cn("size-2 rounded-full", i === 0 ? "bg-accent-400" : "bg-white/30")} />
          </span>
          <a href={`#${r.id}`} className="group block">
            <span className="block font-mono text-3xs uppercase tracking-label text-accent-400/80">{i === 0 ? "Near" : i === regions.length - 1 ? "Far" : "Farther"}</span>
            <span className="block font-display text-xl font-bold text-white transition-colors duration-500 ease-max group-hover:text-accent-300 sm:text-2xl">{r.name}</span>
            <span className="block text-sm text-white/55">{r.tagline}</span>
          </a>
          <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 font-display text-sm text-white/75">
            {r.lands.map((l) => (
              <li key={l.slug}>
                <Link href={l.href} className="transition-colors duration-500 ease-max hover:text-accent-300">
                  {l.name}
                </Link>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  )
}

function RegionSection({ region, index, last }: { region: RegionView; index: number; last: boolean }) {
  const lead = index === 0
  return (
    <section aria-labelledby={region.id} className={cn("px-4 pt-14 sm:pt-20", last && "pb-14 sm:pb-20")}>
      <div className="mx-auto max-w-6xl">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-1 border-b border-white/10 pb-4">
          <div>
            <Heading variant="h6" className="mb-1 text-accent-400/80">
              {region.tagline}
            </Heading>
            <Heading variant="h3" as="h3" id={region.id} className="scroll-mt-32 text-2xl sm:text-3xl" style={textShadow}>
              {region.name}
            </Heading>
          </div>
          <span className="font-mono text-3xs uppercase tracking-label text-white/45">{count(region.lands.length, "Land", "Lands")}</span>
        </div>
        <ul className={cn("grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:gap-5", lead || region.lands.length === 3 ? "lg:grid-cols-3" : region.lands.length % 4 === 0 ? "lg:grid-cols-4" : region.lands.length % 3 === 0 ? "lg:grid-cols-3" : "lg:grid-cols-2")}>
          {region.lands.map((land, i) => {
            const big = lead && i === 0
            return (
              <li key={land.slug} className={cn(big && "sm:col-span-2 lg:row-span-2")}>
                <LandCard land={land} big={big} />
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}

/** A land on the hub: a picture card on a wide screen, a row on a phone. It names its organizations and peoples. */
function LandCard({ land, big }: { land: Land; big?: boolean }) {
  const meta = (
    <>
      <Tagline label={land.orgs.length === 1 ? "Organization" : "Organizations"} names={land.orgs.map((o) => bare(o.name))} />
      <Tagline label={land.peoples.length === 1 ? "People" : "Peoples"} names={land.peoples.map((p) => p.name)} />
    </>
  )
  return (
    <Link href={land.href} className={cn(cardFrame, "flex h-full", big ? "min-h-[300px] sm:min-h-[420px] lg:min-h-0" : "sm:min-h-[300px] lg:min-h-[340px]")}>
      {/* A phone's row. The lead land keeps its picture card. */}
      <div className={cn("relative size-24 shrink-0 sm:hidden", big && "hidden")}>
        <Image {...picture(land.location.image, "96px")} alt="" fill loading="lazy" className="object-cover" />
      </div>
      <div className={cn("flex min-w-0 flex-col justify-center gap-1 p-3 sm:hidden", big && "hidden")}>
        <span className="font-display text-lg font-bold leading-tight text-white">{land.name}</span>
        <span className="line-clamp-2 text-sm leading-snug text-white/65">{firstSentence(land.location.description)}</span>
        {land.orgs.length > 0 && <span className="truncate font-display text-xs text-accent-200">{land.orgs.map((o) => bare(o.name)).join(" · ")}</span>}
      </div>

      {/* The picture card. */}
      <div className={cn("relative w-full flex-col sm:flex", big ? "flex" : "hidden")}>
        <Image
          {...picture(land.location.image, big ? "(min-width: 1024px) 66vw, 100vw" : "(min-width: 1024px) 33vw, 50vw")}
          alt={land.name}
          fill
          loading="lazy"
          className="object-cover transition-[scale] duration-1000 ease-max group-hover:scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/60 to-transparent to-80%" />
        <div className={cn("relative mt-auto flex w-full flex-col gap-1.5", big ? "p-5 sm:p-7" : "p-5")}>
          <span className={cn("font-display font-bold leading-tight text-white", big ? "text-3xl sm:text-4xl" : "text-2xl")} style={textShadow}>
            {land.name}
          </span>
          <span className={cn("block text-white/80", big ? "max-w-xl text-base sm:text-lg" : "line-clamp-2 text-sm")} style={textShadow}>
            {firstSentence(land.location.description)}
          </span>
          <span className="mt-2 flex flex-col gap-1 border-t border-white/15 pt-2.5" style={textShadow}>
            {meta}
          </span>
        </div>
      </div>
    </Link>
  )
}

// ---------------------------------------------------------------- a land

function LandPage({ setting, world, land }: { setting: Setting; world: World; land: Land }) {
  const contents = [
    { id: "about", label: "About" },
    ...(land.location.history ? [{ id: "history", label: "History" }] : []),
    ...(land.location.inhabitants ? [{ id: "inhabitants", label: "Inhabitants" }] : []),
    ...(land.peoples.length ? [{ id: "peoples", label: land.peoples.length === 1 ? "People" : "Peoples" }] : []),
    ...land.orgs.map((o) => ({ id: slug(o.name), label: o.name })),
  ]
  const regionIndex = world.regions.indexOf(land.region)
  const nextRegion = world.regions[(regionIndex + 1) % world.regions.length]
  const elsewhere = land.region.lands.filter((l) => l !== land && !land.neighbors.some((n) => n.land === l))

  return (
    <>
      <Hero image={land.location.image} alt={land.name}>
        <div className="mx-auto flex max-w-6xl flex-col items-start">
          <Link
            href={land.region.href}
            className="enter-fade mb-3 flex flex-wrap items-center gap-x-2 font-mono text-2xs uppercase tracking-label text-accent-300 transition-colors duration-500 ease-max hover:text-white [--i:2]"
            style={textShadow}
          >
            <span>{land.region.name}</span>
            <span aria-hidden className="text-accent-400/70">·</span>
            <span className="text-white/75">{land.region.tagline}</span>
          </Link>
          <Heading variant="h1" className="enter-rise text-4xl sm:text-6xl [--i:3]" style={textShadowSpread}>
            {land.name}
          </Heading>
          {(land.peoples.length > 0 || land.orgs.length > 0) && (
            <div className="enter-rise mt-4 flex flex-col gap-1.5 [--i:5]" style={textShadow}>
              {land.orgs.length > 0 && (
                <span className="flex items-baseline gap-3">
                  <span className="w-[6.5rem] shrink-0 font-mono text-3xs uppercase tracking-label text-white/60">{land.orgs.length === 1 ? "Organization" : "Organizations"}</span>
                  <span className="flex flex-wrap gap-x-3 font-display text-base">
                    {land.orgs.map((o) => (
                      <a key={o.name} href={`#${slug(o.name)}`} className="text-accent-200 underline decoration-accent-400/40 underline-offset-4 transition-colors duration-500 ease-max hover:text-white">
                        {bare(o.name)}
                      </a>
                    ))}
                  </span>
                </span>
              )}
              {land.peoples.length > 0 && (
                <span className="flex items-baseline gap-3">
                  <span className="w-[6.5rem] shrink-0 font-mono text-3xs uppercase tracking-label text-white/60">{land.peoples.length === 1 ? "People" : "Peoples"}</span>
                  <span className="flex flex-wrap gap-x-3 font-display text-base">
                    {land.peoples.map((p) => (
                      <a key={p.id} href="#peoples" className="text-white/90 underline decoration-white/30 underline-offset-4 transition-colors duration-500 ease-max hover:text-accent-200">
                        {p.name}
                      </a>
                    ))}
                  </span>
                </span>
              )}
            </div>
          )}
        </div>
      </Hero>

      <div className="mx-auto w-full max-w-[74rem] px-4 py-12 sm:py-16 lg:grid lg:grid-cols-[minmax(0,1fr)_17rem] lg:gap-16">
        <article className="min-w-0 max-w-[40rem]">
          <section id="about" className="scroll-mt-32">
            <Prose text={land.location.description} lead />
          </section>
          {land.location.history && (
            <section className="mt-14">
              <SectionTitle eyebrow="What Came Before" title="History" id="history" className="mb-6" />
              <Prose text={land.location.history} />
            </section>
          )}
          {land.location.inhabitants && (
            <section className="mt-14">
              <SectionTitle eyebrow="Who Lives Here" title="Inhabitants" id="inhabitants" className="mb-6" />
              <Prose text={land.location.inhabitants} />
            </section>
          )}
          {land.peoples.length > 0 && (
            <section className="mt-14">
              <SectionTitle eyebrow="Heroes From Here" title={land.peoples.length === 1 ? "People" : "Peoples"} id="peoples" className="mb-6" />
              <ul className="grid gap-3 sm:grid-cols-2">
                {land.peoples.map((p) => (
                  <PeopleCard key={p.id} people={p} />
                ))}
              </ul>
            </section>
          )}
        </article>

        <aside className="hidden lg:block">
          <div className="sticky top-36 space-y-9">
            <nav aria-label="On This Page">
              <Heading variant="h6" className="mb-3 text-accent-400/80">
                On This Page
              </Heading>
              <ol className="space-y-2 border-l border-white/10">
                {contents.map((c) => (
                  <li key={c.id}>
                    <a href={`#${c.id}`} className="-ml-px block border-l border-transparent pl-4 font-display text-sm text-white/65 transition-colors duration-500 ease-max hover:border-accent-400 hover:text-accent-300">
                      {c.label}
                    </a>
                  </li>
                ))}
              </ol>
            </nav>
            {land.neighbors.length > 0 && (
              <nav aria-label="Next Door">
                <Heading variant="h6" className="mb-3 text-accent-400/80">
                  Next Door
                </Heading>
                <ul className="space-y-1">
                  {land.neighbors.map((n) => (
                    <li key={n.land.slug}>
                      <Link href={n.land.href} className="group -mx-2 flex items-center gap-3 rounded-md px-2 py-1.5 transition-colors duration-500 ease-max hover:bg-white/5">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={pictureAt(n.land.location.image, 40)} alt="" loading="lazy" className="size-10 shrink-0 rounded object-cover ring-2 ring-black" />
                        <span className="min-w-0">
                          <span className="block truncate font-display text-sm text-white/85 transition-colors duration-500 ease-max group-hover:text-accent-300">{n.land.name}</span>
                          <span className="block font-mono text-3xs uppercase tracking-label text-white/45">{n.way}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            )}
          </div>
        </aside>
      </div>

      {land.orgs.length > 0 && (
        <section className="border-t border-white/10 bg-gradient-to-b from-white/[0.03] to-transparent px-4 py-16 sm:py-20">
          <div className="mx-auto max-w-6xl">
            <SectionTitle eyebrow={`Seated in ${land.name}`} title={land.orgs.length === 1 ? "Organization" : "Organizations"} />
            <div className={cn("grid gap-8 sm:gap-10", land.orgs.length > 1 && "lg:grid-cols-2")}>
              {land.orgs.map((org) => (
                <OrgCard key={org.name} org={org} wide={land.orgs.length === 1} peoples={world.peoples.filter((p) => p.org?.name === org.name)} />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Where to go from here: next door first, then the rest of the region, then the next region out. */}
      <nav aria-label="Next Door" className="border-t border-white/10 px-4 py-14 sm:py-20">
        <div className="mx-auto max-w-6xl">
          <SectionTitle eyebrow={`From ${land.name}`} title="Next Door" />
          <ul className={cn("grid gap-3 sm:gap-5", land.neighbors.length >= 3 ? "sm:grid-cols-3" : "sm:grid-cols-2")}>
            {land.neighbors.slice(0, 3).map((n) => (
              <li key={n.land.slug}>
                <NeighborCard land={n.land} way={n.way} />
              </li>
            ))}
          </ul>
          {land.neighbors.length > 3 && (
            <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2 font-display text-base">
              {land.neighbors.slice(3).map((n) => (
                <li key={n.land.slug}>
                  <Link href={n.land.href} className="text-white/80 transition-colors duration-500 ease-max hover:text-accent-300">
                    <span className="mr-2 font-mono text-3xs uppercase tracking-label text-accent-400/80">{n.way}</span>
                    {n.land.name} →
                  </Link>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-12 grid gap-8 border-t border-white/10 pt-8 sm:grid-cols-2">
            <div>
              <Heading variant="h6" className="mb-3 text-accent-400/80">
                {elsewhere.length ? `Elsewhere in ${land.region.name}` : land.region.name}
              </Heading>
              {elsewhere.length ? (
                <ul className="flex flex-wrap gap-x-5 gap-y-2 font-display text-base">
                  {elsewhere.map((l) => (
                    <li key={l.slug}>
                      <Link href={l.href} className="text-white/80 transition-colors duration-500 ease-max hover:text-accent-300">
                        {l.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <Link href={land.region.href} className="font-display text-base text-white/80 transition-colors duration-500 ease-max hover:text-accent-300">
                  {land.region.tagline} →
                </Link>
              )}
            </div>
            {nextRegion !== land.region && (
              <div className="sm:text-right">
                <Heading variant="h6" className="mb-3 text-accent-400/80 sm:justify-end">
                  {regionIndex === world.regions.length - 1 ? "Back to the Start" : "Farther Out"}
                </Heading>
                <Link href={nextRegion.lands[0].href} className="group font-display text-xl font-bold text-white transition-colors duration-500 ease-max hover:text-accent-300">
                  {nextRegion.name} →
                  <span className="block font-sans text-sm font-normal text-white/55">
                    {nextRegion.tagline}, starting with {nextRegion.lands[0].name}
                  </span>
                </Link>
              </div>
            )}
          </div>

          <div className="mt-12 flex justify-center">
            <Link href={BASE} className={buttonClassName("ring")} style={buttonStyle("ring")}>
              {setting.name} Overview
            </Link>
          </div>
        </div>
      </nav>
    </>
  )
}

function PeopleCard({ people }: { people: Folk }) {
  return (
    <li className="flex flex-col gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] p-4">
      <span className="font-display text-lg font-bold leading-tight text-accent-200">{people.name}</span>
      <span className="font-mono text-3xs uppercase tracking-label text-white/50">{people.species.join(" · ")}</span>
      <p className="text-sm leading-relaxed text-white/80">{people.summary}</p>
      {people.org && (
        <Link href={people.org.href} className="mt-auto pt-1 font-display text-sm text-accent-300 transition-colors duration-500 ease-max hover:text-white">
          {people.org.name} →
        </Link>
      )}
    </li>
  )
}

function OrgCard({ org, wide, peoples }: { org: Organization; wide?: boolean; peoples: Folk[] }) {
  return (
    <article id={slug(org.name)} className={cn("scroll-mt-32 overflow-hidden rounded-xl border border-white/15 bg-black/80 ring-[6px] ring-black", wide && "md:grid md:grid-cols-2")}>
      <div className={cn("relative aspect-[16/9]", wide && "md:aspect-auto md:min-h-[360px]")}>
        <Image {...picture(org.image, wide ? "(min-width: 768px) 50vw, 100vw" : "(min-width: 1024px) 50vw, 100vw")} alt={org.name} fill loading="lazy" className="object-cover" />
        <div className={cn("absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black to-transparent", wide && "md:hidden")} />
        <Heading variant="h3" as="h3" className={cn("absolute inset-x-5 bottom-4", wide && "md:hidden")} style={textShadowSpread}>
          {org.name}
        </Heading>
      </div>
      <div className="p-4 sm:p-7">
        {wide && (
          <Heading variant="h3" as="h3" className="mb-4 hidden md:block">
            {org.name}
          </Heading>
        )}
        <Prose text={org.description} className="text-base" />
        {peoples.length > 0 && (
          <p className="mt-6 border-t border-white/10 pt-4 font-mono text-3xs uppercase tracking-label text-white/45">
            Kept by{" "}
            {peoples.map((p, i) => (
              <span key={p.id}>
                {i > 0 && ", "}
                <Link href={p.home ? `${p.home.href}#peoples` : `${BASE}#peoples`} className="text-accent-300 transition-colors duration-500 ease-max hover:text-white">
                  the {p.name}
                </Link>
              </span>
            ))}
          </p>
        )}
      </div>
    </article>
  )
}

function NeighborCard({ land, way }: { land: Land; way: string }) {
  return (
    <Link href={land.href} className={cn(cardFrame, "flex min-h-[150px] sm:min-h-[220px]")}>
      <Image {...picture(land.location.image, "(min-width: 640px) 33vw, 100vw")} alt="" fill loading="lazy" className="object-cover opacity-80 transition-[scale,opacity] duration-1000 ease-max group-hover:scale-105 group-hover:opacity-100" />
      <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent" />
      <div className="relative mt-auto flex w-full flex-col gap-1 p-4 sm:p-5">
        <span className="font-mono text-3xs uppercase tracking-label text-accent-300" style={textShadow}>
          {way} · {land.region.name}
        </span>
        <span className="font-display text-2xl font-bold leading-tight text-white" style={textShadow}>
          {land.name} →
        </span>
      </div>
    </Link>
  )
}
