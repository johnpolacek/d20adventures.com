import type { TurnCharacter } from "../types/adventure"

/**
 * Hero identity tags and authored tag-gated encounter options (Phase 3.1 / 3.2).
 *
 * Pure and Convex-safe: reads only structured sheet / character profile fields
 * (species, class, subclass, background, origin/people, motivation) — never
 * parses player or model prose.
 */

export type TagRequirement = {
  /** Eligible if the hero has at least one of these classes (case-insensitive id or name). */
  class?: string[]
  /** Eligible if the hero belongs to at least one of these species (case-insensitive id or name). */
  species?: string[]
  /** Eligible if the hero has at least one of these backgrounds (case-insensitive id or name). */
  background?: string[]
}

export type RuntimeTagOption = {
  id: string
  label: string
  requires: TagRequirement
  /** Optional starter text when offered on stage or in UI. */
  prompt?: string
  /** Guidance passed to the GM ONLY when at least one eligible hero is present. */
  note: string
  /** Optional transition target encounter id this option can open or lead toward. */
  to?: string
}

export type HeroIdentityTags = {
  id: string
  name: string
  classes: string[]
  subclasses: string[]
  species?: string
  background?: string
  people?: string
  motivation?: string
}

export type EligibleTagOption = {
  option: RuntimeTagOption
  matchedHeroes: Array<{ id: string; name: string; matchedBy: string[] }>
}

function norm(value: string | undefined): string {
  return (value ?? "")
    .trim()
    .toLowerCase()
    .split("_")
    .join(" ")
    .split(" ")
    .filter(Boolean)
    .join("-")
}

function unique(values: Array<string | undefined>): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of values) {
    const trimmed = raw?.trim()
    if (!trimmed) continue
    const key = norm(trimmed)
    if (seen.has(key)) continue
    seen.add(key)
    out.push(trimmed)
  }
  return out
}

/** Extract structured identity tags for a character from its sheet and profile fields. */
export function heroIdentityTags(character: Pick<TurnCharacter, "id" | "name" | "sheet" | "race" | "archetype" | "background" | "motivation" | "people">): HeroIdentityTags {
  const sheet = character.sheet
  const classes = unique([
    sheet?.class,
    ...(sheet?.classes?.map((entry) => entry.id) ?? []),
    !sheet?.class && !sheet?.classes?.length ? character.archetype : undefined,
  ])
  const subclasses = unique([
    sheet?.subclass,
    ...(sheet?.classes?.map((entry) => entry.subclass) ?? []),
  ])
  const species = sheet?.species?.trim() || character.race?.trim() || undefined
  const background = sheet?.background?.trim() || character.background?.trim() || undefined
  const people = character.people?.trim() || undefined
  const motivation = character.motivation?.trim() || undefined
  return {
    id: character.id,
    name: character.name,
    classes,
    subclasses,
    ...(species ? { species } : {}),
    ...(background ? { background } : {}),
    ...(people ? { people } : {}),
    ...(motivation ? { motivation } : {}),
  }
}

function matchList(actual: readonly string[], allowed: readonly string[] | undefined): string | undefined {
  if (!allowed?.length) return undefined
  const allowedSet = new Set(allowed.map(norm))
  for (const value of actual) {
    if (allowedSet.has(norm(value))) return value
  }
  return undefined
}

/**
 * Returns the list of matched tag dimensions (e.g. `["class:rogue", "background:criminal"]`)
 * when a hero satisfies every specified requirement in `req`, or `undefined` if ineligible.
 *
 * Empty requirement objects match nobody (fail-closed) so misauthored options never leak.
 */
export function matchTagRequirement(
  character: Pick<TurnCharacter, "id" | "name" | "sheet" | "race" | "archetype" | "background" | "motivation" | "people">,
  req: TagRequirement
): string[] | undefined {
  const hasClass = Boolean(req.class?.length)
  const hasSpecies = Boolean(req.species?.length)
  const hasBackground = Boolean(req.background?.length)
  if (!hasClass && !hasSpecies && !hasBackground) return undefined

  const tags = heroIdentityTags(character)
  const matched: string[] = []

  if (hasClass) {
    const hit = matchList(tags.classes, req.class)
    if (!hit) return undefined
    matched.push(`class:${hit}`)
  }
  if (hasSpecies) {
    const hit = matchList(tags.species ? [tags.species] : [], req.species)
    if (!hit) return undefined
    matched.push(`species:${hit}`)
  }
  if (hasBackground) {
    const hit = matchList(tags.background ? [tags.background] : [], req.background)
    if (!hit) return undefined
    matched.push(`background:${hit}`)
  }
  return matched
}

export function matchesTagRequirement(
  character: Pick<TurnCharacter, "id" | "name" | "sheet" | "race" | "archetype" | "background" | "motivation" | "people">,
  req: TagRequirement
): boolean {
  return matchTagRequirement(character, req) !== undefined
}

/**
 * Filter authored encounter `tagOptions` down to those unlocked by at least one present hero
 * (or strictly by `viewerHeroId` when scoping to a single hero's turn/view).
 * Ineligible options are omitted completely so they never leak to prompts or UI.
 */
export function eligibleTagOptions(
  options: readonly RuntimeTagOption[] | undefined,
  characters: readonly TurnCharacter[],
  viewerHeroId?: string
): EligibleTagOption[] {
  if (!options?.length) return []
  const candidates = characters.filter(
    (c) => c.type === "pc" && !c.dead && !c.fled && (!viewerHeroId || c.id === viewerHeroId)
  )
  if (!candidates.length) return []

  const eligible: EligibleTagOption[] = []
  for (const option of options) {
    const matchedHeroes: EligibleTagOption["matchedHeroes"] = []
    for (const hero of candidates) {
      const matchedBy = matchTagRequirement(hero, option.requires)
      if (matchedBy) matchedHeroes.push({ id: hero.id, name: hero.name, matchedBy })
    }
    if (matchedHeroes.length > 0) eligible.push({ option, matchedHeroes })
  }
  return eligible
}

/**
 * Format eligible tag-gated options for GM prompts. Returns "" when none apply so
 * ineligible options are never shown to the model or players.
 */
export function tagOptionsPromptNote(
  options: readonly RuntimeTagOption[] | undefined,
  characters: readonly TurnCharacter[],
  viewerHeroId?: string
): string {
  const eligible = eligibleTagOptions(options, characters, viewerHeroId)
  if (!eligible.length) return ""
  const lines = eligible.map(({ option, matchedHeroes }) => {
    const who = matchedHeroes.map((h) => `${h.name} [${h.matchedBy.join(", ")}]`).join(", ")
    const target = option.to ? ` (can lead to '${option.to}')` : ""
    return `- ${option.label} — unlocked only for ${who}: ${option.note}${target}`
  })
  return `Hero-Specific Options (unlocked by class, species, or background — offer or honor ONLY for the named hero(es); never grant them to other characters):\n${lines.join("\n")}`
}

/**
 * Format concise structured hero identity tags (species, class, subclass, background, origin/goals)
 * so NPCs and GM narration consistently react to who the heroes are without bloating context.
 */
export function heroIdentityPromptNote(
  characters: readonly TurnCharacter[],
  options?: string | { viewerHeroId?: string; knownHeroIds?: ReadonlySet<string> }
): string {
  const viewerHeroId = typeof options === "string" ? options : options?.viewerHeroId
  const knownHeroIds = typeof options === "string" ? undefined : options?.knownHeroIds
  const heroes = characters.filter(
    (c) => c.type === "pc" && !c.dead && !c.fled && (!viewerHeroId || c.id === viewerHeroId)
  )
  if (!heroes.length) return ""
  const lines = heroes.map((hero) => {
    const tags = heroIdentityTags(hero)
    const parts: string[] = []
    if (tags.species) parts.push(`species: ${tags.species}`)
    if (tags.classes.length) {
      const classText = tags.subclasses.length ? `${tags.classes.join("/")} (${tags.subclasses.join("/")})` : tags.classes.join("/")
      parts.push(`class: ${classText}`)
    }
    if (tags.background) parts.push(`background: ${tags.background}`)
    if (tags.people) parts.push(`origin: ${tags.people}`)
    if (tags.motivation && (!knownHeroIds || knownHeroIds.has(hero.id))) parts.push(`goal: ${tags.motivation.slice(0, 140)}`)
    const label = knownHeroIds && !knownHeroIds.has(hero.id) ? `unnamed traveler (${hero.id})` : `${hero.name} (${hero.id})`
    return `- ${label}: ${parts.join("; ")}`
  })
  return `Hero Identity Tags (let NPCs and narration react naturally to each hero's species, class, background, and origin when relevant):\n${lines.join("\n")}`
}
