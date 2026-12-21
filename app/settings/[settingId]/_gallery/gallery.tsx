// A setting as a gallery, where the pictures lead.
//
//   /settings/realm-of-myr                  the hub: the realm's picture, then every land hung on one wall
//   /settings/realm-of-myr/lands/kordavos   a land: its picture at full strength, its lore, its organizations as
//                                           paintings of their own, and the next land waiting at the foot

import Link from "next/link"
import type { CSSProperties, ReactNode } from "react"
import { journeyOrder, kordavosJourney } from "@d20/ui/adventure/kordavos-journey"
import { buttonClassName, buttonStyle } from "@d20/ui/button"
import Image from "@d20/ui/native-image"
import { Heading, headingClasses } from "@d20/ui/typography/heading"
import { Ornament } from "@d20/ui/typography/ornament"
import { dropCap, textShadow, textShadowSpread } from "@d20/ui/typography/styles"
import { cn } from "@d20/ui/utils"
import { partyLabel } from "@/components/views/adventure-preview"
import { picture, pictureAt } from "@/lib/images"
import { getCachedSettingAdventures } from "@/lib/setting-cache"
import { getLocalWikiAdventureDefinition } from "@/lib/wiki-adventures/local-runtime"
import type { AdventurePlan } from "@/types/adventure-plan"
import type { Organization, Setting } from "@/types/setting"
import { firstSentence, orgHref, paragraphs, peoples, settingHref, shortName, slug, type Land } from "./data"
import "./gallery.css"

/** The page's ground: a near-black with an indigo cast and a fine paper grain, which the pictures melt into. */
export function Ground({ children }: { children: ReactNode }) {
  return <div className="gallery-ground relative flex min-h-screen flex-col">{children}</div>
}

// ---------------------------------------------------------------- shared parts

function Prose({ text, lead, className }: { text: string; lead?: boolean; className?: string }) {
  return (
    <div className={cn("space-y-5 text-base leading-relaxed text-white/85 sm:text-lg", className)}>
      {paragraphs(text).map((p, i) => (
        <p key={i} className={cn(i === 0 && lead && cn(dropCap, "text-white"))}>
          {p}
        </p>
      ))}
    </div>
  )
}

/** A small gold line over a heading. */
function Eyebrow({ children, center, className }: { children: ReactNode; center?: boolean; className?: string }) {
  return (
    <p className={cn(headingClasses.h6, "mb-2 flex items-center gap-3 text-accent-400/85", center && "justify-center", className)}>
      <span aria-hidden className="h-px w-8 bg-accent-400/50" />
      {children}
      {center && <span aria-hidden className="h-px w-8 bg-accent-400/50" />}
    </p>
  )
}

function SectionTitle({ eyebrow, title, id, center, className }: { eyebrow?: string; title: string; id?: string; center?: boolean; className?: string }) {
  return (
    <div className={cn("mb-8", center && "text-center", className)}>
      {eyebrow && <Eyebrow center={center}>{eyebrow}</Eyebrow>}
      <Heading variant="h2" id={id} className="scroll-mt-24" style={textShadow}>
        {title}
      </Heading>
    </div>
  )
}

/** A strip that runs sideways on a phone and lays out as a grid on a wider screen. */
const strip = "-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:grid sm:snap-none sm:overflow-visible sm:px-0 sm:py-0"

/** A name without its leading "The", for a label that already has its own words around it. */
const bare = (name: string) => name.replace(/^The /, "")

// ---------------------------------------------------------------- the hub

export async function Hub({ setting, settingId, lands }: { setting: Setting; settingId: string; lands: Land[] }) {
  const journey = settingId === "realm-of-myr" ? kordavosJourney : null
  let opener: AdventurePlan | undefined
  let others: AdventurePlan[] = []
  try {
    const published = (await getCachedSettingAdventures(settingId)).filter((a) => !a.draft)
    // Begin Here is the adventure a newcomer can start alone, in a browser: the demo. A setting without one opens on its featured adventure.
    const flag = (a: AdventurePlan) => getLocalWikiAdventureDefinition(settingId, a.id)
    opener = published.find((a) => flag(a)?.demo) ?? published.find((a) => flag(a)?.featured) ?? published[0]
    others = published.filter((a) => a !== opener)
    if (journey) others.sort(journeyOrder)
  } catch {
    // The hub stands without its adventures, behind the plain link.
  }
  const openingChapter = opener && journey?.chapter(opener.id)
  const orgs = lands.flatMap((land) => land.location.organizations.map((org) => ({ org, land })))
  const folk = peoples(lands, settingId)
  const short = shortName(settingId)
  const adventuresHref = `${settingHref(settingId)}/play`

  return (
    <>
      {/* The realm's own picture, kept short enough that the wall of lands shows below it. The sunrise is bright at
          its top and middle, so the title stands where the picture has melted into the ground. */}
      <header className="relative h-[58svh] min-h-[420px] max-h-[600px] w-full overflow-hidden sm:h-[62svh]">
        <div className="gallery-melt-hub absolute inset-0">
          <Image {...picture(setting.image)} alt={setting.name} fill priority className="gallery-settle object-cover object-[50%_40%]" />
        </div>
        <div className="absolute inset-x-0 bottom-0 px-4 pb-8 sm:pb-12">
          <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
            <Heading variant="h1" className="enter-rise text-5xl sm:text-7xl [--i:3]" style={textShadowSpread}>
              {setting.name}
            </Heading>
            <p className="enter-rise mt-3 max-w-md font-serif text-base text-white/90 sm:text-lg [--i:4]" style={textShadow}>
              A 5E fantasy world, played with an AI Game Master.
            </p>
            <div className="enter-rise mt-6 flex flex-wrap items-center justify-center gap-3 sm:gap-4 [--i:6]">
              <Link href={adventuresHref} className={buttonClassName("epic")} style={buttonStyle("epic")}>
                Go to Adventures
              </Link>
            </div>
          </div>
        </div>
      </header>

      {/* The wall: every land as a picture, almost no words. The words come on hover, and on the land's page.
          It keeps the same side padding and width as Organizations and Peoples below it. */}
      {lands.length > 0 && (
        <section aria-labelledby="lands" className="px-4 pb-1.5 sm:pb-2">
          <div className="mx-auto max-w-7xl">
            <div className="flex items-baseline justify-between gap-4 pb-3 pt-2 sm:pb-4">
              <Heading variant="h3" as="h2" id="lands" className="text-xl sm:text-2xl">
                {short ? `The Lands of ${short}` : "The Lands"}
              </Heading>
              <span className="font-mono text-3xs uppercase tracking-label text-white/45">
                {lands.length} {lands.length === 1 ? "Land" : "Lands"}
              </span>
            </div>
            <ul className="gallery-wall grid grid-flow-dense grid-cols-2 gap-1.5 sm:auto-rows-[clamp(200px,22vw,300px)] sm:gap-2 lg:grid-cols-4">
              {lands.map((land, i) => (
                <li
                  key={land.slug}
                  className={cn("enter-fade transition-opacity duration-500 ease-max", i === 0 ? "col-span-2 aspect-[16/10] sm:aspect-auto sm:row-span-2" : "aspect-[4/5] sm:aspect-auto")}
                  style={{ "--i": Math.min(i + 3, 10) } as CSSProperties}
                >
                  <WallTile land={land} big={i === 0} />
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* The realm, in its own words. */}
      <section className="px-4 py-20 sm:py-28">
        <div className="mx-auto max-w-[40rem]">
          <SectionTitle title={setting.name} center />
          <Prose text={setting.description} lead />
        </div>
      </section>

      {opener && (
        <section aria-labelledby="adventures" className="px-4 pb-20 sm:pb-28">
          {openingChapter && journey && (
            <div className="mx-auto mb-8 max-w-2xl text-center">
              <Heading variant="h2">{journey.title}</Heading>
              <p className="mt-3 text-balance leading-relaxed text-white/85">{journey.intro}</p>
            </div>
          )}
          <Link
            href={`${settingHref(settingId)}/${opener.id}`}
            className="group relative mx-auto flex min-h-[460px] max-w-7xl overflow-hidden rounded-xl border border-white/15 ring-[6px] ring-black/40 transition-[box-shadow,border-color] duration-1000 ease-max hover:border-white/30 hover:ring-8 hover:ring-primary-500 sm:min-h-[520px]"
          >
            <Image {...picture(opener.image, "(min-width: 1280px) 1280px, 100vw")} alt={opener.title} fill loading="lazy" className="object-cover transition-[scale] duration-1000 ease-max group-hover:scale-[1.03]" />
            <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent md:bg-gradient-to-r md:from-black/90 md:via-black/50" />
            <div className="relative mt-auto flex max-w-xl flex-col items-start gap-3 p-6 sm:p-10 md:my-auto">
              <p id="adventures" className={cn(headingClasses.h6, "text-accent-300")} style={textShadow}>
                {openingChapter && `Part ${openingChapter.number} · `}Begin Here
              </p>
              <Heading variant="h2" as="h3" style={textShadowSpread}>
                {opener.title}
              </Heading>
              <span className="flex flex-wrap gap-2">
                <span className="rounded bg-black/60 px-2 py-1 font-mono text-3xs text-white">{partyLabel(opener.party)}</span>
                {getLocalWikiAdventureDefinition(settingId, opener.id)?.demo && <span className="rounded bg-accent-500/90 px-2 py-1 font-mono text-3xs font-semibold text-black">Play in Browser</span>}
              </span>
              <p className={cn("text-base text-white/85", !openingChapter && "line-clamp-4")} style={textShadow}>
                {openingChapter?.teaser || opener.teaser || opener.overview}
              </p>
              <span className={cn(buttonClassName("epic", "sm"), "pointer-events-none mt-2")} style={buttonStyle("epic", "sm")}>
                View Adventure
              </span>
            </div>
          </Link>
          {/* The realm's other adventures, two or three across, each a painting like the one above. */}
          {others.length > 0 && (
            <ul className={cn("mx-auto mt-6 grid max-w-7xl gap-6", others.length === 2 ? "md:grid-cols-2" : "md:grid-cols-3")}>
              {others.map((adventure) => (
                <li key={adventure.id}>
                  <Link
                    href={`${settingHref(settingId)}/${adventure.id}`}
                    className="group relative flex aspect-[4/3] min-h-64 w-full overflow-hidden rounded-xl border border-white/15 ring-[6px] ring-black/40 transition-[box-shadow,border-color] duration-1000 ease-max hover:border-white/30 hover:ring-8 hover:ring-primary-500"
                  >
                    <Image {...picture(adventure.image, "(min-width: 1280px) 420px, (min-width: 768px) 33vw, 100vw")} alt={adventure.title} fill loading="lazy" className="object-cover transition-[scale] duration-1000 ease-max group-hover:scale-[1.03]" />
                    <div className="absolute inset-0 bg-gradient-to-t from-black via-black/45 to-transparent" />
                    <div className="relative mt-auto flex flex-col items-start gap-2 p-5 sm:p-6">
                      <div className="flex flex-wrap gap-2">
                        {journey?.chapter(adventure.id) && <span className="rounded bg-black/80 px-2 py-1 font-mono text-3xs text-accent-300">Part {journey.chapter(adventure.id)?.number}</span>}
                        {journey?.featuredId === adventure.id && <span className="rounded bg-black/80 px-2 py-1 font-mono text-3xs text-accent-300">Featured Adventure</span>}
                        <span className="rounded bg-black/60 px-2 py-1 font-mono text-3xs text-white">{partyLabel(adventure.party)}</span>
                      </div>
                      <Heading variant="h4" as="h3" style={textShadowSpread}>
                        {adventure.title}
                      </Heading>
                      <p className={cn("text-sm text-white/85", !journey && "line-clamp-2")} style={textShadow}>
                        {journey?.featuredId === adventure.id ? journey.invitation : journey?.chapter(adventure.id)?.teaser || adventure.teaser || adventure.overview}
                      </p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* Organizations as portraits. Their words live on their land's page, so here they are only pictures and names. */}
      {orgs.length > 0 && (
        <section className="px-4 pb-20 sm:pb-28">
          <div className="mx-auto max-w-7xl">
            <SectionTitle eyebrow="Who Holds Power" title="Organizations" id="organizations" />
            {/* Below xl they sit four across on eight columns, each two wide, so a short last row starts further in and sits centered. */}
            <ul className={cn(strip, "sm:max-xl:grid-cols-8 xl:grid-cols-[repeat(var(--n),minmax(0,1fr))]")} style={{ "--n": Math.min(orgs.length, 8) } as CSSProperties}>
              {orgs.map(({ org, land }) => (
                <li
                  key={`${land.slug}/${org.name}`}
                  className="@container w-[42vw] max-w-[180px] shrink-0 snap-start sm:w-auto sm:max-w-none sm:max-xl:col-span-2 sm:max-xl:[&:nth-last-child(3):nth-child(4n+1)]:col-start-2 sm:max-xl:[&:nth-last-child(2):nth-child(4n+1)]:col-start-3 sm:max-xl:[&:last-child:nth-child(4n+1)]:col-start-4"
                >
                  <Link
                    href={orgHref(land, org)}
                    className="group relative flex aspect-[3/4] overflow-hidden rounded-lg border border-white/15 ring-4 ring-black/40 transition-[box-shadow,border-color] duration-1000 ease-max hover:border-white/30 hover:ring-primary-500"
                  >
                    <Image {...picture(org.image, "(min-width: 1280px) 180px, (min-width: 640px) 25vw, 42vw")} alt="" fill loading="lazy" className="object-cover transition-[scale] duration-1000 ease-max group-hover:scale-105" />
                    <span className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent to-70%" />
                    <span className="relative mt-auto flex flex-col gap-1 p-3">
                      {/* The name sets no larger than a thirteen-letter word (Glimmerhollow) fits across its card, whatever the card's width. */}
                      <span className="font-display text-[length:min(0.875rem,calc((100cqw_-_1.5rem)_/_9.6))] font-bold leading-tight text-white [overflow-wrap:anywhere] lg:max-xl:text-[length:min(1rem,calc((100cqw_-_1.5rem)_/_9.6))]" style={textShadow}>
                        {org.name}
                      </span>
                      <span className="font-mono text-3xs uppercase tracking-label text-accent-300" style={textShadow}>
                        {bare(land.name)}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* The peoples a hero can come from, each with a picture of their homeland. */}
      {folk.length > 0 && (
        <section className="px-4 pb-20 sm:pb-28">
          <div className="mx-auto max-w-7xl">
            <SectionTitle eyebrow="Where Heroes Come From" title={short ? `Peoples of ${short}` : "Peoples"} id="peoples" />
            <ul className={cn(strip, "sm:grid-cols-2 lg:grid-cols-5")}>
              {folk.map((people) => (
                <li key={people.id} className="w-[72vw] max-w-[280px] shrink-0 snap-start sm:w-auto sm:max-w-none">
                  <div className="flex h-full flex-col overflow-hidden rounded-lg border border-white/10 bg-white/[0.03]">
                    {people.home ? (
                      <Link href={people.home.href} className="group relative block aspect-[16/7] overflow-hidden">
                        <Image src={people.home.card} alt="" fill loading="lazy" className="object-cover opacity-80 transition-[scale,opacity] duration-1000 ease-max group-hover:scale-105 group-hover:opacity-100" />
                        <span className="absolute inset-0 bg-gradient-to-t from-black/90 to-transparent" />
                        <span className="absolute inset-x-3 bottom-2 font-mono text-3xs uppercase tracking-label text-accent-300" style={textShadow}>
                          From {bare(people.home.name)}
                        </span>
                      </Link>
                    ) : null}
                    <div className="flex flex-col gap-1.5 p-4">
                      <span className="font-display text-lg font-bold leading-tight text-accent-200">{people.name}</span>
                      <span className="font-mono text-3xs uppercase tracking-label text-white/50">{people.species.join(" · ")}</span>
                      <p className="text-sm leading-relaxed text-white/80">{people.summary}</p>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {(setting.technology || setting.magic) && (
        <section className="border-t border-white/10 px-4 py-20 sm:py-28">
          <div className="mx-auto max-w-6xl">
            <SectionTitle eyebrow="How the World Works" title={short ? `The Ways of ${short}` : "The Ways of the World"} id="ways" />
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
      )}

      <div className="px-4 pb-20 text-center sm:pb-28">
        <Ornament className="mb-10" />
        <Link href={adventuresHref} className={buttonClassName("epic")} style={buttonStyle("epic")}>
          Go to Adventures
        </Link>
      </div>
    </>
  )
}

/** A land on the wall: its picture and its name. On hover, its region and first sentence rise into view. */
function WallTile({ land, big }: { land: Land; big?: boolean }) {
  return (
    <Link href={land.href} className="group relative flex h-full overflow-hidden rounded-md border border-white/15 bg-zinc-900 transition-[border-color] duration-1000 ease-max hover:border-white/30 sm:rounded-lg">
      <Image
        {...picture(land.location.image, big ? "(min-width: 1024px) 50vw, 100vw" : "(min-width: 1024px) 25vw, 50vw")}
        alt={land.name}
        fill
        loading="lazy"
        className="object-cover transition-[scale] duration-1000 ease-max group-hover:scale-105"
      />
      {/* A low scrim for the name, which deepens on hover to carry the caption. Scaled on the GPU instead of animating height. */}
      <span className="pointer-events-none absolute inset-x-0 bottom-0 h-full origin-bottom scale-y-50 bg-gradient-to-t from-black/85 to-transparent transition-transform duration-300 ease-snap group-hover:scale-y-100" />
      <span className={cn("relative mt-auto flex w-full flex-col", big ? "p-4 sm:p-7" : "p-3 sm:p-5")}>
        {land.region && (
          <span className="hidden font-mono text-3xs uppercase tracking-label text-accent-300 opacity-0 transition-opacity duration-500 ease-max group-hover:opacity-100 sm:block" style={textShadow}>
            {land.region}
          </span>
        )}
        <span className={cn("font-display font-bold leading-tight text-white", big ? "text-2xl sm:text-5xl" : "text-base sm:text-2xl")} style={textShadowSpread}>
          {land.name}
        </span>
        <span className="hidden max-h-0 overflow-hidden opacity-0 transition-[max-height,opacity] duration-700 ease-max group-hover:max-h-40 group-hover:opacity-100 sm:block">
          <span className={cn("mt-2 block text-white/90", big ? "max-w-xl text-lg" : "text-sm")} style={textShadow}>
            {firstSentence(land.location.description)}
          </span>
        </span>
      </span>
    </Link>
  )
}

// ---------------------------------------------------------------- a land

export function LandPage({ setting, settingId, land, lands }: { setting: Setting; settingId: string; land: Land; lands: Land[] }) {
  const at = lands.indexOf(land)
  const prev = lands[(at - 1 + lands.length) % lands.length]
  const next = lands[(at + 1) % lands.length]
  const place = land.location

  return (
    <>
      {/* The picture at full strength. Only its foot melts away, for the name. */}
      <header className="relative h-[calc(100svh-3.5rem)] min-h-[520px] w-full overflow-hidden sm:h-[calc(100svh-4rem)]">
        <div className="gallery-melt-land absolute inset-0">
          <Image {...picture(place.image)} alt={place.name} fill priority className="gallery-settle object-cover" />
          {/* Bright pictures (Willowdale, Evervale) need more than a foot of shade: a soft pool of dark behind the name. */}
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_70%_45%_at_15%_85%,rgba(0,0,0,0.55),transparent)]" />
        </div>
        <div className="absolute inset-x-0 bottom-0 px-4 pb-10 sm:px-8 sm:pb-14 lg:px-12">
          <div className="mx-auto max-w-7xl">
            <nav aria-label="Breadcrumb" className="enter-fade mb-3 flex w-fit flex-wrap items-center gap-2 rounded-md bg-black/50 px-2.5 py-1 font-mono text-2xs uppercase tracking-label text-white backdrop-blur-sm [--i:4]" style={textShadowSpread}>
              <Link href={settingHref(settingId)} className="transition-colors duration-500 ease-max hover:text-accent-300">
                {setting.name}
              </Link>
              {land.region && (
                <>
                  <span aria-hidden className="text-accent-400/80">
                    /
                  </span>
                  <span className="text-accent-300">{land.region}</span>
                </>
              )}
            </nav>
            <Heading variant="h1" className="enter-rise text-5xl sm:text-7xl [--i:5]" style={textShadowSpread}>
              {place.name}
            </Heading>
            {place.organizations.length > 0 && (
              <ul className="enter-rise mt-5 flex flex-wrap gap-2 [--i:7]">
                {place.organizations.map((org) => (
                  <li key={org.name}>
                    <a
                      href={`#${slug(org.name)}`}
                      className="group flex items-center gap-2 rounded-full border border-white/20 bg-black/55 py-1 pl-1 pr-3.5 backdrop-blur-sm transition-[border-color,background-color] duration-500 ease-max hover:border-accent-400/70 hover:bg-black/75"
                    >
                      <span className="relative size-7 overflow-hidden rounded-full">
                        <Image src={pictureAt(org.image, 28)} alt="" fill className="object-cover" />
                      </span>
                      <span className="font-display text-sm text-white/90 transition-colors duration-500 ease-max group-hover:text-accent-300">{org.name}</span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </header>

      <article className="mx-auto w-full max-w-[40rem] px-4 py-16 sm:py-24">
        <Prose text={place.description} lead />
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

      {place.organizations.map((org) => (
        <OrgPainting key={org.name} org={org} land={land} />
      ))}

      {/* The next land waits at the foot, its picture already up, so turning to it is one more step down the wall.
          A setting with a single land has no other to turn to. */}
      <nav aria-label="More Lands" className="pb-16 sm:pb-20">
        {next !== land && (
          <Link href={next.href} className="group relative flex h-[62svh] min-h-[380px] max-h-[640px] w-full overflow-hidden">
            <span className="gallery-melt-next absolute inset-0">
              <Image {...picture(next.location.image)} alt="" fill loading="lazy" className="object-cover opacity-70 transition-[scale,opacity] duration-1000 ease-max group-hover:scale-[1.03] group-hover:opacity-100" />
            </span>
            <span className="relative m-auto flex flex-col items-center px-4 text-center">
              <Eyebrow center className="text-accent-300">
                Next Land
              </Eyebrow>
              <span className="font-display text-4xl font-bold text-white sm:text-6xl" style={textShadowSpread}>
                {next.name}
              </span>
              {next.region && (
                <span className="mt-2 font-mono text-3xs uppercase tracking-label text-white/75" style={textShadow}>
                  {next.region}
                </span>
              )}
              <span className={cn(buttonClassName("ring"), "pointer-events-none mt-8")} style={buttonStyle("ring")}>
                Turn to {bare(next.name)} →
              </span>
            </span>
          </Link>
        )}
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 pt-8 sm:px-8 lg:px-12">
          {prev !== land && prev !== next ? (
            <Link href={prev.href} className="group flex items-center gap-3">
              <span className="relative h-12 w-16 shrink-0 overflow-hidden rounded-md ring-2 ring-transparent transition-[box-shadow] duration-500 ease-max group-hover:ring-white/40">
                <Image src={prev.thumb} alt="" fill loading="lazy" className="object-cover" />
              </span>
              <span>
                <span className="block font-mono text-3xs uppercase tracking-label text-accent-400/80">← Previous Land</span>
                <span className="block font-display text-base font-bold text-white/85 transition-colors duration-500 ease-max group-hover:text-accent-300">{prev.name}</span>
              </span>
            </Link>
          ) : (
            <span />
          )}
          <div className="flex w-full flex-wrap items-center justify-center gap-3 sm:w-auto">
            <Link href={settingHref(settingId)} className={buttonClassName("caps")} style={buttonStyle("caps")}>
              Back to {setting.name}
            </Link>
            {/* A reader who has wandered the lands can go play in them from here. */}
            <Link href={`${settingHref(settingId)}/play`} className={buttonClassName("epic", "sm")} style={buttonStyle("epic", "sm")}>
              Go to Adventures
            </Link>
          </div>
        </div>
      </nav>
    </>
  )
}

/** An organization as a painting of its own: its picture across the screen, its name on it, its words below. */
function OrgPainting({ org, land }: { org: Organization; land: Land }) {
  return (
    <section id={slug(org.name)} className="scroll-mt-16 border-t border-white/10">
      <div className="relative h-[60svh] min-h-[360px] max-h-[640px] w-full overflow-hidden">
        <div className="gallery-melt-org absolute inset-0">
          <Image {...picture(org.image)} alt={org.name} fill loading="lazy" className="object-cover" />
        </div>
        <div className="absolute inset-x-0 bottom-0 px-4 pb-8 sm:pb-12">
          <div className="mx-auto max-w-[40rem]">
            <Eyebrow className="text-accent-300">Organization in {bare(land.name)}</Eyebrow>
            <Heading variant="h2" as="h2" style={textShadowSpread}>
              {org.name}
            </Heading>
          </div>
        </div>
      </div>
      <div className="mx-auto max-w-[40rem] px-4 pb-20 pt-8 sm:pb-24">
        <Prose text={org.description} />
      </div>
    </section>
  )
}
