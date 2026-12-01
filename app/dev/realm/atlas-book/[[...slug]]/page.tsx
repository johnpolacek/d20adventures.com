// Design exploration "Sourcebook", a variation on the Atlas: the setting read as the gazetteer chapter of a campaign book.
//
//   /dev/realm/atlas-book                 the contents spread: a plate, the title, and every chapter with its organizations
//   /dev/realm/atlas-book/introduction    the realm: its description, Technology, Magic and the Peoples of Myr
//   /dev/realm/atlas-book/kordavos        a land, as a chapter: an opening plate and lead, typeset text, and a margin
//
// Gated to development: notFound() elsewhere.

import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import type { ReactNode } from "react"
import { buttonClassName, buttonStyle } from "@d20/ui/button"
import Image from "@d20/ui/native-image"
import { dropCap, textShadow } from "@d20/ui/typography/styles"
import { cn } from "@d20/ui/utils"
import { partyLabel } from "@/components/views/adventure-preview"
import { isDev } from "@/lib/auth-utils"
import { picture } from "@/lib/images"
import { getCachedSetting, getCachedSettingAdventures } from "@/lib/setting-cache"
import { getLocalWikiAdventureDefinition } from "@/lib/wiki-adventures/local-runtime"
import type { AdventurePlan } from "@/types/adventure-plan"
import { BOOK_BASE, INTRO_SLUG, SETTING_ID, buildBook, readingOrder, tocOf, type Book, type Chapter, type Folk, type Org, type Toc } from "../book"
import { ContentsSpread } from "../contents-spread"
import { RunningHead } from "../running-head"

type Props = { params: Promise<{ slug?: string[] }> }

async function load(parts: string[] | undefined) {
  const setting = await getCachedSetting(SETTING_ID)
  const book = buildBook(setting)
  if (!parts || parts.length === 0) return { book, chapter: null }
  if (parts.length > 1) return { book, chapter: undefined }
  return { book, chapter: readingOrder(book).find((c) => c.slug === parts[0]) }
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { book, chapter } = await load((await props.params).slug).catch(() => ({ book: null, chapter: null }))
  if (!book) return {}
  return { title: chapter ? `${chapter.slug === INTRO_SLUG ? "The Realm" : chapter.name} | ${book.title}` : `${book.title} | Contents` }
}

export default async function SourcebookPage(props: Props) {
  if (!isDev()) notFound()
  const { book, chapter } = await load((await props.params).slug)
  if (chapter === undefined) notFound()
  const toc = tocOf(book)
  return <div className="fade-in relative flex min-h-screen flex-col">{chapter ? <ChapterPage book={book} toc={toc} chapter={chapter} /> : <Contents book={book} toc={toc} />}</div>
}

// ---------------------------------------------------------------- type

/** Book text: Literata on a measure, paragraphs indented after the first rather than spaced apart. */
function Typeset({ paragraphs, className }: { paragraphs: string[]; className?: string }) {
  return (
    <div className={cn("font-serif text-[1.0625rem] leading-[1.8] text-white/80 hyphens-auto sm:text-lg sm:leading-[1.8] [&>p+p]:indent-[1.5em]", className)}>
      {paragraphs.map((p, i) => (
        <p key={i} className="text-pretty">
          {p}
        </p>
      ))}
    </div>
  )
}

/** A section's head in the text: the title in the display face, a hairline running out to the margin. */
function SectionHead({ id, children, as: As = "h2" }: { id?: string; children: ReactNode; as?: "h2" | "h3" }) {
  return (
    <As id={id} className="mb-4 flex scroll-mt-36 items-center gap-4 font-display text-2xl font-bold text-accent-200 sm:text-[1.7rem]">
      <span>{children}</span>
      <span aria-hidden className="h-px flex-1 bg-gradient-to-r from-accent-400/40 to-transparent" />
    </As>
  )
}

/** A label in the margin. */
function MarginLabel({ children }: { children: ReactNode }) {
  return <div className="mb-3 border-b border-white/10 pb-2 font-mono text-3xs uppercase tracking-label text-accent-400/85">{children}</div>
}

function Fleuron({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn("flex items-center justify-center gap-4 text-accent-400/70", className)}>
      <span className="h-px w-16 bg-gradient-to-r from-transparent to-accent-400/40" />
      <span className="text-sm">✦</span>
      <span className="h-px w-16 bg-gradient-to-l from-transparent to-accent-400/40" />
    </div>
  )
}

/** A picture set as a book's plate: a hairline gold frame and an inner rule. */
function Plate({ src, srcSet, sizes, alt, className, priority }: { src: string; srcSet?: string; sizes: string; alt: string; className?: string; priority?: boolean }) {
  return (
    <div className={cn("relative overflow-hidden rounded-sm border border-accent-400/25 bg-zinc-950 ring-[6px] ring-black", className)}>
      <Image src={src} srcSet={srcSet} sizes={sizes} alt={alt} fill priority={priority} loading={priority ? undefined : "lazy"} className="object-cover" />
      <div aria-hidden className="pointer-events-none absolute inset-2 rounded-[1px] border border-accent-200/15" />
    </div>
  )
}

// ---------------------------------------------------------------- the contents

async function Contents({ book, toc }: { book: Book; toc: Toc }) {
  let featured: AdventurePlan | undefined
  let adventureCount = 0
  try {
    const published = (await getCachedSettingAdventures(SETTING_ID)).filter((a) => !a.draft)
    adventureCount = published.length
    featured = published.find((a) => getLocalWikiAdventureDefinition(SETTING_ID, a.id)?.featured) ?? published[0]
  } catch {
    // The contents stand without the adventure, behind the plain link.
  }
  const adventuresHref = `/settings/${SETTING_ID}/play`
  const orgCount = book.chapters.reduce((n, c) => n + c.orgs.length, 0)

  return (
    <>
      <RunningHead toc={toc} current={null} prev={null} next={{ href: book.intro.href, name: "The Realm" }} />

      <ContentsSpread toc={toc} realmPic={book.intro.pic}>
        <div className="enter-fade font-mono text-2xs uppercase tracking-label text-accent-400/85 [--i:1]">A Setting for Fifth Edition</div>
        <h1 className="enter-rise mt-3 font-display text-5xl font-bold leading-[0.95] text-accent-300 sm:text-7xl [--i:2]" style={textShadow}>
          {book.title}
        </h1>
        <p className="enter-fade mt-4 font-serif text-sm italic text-white/55 [--i:3]">
          A gazetteer in {book.chapters.length} Lands, with {orgCount} Organizations and the Peoples Who Hold Them
        </p>
        <p className={cn("enter-rise mt-7 max-w-[38rem] font-serif text-lg leading-[1.7] text-white/85 [--i:4]", dropCap)}>{book.intro.lead}</p>
        <div className="enter-rise mt-7 flex flex-wrap items-center gap-3 [--i:5]">
          <Link href={adventuresHref} className={buttonClassName("epic", "sm")} style={buttonStyle("epic", "sm")}>
            Go to Adventures
          </Link>
          <Link href={book.intro.href} className={buttonClassName("ring", "sm")} style={buttonStyle("ring", "sm")}>
            Begin Reading
          </Link>
        </div>
      </ContentsSpread>

      {featured && (
        <section aria-labelledby="begin-here" className="border-t border-white/10 px-4 py-14 sm:px-6 sm:py-20">
          <Link href={`/settings/${SETTING_ID}/${featured.id}`} className="group mx-auto grid max-w-[80rem] items-center gap-x-16 gap-y-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <Plate {...picture(featured.image)} sizes="(min-width: 1024px) 40vw, 100vw" alt={featured.title} className="aspect-[16/9] transition-[box-shadow] duration-1000 ease-max group-hover:ring-8 group-hover:ring-primary-500" />
            <div>
              <div id="begin-here" className="font-mono text-2xs uppercase tracking-label text-accent-400/85">
                Begin Here
              </div>
              <h2 className="mt-2 font-display text-3xl font-bold text-white transition-colors duration-500 ease-max group-hover:text-accent-300 sm:text-4xl">{featured.title}</h2>
              <div className="mt-2 font-mono text-3xs uppercase tracking-label text-white/55">{partyLabel(featured.party)}</div>
              <p className="mt-4 max-w-[38rem] font-serif text-lg leading-[1.7] text-white/80">{featured.teaser || featured.overview}</p>
              <div className="mt-6 flex flex-wrap items-center gap-5">
                <span className={cn(buttonClassName("epic", "sm"), "pointer-events-none")} style={buttonStyle("epic", "sm")}>
                  View Adventure
                </span>
                {adventureCount > 1 && <span className="font-mono text-3xs uppercase tracking-label text-white/50">One of {adventureCount} Adventures in the Realm</span>}
              </div>
            </div>
          </Link>
        </section>
      )}
    </>
  )
}

// ---------------------------------------------------------------- a chapter

function ChapterPage({ book, toc, chapter }: { book: Book; toc: Toc; chapter: Chapter }) {
  const order = readingOrder(book)
  const at = order.indexOf(chapter)
  const prev = at > 0 ? order[at - 1] : null
  const next = at < order.length - 1 ? order[at + 1] : null
  const isIntro = chapter.slug === INTRO_SLUG
  const title = isIntro ? "The Realm" : chapter.name
  const nearby = book.chapters.filter((c) => c.part === chapter.part && c !== chapter)
  const inChapter = [
    ...chapter.sections.map((s) => ({ id: s.id, label: s.title })),
    ...(isIntro ? [{ id: "peoples", label: "Peoples of Myr" }] : chapter.orgs.map((o) => ({ id: o.slug, label: o.name }))),
  ]
  const turn = (c: Chapter | null) => (c ? { href: c.href, name: c.slug === INTRO_SLUG ? "The Realm" : c.name } : null)

  return (
    <>
      <RunningHead toc={toc} current={chapter.slug} part={isIntro ? "Introduction" : chapter.part} chapter={title} prev={turn(prev) ?? { href: BOOK_BASE, name: "Contents" }} next={turn(next)} />

      {/* The chapter opening: the plate, and beside it the part, the title and the lead. */}
      <header className="mx-auto grid w-full max-w-[80rem] items-end gap-x-14 gap-y-7 px-4 pt-8 sm:px-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:pt-12">
        <figure className="order-2 lg:order-none">
          <Plate {...chapter.pic} sizes="(min-width: 1024px) 55vw, 100vw" alt={chapter.name} priority className="aspect-[3/2]" />
          <figcaption className="mt-3 flex items-baseline justify-between gap-4 border-t border-white/10 pt-2.5">
            <span className="font-serif text-sm italic text-white/65">{isIntro ? `The ${chapter.name}` : chapter.name}</span>
            <span className="font-mono text-3xs uppercase tracking-label text-accent-400/70">{chapter.minutes} Min Read</span>
          </figcaption>
        </figure>
        <div className="order-1 lg:order-none lg:pb-12">
          <div className="enter-fade font-mono text-2xs uppercase tracking-label text-accent-400/85 [--i:1]">{isIntro ? "Introduction" : chapter.part}</div>
          <h1 className="enter-rise mt-3 font-display text-[2.6rem] font-bold leading-[1] text-balance text-accent-300 sm:text-6xl lg:text-5xl xl:text-6xl [--i:2]" style={textShadow}>
            {title}
          </h1>
          <Fleuron className="enter-fade mt-6 hidden justify-start lg:flex [--i:3]" />
          <p className={cn("enter-rise mt-6 hidden font-serif text-xl leading-[1.65] text-white/90 lg:block [--i:4]", dropCap)}>{chapter.lead}</p>
        </div>
      </header>

      {/* The text, and its margin. The margin sits on the left on a wide screen and follows the text on a phone. */}
      <div className="mx-auto w-full max-w-[66rem] px-4 pb-8 pt-10 sm:px-6 lg:pt-16">
        <div className="grid gap-x-14 gap-y-12 lg:grid-cols-[15rem_minmax(0,1fr)]">
          <article className="min-w-0 max-w-[40rem] lg:col-start-2 lg:row-start-1">
            <p className={cn("mb-[1.8em] font-serif text-xl leading-[1.65] text-white/90 lg:hidden", dropCap)}>{chapter.lead}</p>
            {chapter.body.length > 0 && <Typeset paragraphs={chapter.body} />}
            {chapter.sections.map((s) => (
              <section key={s.id} className="mt-12">
                <SectionHead id={s.id}>{s.title}</SectionHead>
                <Typeset paragraphs={s.paragraphs} />
              </section>
            ))}
            {isIntro && <Peoples folk={chapter.folk} />}
          </article>

          <aside className="min-w-0 lg:col-start-1 lg:row-start-1">
            <div className="grid gap-10 sm:grid-cols-2 lg:sticky lg:top-36 lg:grid-cols-1">
              {inChapter.length > 0 && (
                <nav aria-label="In This Chapter" className="hidden lg:block">
                  <MarginLabel>In This Chapter</MarginLabel>
                  <ol className="space-y-1.5 font-display text-sm">
                    {inChapter.map((c) => (
                      <li key={c.id}>
                        <a href={`#${c.id}`} className="text-white/65 transition-colors duration-500 ease-max hover:text-accent-300">
                          {c.label}
                        </a>
                      </li>
                    ))}
                  </ol>
                </nav>
              )}
              {!isIntro && chapter.folk.length > 0 && (
                <div>
                  <MarginLabel>Who Hails From Here</MarginLabel>
                  <ul className="space-y-3">
                    {chapter.folk.map((f) => (
                      <li key={f.id}>
                        <Link href={`${book.intro.href}#${f.id}`} className="group block">
                          <span className="font-display text-base font-bold text-white transition-colors duration-500 ease-max group-hover:text-accent-300">{f.name}</span>
                          <span className="block font-serif text-sm italic text-white/50">{f.species.join(", ")}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {!isIntro && nearby.length > 0 && (
                <div>
                  <MarginLabel>Elsewhere in {chapter.part}</MarginLabel>
                  <ul className="space-y-2.5">
                    {nearby.map((c) => (
                      <li key={c.slug}>
                        <Link href={c.href} className="group flex items-center gap-3">
                          <span className="relative size-10 shrink-0 overflow-hidden rounded-sm border border-white/15">
                            <Image src={c.pic.thumb} alt="" fill loading="lazy" className="object-cover" />
                          </span>
                          <span className="font-display text-sm text-white/75 transition-colors duration-500 ease-max group-hover:text-accent-300">{c.name}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {isIntro && (
                <div>
                  <MarginLabel>The Lands</MarginLabel>
                  <div className="space-y-4">
                    {book.parts.map((p) => (
                      <div key={p.id}>
                        <div className="font-serif text-sm italic text-white/50">{p.title}</div>
                        <ul className="mt-1 space-y-1 font-display text-sm">
                          {p.chapters.map((c) => (
                            <li key={c.slug}>
                              <Link href={c.href} className="text-white/70 transition-colors duration-500 ease-max hover:text-accent-300">
                                {c.name}
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </aside>
        </div>

        {/* Organizations: the text on the measure, the plate in the margin beside it. */}
        {chapter.orgs.length > 0 && (
          <div className="mt-16">
            <div className="grid gap-x-14 lg:grid-cols-[15rem_minmax(0,1fr)]">
              <div className="hidden lg:block" />
              <h2 className="mb-8 font-mono text-2xs uppercase tracking-label text-accent-400/85">
                {chapter.orgs.length === 1 ? "Organization" : "Organizations"} of {chapter.name}
              </h2>
            </div>
            <div className="space-y-14">
              {chapter.orgs.map((o) => (
                <OrgEntry key={o.slug} org={o} />
              ))}
            </div>
          </div>
        )}
      </div>

      <ChapterEnd prev={prev} next={next} />
    </>
  )
}

function OrgEntry({ org }: { org: Org }) {
  return (
    <section className="grid gap-x-14 gap-y-5 lg:grid-cols-[15rem_minmax(0,1fr)]">
      <Plate {...org.pic} sizes="(min-width: 1024px) 15rem, 100vw" alt={org.name} className="aspect-[16/9] lg:mt-1.5 lg:aspect-[4/5]" />
      <div className="min-w-0 max-w-[40rem]">
        <SectionHead id={org.slug}>{org.name}</SectionHead>
        <Typeset paragraphs={org.paragraphs} />
      </div>
    </section>
  )
}

/** The Peoples of Myr, set as a glossary: a run-in name, the species they may be, then who they are. */
function Peoples({ folk }: { folk: Folk[] }) {
  return (
    <section className="mt-12">
      <SectionHead id="peoples">Peoples of Myr</SectionHead>
      <dl className="space-y-5 font-serif text-[1.0625rem] leading-[1.7] text-white/80 sm:text-lg">
        {folk.map((f) => (
          <div key={f.id} id={f.id} className="scroll-mt-36">
            <dt className="inline font-display font-bold text-accent-200">{f.name}. </dt>
            <dd className="inline">
              <span className="italic text-white/55">{f.species.join(", ")}.</span> {f.summary}
              {f.home && (
                <Link href={f.home.href} className="ml-1.5 whitespace-nowrap font-mono text-3xs uppercase tracking-label text-accent-400/80 transition-colors duration-500 ease-max hover:text-accent-200">
                  {f.home.name} →
                </Link>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

/** The foot of a chapter: a fleuron, then the way back and the way on, like the last page of a chapter. */
function ChapterEnd({ prev, next }: { prev: Chapter | null; next: Chapter | null }) {
  const name = (c: Chapter) => (c.slug === INTRO_SLUG ? "The Realm" : c.name)
  return (
    <nav aria-label="Turn the Page" className="px-4 pb-20 pt-8 sm:px-6">
      <Fleuron className="mb-12" />
      <div className="mx-auto grid max-w-[66rem] gap-4 sm:grid-cols-2 sm:gap-6">
        {prev ? <TurnCard href={prev.href} label="Previous Chapter" name={name(prev)} part={prev.slug === INTRO_SLUG ? "" : prev.part} thumb={prev.pic.thumb} /> : <TurnCard href={BOOK_BASE} label="Back to" name="Contents" part="" />}
        {next ? <TurnCard href={next.href} label="Next Chapter" name={name(next)} part={next.part} thumb={next.pic.thumb} right /> : <TurnCard href={BOOK_BASE} label="The End of the Gazetteer" name="Back to Contents" part="" right />}
      </div>
      <div className="mt-8 text-center">
        <Link href={BOOK_BASE} className="font-mono text-3xs uppercase tracking-label text-white/50 transition-colors duration-500 ease-max hover:text-accent-300">
          Contents
        </Link>
      </div>
    </nav>
  )
}

function TurnCard({ href, label, name, part, thumb, right }: { href: string; label: string; name: string; part: string; thumb?: string; right?: boolean }) {
  return (
    <Link href={href} className={cn("group flex min-w-0 items-center gap-4 rounded-sm border border-white/10 p-3 transition-[border-color,background-color] duration-500 ease-max hover:border-accent-400/40 hover:bg-white/[0.03]", right && "flex-row-reverse text-right")}>
      {thumb && (
        <span className="relative h-16 w-24 shrink-0 overflow-hidden rounded-sm border border-white/15">
          <Image src={thumb} alt="" fill loading="lazy" className="object-cover" />
        </span>
      )}
      <span className="min-w-0 flex-1 px-1">
        <span className="block font-mono text-3xs uppercase tracking-label text-accent-400/80">
          {right ? `${label} →` : `← ${label}`}
        </span>
        <span className="mt-0.5 block truncate font-display text-xl font-bold text-white transition-colors duration-500 ease-max group-hover:text-accent-300">{name}</span>
        {part && <span className="block font-serif text-sm italic text-white/45">{part}</span>}
      </span>
    </Link>
  )
}
