import { expandedCharacterOptions } from "../character/hero-make"
import { authoredText } from "../story/authored"
import type { AdventureEncounter, AdventurePlan, AdventureSection } from "../types/adventure-plan"
import type { Character, PCTemplate } from "../types/character"
import type { RuntimeArtifacts, RuntimeEncounter } from "./types"

function encounterIntro(encounter: RuntimeEncounter): string {
  return authoredText(encounter.sections.intro ?? encounter.sections.body ?? encounter.summary ?? "")
}

function toAdventureEncounter(encounter: RuntimeEncounter, locations: RuntimeArtifacts["entities"]["locations"]): AdventureEncounter {
  return {
    id: encounter.id,
    title: encounter.title,
    location: encounter.locationId ? locations[encounter.locationId]?.title : undefined,
    intro: encounterIntro(encounter),
    instructions: encounter.sections.gmNotes ?? "",
    image: encounter.image,
    transitions: encounter.transitions.map((transition) => ({
      condition: transition.condition,
      encounter: transition.toEncounterId,
    })),
    npc: encounter.npcRefs.map((ref) => ({
      id: ref.id,
      behavior: ref.behavior ?? "",
      ...(ref.silent ? { silent: true as const } : {}),
      ...(ref.neverYields ? { neverYields: true as const } : {}),
      ...(ref.waits ? { waits: true as const } : {}),
      ...(ref.proactive ? { proactive: true as const } : {}),
      ...(ref.limits?.length ? { limits: ref.limits } : {}),
      initialInitiative: ref.initialInitiative,
    })),
  }
}

export function buildAdventurePlanViewFromArtifacts(artifacts: RuntimeArtifacts): AdventurePlan {
  const { manifest } = artifacts

  // Keep the start encounter first so a demo turn built from `sections[0].scenes[0].encounters[0]`
  // resolves to the real first encounter; the rest follow for encounter-by-id lookups.
  const startId = manifest.startEncounterId
  const encounterRecords = Object.values(artifacts.encounters)
  const ordered = [...encounterRecords.filter((entry) => entry.id === startId), ...encounterRecords.filter((entry) => entry.id !== startId)]
  const encounters = ordered.map((entry) => toAdventureEncounter(entry, artifacts.entities.locations))

  const section: AdventureSection = {
    title: manifest.title,
    summary: manifest.summary ?? manifest.teaser ?? "",
    image: manifest.image,
    scenes: [{ title: manifest.title, summary: manifest.summary ?? "", image: manifest.image, encounters }],
  }

  const premadePlayerCharacters: PCTemplate[] = manifest.premadeCharacterIds.map((id) => artifacts.characterSheets.premadeCharacters[id]?.sheet).filter((sheet): sheet is PCTemplate => Boolean(sheet))

  const npcs: Record<string, Character> = {}
  for (const [id, record] of Object.entries(artifacts.characterSheets.npcs)) {
    npcs[id] = record.sheet as unknown as Character
  }

  const minPlayers = manifest.minPlayers ?? manifest.recommendedPlayers ?? 1
  const maxPlayers = manifest.maxPlayers ?? manifest.recommendedPlayers ?? minPlayers

  return {
    id: manifest.planId,
    settingId: manifest.settingId,
    title: manifest.title,
    author: "D20Adventures",
    version: manifest.contentVersion,
    teaser: manifest.teaser ?? "",
    overview: manifest.summary ?? "",
    party: [minPlayers, maxPlayers],
    tags: [],
    image: manifest.image ?? "",
    start: startId,
    sections: [section],
    premadePlayerCharacters,
    npcs,
    availableCharacterOptions: expandedCharacterOptions(manifest.availableCharacterOptions),
    nextAdventure: manifest.nextAdventureId,
    playerDeath: manifest.playerDeath,
    premise: manifest.premise,
    strangers: manifest.strangers,
    ...(manifest.relationships?.length ? { relationships: manifest.relationships } : {}),
  }
}
