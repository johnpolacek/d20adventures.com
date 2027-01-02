import { openingEncounter, openingOf } from "@d20/gm-core/wiki-adventures/active-encounter"
import { randomUUID } from "node:crypto"
import { expandedCharacterOptions } from "@d20/gm-core/character/hero-make"
import { type Content, createGmCore, type GmMeter, type Llm } from "@d20/gm-core"
import { type CityMap, withCityContext } from "@d20/gm-core/citymap"
import { type ActionSuggestion, recentHeroMoves, suggestActions, suggestionNarrative, visibleForStanding } from "@d20/gm-core/services/ai-pc-turn-service"
import { type WayOffer, wayOffers } from "@d20/gm-core/services/way-offer"
import { activeHotspots, canActInTurn, isHumanOwnedSummon, isOpenSpotlight, modeOf, spotlightActor } from "@d20/gm-core/sheet/encounter-mode"
import { difficultyModeSchema, difficultyOf } from "@d20/gm-core/sheet/difficulty"
import { pullIn } from "@d20/gm-core/sheet/focus"
import { wayPickSchema } from "@d20/gm-core/story/beats"
import { partyNameSchema } from "@d20/gm-core/story/party-name"
import { inventoryActionSchema } from "@d20/gm-core/sheet/inventory"
import { stepCommandSchema } from "@d20/gm-core/sheet/step"
import { type MerchantDef, tradeActionSchema } from "@d20/gm-core/sheet/merchants"
import { crimeCommandSchema } from "@d20/gm-core/story/crime-state"
import { summonCommandSchema } from "@d20/gm-core/sheet/summoned"
import { levelUpChoicesSchema } from "@d20/gm-core/sheet/milestone"
import { availableRollAssists, type RollAssistOption } from "@d20/gm-core/sheet/roll-assist"
import { isReactionWaiting } from "@d20/gm-core/sheet/reaction-state"
import { respecCharacter, respecChoicesSchema } from "@d20/gm-core/sheet/respec"
import { placeCharacters, standingWords } from "@d20/gm-core/sheet/placement"
import { lightingWords } from "@d20/gm-core/sheet/sight"
import { sceneStateNote, sceneTurnsOf } from "@d20/gm-core/story/scene-state"
import { standingOrdersSchema } from "@d20/gm-core/sheet/turn-effect"
import { slotFlags, slotOf } from "@d20/gm-core/sheet/turn-slot"
import { withArrivals } from "@d20/gm-core/story/authored"
import { recallBeats } from "@d20/gm-core/story/leaving"
import { namesMetBefore } from "@d20/gm-core/story/names"
import { carriedCompanionRelationships, mergeRelationships } from "@d20/gm-core/story/relationships"
import { introTurn } from "@d20/gm-core/story/turn"
import { d20sFor } from "@d20/gm-core/utils/game-utils"
import { buildLocalWikiTurnCharacters, isLocalWikiFinalEncounter } from "@d20/gm-core/wiki-adventures/characters"
import { buildAdventurePlanViewFromArtifacts } from "@d20/gm-core/wiki-adventures/plan-view"
import type { RuntimeArtifacts } from "@d20/gm-core/wiki-adventures/types"
import { z } from "zod"
import { scenePlaces } from "./scenes-node"
import { applyCharacterUpdates, changesCharacters, characterContext, desktopPatchSchema, withCharacterState } from "./characters"
import { dropInEncounter, dropInFlags, dropInHeroes, dropInSchema, withRoad } from "./drop-in"
import { encounterFloor, floorAt } from "./floor"
import { stoodAt, watchSpots } from "./spot-watch"
import { checkProviderModel, desktopProviders, gmModelSchema, partyFor, writeArrivals } from "./heroes"
import type { LocalStore, Save } from "./store"
import { activeVariants, applyIntroVariants, applyWorldEffects, evaluateCondition, isWorldStateEmpty } from "@d20/gm-core/story/world-state"
import { isPartyPackEmpty } from "@d20/gm-core/sheet/party-pack"
import { carryGear, premiseWithStory, seedPartyPackFromChapters, seedWorldStateFromChapters, storyInto, withStory } from "./story"

// A pack carries the city map its encounters stand on, when there is one, for the GM's sense of place.
export type Pack = {
  artifacts: RuntimeArtifacts
  contentRef: Awaited<ReturnType<Content["loadWikiRuntime"]>>["contentRef"]
  definition: { promptSlug: string }
  cityMap?: CityMap
}
// Bundled adventures keyed by plan id.
export type Packs = Record<string, Pack>
// The bundled adventures share no encounter ids, so one list of legal transitions serves every save.
export const transitionsOf = (packs: Packs) => Object.values(packs).flatMap((p) => p.artifacts.graph.encounterTransitions)
// The heroes a new game suggests, where it is not every premade. Only current premades are suggested, so a hero
// dropped from an adventure never holds an unseen seat.
const PARTY: Record<string, string[]> = { "welcome-to-kordavos": ["thalbern", "1749159962941", "1749307435667"] }
const suggestedParty = (id: string, premadeIds: string[], max: number) => (PARTY[id]?.filter((cid) => premadeIds.includes(cid)) ?? premadeIds).slice(0, max)
// What the new game screen offers for each adventure: its player range, premades, and the heroes it accepts.
export const adventureList = (packs: Packs) =>
  Object.entries(packs).map(([id, p]) => {
    const m = p.artifacts.manifest
    const premades = m.premadeCharacterIds.map((cid) => p.artifacts.characterSheets.premadeCharacters[cid].sheet)
    return {
      id,
      title: m.title,
      start: m.startEncounterId,
      teaser: m.teaser ?? "",
      // Encounters, which the Adventures page counts as scenes.
      scenes: Object.keys(p.artifacts.encounters).length,
      players: [m.minPlayers ?? 1, m.maxPlayers ?? Math.max(1, premades.length)] as [number, number],
      options: expandedCharacterOptions(m.availableCharacterOptions) ?? null,
      // Why a hero made for it may have come, offered in the hero creator.
      hooks: m.heroHooks ?? [],
      hookPrompt: m.heroHookPrompt,
      premades: premades.map((s) => ({ id: s.id, name: s.name, race: s.race, archetype: s.archetype, gender: s.gender })),
      party: suggestedParty(id, m.premadeCharacterIds, m.maxPlayers ?? m.premadeCharacterIds.length),
      // The adventure the story goes on to, which the ending offers.
      next: m.nextAdventureId ?? null,
      // Authored merchants by encounter id, for the StagePlay MerchantSheet UI.
      merchantsByEncounter: Object.fromEntries(
        Object.entries(p.artifacts.encounters)
          .filter(([, enc]) => Boolean(enc.merchants?.length))
          .map(([encId, enc]) => [encId, enc.merchants as MerchantDef[]])
      ),
    }
  })
export type AdventureInfo = ReturnType<typeof adventureList>[number]
// An adventure for sale, from the build's catalog.json. Locked ones have no pack yet.
export type CatalogInfo = Pick<AdventureInfo, "id" | "title" | "teaser" | "players"> & { priceCents: number; free: boolean; listPriceCents?: number }
export const commandSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("load") }),
  // `replace` starts over, archiving the saved adventure.
  z
    .object({
      kind: z.literal("start"),
      provider: z.enum(desktopProviders),
      model: gmModelSchema,
      adventure: z.string().max(100).optional(),
      replace: z.boolean().optional(),
      // Who plays each hero. Without it, the suggested party, all played by the player.
      party: z
        .array(z.object({ id: z.string().max(100), ai: z.boolean() }))
        .min(1)
        .max(8)
        .optional(),
      // Going on from the finished adventure in the save: its story, and the gear of heroes who go on, carry over.
      continues: z.boolean().optional(),
      // Difficulty mode for this run (defaults to "balanced").
      difficulty: difficultyModeSchema.optional(),
      // Development only: begins at any encounter, with heroes of any adventure (see drop-in.ts).
      dropIn: dropInSchema.optional(),
    })
    .superRefine(checkProviderModel),
  z.object({
    kind: z.literal("reply"),
    turnId: z.string(),
    characterId: z.string(),
    text: z.string().trim().min(1).max(4000),
    target: z
      .object({
        id: z.string().min(1).max(100),
        kind: z.enum(["npc", "prop", "exit", "place"]),
        label: z.string().min(1).max(100),
      })
      .optional(),
    // A way on the player clicked in place of words of their own (offersIn).
    pick: wayPickSchema.optional(),
  }),
  // Swaps an archived adventure in as the current save.
  z.object({ kind: z.literal("resume"), archiveId: z.number().int().positive() }),
  // Removes a saved adventure for good: an archived one by id, or the current one without an id.
  z.object({ kind: z.literal("remove"), archiveId: z.number().int().positive().optional() }),
  // Archives a saved adventure, kept but listed apart: an archived one by id, or the current one without an id. With
  // restore, lists an archived one with the others again.
  z.object({ kind: z.literal("archive"), archiveId: z.number().int().positive().optional(), restore: z.boolean().optional() }),
  // `result` is the d20 the player rolled, and `second` the other one of a roll with Advantage or Disadvantage.
  // `rerolled` is the d20 set aside when the player spent their hero's Heroic Inspiration on the throw.
  // `bardicAssist` spends Bardic Inspiration after seeing a missed throw (SRD 5.2.1), with the rolled die value.
  z.object({
    kind: z.literal("roll"),
    turnId: z.string(),
    characterId: z.string(),
    result: z.number().int().min(1).max(20),
    second: z.number().int().min(1).max(20).optional(),
    rerolled: z.number().int().min(1).max(20).optional(),
    bardicAssist: z.object({ assistId: z.string().min(1).max(120), rolled: z.number().int().min(1).max(12) }).optional(),
    keepInspiration: z.boolean().optional(),
  }),
  // Deterministic teammate roll assist (Help, Guidance, Bardic Inspiration) toggled/applied right on a pending roll. Zero LLM calls.
  z.object({
    kind: z.literal("assist"),
    turnId: z.string(),
    characterId: z.string(),
    assistId: z.string().min(1).max(120),
    remove: z.boolean().optional(),
  }),
  // Ends a hero's turn with no reply. Nothing is written into the story and the GM is not asked.
  z.object({ kind: z.literal("skip"), turnId: z.string(), characterId: z.string() }),
  // A step the player pointed at on the stage: walk here, jump there. The engine makes it with no GM call.
  z.object({ kind: z.literal("step"), turnId: z.string(), characterId: z.string(), command: stepCommandSchema }),
  z.object({ kind: z.literal("continue"), turnId: z.string() }),
  // Unprompted party banter between present AI/recruited companions on arrival in an exploration scene.
  z.object({ kind: z.literal("banter"), turnId: z.string() }),
  // A player's answer to a reaction offered to their hero, and their standing orders for when no answer comes.
  z.object({ kind: z.literal("react"), turnId: z.string(), characterId: z.string(), take: z.boolean() }),
  z.object({ kind: z.literal("orders"), turnId: z.string(), characterId: z.string(), orders: standingOrdersSchema }),
  z.object({ kind: z.literal("level"), turnId: z.string(), characterId: z.string(), choices: levelUpChoicesSchema }),
  // Mid-campaign hero rebuild (outside combat), preserving level, coin, pack, magic items, and story.
  z.object({ kind: z.literal("respec"), turnId: z.string(), characterId: z.string(), choices: respecChoicesSchema }),
  // Hit Point Dice a player spends as a Short Rest ends: as many as they chose, or the engine's own count with none given.
  z.object({ kind: z.literal("hitDice"), turnId: z.string(), characterId: z.string(), count: z.number().int().min(0).max(20).optional() }),
  // Prepared spells a player swaps after a Long Rest (or Wizard Memorize Spell after a Short Rest). Zero LLM calls.
  z.object({ kind: z.literal("prepareSpells"), turnId: z.string(), characterId: z.string(), spells: z.array(z.string().min(1).max(80)).max(40), classId: z.string().min(1).max(80).optional() }),
  z.object({ kind: z.literal("nameParty"), turnId: z.string(), name: partyNameSchema }),
  // Deterministic inventory mutation (equip/swap/attune/transfer), zero LLM calls.
  z.object({ kind: z.literal("inventory"), turnId: z.string(), characterId: z.string(), action: inventoryActionSchema }),
  // Deterministic merchant trade (buy/sell/haggle), zero LLM calls.
  z.object({ kind: z.literal("trade"), turnId: z.string(), characterId: z.string(), action: tradeActionSchema }),
  // Deterministic fine payment or watchhouse bail, zero LLM calls.
  z.object({ kind: z.literal("crime"), turnId: z.string(), action: crimeCommandSchema }),
  // Deterministic player command for their own familiar, steed, summon, or animal companion. Zero LLM calls.
  z.object({ kind: z.literal("summonCommand"), turnId: z.string(), summonId: z.string().min(1).max(120), command: summonCommandSchema }),
  // Manual save slots, checkpoints, and turn rewind (locked in active Honour Mode).
  z.object({ kind: z.literal("saveCheckpoint"), label: z.string().trim().max(120).optional() }),
  z.object({ kind: z.literal("listCheckpoints") }),
  z.object({ kind: z.literal("loadCheckpoint"), id: z.string().min(1).max(100) }),
  z.object({ kind: z.literal("rewindToTurn"), turnId: z.string().min(1).max(100) }),
  z.object({ kind: z.literal("deleteCheckpoint"), id: z.string().min(1).max(100) }),
  // Switches the GM provider/model on the active local save. Zero LLM calls.
  z
    .object({
      kind: z.literal("setProvider"),
      provider: z.enum(desktopProviders),
      model: gmModelSchema,
    })
    .superRefine(checkProviderModel),
])
export type GameCommand = z.infer<typeof commandSchema>

/** Available teammate roll assists (Help, Guidance, Bardic Inspiration) for a character's pending roll in `turn`. */
export function pendingRollAssists(turn: Save["turns"][number] | undefined, characterId: string): RollAssistOption[] {
  if (!turn) return []
  const actor = turn.characters.find((c) => c.id === characterId)
  if (!actor) return []
  const slot = slotOf(actor)
  if (slot.phase !== "awaiting_roll") return []
  return availableRollAssists({ characters: turn.characters, rollerId: characterId, roll: slot.required, inCombat: modeOf(turn) === "combat" })
}
/** The ways on each player's hero may click on the turn being played (@d20/gm-core/services/way-offer). */
export function offersIn(save: Save | null, packs: Packs): Record<string, WayOffer> {
  const turn = save?.adventure.status === "active" ? save.turns.find((t) => t._id === save.adventure.currentTurnId) : undefined
  return save && turn ? wayOffers(packs[save.adventure.planId]?.artifacts.encounters[turn.encounterId], turn) : {}
}
export const suggestCommandSchema = z.object({ kind: z.literal("suggest"), turnId: z.string(), characterId: z.string() })
// Replies the player could send on their hero's turn. It reads the save and writes nothing, so it runs beside a game
// action. The prompt carries what the players have read and the hero's own saved state, never another character's.
export async function suggest(save: Save | null, packs: Packs, llm: Llm, input: z.infer<typeof suggestCommandSchema>): Promise<ActionSuggestion[]> {
  const command = suggestCommandSchema.parse(input)
  const turn = save?.adventure.status === "active" ? save.turns.find((t) => t._id === save.adventure.currentTurnId) : undefined
  const actor = turn?._id === command.turnId ? canActInTurn(turn, command.characterId, save?.adventure.spotlight) : undefined
  if (!turn || !actor || actor.hasReplied) throw new Error("It is another character's turn.")
  return suggestFor(save!, packs, llm, turn, actor)
}
// The suggestion call for a hero on a turn, without the turn guard, so the suggestion eval rebuilds the same prompt
// from any round of a saved playthrough.
export async function suggestFor(save: Save, packs: Packs, llm: Llm, turn: Save["turns"][number], actor: Save["turns"][number]["characters"][number]): Promise<ActionSuggestion[]> {
  // The round as this hero knows it (falling back to the prior turn when this round opened quietly),
  // their standing on the floor, settled scene state, and recent moves to avoid repeating phrasing.
  const pack = packs[save.adventure.planId]
  const manifest = pack?.artifacts.manifest
  const encounter = pack?.artifacts.encounters[turn.encounterId]
  const sceneTurns = sceneTurnsOf(save.turns, turn)
  const sceneStory = sceneTurns.flatMap((t) => t.story)
  const floor = await floorAt(turn).catch(() => undefined)
  const visible = visibleForStanding(turn.characters, actor.id, { strangers: manifest?.strangers, story: sceneStory, knowledge: save.adventure.knowledge })
  const standing = [floor ? standingWords(visible, floor) : undefined, encounter?.lighting ? lightingWords(encounter.lighting, visible) : undefined].filter(Boolean).join("\n") || undefined
  const sceneState = sceneStateNote({ sceneTurns, characters: turn.characters, sceneFacts: turn.sceneFacts }) || undefined
  const lately = recentHeroMoves(save.turns, turn.order, actor.id)
  return suggestActions(
    llm,
    actor,
    suggestionNarrative(save.turns, turn, actor.id),
    turn.characters,
    characterContext([actor]),
    premiseWithStory(manifest?.premise, save.story, actor.id),
    save.adventure.knowledge,
    manifest?.strangers ? { story: sceneStory } : undefined,
    {
      standing,
      sceneState,
      lately,
      inCombat: modeOf(turn) === "combat",
      urgent: encounter?.roundBudget !== undefined && encounter.roundBudget <= 2,
      relationships: mergeRelationships(manifest?.relationships, carriedCompanionRelationships(save.story, save.adventure.partyName)),
    }
  )
}
export function game(store: LocalStore, packs: Packs, llm: Llm, opts?: { meter?: GmMeter; dropIn?: boolean }) {
  const packFor = (plan: string) => {
    const pack = packs[plan]
    if (!pack) throw new Error("This adventure is not installed.")
    return pack
  }
  // A dropped-in game's pack, with the road that led there in its premise.
  const onRoad = (plan: string) => withRoad(packFor(plan), store.state?.adventure.planId === plan ? store.state.road : undefined)
  // The saved adventure's pack as the GM reads it, with the story so far in its premise and carried companion bonds.
  const told = (plan: string) =>
    withStory(
      onRoad(plan),
      store.state?.adventure.planId === plan ? store.state.story : undefined,
      store.state?.adventure.planId === plan ? store.state.adventure.partyName : undefined
    )
  const content: Content = {
    isWikiAdventure: (setting, plan) => plan in packs && (!setting || packs[plan].artifacts.manifest.settingId === setting),
    loadWikiRuntime: async (_setting, plan) => told(plan),
    loadPlan: async (_setting, plan) => buildAdventurePlanViewFromArtifacts(told(plan).artifacts),
    loadLegacyPlan: async () => null,
    spatialContext: async (_setting, plan, encounter, staging) => withCityContext(staging, packFor(plan).cityMap, packFor(plan).artifacts.encounters, encounter),
    places: async (encounter) => scenePlaces(encounter),
    floor: encounterFloor,
    // Of the story so far, only the chapters this hero lived.
    heroPremise: async (_setting, plan, hero) => premiseWithStory(onRoad(plan).artifacts.manifest.premise, store.state?.adventure.planId === plan ? store.state.story : undefined, hero),
  }
  // Some inherited web services recover failed inference with default prose or no roll.
  // Desktop must preserve a retryable checkpoint instead of committing that fallback.
  // Each command invocation gets its own `inferenceFailure` guard (matching host.ts) so overlapping calls never collide.
  const writes = new Set(["submitReply", "updateTurn", "mergeTurn", "answerReaction", "patchAdventure", "commitGear", "createTurn", "commitWikiTurnAdvance", "createAdventureWithFirstTurn"])
  const createInvocation = () => {
    let inferenceFailure: unknown
    const tracked: Llm = {
      async generateText(args) {
        try {
          return await llm.generateText(withCharacterState(args, store.current().characters))
        } catch (error) {
          inferenceFailure = error
          throw error
        }
      },
      async generateObject(args) {
        try {
          const result = await llm.generateObject(withCharacterState(args, store.current().characters))
          if (changesCharacters(args.schema)) {
            const patch = desktopPatchSchema.parse((result.object as { adventurePatch?: unknown }).adventurePatch ?? {})
            applyCharacterUpdates(store.current().characters, patch.characterUpdates)
          }
          return result
        } catch (error) {
          inferenceFailure = error
          throw error
        }
      },
    }
    const guardedStore = new Proxy(store, {
      get(target, key) {
        const value = Reflect.get(target, key)
        if (typeof value !== "function") return value
        return (...args: unknown[]) => {
          if (writes.has(String(key)) && inferenceFailure) throw inferenceFailure
          return value.apply(target, args)
        }
      },
    })
    // One NPC or AI hero per call, so each turn is on screen as soon as it is written. A run of five took up to two
    // minutes behind one thinking card.
    const core = createGmCore({
      llm: tracked,
      store: guardedStore,
      content,
      narration: { afterTurn() {} },
      identity: async () => "local-player",
      sleep: async () => {},
      npcTurnsPerCall: 1,
      ...(opts?.meter ? { meter: opts.meter } : {}),
    })
    // What a call changed: the story told and the turns finished. The one next to act is no measure: an AI hero waiting
    // on a Death Saving Throw is named next both before and after the NPC ahead of them acts.
    const progress = () => {
      const turn = store.current()
      return `${turn._id}:${turn.story?.length ?? 0}:${turn.characters.filter((character) => character.isComplete).length}`
    }
    async function autonomous() {
      const spotlight = store.state?.adventure.spotlight
      const before = progress()
      await core.processNpcTurnsAfterCurrent(store.current()._id)
      const actor = spotlightActor(store.current(), spotlight)
      // A turn that stopped to offer a hero a reaction or to wait for a player to command their summon is not a failure.
      if (isReactionWaiting(store.current().reaction)) return
      if (actor && !isOpenSpotlight(store.current(), spotlight) && isHumanOwnedSummon(actor, store.current().characters)) return
      if (actor && progress() === before && (actor.type === "npc" || actor.controlledBy === "ai"))
        throw inferenceFailure ?? new Error("The GM could not finish this character's turn. Continue to retry.")
    }
    return { core, autonomous }
  }
  const play = async (input: GameCommand) => {
    const command = commandSchema.parse(input)
    if (command.kind === "load") return store.state
    if (command.kind === "resume") {
      store.resume(command.archiveId)
      return store.state
    }
    if (command.kind === "remove") {
      store.remove(command.archiveId)
      return store.state
    }
    if (command.kind === "archive") {
      if (command.restore && command.archiveId !== undefined) store.setHidden(command.archiveId, false)
      else store.hide(command.archiveId)
      return store.state
    }
    if (command.kind === "saveCheckpoint") {
      store.saveCheckpoint(command.label)
      return store.state
    }
    if (command.kind === "listCheckpoints") {
      return store.state
    }
    if (command.kind === "loadCheckpoint") {
      store.loadCheckpoint(command.id)
      return store.state
    }
    if (command.kind === "rewindToTurn") {
      store.rewindToTurn(command.turnId)
      return store.state
    }
    if (command.kind === "deleteCheckpoint") {
      store.deleteCheckpoint(command.id)
      return store.state
    }
    if (command.kind === "setProvider") {
      store.setProvider(command.provider, command.model)
      return store.state
    }
    if (command.kind === "start") {
      const { dropIn } = command
      if (dropIn && !opts?.dropIn) throw new Error("Drop In works only in a development build.")
      if (store.state && !command.replace) throw new Error("An adventure is already saved. Continue it.")
      const plan = command.adventure ?? "welcome-to-kordavos"
      const { artifacts } = packFor(plan)
      const id = randomUUID(),
        turnId = randomUUID()
      const choices = command.party ?? suggestedParty(plan, artifacts.manifest.premadeCharacterIds, artifacts.manifest.premadeCharacterIds.length).map((id) => ({ id, ai: false }))
      // Checked before any arrival is written. Heroes who drop in come as they were made, past any arrival.
      const partyNow = () => (dropIn ? partyFor(packFor(plan), choices, store.heroes(), {}, packs) : partyFor(packFor(plan), choices, store.heroes(), store.kept()))
      partyNow()
      if (!dropIn)
        await writeArrivals(
          packFor(plan),
          choices.map((c) => c.id),
          store,
          llm
        )
      const party = partyNow()
      const before = command.continues && !dropIn ? store.state : null
      const prevManifest = before ? packs[before.adventure.planId]?.artifacts.manifest : undefined
      const story = storyInto(plan, before, prevManifest?.nextAdventureId, prevManifest?.worldFlags)
      let initialWorldState = seedWorldStateFromChapters(story)
      if (dropIn) initialWorldState = dropInFlags(artifacts, initialWorldState, dropIn)
      const encounter = dropIn ? dropInEncounter(artifacts, dropIn) : openingEncounter(artifacts, initialWorldState, choices.map((c) => c.id))
      if (encounter.onEnter) {
        initialWorldState = applyWorldEffects(initialWorldState, encounter.onEnter)
      }
      const startVariants = activeVariants(initialWorldState, encounter.variants)
      const difficulty = difficultyOf(command.difficulty ?? (command.continues ? before?.difficulty ?? before?.adventure.difficulty : undefined))
      const honour = command.continues && difficulty === "honour" ? (before?.honour ?? before?.adventure.honour) : undefined
      // Everyone starts where the encounter's floor stages them.
      const floor = await encounterFloor(encounter.id)
      const built = buildLocalWikiTurnCharacters({
        artifacts,
        encounter,
        players: party.players,
        sheetsByCharacterId: party.sheets,
        worldState: initialWorldState,
        skipNpcs: startVariants.skipNpcs,
        difficulty,
        isFinalEncounter: isLocalWikiFinalEncounter(artifacts, encounter.id),
      })
      const ready = dropIn ? dropInHeroes(built, artifacts, encounter, floor, dropIn.level) : built
      const characters = floor ? placeCharacters(ready, floor) : ready
      const carriedPack = before && story ? carryGear(characters, before) : undefined
      const initialPartyPack = carriedPack ?? seedPartyPackFromChapters(story)
      // Where the heroes start as strangers, those who come on together from the adventure just finished know each
      // other's names. Heroes of older chapters may never have met.
      const last = story?.at(-1)
      const heroes = characters.filter((c) => c.type === "pc")
      const met = dropIn
        ? dropIn.strangers
          ? []
          : namesMetBefore([heroes.map((h) => h.id)], heroes)
        : artifacts.manifest.strangers && last
          ? namesMetBefore([last.heroes.map((h) => h.id)], heroes)
          : []
      const opened = introTurn(
        applyIntroVariants(withArrivals(openingOf(encounter, initialWorldState) ?? "", encounter.startWhen ? {} : party.arrivals), startVariants.intro),
        { cast: characters, places: scenePlaces(encounter.id), staged: floor?.cast }
      )
      const startTransitions = encounter.transitions.filter((t) => evaluateCondition(initialWorldState, t.requires))
      const startHotspots = activeHotspots(encounter.hotspots, startTransitions, initialWorldState)
      store.replace({
        version: 1,
        provider: command.provider,
        ...(command.model ? { model: command.model } : {}),
        rolls: {},
        figures: party.figures,
        painted: party.painted,
        ...(story ? { story } : {}),
        ...(dropIn?.story ? { road: dropIn.story } : {}),
        ...(difficulty !== "balanced" ? { difficulty } : {}),
        ...(honour ? { honour } : {}),
        adventure: {
          _id: id,
          title: artifacts.manifest.title,
          settingId: artifacts.manifest.settingId,
          planId: plan,
          ownerId: "local-player",
          playerIds: ["local-player"],
          currentTurnId: turnId,
          currentEncounterId: encounter.id,
          status: "active",
          discoveries: [],
          entityUpdates: [],
          openThreads: [],
          resolvedThreadIds: [],
          adventureSummaryMarkdown: "",
          ...(difficulty !== "balanced" ? { difficulty } : {}),
          ...(honour ? { honour } : {}),
          ...(met.length ? { knowledge: met } : {}),
          ...(initialWorldState && !isWorldStateEmpty(initialWorldState) ? { worldState: initialWorldState } : {}),
          ...(last?.partyName ? { partyName: last.partyName } : {}),
          ...(initialPartyPack && !isPartyPackEmpty(initialPartyPack) ? { partyPack: initialPartyPack } : {}),
          ...(Object.keys(party.arrivals).length ? { arrivals: party.arrivals } : {}),
        },
        turns: [
          {
            _id: turnId,
            adventureId: id,
            encounterId: encounter.id,
            title: encounter.title,
            mode: encounter.mode ?? modeOf({ characters }),
            ...(startHotspots.length ? { hotspots: startHotspots } : {}),
            ...opened,
            story: [...opened.story, ...recallBeats(encounter.recalls, characters, initialWorldState)],
            characters,
            order: 1,
          },
        ],
      })
      return store.state
    }
    const turn = store.turn(command.turnId)
    const { core, autonomous } = createInvocation()
    if (command.kind === "nameParty") {
      store.state!.adventure.partyName = command.name
      store.save()
      return store.state
    }
    if (command.kind === "level") {
      // The level a finished adventure owes the hero, with the player's choices for it.
      const taken = await core.levelUpHero({ turnId: turn._id, characterId: command.characterId, choices: command.choices })
      if (taken.problems) throw new Error(`${taken.problems.join(". ")}.`)
      return store.state
    }
    if (command.kind === "respec") {
      if (modeOf(turn) === "combat") throw new Error("You can only rebuild a hero outside combat.")
      const idx = turn.characters.findIndex((c) => c.id === command.characterId && c.type === "pc")
      if (idx < 0) throw new Error("Hero not found in the current party.")
      const rebuilt = respecCharacter(turn.characters[idx], command.choices)
      if ("problems" in rebuilt) throw new Error(`${rebuilt.problems.join(". ")}.`)
      turn.characters[idx] = rebuilt.character
      store.save()
      return store.state
    }
    if (store.state!.adventure.status === "completed") throw new Error("This adventure is complete.")
    if (command.kind === "react") {
      // The answer is kept, and the NPC's turn that waited on it is played on.
      await core.answerReaction({ turnId: turn._id, characterId: command.characterId, take: command.take })
      await autonomous()
      return store.state
    }
    if (command.kind === "orders") {
      await core.setStandingOrders({ turnId: turn._id, characterId: command.characterId, orders: command.orders })
      return store.state
    }
    if (command.kind === "hitDice") {
      const res = await core.spendHitPointDice({ turnId: turn._id, characterId: command.characterId, count: command.count })
      if (!res.ok) throw new Error(res.reason)
      return store.state
    }
    if (command.kind === "prepareSpells") {
      const res = await core.prepareRestSpells({ turnId: turn._id, characterId: command.characterId, spells: command.spells, classId: command.classId })
      if (!res.ok) throw new Error(res.reason)
      return store.state
    }
    if (command.kind === "step") {
      const res = await core.moveHero({ turnId: turn._id, characterId: command.characterId, command: command.command })
      if (!res.ok) throw new Error(res.reason)
      return store.state
    }
    if (command.kind === "inventory") {
      const res = await core.applyInventoryAction({ turnId: turn._id, characterId: command.characterId, action: command.action })
      if (!res.ok) throw new Error(res.reason)
      return store.state
    }
    if (command.kind === "trade") {
      const res = await core.applyTradeAction({ turnId: turn._id, characterId: command.characterId, action: command.action })
      if (!res.ok) throw new Error(res.reason)
      return store.state
    }
    if (command.kind === "crime") {
      const res = await core.applyCrimeAction({ turnId: turn._id, action: command.action })
      if (!res.ok) throw new Error(res.reason)
      return store.state
    }
    if (command.kind === "assist") {
      const res = await core.toggleRollAssist({ turnId: turn._id, characterId: command.characterId, assistId: command.assistId, remove: command.remove })
      if (!res.ok) throw new Error(res.reason)
      return store.state
    }
    if (command.kind === "summonCommand") {
      const res = await core.commandSummon({ turnId: turn._id, summonId: command.summonId, command: command.command })
      if (!res.ok) throw new Error(res.reason)
      return store.state
    }
    if (command.kind === "banter") {
      await core.runPartyBanter({ turnId: turn._id })
      return store.state
    }
    const spotlight = store.state?.adventure.spotlight
    if (command.kind === "continue") {
      const current = spotlightActor(turn, spotlight)
      if (current?.type === "pc" && current.controlledBy !== "ai") throw new Error("A player character still needs to act.")
      if (current && !isOpenSpotlight(turn, spotlight) && isHumanOwnedSummon(current, turn.characters))
        throw new Error("Your familiar or summon is waiting for your command.")
      // The turns that need no player, or the end of the round, never both: the stage keeps a round on screen until
      // its last turns have been read, then shows the next.
      // A turn that told nothing leaves nothing to read, so the call plays on: to the next one's turn, or to the round's
      // end. A way out met mid-round ends the round with nothing told, and so does an NPC that waits unaddressed.
      // Without this each was a GM call the player waited through for nothing.
      if (current) {
        const told = store.current().story.length
        await autonomous()
        for (let more = 0; more < 8; more++) {
          const now = store.current()
          if (now._id !== turn._id || now.story.length !== told || isReactionWaiting(now.reaction)) break
          const next = spotlightActor(now, spotlight)
          if (!next) {
            await core.advanceTurn({ turnId: turn._id, settingId: store.state!.adventure.settingId, adventurePlanId: store.state!.adventure.planId })
            break
          }
          if (!isOpenSpotlight(now, spotlight) && isHumanOwnedSummon(next, now.characters)) break
          if (next.type !== "npc" && next.controlledBy !== "ai") break
          await autonomous()
        }
      }
      // Deliberately let the new encounter's intro be read before the next NPC action.
      else await core.advanceTurn({ turnId: turn._id, settingId: store.state!.adventure.settingId, adventurePlanId: store.state!.adventure.planId })
    } else {
      const actor = canActInTurn(turn, command.characterId, spotlight)
      if (!actor) throw new Error("It is another character's turn.")
      const slot = slotOf(actor)
      if (command.kind === "reply") {
        if (slot.phase !== "pending" || actor.hasReplied) throw new Error("This reply is already saved. Resolve the pending roll.")
        if (command.pick) {
          const { question, answer } = command.pick
          const offer = offersIn(store.state, packs)[actor.id]
          if (offer?.question !== question || !offer.options.some((option) => option.answer === answer)) throw new Error("That way is no longer offered. Answer in your own words.")
        }
        const beats = core.writeReply({ character: actor, playerInput: command.text, turn, target: command.target, judged: !!packs[store.state!.adventure.planId]?.artifacts.encounters[turn.encounterId]?.judge })
        await core.processTurnReply({ turnId: turn._id, characterId: actor.id, originalPlayerInput: command.text, story: beats, target: command.target, ...(command.pick ? { pick: command.pick } : {}) })
      } else if (command.kind === "skip") {
        if (slot.phase !== "pending" || actor.hasReplied) throw new Error("This reply is already saved. Resolve the pending roll.")
        delete actor.rollRequired
        delete actor.rollResult
        Object.assign(actor, slotFlags({ phase: "complete" }))
        // A pass is still a beat taken: a focus moment has pulled the hero in.
        if (turn.focus) turn.focus = pullIn(turn.focus, actor.id)
        store.save()
      } else {
        if (slot.phase !== "awaiting_roll") throw new Error("There is no pending roll.")
        const key = `${turn._id}:${actor.id}`
        // The dice are kept before the GM is asked, so a retry resolves the same roll. Dice thrown again with Heroic
        // Inspiration take the place of those kept.
        const thrown = d20sFor(slot.required.mode, command.second === undefined ? [command.result] : [command.result, command.second])
        if (command.rerolled !== undefined) store.state!.rolls[key] = thrown
        else store.state!.rolls[key] ??= thrown
        store.save()
        const [result, second] = store.state!.rolls[key]
        await core.resolvePlayerRollResult({
          turnId: turn._id,
          characterId: actor.id,
          result,
          second,
          ...(command.rerolled === undefined ? {} : { rerolled: command.rerolled }),
          ...(command.bardicAssist === undefined ? {} : { bardicAssist: command.bardicAssist }),
          ...(command.keepInspiration ? { keepInspiration: true } : {}),
        })
        // Resolved: a second roll in the same turn (an Extra Attack) throws its own dice.
        delete store.state!.rolls[key]
        store.save()
      }
    }
    return store.state
  }
  if (!opts?.meter?.misplaced) return play
  // Where everyone stands is read after each action, so a figure in a crate is caught as it happens.
  return async (input: GameCommand) => {
    const before = stoodAt(store.state?.turns.at(-1))
    const state = await play(input)
    await watchSpots(opts.meter, before, state?.turns.at(-1))
    return state
  }
}
