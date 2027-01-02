import { pierMemory } from "../story/road"
import { monsterById } from "@d20/srd/monsters"
import { spellById } from "@d20/srd/spells"
import { atInitiative } from "../sheet/class-rules"
import { conditionsAtEncounterEnd, isHidden } from "../sheet/conditions"
import { type DifficultyMode, difficultyOf, isFoeForDifficulty, selectHonourBossIds } from "../sheet/difficulty"
import { withHitPoints, withStartingHitPoints } from "../sheet/hit-points"
import { rollInitiative } from "../sheet/initiative"
import { raisedTo } from "../sheet/milestone"
import { spellEffectsAtEncounterEnd } from "../sheet/spell-effects"
import { carrySummonsAcrossScenes, shouldCarrySummonAcrossScenes } from "../sheet/summoned"
import { slotFlags } from "../sheet/turn-slot"
import { activeRecruitedCompanions } from "../story/companions"
import { isNpcDead, type WorldState } from "../story/world-state"
import type { TurnCharacter } from "../types/adventure"
import type { PCTemplate } from "../types/character"
import { rollD20, rollDie } from "../utils/game-utils"
import { isDead } from "../utils/turn-actors"
import type { RuntimeArtifacts, RuntimeEncounter } from "./types"

export function buildLocalWikiTurnCharacters(args: {
  artifacts: RuntimeArtifacts
  encounter: RuntimeEncounter
  players: Array<{ userId: string; characterId: string; controlledBy?: "ai" }>
  // Heroes already in play, or saved heroes not yet in play (with no hit points stored).
  existingPlayerCharacters?: Array<TurnCharacter | PCTemplate>
  // Sheets already loaded from storage, keyed by the exact characterId in
  // players[]. Saved characters are filed under a slug of their name while
  // their sheet keeps an unrelated generated id, so matching on the file name
  // alone misses them.
  sheetsByCharacterId?: Record<string, PCTemplate>
  // The NPCs of the encounter just left. One who is in this encounter too comes as they left it.
  existingNpcs?: TurnCharacter[]
  // The encounter just left is on the same set as this one: one hidden there stays hidden (../sheet/conditions).
  sameSet?: boolean
  // Engine-owned world state: NPCs recorded dead earlier in the adventure or campaign never respawn.
  worldState?: Partial<WorldState>
  // Optional NPC ids suppressed by an active encounter variant.
  skipNpcs?: ReadonlySet<string>
  // Active adventure difficulty (defaults to "balanced", zero behavior change when unset).
  difficulty?: DifficultyMode
  // Whether this encounter is the final encounter of the adventure (used by Honour Mode boss selection).
  isFinalEncounter?: boolean
}): TurnCharacter[] {
  const characters: TurnCharacter[] = []

  for (const player of args.players) {
    const id =
      player.characterId
        .split("/")
        .pop()
        ?.replace(/\.json$/, "") ?? player.characterId
    const carried = args.existingPlayerCharacters?.find((character) => character.id === id || character.id === player.characterId)
    const sheet = args.sheetsByCharacterId?.[player.characterId] ?? args.artifacts.characterSheets.premadeCharacters[id]?.sheet ?? carried
    if (!sheet) throw new Error(`Missing player character sheet for ${player.characterId}`)
    // A hero who comes on from the encounter before keeps the rules sheet they have, with the levels they hold. A
    // player's saved copy of a premade hero may predate the rules: it keeps its own state and takes the adventure's
    // rules sheet for that hero.
    const rules = carried?.sheet ?? sheet.sheet ?? (args.artifacts.characterSheets.premadeCharacters[sheet.id] ?? args.artifacts.characterSheets.premadeCharacters[id])?.sheet.sheet
    const plan = args.artifacts.manifest.adventureId
    // A hosted premade may still have its old chapter's biography on disk.
    const local = (plan === "the-road-to-kordavos" || plan === "welcome-to-kordavos")
      ? args.artifacts.characterSheets.premadeCharacters[id]?.sheet
      : undefined
    const memory = local ? pierMemory(id, args.worldState?.flags) : ""
    const hero = {
      ...sheet,
      ...(local?.background ? { background: [local.background, memory].filter(Boolean).join(" ") } : {}),
      ...(rules ? { sheet: rules } : {}),
      id: sheet.id,
      type: "pc" as const,
      userId: player.userId,
      controlledBy: player.controlledBy,
      initiative: 0,
      ...slotFlags({ phase: "pending" }),
    }
    // A hero enters play at its maximum. One carried from the encounter before keeps the hit points it has, and one
    // carried at 0 stays down as they were: dead, Stable, or dying with their Death Saving Throws so far.
    // Initiative is rolled as the encounter begins and kept until it ends.
    hero.initiative = rollInitiative(hero, rollD20(), rollD20())
    // The conditions of the fight they left are over, and the lasting ones come with them.
    const was = carried as Partial<TurnCharacter> | undefined
    const kept = was ? conditionsAtEncounterEnd({ conditions: was.conditions }, { sameSet: args.sameSet }).conditions : undefined
    // A spell that lasts longer than a minute comes along on the same set; leaving for another set also expires 10-minute spells.
    const lasting = was ? spellEffectsAtEncounterEnd({ spellEffects: was.spellEffects, concentration: was.concentration }, { sameSet: args.sameSet }) : undefined
    // Spent spell slots, feature uses and Hit Point Dice stay spent, and Temporary Hit Points stay until a hit takes
    // them: only a rest gives back (../sheet/rest). A held Bardic Inspiration die ends with the encounter, standing in
    // for its hour (../sheet/features).
    const state = {
      spellEffects: lasting?.spellEffects,
      concentration: lasting?.concentration,
      tempHitPoints: was?.tempHitPoints,
      // A Beast's shape lasts hours, which only a rest counts (../sheet/rest).
      shape: was?.shape,
      conditions: kept,
      turnEffects: undefined,
      featureUses: was?.featureUses,
      inspiration: undefined,
      // Heroic Inspiration is kept until it is spent.
      heroicInspiration: was?.heroicInspiration,
      spellSlots: was?.spellSlots,
      hitDiceUsed: was?.hitDiceUsed,
      // The player's own orders for the hero's reactions go on with them.
      standingOrders: was?.standingOrders,
      // One a spell binds to another (Dominate Person) stays bound while the spell holds (`freed` below).
      master: was?.master,
      dead: was?.dead,
      deathSaves: was?.hitPoints === 0 ? was.deathSaves : undefined,
    }
    const standing = carried?.hitPoints === undefined ? withStartingHitPoints(hero) : { ...withHitPoints(hero, carried.hitPoints), ...state }
    // One the scene opens on out of sight is hidden, with no Stealth total until they move (../sheet/hiding).
    const opened =
      args.encounter.startsHidden?.includes(hero.id) && !isDead(standing) && !isHidden(standing)
        ? { ...standing, conditions: [...(standing.conditions ?? []), { id: "invisible" as const }] }
        : standing
    // A hero below the level the adventure is played at is owed the levels up to it. One the AI plays takes them at
    // once, and a player's is marked for the level-up screen (../sheet/milestone).
    // Then what their class does as Initiative is rolled: a Monk's Uncanny Metabolism.
    characters.push(atInitiative(raisedTo(opened, Math.max(args.artifacts.manifest.level ?? 1, carried?.levelDue ?? 1)), rollDie))
  }

  const resolvedDifficulty = difficultyOf(args.difficulty)
  const encounterNpcCandidates = args.encounter.npcRefs.flatMap((npcRef) => {
    const sheet = args.artifacts.characterSheets.npcs[npcRef.id]?.sheet
    if (!sheet) return []
    if (isNpcDead(args.worldState, sheet.id) || args.skipNpcs?.has(sheet.id) || args.skipNpcs?.has(npcRef.id)) return []
    const was = args.existingNpcs?.find((npc) => npc.id === sheet.id)
    if (was && isDead(was)) return []
    return [{ id: sheet.id, type: "npc" as const, ...(npcRef.side ? { side: npcRef.side } : {}), statBlock: sheet.statBlock, sheet: sheet.sheet, ...(was?.type === "npc" && was.honourBoss ? { honourBoss: true as const } : {}) }]
  })
  const honourBossIds = selectHonourBossIds(encounterNpcCandidates, (id) => monsterById.get(id), {
    difficulty: resolvedDifficulty,
    isFinalEncounter: args.isFinalEncounter,
  })

  for (const npcRef of args.encounter.npcRefs) {
    const sheet = args.artifacts.characterSheets.npcs[npcRef.id]?.sheet
    if (!sheet) throw new Error(`Missing NPC sheet for ${npcRef.id}`)
    // An NPC who died anywhere earlier in the adventure or campaign never respawns, nor one skipped by an active variant.
    if (isNpcDead(args.worldState, sheet.id) || args.skipNpcs?.has(sheet.id) || args.skipNpcs?.has(npcRef.id)) continue
    // An NPC who was in the encounter just left comes as they left it. The dead stay out. The hurt stay hurt, with
    // their lasting conditions, the spells that outlast a minute, and what they have spent, as a hero does.
    const was = args.existingNpcs?.find((npc) => npc.id === sheet.id)
    if (was && isDead(was)) continue
    // Its side, silent, neverYields, waits, proactive flags, and limits belong to this encounter alone.
    const { side: _, silent: _s, neverYields: _n, waits: _w, proactive: _p, limits: _l, difficulty: _d, honourBoss: _h, retreatOnDefeat: _r, ...unsided } = sheet
    const candidateNpc = {
      ...unsided,
      id: sheet.id,
      type: "npc" as const,
      ...(npcRef.side ? { side: npcRef.side } : {}),
      ...(npcRef.retreatOnDefeat ? { retreatOnDefeat: true as const } : {}),
      ...(npcRef.deathWard ? { spellEffects: [{ spell: "death-ward", by: sheet.id }] } : {}),
      ...(npcRef.silent ? { silent: true as const } : {}),
      ...(npcRef.neverYields ? { neverYields: true as const } : {}),
      ...(npcRef.waits ? { waits: true as const } : {}),
      ...(npcRef.proactive ? { proactive: true as const } : {}),
      ...(npcRef.limits?.length ? { limits: npcRef.limits } : {}),
      // An encounter may fix an NPC's place in the order. Otherwise it rolls with its stat block's bonus.
      initiative: typeof npcRef.initialInitiative === "number" ? npcRef.initialInitiative : rollInitiative({ type: "npc", statBlock: sheet.statBlock, sheet: sheet.sheet }, rollD20()),
      ...(npcRef.leavesInIntro ? { ...slotFlags({ phase: "complete" }), fled: true as const } : slotFlags({ phase: "pending" })),
      behavior: npcRef.behavior ?? sheet.behavior,
    }
    const isFoe = isFoeForDifficulty(candidateNpc)
    const npc = {
      ...candidateNpc,
      ...(resolvedDifficulty !== "balanced" && isFoe ? { difficulty: resolvedDifficulty } : {}),
      ...(honourBossIds.has(sheet.id) && isFoe ? { honourBoss: true as const } : {}),
    }
    // One who yielded is still no one's foe (../sheet/sides), and one a spell binds stays bound while it holds (`freed` below).
    const bound = { ...(was?.yielded ? { yielded: true as const } : {}), ...(was?.master ? { master: was.master } : {}) }
    if (was?.hitPoints === undefined) {
      characters.push({ ...withStartingHitPoints(npc), ...bound })
      continue
    }
    const lasting = spellEffectsAtEncounterEnd({ spellEffects: was.spellEffects, concentration: was.concentration }, { sameSet: args.sameSet })
    // A day's casts stay spent, and Temporary Hit Points stay, until a Long Rest.
    characters.push({
      ...withHitPoints(npc, was.hitPoints),
      conditions: conditionsAtEncounterEnd({ conditions: was.conditions }, { sameSet: args.sameSet }).conditions,
      spellEffects: lasting.spellEffects,
      concentration: lasting.concentration,
      featureUses: was.featureUses,
      tempHitPoints: was.tempHitPoints,
      ...bound,
    })
  }

  // Carry active recruited companions from worldState across encounters (Phase 3.3).
  const presentIds = new Set(characters.map((c) => c.id))
  for (const comp of activeRecruitedCompanions(args.worldState)) {
    if (presentIds.has(comp.id)) continue
    const was = args.existingNpcs?.find((npc) => npc.id === comp.id)
    if (was && isDead(was)) continue
    const sheet = args.artifacts.characterSheets.npcs[comp.id]?.sheet
    const baseNpc = sheet
      ? {
          ...sheet,
          id: sheet.id,
          type: "npc" as const,
          side: "party" as const,
          initiative: rollInitiative({ type: "npc", statBlock: sheet.statBlock, sheet: sheet.sheet }, rollD20()),
          ...slotFlags({ phase: "pending" }),
        }
      : {
          id: comp.id,
          name: comp.name,
          type: "npc" as const,
          side: "party" as const,
          image: "",
          archetype: comp.archetype ?? "Companion",
          race: comp.race ?? "Human",
          appearance: `${comp.name}, traveling companion.`,
          ...(comp.statBlock ? { statBlock: comp.statBlock } : {}),
          initiative: rollD20(),
          ...slotFlags({ phase: "pending" }),
        }
    const carriedHp = was?.hitPoints ?? comp.hitPoints
    const npcChar =
      sheet || comp.statBlock
        ? carriedHp !== undefined
          ? withHitPoints(baseNpc, carriedHp)
          : withStartingHitPoints(baseNpc)
        : carriedHp !== undefined
          ? {
              ...baseNpc,
              hitPoints: carriedHp,
              healthPercent: comp.maxHitPoints ? Math.round((carriedHp / comp.maxHitPoints) * 100) : 100,
            }
          : withStartingHitPoints(baseNpc)
    characters.push(npcChar as TurnCharacter)
    presentIds.add(comp.id)
  }

  // Persistent familiars, steeds, companions, and long-duration summons travel with their summoner across scenes.
  // Combat-only spells (1-minute durations) and summons whose caster died or lost Concentration do not carry over.
  const withCarried = carrySummonsAcrossScenes({
    existingNpcs: args.existingNpcs,
    existingPlayers: args.existingPlayerCharacters as Partial<TurnCharacter>[] | undefined,
    nextCharacters: characters,
    sameSet: args.sameSet,
    d20: rollD20,
  })
  // One bound by a spell that is over is its own again (Dominate Person), or gone if summoned.
  const holdsDominated = (master: NonNullable<TurnCharacter["master"]>) => {
    const caster = withCarried.find((character) => character.id === (master.summonerId ?? master.id))
    return !!caster && !isDead(caster) && (!spellById.get(master.spell)?.duration.concentration || caster.concentration?.spell === master.spell)
  }
  const freed = withCarried.flatMap((character): TurnCharacter[] => {
    if (!character.master) return [character]
    if (character.master.summoned) return shouldCarrySummonAcrossScenes(character, withCarried) ? [character] : []
    if (holdsDominated(character.master)) return [character]
    const { master: _, ...rest } = character
    return [rest as TurnCharacter]
  })
  return freed.sort((a, b) => (b.initiative ?? 0) - (a.initiative ?? 0))
}

export function isLocalWikiFinalEncounter(artifacts: RuntimeArtifacts, encounterId: string) {
  return !artifacts.graph.encounterTransitions.some((transition) => transition.fromEncounterId === encounterId)
}
