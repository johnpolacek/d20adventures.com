import { hitPointsOf } from "../sheet/hit-points"
import type { TurnCharacter } from "../types/adventure"
import { sheetId } from "./seating"

/**
 * Pure planner for continuing a completed hosted party into the next adventure in a campaign chain.
 * Keeps every compatible seated player on their exact seat (host, guests, and AI seats), fills any remaining
 * required seats up to `minPlayers` with unseated premades on AI, and carries each hero's progression & gear
 * forward without wounds, conditions, or dried poison coatings.
 */

export type HostedSeat = {
  userId: string
  characterId: string
  controlledBy?: "ai"
}

export type ContinuationManifest = {
  title: string
  minPlayers?: number
  maxPlayers?: number
  premadeCharacterIds: readonly string[]
  availableCharacterOptions?: {
    races?: readonly string[]
    archetypes?: readonly string[]
  }
}

export type HostedContinuationPlan = {
  /** Seated players for the new hosted adventure (preserving host, guest, and AI seats). */
  players: HostedSeat[]
  /** Unique userIds with access to the new hosted adventure (always includes hostUserId). */
  playerIds: string[]
  /** Hero ids carried from the previous adventure (used for namesMetBefore & gear carry). */
  carriedHeroIds: string[]
  /** Premade hero ids added as AI seats to reach minPlayers (sheets must exist on S3 for the host). */
  addedPremadeIds: string[]
}

const ALL_RULES_RACES = new Set([
  "Human",
  "Elf",
  "Dwarf",
  "Halfling",
  "Gnome",
  "Half-Elf",
  "Half-Orc",
  "Dragonborn",
  "Tiefling",
  "Goliath",
  "Orc",
  "Aasimar",
])

function heroFitsNext(
  heroId: string,
  prevChar: Pick<TurnCharacter, "race" | "archetype"> | undefined,
  manifest: ContinuationManifest
): boolean {
  if (manifest.premadeCharacterIds.includes(heroId)) return true
  const opts = manifest.availableCharacterOptions
  if (!opts) return false
  if (!prevChar) return false
  const raceOk = !opts.races?.length || opts.races.includes(prevChar.race) || ALL_RULES_RACES.has(prevChar.race)
  const classOk = !opts.archetypes?.length || opts.archetypes.includes(prevChar.archetype)
  return raceOk && classOk
}

export function planHostedContinuation(input: {
  hostUserId: string
  prevPlayers: readonly HostedSeat[]
  prevCharacters: readonly TurnCharacter[]
  nextManifest: ContinuationManifest
}): HostedContinuationPlan {
  const minPlayers = Math.max(1, input.nextManifest.minPlayers ?? 1)
  const maxPlayers = Math.max(minPlayers, input.nextManifest.maxPlayers ?? 8)
  const prevPcById = new Map(
    input.prevCharacters
      .filter((c) => c.type === "pc")
      .map((c) => [c.id, c])
  )

  const kept: HostedSeat[] = []
  const keptHeroIds: string[] = []
  const seenHeroIds = new Set<string>()

  for (const seat of input.prevPlayers) {
    if (kept.length >= maxPlayers) break
    const heroId = sheetId(seat.characterId)
    if (seenHeroIds.has(heroId)) continue
    const prevChar = prevPcById.get(heroId)
    if (!heroFitsNext(heroId, prevChar, input.nextManifest)) continue
    seenHeroIds.add(heroId)
    keptHeroIds.push(heroId)
    kept.push({
      userId: seat.userId,
      characterId: seat.characterId,
      ...(seat.controlledBy === "ai" ? { controlledBy: "ai" as const } : {}),
    })
  }

  const addedPremadeIds: string[] = []
  const fillTarget = Math.min(maxPlayers, Math.max(minPlayers, kept.length))
  for (const premadeId of input.nextManifest.premadeCharacterIds) {
    if (kept.length + addedPremadeIds.length >= fillTarget) break
    if (seenHeroIds.has(premadeId)) continue
    seenHeroIds.add(premadeId)
    addedPremadeIds.push(premadeId)
  }

  const players: HostedSeat[] = [
    ...kept,
    ...addedPremadeIds.map((id) => ({
      userId: input.hostUserId,
      characterId: `characters/${input.hostUserId}/${id}.json`,
      controlledBy: "ai" as const,
    })),
  ]

  // If no human seat carried over (e.g. a watching host whose guests left or didn't fit), give the first seat to the host.
  if (players.length > 0 && players.every((p) => p.controlledBy === "ai")) {
    players[0] = { userId: input.hostUserId, characterId: players[0].characterId }
  }

  const playerIds = [...new Set([input.hostUserId, ...players.map((p) => p.userId)])]
  return {
    players,
    playerIds,
    carriedHeroIds: keptHeroIds,
    addedPremadeIds,
  }
}

/**
 * Carry a hero's earned gear, purse, pack, and higher level from the finished adventure onto their starting character
 * in the next adventure, while leaving behind wounds, conditions, and dried poison coatings.
 */
export function carryHostedHeroCharacters(
  freshCharacters: TurnCharacter[],
  prevCharacters: readonly TurnCharacter[]
): TurnCharacter[] {
  const prevById = new Map(prevCharacters.filter((c) => c.type === "pc").map((c) => [c.id, c]))
  const itemKey = (item: { name: string }) => item.name.trim().toLowerCase()

  return freshCharacters.map((c) => {
    if (c.type !== "pc") return c
    const was = prevById.get(c.id)
    if (!was) return c

    const held = structuredClone(was.equipment ?? [])
    const equipment = [...held, ...(c.equipment ?? []).filter((item) => !held.some((h) => itemKey(h) === itemKey(item)))]

    let sheet = c.sheet
    let nextHitPoints = c.hitPoints
    if (c.sheet && was.sheet) {
      // Keep the higher-level sheet when the hero already leveled up, merging purse/pack/magic items cleanly.
      const baseSheet = (was.sheet.level ?? 1) > (c.sheet.level ?? 1) ? structuredClone(was.sheet) : structuredClone(c.sheet)
      if (was.sheet.copper !== undefined) baseSheet.copper = was.sheet.copper
      if (was.sheet.pack?.length) baseSheet.pack = structuredClone(was.sheet.pack)
      if (was.sheet.items?.length) {
        const prevItems = structuredClone(was.sheet.items)
        const baseItems = baseSheet.items ?? []
        const seen = new Set(prevItems.map((i) => i.id))
        baseSheet.items = [...prevItems, ...baseItems.filter((i) => !seen.has(i.id))]
      }
      delete baseSheet.coated
      sheet = baseSheet
      let max: number | undefined
      try {
        max = hitPointsOf({ ...c, sheet })?.maximum
      } catch {
        max = undefined
      }
      if (max !== undefined) nextHitPoints = max
      else if ((was.sheet.level ?? 1) > (c.sheet.level ?? 1) && was.hitPoints > nextHitPoints) nextHitPoints = was.hitPoints
    }

    return {
      ...c,
      equipment,
      sheet,
      hitPoints: nextHitPoints,
      healthPercent: 100,
      conditions: [],
    }
  })
}

/** Build the opening adventureSummaryMarkdown for a continued hosted adventure. */
export function hostedContinuationSummary(input: {
  prevTitle: string
  prevEndingTitle?: string
  prevSummary?: string
  prevHeroes: readonly string[]
  nextSummary?: string
}): string {
  const recapParts = [
    `Previously in ${input.prevTitle}${input.prevEndingTitle ? ` (ended at ${input.prevEndingTitle})` : ""}: ${input.prevHeroes.join(", ") || "the party"} completed the chapter.`,
    input.prevSummary?.trim() ? input.prevSummary.trim().slice(-1000) : "",
  ].filter(Boolean)
  const storySoFar = `THE STORY SO FAR\n${recapParts.join("\n\n")}`
  return [input.nextSummary?.trim(), storySoFar].filter(Boolean).join("\n\n")
}
