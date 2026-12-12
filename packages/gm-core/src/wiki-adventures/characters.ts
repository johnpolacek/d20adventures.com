import { monsterById } from "@d20/srd/monsters"
import { spellById } from "@d20/srd/spells"
import { atInitiative } from "../sheet/class-rules"
import { conditionsAtEncounterEnd } from "../sheet/conditions"
import { type DifficultyMode, difficultyOf, isFoeForDifficulty, selectHonourBossIds } from "../sheet/difficulty"
import { withHitPoints, withStartingHitPoints } from "../sheet/hit-points"
import { rollInitiative } from "../sheet/initiative"
import { raisedTo } from "../sheet/milestone"
import { spellEffectsAtEncounterEnd } from "../sheet/spell-effects"
import { slotFlags, withSlot } from "../sheet/turn-slot"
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
    const hero = {
      ...sheet,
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
    // A spell that lasts longer than a minute comes along, with its caster's Concentration. The rest end with the encounter.
    const lasting = was ? spellEffectsAtEncounterEnd({ spellEffects: was.spellEffects, concentration: was.concentration }) : undefined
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
    // A hero below the level the adventure is played at is owed the levels up to it. One the AI plays takes them at
    // once, and a player's is marked for the level-up screen (../sheet/milestone).
    // Then what their class does as Initiative is rolled: a Monk's Uncanny Metabolism.
    characters.push(atInitiative(raisedTo(standing, Math.max(args.artifacts.manifest.level ?? 1, carried?.levelDue ?? 1)), rollDie))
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
    // Its side, silent, waits, proactive flags, and limits belong to this encounter alone.
    const { side: _, silent: _s, waits: _w, proactive: _p, limits: _l, difficulty: _d, honourBoss: _h, ...unsided } = sheet
    const candidateNpc = {
      ...unsided,
      id: sheet.id,
      type: "npc" as const,
      ...(npcRef.side ? { side: npcRef.side } : {}),
      ...(npcRef.silent ? { silent: true as const } : {}),
      ...(npcRef.waits ? { waits: true as const } : {}),
      ...(npcRef.proactive ? { proactive: true as const } : {}),
      ...(npcRef.limits?.length ? { limits: npcRef.limits } : {}),
      // An encounter may fix an NPC's place in the order. Otherwise it rolls with its stat block's bonus.
      initiative: typeof npcRef.initialInitiative === "number" ? npcRef.initialInitiative : rollInitiative({ type: "npc", statBlock: sheet.statBlock, sheet: sheet.sheet }, rollD20()),
      ...slotFlags({ phase: "pending" }),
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
    const lasting = spellEffectsAtEncounterEnd({ spellEffects: was.spellEffects, concentration: was.concentration })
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

  // A creature a spell called comes along with the one who called it while the spell goes on: its caster is here and
  // still concentrating on it, or it needs no Concentration (Find Steed, Find Familiar). It shares its caster's new
  // Initiative, or rolls its own, as its spell says. One bound by a spell that is over is its own again, or gone.
  const holds = (master: NonNullable<TurnCharacter["master"]>) => {
    const caster = characters.find((character) => character.id === master.id)
    return !!caster && !isDead(caster) && (!spellById.get(master.spell)?.duration.concentration || caster.concentration?.spell === master.spell)
  }
  for (const summoned of args.existingNpcs ?? []) {
    if (!summoned.master?.summoned || isDead(summoned) || summoned.fled || characters.some((character) => character.id === summoned.id) || !holds(summoned.master)) continue
    const caster = characters.find((character) => character.id === summoned.master?.id)
    // One that shared its caster's Initiative in the encounter left shares it here too.
    const before = [...(args.existingNpcs ?? []), ...((args.existingPlayerCharacters ?? []) as Partial<TurnCharacter>[])].find((character) => character.id === summoned.master?.id)
    const after = before?.initiative !== undefined && summoned.initiative === before.initiative
    const lasting = spellEffectsAtEncounterEnd({ spellEffects: summoned.spellEffects, concentration: summoned.concentration })
    characters.push(
      withSlot(
        {
          ...summoned,
          initiative: after ? (caster?.initiative ?? 0) : rollInitiative({ type: "npc", statBlock: (summoned as { statBlock?: string }).statBlock }, rollD20()),
          conditions: conditionsAtEncounterEnd({ conditions: summoned.conditions }, { sameSet: args.sameSet }).conditions,
          spellEffects: lasting.spellEffects,
          concentration: lasting.concentration,
          turnEffects: undefined,
        },
        { phase: "pending" }
      )
    )
  }
  const freed = characters.flatMap((character): TurnCharacter[] => {
    if (!character.master || holds(character.master)) return [character]
    if (character.master.summoned) return []
    const { master: _, ...rest } = character
    return [rest as TurnCharacter]
  })
  return freed.sort((a, b) => (b.initiative ?? 0) - (a.initiative ?? 0))
}

export function isLocalWikiFinalEncounter(artifacts: RuntimeArtifacts, encounterId: string) {
  return !artifacts.graph.encounterTransitions.some((transition) => transition.fromEncounterId === encounterId)
}
