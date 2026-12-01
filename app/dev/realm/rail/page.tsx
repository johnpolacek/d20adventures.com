// Design exploration, "Rail": the Realm of Myr setting page on one address, with a sticky contents rail that
// follows the reader, one full-bleed picture for the world, a framed plate for each place, and each place's
// organizations as smaller cards tucked under it. Dev only. Reads what /settings/[settingId] reads.

import Link from "next/link"
import { notFound } from "next/navigation"
import type { CSSProperties, ReactNode } from "react"
import { buttonClassName, buttonStyle } from "@d20/ui/button"
import Image from "@d20/ui/native-image"
import { Ornament } from "@d20/ui/typography/ornament"
import { dropCap, textShadow, textShadowSpread } from "@d20/ui/typography/styles"
import { PEOPLES } from "@d20/gm-core/character/peoples"
import { isDev } from "@/lib/auth-utils"
import { getCachedSetting } from "@/lib/setting-cache"
import { picture } from "@/lib/images"
import { Contents, type Entry } from "./contents"

const SETTING_ID = "realm-of-myr"

const slug = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/^the\s+/, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")

const roman = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"]

/** Lore is stored with blank lines between paragraphs. Each becomes its own <p>, every word kept. */
function Paras({ text, className, lead }: { text: string; className?: string; lead?: string }) {
  const paras = text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)
  return (
    <div className={className}>
      {paras.map((p, i) => (
        <p key={i} className={i === 0 ? lead : "mt-4"}>
          {p}
        </p>
      ))}
    </div>
  )
}

/** A section heading with a deep link that shows on hover. */
function Anchor({ id, label }: { id: string; label: string }) {
  return (
    <a href={`#${id}`} aria-label={`Link to ${label}`} className="rail-anchor ml-3 inline-block align-middle font-mono text-sm text-white/0 transition-colors duration-150 hover:!text-accent-300 focus-visible:text-accent-300">
      #
    </a>
  )
}

/** A small mono label set in the left margin on wide screens, above the text on narrow ones. */
function Margin({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="mt-10 grid gap-2 xl:grid-cols-[7.5rem_1fr] xl:gap-8">
      <div className="pt-1.5 font-mono text-2xs uppercase tracking-label text-accent-400/80 xl:text-right">{label}</div>
      {children}
    </div>
  )
}

export default async function RailSetting() {
  if (!isDev()) notFound()
  const setting = await getCachedSetting(SETTING_ID)

  const places = setting.locations.map((location, i) => ({
    ...location,
    id: slug(location.name),
    number: roman[i] ?? String(i + 1),
    orgs: location.organizations.map((org) => ({ ...org, id: slug(org.name) })),
  }))
  const orgCount = places.reduce((n, p) => n + p.orgs.length, 0)

  const entries: Entry[] = [
    { id: "overview", label: "Overview", depth: 0 },
    ...(setting.technology ? [{ id: "technology", label: "Technology", depth: 1 } as Entry] : []),
    ...(setting.magic ? [{ id: "magic", label: "Magic", depth: 1 } as Entry] : []),
    { id: "peoples", label: "Peoples of Myr", depth: 0 },
    { id: "places", label: "Places", depth: -1 },
    ...places.flatMap((p): Entry[] => [{ id: p.id, label: p.name, depth: 0, mark: p.number }, ...p.orgs.map((o): Entry => ({ id: o.id, label: o.name, depth: 1, parent: p.id }))]),
  ]

  const adventuresHref = `/settings/${SETTING_ID}/play`
  const hero = picture(setting.image, "100vw")

  return (
    <div className="rail-page relative min-h-screen bg-black">
      <style>{railCss}</style>

      {/* The world: the one picture that runs the full width. */}
      <header className="relative h-[min(82vh,720px)] min-h-[520px] w-full overflow-hidden">
        <Image {...hero} alt={setting.name} fill priority className="rail-hero-img object-cover object-[68%_center] sm:object-center" />
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/30 to-black/10" />
        <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-black to-transparent" />
        <div className="absolute inset-x-0 bottom-0 flex flex-col items-center px-4 pb-10 text-center sm:pb-14">
          <div className="enter-rise font-mono text-xs uppercase tracking-label text-white [--i:2]" style={textShadow}>
            A Setting for D20 Adventures
          </div>
          <h1 className="enter-rise mt-3 font-display text-5xl font-bold tracking-wide text-accent-300 [--i:4] sm:text-7xl" style={textShadowSpread}>
            {setting.name}
          </h1>
          <div className="enter-rise mt-4 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 font-display text-xs text-white/85 [--i:6] sm:gap-x-4 sm:text-base" style={textShadow}>
            <span>{places.length} Places</span>
            <span className="text-accent-400/70">✦</span>
            <span>{orgCount} Organizations</span>
            <span className="text-accent-400/70">✦</span>
            <span>{PEOPLES.length} Peoples</span>
          </div>
          <Link href={adventuresHref} className={buttonClassName("epic", undefined, "enter-rise mt-8 [--i:8]")} style={buttonStyle("epic")}>
            Go to Adventures
          </Link>
        </div>
      </header>

      <div className="mx-auto grid max-w-[1240px] gap-12 px-4 pb-40 sm:px-8 lg:grid-cols-[232px_minmax(0,1fr)] lg:gap-16 xl:gap-20">
        <Contents entries={entries} adventuresHref={adventuresHref} settingName={setting.name} />

        <main className="min-w-0">
          {/* Overview */}
          <section id="overview" className="rail-section pt-4 lg:pt-14">
            <Kicker>Overview</Kicker>
            <h2 className="mt-2 font-display text-3xl font-bold text-accent-300 sm:text-4xl">
              The World of Myr
              <Anchor id="overview" label="Overview" />
            </h2>
            <Paras text={setting.description} className="mt-6 max-w-[72ch] text-base leading-relaxed sm:text-lg text-white/90" lead={dropCap} />

            <div className="mt-12 grid gap-6 md:grid-cols-2">
              {setting.technology && (
                <Panel id="technology" title="Technology" glyph="⚒">
                  <Paras text={setting.technology} />
                </Panel>
              )}
              {setting.magic && (
                <Panel id="magic" title="Magic" glyph="✧">
                  <Paras text={setting.magic} />
                </Panel>
              )}
            </div>
          </section>

          {/* Peoples */}
          <section id="peoples" className="rail-section pt-24">
            <Kicker>Who Lives Here</Kicker>
            <h2 className="mt-2 font-display text-3xl font-bold text-accent-300">
              Peoples of Myr
              <Anchor id="peoples" label="Peoples of Myr" />
            </h2>
            <p className="mt-3 max-w-[60ch] text-sm text-white/60">The peoples a hero can come from.</p>
            <dl className="mt-8 grid gap-px overflow-hidden rounded-lg border border-white/10 bg-white/10 sm:grid-cols-2">
              {PEOPLES.map((people) => (
                <div key={people.id} className="bg-black px-5 py-5 transition-colors duration-200 hover:bg-white/[0.03]">
                  <dt className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                    <span className="font-display text-lg font-bold text-accent-200">{people.name}</span>
                    <span className="font-mono text-3xs uppercase tracking-label text-primary-200">{people.species.join(" · ")}</span>
                  </dt>
                  <dd className="mt-2 text-[0.95rem] leading-relaxed text-white/80">{people.summary}</dd>
                </div>
              ))}
            </dl>
          </section>

          {/* Places */}
          <div id="places" className="rail-section pt-28">
            <Ornament />
            <div className="mt-4 text-center font-mono text-2xs uppercase tracking-label text-accent-400/80">The Places of Myr</div>
          </div>

          {places.map((place, i) => {
            const img = picture(place.image, "(min-width: 1280px) 900px, (min-width: 1024px) 70vw, 100vw")
            return (
              <section key={place.id} id={place.id} className="rail-section rail-place pt-20" aria-labelledby={`${place.id}-title`}>
                <figure className="relative overflow-hidden rounded-xl border border-white/10 shadow-[0_30px_60px_-30px_rgba(0,0,0,.9)]">
                  <div className="relative aspect-[16/9] sm:aspect-[21/9]">
                    <Image {...img} alt={place.name} fill loading={i === 0 ? "eager" : "lazy"} className="rail-plate-img object-cover" />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/10 to-transparent" />
                  </div>
                  <figcaption className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 px-5 pb-4 sm:px-8 sm:pb-6">
                    <div>
                      <div className="font-mono text-2xs uppercase tracking-label text-accent-200/90" style={textShadow}>
                        Place {place.number}
                        {place.orgs.length > 0 && <span className="text-white/60"> · {place.orgs.length === 1 ? "1 Organization" : `${place.orgs.length} Organizations`}</span>}
                      </div>
                      <h2 id={`${place.id}-title`} className="mt-1 font-display text-3xl font-bold leading-tight text-accent-300 sm:text-4xl" style={textShadowSpread}>
                        {place.name}
                        <Anchor id={place.id} label={place.name} />
                      </h2>
                    </div>
                  </figcaption>
                </figure>

                <div className="mt-8 max-w-[74ch] xl:ml-[calc(7.5rem+2rem)]">
                  <Paras text={place.description} className="text-base leading-relaxed text-white/90 sm:text-lg" />
                </div>
                {place.history && (
                  <Margin label="History">
                    <Paras text={place.history} className="max-w-[74ch] leading-relaxed text-white/80" />
                  </Margin>
                )}
                {place.inhabitants && (
                  <Margin label="Inhabitants">
                    <Paras text={place.inhabitants} className="max-w-[74ch] leading-relaxed text-white/80" />
                  </Margin>
                )}

                {place.orgs.length > 0 && (
                  <div className="mt-12 xl:ml-[calc(7.5rem+2rem)]">
                    <div className="flex items-center gap-3 font-mono text-2xs uppercase tracking-label text-accent-400/80">
                      <span>Organizations of {place.name.replace(/^The\s+/, "")}</span>
                      <span className="h-px flex-1 bg-gradient-to-r from-accent-400/40 to-transparent" />
                    </div>
                    <div className="mt-5 space-y-5 border-l border-accent-400/25 pl-4 sm:pl-6">
                      {place.orgs.map((org) => (
                        <article key={org.id} id={org.id} className="rail-section rail-org group flow-root rounded-lg border border-white/10 bg-white/[0.03] p-4 transition-colors duration-200 hover:border-white/20 sm:p-5">
                          <div className="relative mb-4 aspect-[16/9] w-full overflow-hidden rounded-md sm:float-left sm:mb-2 sm:mr-6 sm:aspect-[4/3] sm:w-52">
                            <Image {...picture(org.image, "(min-width: 640px) 208px, 100vw")} alt={org.name} fill loading="lazy" className="object-cover transition-transform duration-500 group-hover:scale-[1.04]" />
                            <div className="absolute inset-0 rounded-md ring-1 ring-inset ring-white/10" />
                          </div>
                          <h3 className="font-display text-xl font-bold leading-tight text-white">
                            {org.name}
                            <Anchor id={org.id} label={org.name} />
                          </h3>
                          <Paras text={org.description} className="mt-2 text-[0.95rem] leading-relaxed text-white/75" />
                        </article>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            )
          })}

          {/* The end of the world, and the way into it. */}
          <section className="mt-32 overflow-hidden rounded-xl border border-white/10">
            <div className="relative px-6 py-14 text-center">
              <Image {...picture(setting.image, "900px")} alt="" fill loading="lazy" className="object-cover opacity-30 blur-[2px]" />
              <div className="absolute inset-0 bg-gradient-to-t from-black via-black/60 to-black/40" />
              <div className="relative">
                <Ornament />
                <h2 className="mt-4 font-display text-3xl font-bold text-accent-300" style={textShadowSpread}>
                  Begin in {setting.name}
                </h2>
                <Link href={adventuresHref} className={buttonClassName("epic", undefined, "mt-8")} style={buttonStyle("epic")}>
                  Go to Adventures
                </Link>
              </div>
            </div>
          </section>
        </main>
      </div>
    </div>
  )
}

function Kicker({ children }: { children: ReactNode }) {
  return <div className="font-mono text-2xs uppercase tracking-label text-accent-400/80">{children}</div>
}

function Panel({ id, title, glyph, children }: { id: string; title: string; glyph: string; children: ReactNode }) {
  return (
    <section id={id} className="rail-section relative rounded-lg border border-white/10 bg-gradient-to-b from-white/[0.05] to-white/[0.01] px-6 pb-6 pt-5" style={{} as CSSProperties}>
      <h3 className="flex items-center gap-3 font-display text-xl font-bold text-accent-200">
        <span aria-hidden className="text-accent-400/70">
          {glyph}
        </span>
        {title}
        <Anchor id={id} label={title} />
      </h3>
      <div className="mt-3 text-[0.95rem] leading-relaxed text-white/80">{children}</div>
    </section>
  )
}

// Page-scoped styles: where a deep link lands under the fixed header, and the hover reveal of the # links.
const railCss = `
.rail-page .rail-section { scroll-margin-top: 96px; }
.rail-page :is(h2, h3):hover .rail-anchor { color: rgb(255 255 255 / .35); }
@media (prefers-reduced-motion: no-preference) {
  .rail-page .rail-hero-img { animation: rail-drift 40s ease-out both; }
}
@keyframes rail-drift { from { transform: scale(1.06); } to { transform: scale(1); } }
`
