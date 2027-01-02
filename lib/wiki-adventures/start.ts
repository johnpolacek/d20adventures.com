import { activeHotspots } from "@d20/gm-core/sheet/encounter-mode"
import { openingEncounter, openingOf } from "@d20/gm-core/wiki-adventures/active-encounter"
import { playableHero, withArrival } from "@d20/gm-core/character/hero-draft"
import { carryHostedHeroCharacters } from "@d20/gm-core/host/continuation"
import { placeCharacters } from "@d20/gm-core/sheet/placement"
import { withArrivals } from "@d20/gm-core/story/authored"
import { recallBeats } from "@d20/gm-core/story/leaving"
import { namesMetBefore } from "@d20/gm-core/story/names"
import { introTurn } from "@d20/gm-core/story/turn"
import { evaluateCondition, activeVariants, applyIntroVariants, applyWorldEffects, isWorldStateEmpty } from "@d20/gm-core/story/world-state"
import type { TurnCharacter } from "@d20/gm-core/types/adventure"
import { after } from "next/server"
import { api } from "@/convex/_generated/api"
import type { Doc, Id } from "@/convex/_generated/dataModel"
import { convex } from "@/lib/convex/server"
import { encounterFloor } from "@/lib/gm-server/content"
import { readJsonFromS3 } from "@/lib/s3-utils"
import { maybeTriggerStoryviewAutoGeneration } from "@/lib/services/turn-audio-service"
import { buildLocalWikiTurnCharacters, loadPlayableWikiAdventureRuntime } from "@/lib/wiki-adventures/local-runtime"
import { type PCTemplate, pcTemplateSchema } from "@/types/character"

// Starts a wiki adventure in the lobby: its first turn from the start encounter's intro, with no model call. In a
// hosted game, created heroes arrive with the paragraphs the host's GM wrote for them, and why they came and what
// others see go on this game's copy of their sheet.
export async function startWikiAdventure(
  adventure: Pick<Doc<"adventures">, "_id" | "settingId" | "planId" | "players" | "host" | "worldState">,
  options?: {
    carriedCharacters?: readonly TurnCharacter[]
    carriedHeroIds?: readonly string[]
    summaryMarkdown?: string
  }
) {
  const { definition, artifacts, contentRef } = await loadPlayableWikiAdventureRuntime(adventure.settingId, adventure.planId)
  const { characters: existingPlayerCharacters, sheetsByCharacterId, arrivals } = await loadExistingPlayerCharacters(adventure.players ?? [], adventure.host?.arrivals)
  // A saved hero is filed under a name their sheet's id need not match.
  const heroes = (adventure.players ?? []).map(({ characterId }) => sheetsByCharacterId[characterId]?.id ?? characterId)
  const firstEncounter = openingEncounter(artifacts, adventure.worldState, heroes)
  if (!firstEncounter) throw new Error(`${adventure.planId} start encounter is missing from compiled wiki artifacts`)
  let initialWorldState = adventure.worldState
  if (firstEncounter.onEnter) {
    initialWorldState = applyWorldEffects(initialWorldState, firstEncounter.onEnter)
  }
  const startVariants = activeVariants(initialWorldState, firstEncounter.variants)
  const rawBuilt = buildLocalWikiTurnCharacters({
    artifacts,
    encounter: firstEncounter,
    players: adventure.players ?? [],
    existingPlayerCharacters,
    sheetsByCharacterId,
    worldState: initialWorldState,
    skipNpcs: startVariants.skipNpcs,
  })
  const built = options?.carriedCharacters?.length ? carryHostedHeroCharacters(rawBuilt, options.carriedCharacters) : rawBuilt
  // Everyone starts where the encounter's floor stages them.
  const floor = await encounterFloor(firstEncounter.id)
  const characters = floor ? placeCharacters(built, floor) : built
  // Nothing plays without a rules sheet. Premade heroes take theirs from the adventure.
  const unready = characters.find((c) => c.type === "pc" && !playableHero(c))
  if (unready) throw new Error(`${unready.name} has no rules sheet.`)
  const met =
    options?.carriedHeroIds?.length && artifacts.manifest.strangers
      ? namesMetBefore(
          [options.carriedHeroIds],
          characters.filter((c) => c.type === "pc")
        )
      : []
  const hotspots = activeHotspots(firstEncounter.hotspots, firstEncounter.transitions.filter(t => evaluateCondition(initialWorldState, t.requires)), initialWorldState)
  const opened = introTurn(
    applyIntroVariants(withArrivals(openingOf(firstEncounter, initialWorldState) ?? firstEncounter.sections.body ?? "", firstEncounter.startWhen ? {} : arrivals), startVariants.intro),
    { cast: characters, places: floor?.places, staged: floor?.cast }
  )
  const turnId = await convex.mutation(api.adventure.createTurn, {
    adventureId: adventure._id,
    encounterId: firstEncounter.id,
    title: firstEncounter.title,
    ...(firstEncounter.mode ? { mode: firstEncounter.mode } : {}),
    ...(hotspots.length ? { hotspots } : {}),
    ...opened,
    story: [...opened.story, ...recallBeats(firstEncounter.recalls, characters, initialWorldState)],
    characters,
    order: 1,
    generatedBy: { promptVersion: `wiki-${definition.promptSlug}-start-v1`, contextHash: contentRef.contentHash },
  })
  await convex.mutation(api.adventure.patchAdventure, {
    adventureId: adventure._id,
    patch: {
      status: "active",
      currentTurnId: turnId,
      currentEncounterId: firstEncounter.id,
      contentRef,
      adventureSummaryMarkdown: options?.summaryMarkdown ?? artifacts.manifest.summary,
      ...(Object.keys(arrivals).length ? { arrivals } : {}),
      ...(met.length ? { knowledge: met } : {}),
      ...(initialWorldState && !isWorldStateEmpty(initialWorldState) ? { worldState: initialWorldState } : {}),
      updatedAt: Date.now(),
    },
  })
  after(() => maybeTriggerStoryviewAutoGeneration(turnId))
  return turnId as Id<"turns">
}

type Arrival = NonNullable<NonNullable<Doc<"adventures">["host"]>["arrivals"]>[string]

async function loadExistingPlayerCharacters(players: Array<{ userId: string; characterId: string }>, arrivals: Record<string, Arrival> = {}) {
  const characters = []
  // Keyed by the storage key so lookups don't depend on a saved character's
  // file name matching the id inside its sheet.
  const sheetsByCharacterId: Record<string, PCTemplate> = {}
  // The arrival paragraphs, by the hero's id in the turn.
  const intros: Record<string, string> = {}

  for (const player of players) {
    if (!player.characterId.startsWith("characters/")) continue
    // Arrivals are kept by the sheet's file name.
    const arrival = arrivals[player.characterId.split("/").pop()?.replace(".json", "") ?? ""]
    // Read by the hero's schema, which drops what a file saved before the rules still holds.
    const sheet = withArrival(pcTemplateSchema.parse(await readJsonFromS3(player.characterId)), arrival)
    sheetsByCharacterId[player.characterId] = sheet
    if (arrival) intros[sheet.id] = arrival.intro
    characters.push({
      ...sheet,
      id: sheet.id,
      type: "pc" as const,
      userId: player.userId,
      initiative: 0,
      hasReplied: false,
      isComplete: false,
    })
  }

  return { characters, sheetsByCharacterId, arrivals: intros }
}
