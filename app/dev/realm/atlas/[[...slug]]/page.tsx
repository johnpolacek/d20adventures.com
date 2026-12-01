// Design exploration "Atlas" for the setting page: a short hub for the realm and a page for each land.
//
//   /dev/realm/atlas              the hub: introduction, adventures, the lands, organizations, peoples, the ways of Myr
//   /dev/realm/atlas/kordavos     a land: its picture, description, History, Inhabitants and organizations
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
import { PEOPLES } from "@d20/gm-core/character/peoples"
import { partyLabel } from "@/components/views/adventure-preview"
import { isDev } from "@/lib/auth-utils"
import { picture } from "@/lib/images"
import { getCachedSetting, getCachedSettingAdventures } from "@/lib/setting-cache"
import { getLocalWikiAdventureDefinition } from "@/lib/wiki-adventures/local-runtime"
import type { AdventurePlan } from "@/types/adventure-plan"
import type { Location, Organization, Setting } from "@/types/setting"
import { AtlasBar } from "../atlas-bar"
import { ATLAS_BASE, SETTING_ID, atlasPlaces, firstSentence, ordinal, paragraphs, placeHref, slug } from "../atlas"

type Props = { params: Promise<{ slug?: string[] }> }

export async function generateMetadata(props: Props): Promise<Metadata> {
  const setting = await getCachedSetting(SETTING_ID).catch(() => null)
  if (!setting) return {}
  const place = findPlace(setting, (await props.params).slug)
  return { title: place ? `${place.name} | ${setting.name} Atlas` : `${setting.name} Atlas` }
}

function findPlace(setting: Setting, parts: string[] | undefined): Location | null | undefined {
  if (!parts || parts.length === 0) return null
  if (parts.length > 1) return undefined
  return setting.locations.find((l) => slug(l.name) === parts[0])
}

export default async function AtlasPage(props: Props) {
  if (!isDev()) notFound()
  const setting = await getCachedSetting(SETTING_ID)
  const place = findPlace(setting, (await props.params).slug)
  if (place === undefined) notFound()

  const places = atlasPlaces(setting)
  return (
    <div className="fade-in relative flex min-h-screen flex-col">
      {place ? <PlacePage setting={setting} place={place} places={places} /> : <Hub setting={setting} places={places} />}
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

/** A section's label: a numbered mono line over a gold heading. */
function SectionTitle({ eyebrow, title, id, center, className }: { eyebrow: string; title: string; id?: string; center?: boolean; className?: string }) {
  return (
    <div className={cn("mb-8", center && "text-center", className)}>
      <Heading variant="h6" as="h6" className={cn("mb-2 flex items-center gap-3 text-accent-400/80", center && "justify-center")}>
        <span className="h-px w-8 bg-accent-400/50" />
        {eyebrow}
        {center && <span className="h-px w-8 bg-accent-400/50" />}
      </Heading>
      <Heading variant="h2" id={id} className="scroll-mt-40" style={textShadow}>
        {title}
      </Heading>
    </div>
  )
}

/** A full picture across the top of a page, dark at its foot so a title can stand on it. */
function Hero({ image, alt, children, tall }: { image: string; alt: string; children: ReactNode; tall?: boolean }) {
  return (
    <header className={cn("relative w-full overflow-hidden", tall ? "h-[78svh] min-h-[520px] max-h-[820px]" : "h-[64svh] min-h-[460px] max-h-[680px]")}>
      <Image {...picture(image)} alt={alt} fill priority className="object-cover" />
      <div className="absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-black/60 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 h-3/4 bg-gradient-to-t from-black via-black/60 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 px-4 pb-10 sm:pb-14">{children}</div>
    </header>
  )
}

function Rule() {
  return <div aria-hidden className="mx-auto h-px w-full max-w-6xl bg-gradient-to-r from-transparent via-white/15 to-transparent" />
}

// ---------------------------------------------------------------- the hub

async function Hub({ setting, places }: { setting: Setting; places: ReturnType<typeof atlasPlaces> }) {
  let featured: AdventurePlan | undefined
  let adventureCount = 0
  try {
    const published = (await getCachedSettingAdventures(SETTING_ID)).filter((a) => !a.draft)
    adventureCount = published.length
    featured = published.find((a) => getLocalWikiAdventureDefinition(SETTING_ID, a.id)?.featured) ?? published[0]
  } catch {
    // The hub stands without its adventure, behind the plain link.
  }

  const orgs = setting.locations.flatMap((l) => l.organizations.map((o) => ({ org: o, place: l })))
  const adventuresHref = `/settings/${SETTING_ID}/play`

  return (
    <>
      <Hero image={setting.image} alt={setting.name} tall>
        <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
          <Heading variant="h6" className="enter-fade mb-3 text-accent-300/90 [--i:2]" style={textShadow}>
            A Setting for Fifth Edition
          </Heading>
          <Heading variant="h1" className="enter-rise text-4xl sm:text-6xl [--i:3]" style={textShadowSpread}>
            {setting.name}
          </Heading>
          <div className="enter-rise mt-8 flex flex-wrap items-center justify-center gap-4 [--i:7]">
            <Link href={adventuresHref} className={buttonClassName("epic")} style={buttonStyle("epic")}>
              Go to Adventures
            </Link>
            <a href="#lands" className={buttonClassName("ring")} style={buttonStyle("ring")}>
              Explore the Lands
            </a>
          </div>
        </div>
      </Hero>

      <AtlasBar realm={setting.name} places={places} current={null} />

      {/* The realm, in its own words. The first sentence stands on the picture, so the drop cap opens the rest. */}
      <section className="mx-auto w-full max-w-[74rem] px-4 py-16 sm:py-24 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,40rem)] lg:gap-16">
        <div>
          <SectionTitle eyebrow="The Realm" title="A World of Old Forests and Fallen Kingdoms" />
          <div className="mb-10 grid grid-cols-3 gap-4 border-y border-white/10 py-5 text-center lg:mb-0 lg:max-w-xs lg:text-left">
            <Stat value={places.length} label="Lands" href="#lands" />
            <Stat value={orgs.length} label="Organizations" href="#organizations" />
            <Stat value={PEOPLES.length} label="Peoples" href="#peoples" />
          </div>
        </div>
        <Prose text={setting.description} lead className="lg:pt-8" />
      </section>

      {featured && (
        <section aria-labelledby="adventures" className="px-4 pb-16 sm:pb-20">
          <div className="mx-auto max-w-6xl">
            <Link href={`/settings/${SETTING_ID}/${featured.id}`} className="group block">
              <div className="relative overflow-hidden rounded-xl border border-white/15 bg-black ring-[6px] ring-black transition-[box-shadow,border-color] duration-1000 ease-max group-hover:border-white/25 group-hover:ring-8 group-hover:ring-primary-500 md:flex md:min-h-[360px]">
                <div className="relative aspect-video md:aspect-auto md:w-3/5">
                  <Image {...picture(featured.image, "(min-width: 768px) 60vw, 100vw")} alt={featured.title} fill loading="lazy" className="object-cover transition-[scale] duration-1000 ease-max group-hover:scale-[1.03]" />
                  <div className="absolute inset-y-0 right-0 hidden w-1/3 bg-gradient-to-l from-black to-transparent md:block" />
                  <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black to-transparent md:hidden" />
                </div>
                <div className="relative flex flex-col items-center justify-center gap-4 px-6 pb-8 text-center md:w-2/5 md:px-10 md:py-10">
                  <Heading variant="h6" id="adventures" className="text-accent-400">
                    Begin Here
                  </Heading>
                  <Heading variant="h2" as="h3" style={textShadow}>
                    {featured.title}
                  </Heading>
                  <span className="rounded bg-white/10 px-2 py-1 font-mono text-3xs text-white">{partyLabel(featured.party)}</span>
                  <p className="line-clamp-4 text-base text-zinc-300">{featured.teaser || featured.overview}</p>
                  <span className={cn(buttonClassName("epic", "sm"), "pointer-events-none mt-2")} style={buttonStyle("epic", "sm")}>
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

      {/* The lands, as a field of pictures. The March, where the adventures start, leads at double size. */}
      <section className="px-4 py-16 sm:py-20">
        <div className="mx-auto max-w-6xl">
          <SectionTitle eyebrow={`${places.length} Lands`} title="The Lands of Myr" id="lands" />
          <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 lg:gap-5">
            {setting.locations.map((l, i) => (
              <li key={l.name} className={cn("enter-rise", i === 0 && "col-span-2 lg:row-span-2")} style={{ "--i": Math.min(i, 8) } as CSSProperties}>
                <PlaceCard location={l} index={i} big={i === 0} />
              </li>
            ))}
          </ul>
        </div>
      </section>

      <Rule />

      <section className="px-4 py-16 sm:py-20">
        <div className="mx-auto max-w-6xl">
          <SectionTitle eyebrow="Who Holds Power" title="Organizations" id="organizations" />
          <ul className="grid gap-x-8 gap-y-2 md:grid-cols-2">
            {orgs.map(({ org, place }) => (
              <li key={org.name}>
                <Link href={`${placeHref(place)}#${slug(org.name)}`} className="group flex items-center gap-4 rounded-lg border border-transparent p-2 transition-[background-color,border-color] duration-500 ease-max hover:border-white/10 hover:bg-white/5">
                  <div className="relative size-20 shrink-0 overflow-hidden rounded-md ring-4 ring-black sm:size-24">
                    <Image {...picture(org.image, "96px")} alt="" fill loading="lazy" className="object-cover" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-display text-lg font-bold text-white transition-colors duration-500 ease-max group-hover:text-accent-300">{org.name}</div>
                    <div className="mt-0.5 font-mono text-3xs uppercase tracking-label text-accent-400/80">{place.name}</div>
                    <p className="mt-1 line-clamp-2 text-sm text-white/60">{firstSentence(org.description)}</p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <Rule />

      {/* The peoples a hero can come from, as the hero creator offers them (packages/gm-core/src/character/peoples.ts). */}
      <section className="px-4 py-16 sm:py-20">
        <div className="mx-auto max-w-6xl">
          <SectionTitle eyebrow="Where Heroes Come From" title="Peoples of Myr" id="peoples" />
          <dl className="grid gap-px overflow-hidden rounded-xl border border-white/10 bg-white/10 sm:grid-cols-2 lg:grid-cols-5">
            {PEOPLES.map((people) => (
              <div key={people.id} className="flex flex-col gap-2 bg-black p-5">
                <dt className="font-display text-lg font-bold leading-tight text-accent-200">{people.name}</dt>
                <dd className="font-mono text-3xs uppercase tracking-label text-white/50">{people.species.join(" · ")}</dd>
                <dd className="text-sm leading-relaxed text-white/80">{people.summary}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {(setting.technology || setting.magic) && (
        <>
          <Rule />
          <section className="px-4 py-16 sm:py-20">
            <div className="mx-auto max-w-6xl">
              <SectionTitle eyebrow="How the World Works" title="The Ways of Myr" id="ways" />
              <div className="grid gap-12 md:grid-cols-2 md:gap-16">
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
    <a href={href} className="group block">
      <span className="block font-display text-3xl font-bold text-accent-300 transition-colors duration-500 ease-max group-hover:text-white">{value}</span>
      <span className="block font-mono text-3xs uppercase tracking-label text-white/50">{label}</span>
    </a>
  )
}

function PlaceCard({ location, index, big }: { location: Location; index: number; big?: boolean }) {
  return (
    <Link
      href={placeHref(location)}
      className={cn(
        "group relative flex h-full overflow-hidden rounded-xl border border-white/15 bg-black ring-[6px] ring-black transition-[box-shadow,border-color] duration-1000 ease-max hover:border-white/30 hover:ring-8 hover:ring-primary-500",
        big ? "min-h-[340px] sm:min-h-[420px] lg:min-h-0" : "aspect-[4/5] sm:aspect-auto sm:min-h-[260px]"
      )}
    >
      <Image
        {...picture(location.image, big ? "(min-width: 1024px) 66vw, 100vw" : "(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw")}
        alt={location.name}
        fill
        loading="lazy"
        className="object-cover transition-[scale] duration-1000 ease-max group-hover:scale-105"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-black via-black/55 to-transparent to-80%" />
      <div className={cn("relative mt-auto flex w-full flex-col gap-1 sm:p-6", big ? "p-5" : "p-3.5")}>
        <span className="font-mono text-3xs uppercase tracking-label text-accent-300" style={textShadow}>
          {ordinal(index)}
          {location.organizations.length > 0 && <span className="hidden text-white/70 sm:inline"> · {location.organizations.length === 1 ? "1 Organization" : `${location.organizations.length} Organizations`}</span>}
        </span>
        <span className={cn("font-display font-bold leading-tight text-white", big ? "text-3xl sm:text-4xl" : "text-lg sm:text-2xl")} style={textShadow}>
          {location.name}
        </span>
        <span className={cn(!big && "hidden sm:block")}>
          <span className={cn("block text-white/75", big ? "max-w-xl text-base sm:text-lg" : "line-clamp-2 text-sm")} style={textShadow}>
            {firstSentence(location.description)}
          </span>
        </span>
        <span className={cn("mt-2 font-display text-sm font-bold uppercase tracking-label text-accent-300 opacity-70 transition-opacity duration-500 ease-max group-hover:opacity-100", !big && "hidden sm:block")}>Enter →</span>
      </div>
    </Link>
  )
}

// ---------------------------------------------------------------- a land

function PlacePage({ setting, place, places }: { setting: Setting; place: Location; places: ReturnType<typeof atlasPlaces> }) {
  const index = setting.locations.indexOf(place)
  const prev = setting.locations[(index - 1 + setting.locations.length) % setting.locations.length]
  const next = setting.locations[(index + 1) % setting.locations.length]
  const contents = [
    { id: "about", label: "About" },
    ...(place.history ? [{ id: "history", label: "History" }] : []),
    ...(place.inhabitants ? [{ id: "inhabitants", label: "Inhabitants" }] : []),
    ...place.organizations.map((o) => ({ id: slug(o.name), label: o.name })),
  ]

  return (
    <>
      <Hero image={place.image} alt={place.name}>
        <div className="mx-auto flex max-w-6xl flex-col items-start">
          <nav aria-label="Breadcrumb" className="enter-fade mb-3 flex items-center gap-2 font-mono text-2xs uppercase tracking-label text-white/80 [--i:2]" style={textShadow}>
            <Link href={ATLAS_BASE} className="transition-colors duration-500 ease-max hover:text-accent-300">
              {setting.name}
            </Link>
            <span aria-hidden className="text-accent-400/70">/</span>
            <span className="text-accent-300">
              Land {index + 1} of {setting.locations.length}
            </span>
          </nav>
          <Heading variant="h1" className="enter-rise text-4xl sm:text-6xl [--i:3]" style={textShadowSpread}>
            {place.name}
          </Heading>
          {place.organizations.length > 0 && (
            <p className="enter-rise mt-4 flex flex-col gap-1 font-display sm:flex-row sm:flex-wrap sm:gap-x-3 text-base text-white/85 [--i:5]" style={textShadow}>
              {place.organizations.map((o, i) => (
                <a key={o.name} href={`#${slug(o.name)}`} className="transition-colors duration-500 ease-max hover:text-accent-300">
                  {i > 0 && <span aria-hidden className="mr-3 hidden text-accent-400/70 sm:inline">·</span>}
                  {o.name}
                </a>
              ))}
            </p>
          )}
        </div>
      </Hero>

      <AtlasBar realm={setting.name} places={places} current={slug(place.name)} />

      <div className="mx-auto w-full max-w-[74rem] px-4 py-14 sm:py-20 lg:grid lg:grid-cols-[minmax(0,1fr)_15rem] lg:gap-16">
        <article className="min-w-0 max-w-[40rem]">
          <section id="about" className="scroll-mt-40">
            <Prose text={place.description} lead />
          </section>
          {place.history && (
            <section className="mt-16">
              <SectionTitle eyebrow="What Came Before" title="History" id="history" className="mb-6" />
              <Prose text={place.history} />
            </section>
          )}
          {place.inhabitants && (
            <section className="mt-16">
              <SectionTitle eyebrow="Who Lives Here" title="Inhabitants" id="inhabitants" className="mb-6" />
              <Prose text={place.inhabitants} />
            </section>
          )}
        </article>

        <aside className="hidden lg:block">
          <div className="sticky top-40 space-y-10">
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
            <div>
              <Heading variant="h6" className="mb-3 text-accent-400/80">
                Next Land
              </Heading>
              <Link href={placeHref(next)} className="group block overflow-hidden rounded-lg border border-white/15 ring-4 ring-black">
                <div className="relative aspect-[3/2]">
                  <Image {...picture(next.image, "240px")} alt="" fill loading="lazy" className="object-cover transition-[scale] duration-1000 ease-max group-hover:scale-105" />
                  <div className="absolute inset-0 bg-gradient-to-t from-black to-transparent" />
                  <span className="absolute inset-x-3 bottom-2 font-display text-base font-bold text-white" style={textShadow}>
                    {next.name} →
                  </span>
                </div>
              </Link>
            </div>
          </div>
        </aside>
      </div>

      {place.organizations.length > 0 && (
        <section className="border-t border-white/10 bg-gradient-to-b from-white/[0.03] to-transparent px-4 py-20 sm:py-24">
          <div className="mx-auto max-w-6xl">
            <SectionTitle eyebrow={`In ${place.name}`} title={place.organizations.length === 1 ? "Organization" : "Organizations"} />
            <div className={cn("grid gap-10", place.organizations.length > 1 && "lg:grid-cols-2")}>
              {place.organizations.map((org) => (
                <OrgCard key={org.name} org={org} wide={place.organizations.length === 1} />
              ))}
            </div>
          </div>
        </section>
      )}

      <nav aria-label="More Lands" className="border-t border-white/10 px-4 py-16 sm:py-20">
        <div className="mx-auto max-w-6xl">
          <div className="grid gap-4 sm:grid-cols-2 sm:gap-6">
            <NeighborCard location={prev} label="Previous Land" index={setting.locations.indexOf(prev)} />
            <NeighborCard location={next} label="Next Land" index={setting.locations.indexOf(next)} align="right" />
          </div>
          <div className="mt-10 flex justify-center">
            <Link href={ATLAS_BASE} className={buttonClassName("ring")} style={buttonStyle("ring")}>
              Back to the Atlas
            </Link>
          </div>
        </div>
      </nav>
    </>
  )
}

function OrgCard({ org, wide }: { org: Organization; wide?: boolean }) {
  return (
    <article id={slug(org.name)} className={cn("scroll-mt-40 overflow-hidden rounded-xl border border-white/15 bg-black/80 ring-[6px] ring-black", wide && "md:grid md:grid-cols-2")}>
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
      </div>
    </article>
  )
}

function NeighborCard({ location, label, index, align }: { location: Location; label: string; index: number; align?: "right" }) {
  return (
    <Link
      href={placeHref(location)}
      className="group relative flex min-h-[180px] overflow-hidden rounded-xl border border-white/15 bg-black ring-[6px] ring-black transition-[box-shadow,border-color] duration-1000 ease-max hover:border-white/30 hover:ring-8 hover:ring-primary-500 sm:min-h-[220px]"
    >
      <Image {...picture(location.image, "(min-width: 640px) 50vw, 100vw")} alt="" fill loading="lazy" className="object-cover opacity-80 transition-[scale,opacity] duration-1000 ease-max group-hover:scale-105 group-hover:opacity-100" />
      <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent" />
      <div className={cn("relative mt-auto flex w-full flex-col gap-1 p-5 sm:p-6", align === "right" && "items-end text-right")}>
        <span className="font-mono text-3xs uppercase tracking-label text-accent-400">
          {align === "right" ? `${label} · ${ordinal(index)} →` : `← ${ordinal(index)} · ${label}`}
        </span>
        <span className="font-display text-2xl font-bold text-white" style={textShadow}>
          {location.name}
        </span>
      </div>
    </Link>
  )
}
