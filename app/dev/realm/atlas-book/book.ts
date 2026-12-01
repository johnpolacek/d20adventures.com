// The "Sourcebook" variation of the Atlas: the Realm of Myr read as the gazetteer chapter of a campaign book.
// The words are the setting's, unchanged. The parts the lands are grouped under, the order of the book and which
// people call which land home are hand-written labels laid over it here, and nowhere else.
import { PEOPLES } from "@d20/gm-core/character/peoples"
import { picture, pictureAt } from "@/lib/images"
import type { Setting } from "@/types/setting"

export const BOOK_BASE = "/dev/realm/atlas-book"
export const SETTING_ID = "realm-of-myr"
export const INTRO_SLUG = "introduction"

/** The parts of the gazetteer, in the order the book runs. A land the list does not name joins the second. */
export const PARTS = [
  { id: "begin", title: "Where Adventures Begin", lands: ["March of Davos", "Kordavos", "The Valkarr Forest", "The Kaldrun Hills"] },
  { id: "beyond", title: "Beyond the March", lands: ["Hammerdeep", "Willowdale", "The Northern Wilds", "The Asterian Empire"] },
  { id: "far", title: "The Far Realms", lands: ["Evervale"] },
] as const

/** Where each people of the hero creator comes from, by the land's name in the setting. */
const HOME_OF: Record<string, string> = {
  valkaran: "March of Davos",
  asterian: "The Asterian Empire",
  lindrathil: "The Valkarr Forest",
  evervale: "Evervale",
  hammerdeep: "Hammerdeep",
  kaldrun: "The Kaldrun Hills",
  willowdale: "Willowdale",
  bargefolk: "Kordavos",
  glimmerhollow: "The Valkarr Forest",
  grukhar: "The Northern Wilds",
}

export type Pic = { src: string; srcSet?: string; thumb: string; mid: string }
export type Org = { name: string; slug: string; paragraphs: string[]; pic: Pic }
export type Folk = { id: string; name: string; species: string[]; summary: string; home?: { name: string; href: string } }
export type Section = { id: string; title: string; paragraphs: string[] }

export type Chapter = {
  slug: string
  href: string
  name: string
  /** The part of the book it sits in, "Introduction" for the realm. */
  part: string
  lead: string
  body: string[]
  sections: Section[]
  orgs: Org[]
  folk: Folk[]
  pic: Pic
  minutes: number
}

export type Book = { title: string; intro: Chapter; chapters: Chapter[]; parts: { id: string; title: string; chapters: Chapter[] }[] }

/** A land's address: its name in lowercase, without a leading "The". */
export function slug(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/^the\s+/, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
}

export function paragraphs(text: string | undefined): string[] {
  return (text ?? "")
    .split(/\n\s*\n|\n/)
    .map((p) => p.trim())
    .filter(Boolean)
}

const words = (texts: string[]) => texts.join(" ").split(/\s+/).filter(Boolean).length
const minutesOf = (texts: string[]) => Math.max(1, Math.round(words(texts) / 220))

function pic(url: string, sizes: string): Pic {
  const { src, srcSet } = picture(url, sizes)
  return { src, srcSet, thumb: pictureAt(url, 480), mid: pictureAt(url, 960) }
}

const PLATE_SIZES = "(min-width: 1024px) 50vw, 100vw"

export function buildBook(setting: Setting): Book {
  const folkOf = (landName?: string): Folk[] =>
    PEOPLES.filter((p) => !landName || HOME_OF[p.id] === landName).map((p) => {
      const home = HOME_OF[p.id]
      return { id: p.id, name: p.name, species: p.species, summary: p.summary, home: home ? { name: home, href: `${BOOK_BASE}/${slug(home)}` } : undefined }
    })

  const [introLead, ...introBody] = paragraphs(setting.description)
  const intro: Chapter = {
    slug: INTRO_SLUG,
    href: `${BOOK_BASE}/${INTRO_SLUG}`,
    name: setting.name,
    part: "Introduction",
    lead: introLead ?? "",
    body: introBody,
    sections: [
      ...(setting.technology ? [{ id: "technology", title: "Technology", paragraphs: paragraphs(setting.technology) }] : []),
      ...(setting.magic ? [{ id: "magic", title: "Magic", paragraphs: paragraphs(setting.magic) }] : []),
    ],
    orgs: [],
    folk: folkOf(),
    pic: pic(setting.image, PLATE_SIZES),
    minutes: minutesOf([setting.description, setting.technology, setting.magic, ...PEOPLES.map((p) => p.summary)]),
  }

  const partOf = (name: string) => PARTS.find((p) => (p.lands as readonly string[]).includes(name)) ?? PARTS[1]
  const lands = setting.locations
    .map((location, index) => ({ location, index, part: partOf(location.name) }))
    .sort((a, b) => {
      const pa = PARTS.indexOf(a.part)
      const pb = PARTS.indexOf(b.part)
      if (pa !== pb) return pa - pb
      const la = (a.part.lands as readonly string[]).indexOf(a.location.name)
      const lb = (b.part.lands as readonly string[]).indexOf(b.location.name)
      return (la === -1 ? 99 + a.index : la) - (lb === -1 ? 99 + b.index : lb)
    })

  const chapters: Chapter[] = lands.map(({ location, part }) => {
    const [lead, ...body] = paragraphs(location.description)
    return {
      slug: slug(location.name),
      href: `${BOOK_BASE}/${slug(location.name)}`,
      name: location.name,
      part: part.title,
      lead: lead ?? "",
      body,
      sections: [
        ...(location.history ? [{ id: "history", title: "History", paragraphs: paragraphs(location.history) }] : []),
        ...(location.inhabitants ? [{ id: "inhabitants", title: "Inhabitants", paragraphs: paragraphs(location.inhabitants) }] : []),
      ],
      orgs: location.organizations.map((o) => ({ name: o.name, slug: slug(o.name), paragraphs: paragraphs(o.description), pic: pic(o.image, "(min-width: 1024px) 20rem, 100vw") })),
      folk: folkOf(location.name),
      pic: pic(location.image, PLATE_SIZES),
      minutes: minutesOf([location.description, location.history, location.inhabitants, ...location.organizations.map((o) => o.description)]),
    }
  })

  return {
    title: setting.name,
    intro,
    chapters,
    parts: PARTS.map((p) => ({ id: p.id, title: p.title, chapters: chapters.filter((c) => c.part === p.title) })).filter((p) => p.chapters.length > 0),
  }
}

/** The whole book in reading order: the introduction, then every land. */
export const readingOrder = (book: Book) => [book.intro, ...book.chapters]

/** What the running head and the contents drawer need, small enough to hand to the browser. */
export type Toc = {
  title: string
  intro: { href: string; name: string; minutes: number; sections: { id: string; title: string }[] }
  parts: { id: string; title: string; chapters: { slug: string; href: string; name: string; minutes: number; thumb: string; orgs: { slug: string; name: string }[] }[] }[]
}

export function tocOf(book: Book): Toc {
  return {
    title: book.title,
    intro: {
      href: book.intro.href,
      name: "The Realm",
      minutes: book.intro.minutes,
      sections: [...book.intro.sections.map((s) => ({ id: s.id, title: s.title })), { id: "peoples", title: "Peoples of Myr" }],
    },
    parts: book.parts.map((p) => ({
      id: p.id,
      title: p.title,
      chapters: p.chapters.map((c) => ({ slug: c.slug, href: c.href, name: c.name, minutes: c.minutes, thumb: c.pic.mid, orgs: c.orgs.map((o) => ({ slug: o.slug, name: o.name })) })),
    })),
  }
}
