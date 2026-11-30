import { assertPlayerCharacterControl, createAdventureAccess } from "../access"
import type { GmPorts } from "../ports"
import { createAdventureFirstTurnService } from "../services/adventure-first-turn-service"
import { createAdventureRollResultService, getEncounterInstructionsFromPlan } from "../services/adventure-roll-result-service"
import { createAdventureTurnReplyService } from "../services/adventure-turn-reply-service"
import { createLegendaryActionService } from "../services/legendary-action-service"
import { createNarrativeGenerationService } from "../services/narrative-generation-service"
import { createNpcTurnService } from "../services/npc-turn-service"
import { primaryReadingOf, readingStartsCombat } from "../services/roll-requirement-service"
import { enterCombat, hadCombatBeat, harmedOther, inCombat, isOpenSpotlight, type ReplyTarget, reopenNpcs, type SpotlightMode } from "../sheet/encounter-mode"
import { rollInitiative } from "../sheet/initiative"
import type { LevelUpChoices } from "../sheet/level-up"
import { inFight } from "../sheet/level-owed"
import { levelOwed, takeLevel } from "../sheet/milestone"
import { answerPendingReaction } from "../sheet/reaction-state"
import { standingOrdersSchema } from "../sheet/reactions"
import type { StandingOrders } from "../sheet/turn-effect"
import { type Focus, focusWays, pullIn, startFocus } from "../sheet/focus"
import { slotOf } from "../sheet/turn-slot"
import type { StoryBeat } from "../story/beats"
import { storyProse } from "../story/turn"
import type { TurnCharacter } from "../types/adventure"
import { rollD20 } from "../utils/game-utils"
import type { RequiredCast, RequiredFeature, RequiredRoll, RollRequirement } from "../validations/roll-requirement-schema"

export function createAdventure(ports: GmPorts) {
  const { assertAdventureAccessByTurn } = createAdventureAccess(ports)
  const { buildFirstTurnSetup } = createAdventureFirstTurnService(ports)
  const { resolvePlayerRollNarrativeAndCharacters } = createAdventureRollResultService(ports)
  const { readTurnReply, applyReading } = createAdventureTurnReplyService(ports)
  const { processNpcTurnsAfterCurrent } = createNpcTurnService(ports)
  const { writeReply } = createNarrativeGenerationService(ports)
  const { afterHeroTurn } = createLegendaryActionService(ports)
  const loadAdventurePlanForRuntime = ports.content.loadPlan.bind(ports.content)

  // Switches an exploration turn into combat and rolls fresh initiative when blades come out.
  async function startCombatIfNeeded(turnId: string): Promise<boolean> {
    const latest = await ports.store.getTurn({ turnId })
    if (!latest || inCombat(latest)) return false
    const started = enterCombat(latest.characters as TurnCharacter[], (c) => rollInitiative(c, rollD20(), c.type === "pc" ? rollD20() : undefined))
    await ports.store.updateTurn({
      turnId,
      patch: { mode: started.mode, characters: started.characters, updatedAt: Date.now() },
    })
    return true
  }

  // After a hero completes a beat: a focus moment has pulled them in, and in an Open Spotlight exploration beat that
  // started no fight, the NPCs are ready to answer it. The other heroes keep their own beats this round.
  async function beatDone(turnId: string, characterId: string, spotlight: SpotlightMode | undefined): Promise<void> {
    const latest = await ports.store.getTurn({ turnId })
    if (!latest) return
    const open = isOpenSpotlight(latest, spotlight)
    if (!open && !latest.focus) return
    await ports.store.updateTurn({
      turnId,
      patch: {
        ...(open ? { characters: reopenNpcs(latest.characters as TurnCharacter[]) } : {}),
        ...(latest.focus ? { focus: pullIn(latest.focus, characterId) } : {}),
        updatedAt: Date.now(),
      },
    })
  }

  // A hero who speaks to or acts on an NPC, a hotspot or a way out the encounter marks `focus` starts a focus moment
  // that pulls the whole party in (../sheet/focus): one they clicked, or an NPC their beats speak to or act on.
  async function focusOnTarget(
    turn: { _id: string; encounterId: string; focus?: Focus; characters: readonly { id: string; type: string; name?: string }[] },
    adventure: { settingId: string; planId: string },
    characterId: string,
    target: ReplyTarget | undefined,
    story: readonly StoryBeat[]
  ) {
    if (!ports.content.isWikiAdventure(adventure.settingId, adventure.planId)) return
    const { artifacts } = await ports.content.loadWikiRuntime(adventure.settingId, adventure.planId)
    const encounter = artifacts.encounters[turn.encounterId]
    if (!encounter) return
    const spot = target && target.kind !== "npc" ? encounter.hotspots?.find((h) => h.id === target.id) : undefined
    const spotFocus = !!spot && (!!spot.focus || (spot.kind === "exit" && focusWays(encounter.transitions, encounter).some((way) => way.toEncounterId === spot.to && way.focus)))
    const focusNpcs = new Set(encounter.npcRefs.filter((ref) => ref.focus).map((ref) => ref.id))
    const addressed = story.flatMap((beat) => (beat.kind === "line" && beat.to ? [beat.to] : beat.kind === "action" && beat.target ? [beat.target] : []))
    const npcId = [target?.kind === "npc" ? target.id : undefined, ...addressed].find((id): id is string => !!id && focusNpcs.has(id))
    const npc = npcId ? turn.characters.find((c) => c.id === npcId && c.type === "npc") : undefined
    const next = spotFocus && target ? target : npc ? { id: npc.id, kind: "npc" as const, label: npc.name ?? npc.id } : undefined
    if (!next || turn.focus?.id === next.id) return
    // Turning from one focus to another, as from Barok to Larya in one confrontation, keeps the party drawn in.
    const started = startFocus(next, characterId)
    await ports.store.updateTurn({ turnId: turn._id, patch: { focus: turn.focus ? { ...started, pulled: [...new Set([...turn.focus.pulled, characterId])] } : started, updatedAt: Date.now() } })
  }
  // `story` is the reply as the hero's beats, from writeReply. The player's own words go before it. It may be given
  // still in writing: the game master reads the player's own words for the roll, so the two calls run at once, about
  // 3 seconds sooner a reply. Only a reply with no words of the player's waits for the beats to read.
  async function processTurnReply({
    turnId,
    characterId,
    originalPlayerInput,
    story: writing,
    target,
  }: {
    turnId: string
    characterId: string
    originalPlayerInput?: string
    story: StoryBeat[] | Promise<StoryBeat[]>
    target?: ReplyTarget
  }) {
    const userId = await ports.identity()
    if (!userId) {
      console.error("[processTurnReply] Unauthorized access attempt.")
      throw new Error("Unauthorized")
    }

    const { turn, adventure } = await assertAdventureAccessByTurn(userId, turnId)

    const characterPerformingAction = assertPlayerCharacterControl(userId, turn, characterId)
    const read = (narrativeAction: string) => readTurnReply({ turn, adventure, characterPerformingAction, narrativeAction, originalPlayerInput, target })
    const [story, reading] = await Promise.all([writing, originalPlayerInput?.trim() ? read(originalPlayerInput) : Promise.resolve(writing).then((beats) => read(storyProse(beats)))])
    await focusOnTarget(turn, adventure, characterId, target, story)
    const reply: StoryBeat[] = [
      ...(originalPlayerInput ? [{ kind: "reply" as const, by: { step: "reply" as const, character: characterId }, character: characterId, text: originalPlayerInput }] : []),
      ...story,
    ]
    // With `playerDeath: false` a blow the hero draws as they move leaves them Stable instead of dead.
    const rules = { playerDeath: (await loadAdventurePlanForRuntime(adventure.settingId, adventure.planId))?.playerDeath }
    const primary = primaryReadingOf(reading)
    const startsCombat = !inCombat(turn) && readingStartsCombat(reading)

    switch (primary.kind) {
      case "roll": {
        await ports.store.submitReply({
          turnId,
          characterId,
          story: reply,
          // The target the reply was clicked on rides with the roll, so the hosted GM queues the roll on its lane.
          rollRequirement: target && primary.roll ? { ...primary.roll, target } : primary.roll,
        })
        if (startsCombat) await startCombatIfNeeded(turnId)
        // A Bonus Action used beside the roll is applied now, before the die is thrown. A hero dropped as they moved
        // throws nothing: their turn is over, and the others play on.
        const { fell } = await applyReading({ turnId, characterId, reading, rules })
        // A fall ends the hero's turn: a Legendary creature may act on it (../sheet/legendary-actions).
        if (fell) {
          await afterHeroTurn(turnId, characterId)
          await beatDone(turnId, characterId, adventure.spotlight)
        }
        if (fell && ports.npcTurnsPerCall === undefined) await processNpcTurnsAfterCurrent(turnId)
        ports.narration.afterTurn(turnId)
        return { rollRequired: fell ? null : primary.roll }
      }
      case "cast":
      case "feature": {
        const quiet = primary.kind === "cast" ? primary.cast : primary.feature
        await ports.store.submitReply({
          turnId,
          characterId,
          story: reply,
          rollRequirement: undefined,
        })
        if (startsCombat) await startCombatIfNeeded(turnId)
        const { fell } = await applyReading({ turnId, characterId, reading, rules })
        // A spell or a feature that asks for no throw is resolved now: the engine rolls it, and the GM tells it.
        if (!fell) await resolveCast({ turnId, characterId, cast: quiet })
        // What the turn still holds for the hero once the cast is resolved, such as a Hide taken with Cunning Action: the
        // hero throws it next, and the others wait on it.
        const after = !fell ? await ports.store.getTurn({ turnId }) : undefined
        const owed = (after?.characters as TurnCharacter[] | undefined)?.find((entry) => entry.id === characterId)?.rollRequired ?? null
        // A cast it resolved has had its Legendary Actions taken with the roll's outcome; a fall while moving has not.
        if (fell) await afterHeroTurn(turnId, characterId)
        if (!owed) await beatDone(turnId, characterId, adventure.spotlight)
        if (!owed && ports.npcTurnsPerCall === undefined) await processNpcTurnsAfterCurrent(turnId)
        ports.narration.afterTurn(turnId)
        return { rollRequired: owed }
      }
      case "action":
      case "rest":
      case "ruling":
      case "none": {
        await ports.store.submitReply({
          turnId,
          characterId,
          story: reply,
          rollRequirement: undefined,
        })
        if (startsCombat) await startCombatIfNeeded(turnId)
        // An action with no roll (Dodge, Help) is the hero's whole turn: what it leaves is written before anyone else acts.
        await applyReading({ turnId, characterId, reading, rules })
        await afterHeroTurn(turnId, characterId)
        await beatDone(turnId, characterId, adventure.spotlight)
        if (ports.npcTurnsPerCall === undefined) await processNpcTurnsAfterCurrent(turnId)
        ports.narration.afterTurn(turnId)
        return { rollRequired: null }
      }
    }
  }

  // A player's reply in their own words: written into the story as their hero's beats, then taken as the hero's turn.
  async function processPlayerReply({ turnId, characterId, playerInput, target }: { turnId: string; characterId: string; playerInput: string; target?: ReplyTarget }) {
    const userId = await ports.identity()
    if (!userId) throw new Error("Unauthorized")
    const { turn } = await assertAdventureAccessByTurn(userId, turnId)
    const character = assertPlayerCharacterControl(userId, turn, characterId) as TurnCharacter
    const story = writeReply({ character, playerInput, turn: { ...turn, characters: turn.characters as TurnCharacter[] }, target })
    return processTurnReply({ turnId, characterId, originalPlayerInput: playerInput, story, target })
  }

  async function createAdventureWithFirstTurn(payload: {
    planId: string
    settingId: string
    ownerId: string
    playerIds: string[]
    title: string
    startedAt: number
    playerInput: string
    turn: {
      encounterId: string
      story: StoryBeat[]
      characters: TurnCharacter[]
      order: number
    }
  }) {
    const userId = await ports.identity()
    if (!userId) throw new Error("Unauthorized")

    const firstTurnSetup = await buildFirstTurnSetup({
      settingId: payload.settingId,
      planId: payload.planId,
      encounterId: payload.turn.encounterId,
      story: payload.turn.story,
      playerInput: payload.playerInput,
      characters: payload.turn.characters,
    })

    // The player's first words, written into the story as their hero's beats.
    const hero = payload.turn.characters.find((c) => c.type === "pc")
    const reply: StoryBeat[] =
      hero && payload.playerInput.trim()
        ? [
            { kind: "reply", by: { step: "reply", character: hero.id }, character: hero.id, text: payload.playerInput },
            ...(await writeReply({ character: hero, playerInput: payload.playerInput, turn: payload.turn })),
          ]
        : []
    const turnWithTitle = {
      ...payload.turn,
      story: [...payload.turn.story, ...reply],
      title: firstTurnSetup.turnTitle,
    }

    // Overwrite ownerId with the authenticated user
    const result = await ports.store.createAdventureWithFirstTurn({
      ...payload,
      settingId: payload.settingId,
      ownerId: userId,
      turn: turnWithTitle, // Pass the turn object with the title
      rollRequirement: firstTurnSetup.rollRequirement,
    })
    ports.narration.afterTurn(result.turnId)
    return result
  }

  // A spell cast that takes no d20 of the caster's: resolved as the reply is read, with the turn as it then stands.
  async function resolveCast({ turnId, characterId, cast }: { turnId: string; characterId: string; cast: RequiredCast | RequiredFeature }) {
    const turn = await ports.store.getTurn({ turnId })
    if (!turn) throw new Error("Turn not found")
    const adventure = await ports.store.getAdventure({ adventureId: turn.adventureId })
    if (!adventure) throw new Error("Adventure not found")
    const character = (turn.characters as TurnCharacter[]).find((entry) => entry.id === characterId)
    if (!character) throw new Error("Character not found")
    const plan = await loadAdventurePlanForRuntime(adventure.settingId, adventure.planId)
    if (!plan || !Array.isArray(plan.sections)) throw new Error("Adventure plan not found or invalid")
    const resolution = await resolvePlayerRollNarrativeAndCharacters({
      turn: {
        _id: turn._id,
        encounterId: turn.encounterId,
        title: turn.title,
        story: turn.story,
        characters: turn.characters as TurnCharacter[],
        adventureId: turn.adventureId,
        isFinalEncounter: turn.isFinalEncounter,
      },
      character: { ...character, rollRequired: cast },
      characterId,
      encounterInstructions: getEncounterInstructionsFromPlan(plan, turn.encounterId),
      playerDeath: plan.playerDeath,
      premise: plan.premise,
      knowledge: adventure.knowledge,
      strangers: plan.strangers,
    })
    await ports.store.updateTurn({ turnId, patch: { story: resolution.story, characters: resolution.characters, updatedAt: Date.now() } })
    const newBeats = resolution.story.slice(turn.story.length)
    if (!inCombat(turn) && (hadCombatBeat(newBeats) || harmedOther(turn.characters as TurnCharacter[], resolution.characters, characterId))) {
      await startCombatIfNeeded(turnId)
    }
  }

  // `result` is the d20 the player rolled, and `second` the other one of a roll with Advantage or Disadvantage.
  async function resolvePlayerRollResult({ turnId, characterId, result, second }: { turnId: string; characterId: string; result: number; second?: number }) {
    const userId = await ports.identity()
    if (!userId) throw new Error("Unauthorized")

    // 1. Fetch and authorize turn access + character control
    const { turn, adventure } = await assertAdventureAccessByTurn(userId, turnId)
    const character = assertPlayerCharacterControl(userId, turn, characterId)
    const slot = slotOf(character)
    if (slot.phase === "complete") throw new Error("Roll already completed")
    if (slot.phase !== "awaiting_roll") throw new Error("No roll required for this character")

    // 2. Fetch the adventure plan (wiki runtime for migrated adventures, legacy S3 JSON otherwise)
    const plan = await loadAdventurePlanForRuntime(adventure.settingId, adventure.planId)
    if (!plan || !Array.isArray(plan.sections)) throw new Error("Adventure plan not found or invalid")

    // 3. Extract encounter instructions
    const encounterInstructions = getEncounterInstructionsFromPlan(plan, turn.encounterId)

    // 4. Resolve narrative + character updates for the roll
    const rollResolution = await resolvePlayerRollNarrativeAndCharacters({
      turn: {
        _id: turn._id,
        encounterId: turn.encounterId,
        title: turn.title,
        story: turn.story,
        characters: turn.characters as TurnCharacter[],
        adventureId: turn.adventureId,
        isFinalEncounter: turn.isFinalEncounter,
      },
      character: character as TurnCharacter & { rollRequired: RequiredRoll },
      characterId,
      dice: second === undefined ? [result] : [result, second],
      encounterInstructions,
      playerDeath: plan.playerDeath,
      premise: plan.premise,
      knowledge: adventure.knowledge,
      strangers: plan.strangers,
    })

    // 5. Patch the turn with the new narrative and character state
    await ports.store.updateTurn({
      turnId,
      patch: {
        story: rollResolution.story,
        characters: rollResolution.characters,
        updatedAt: Date.now(),
      },
    })

    const newBeats = rollResolution.story.slice(turn.story.length)
    if (!inCombat(turn) && (hadCombatBeat(newBeats) || harmedOther(turn.characters as TurnCharacter[], rollResolution.characters, characterId))) {
      await startCombatIfNeeded(turnId)
    }
    const afterChar = rollResolution.characters.find((c) => c.id === characterId)
    if (afterChar && slotOf(afterChar).phase === "complete") {
      await beatDone(turnId, characterId, adventure.spotlight)
    }

    // After marking player complete, process NPCs
    if (ports.npcTurnsPerCall === undefined) await processNpcTurnsAfterCurrent(turnId)

    ports.narration.afterTurn(turnId)

    // 6. Return the updated turn
    return await ports.store.getTurn({ turnId })
  }
  // A player's answer to a reaction offered to their hero: take it or let it pass. The NPC's turn that waited on it is
  // then played on. An answer for an offer that is gone, or for someone else's hero, is refused.
  async function answerReaction({ turnId, characterId, take }: { turnId: string; characterId: string; take: boolean }) {
    const userId = await ports.identity()
    if (!userId) throw new Error("Unauthorized")
    const { turn } = await assertAdventureAccessByTurn(userId, turnId)
    assertPlayerCharacterControl(userId, turn, characterId)
    const answered = answerPendingReaction(turn.reaction, characterId, take)
    await ports.store.updateTurn({ turnId, patch: { reaction: answered, updatedAt: Date.now() } })
    if (ports.npcTurnsPerCall === undefined) await processNpcTurnsAfterCurrent(turnId)
    return { answered: true }
  }

  // A player's standing orders for their hero's reactions: what the hero does when an offer goes unanswered.
  async function setStandingOrders({ turnId, characterId, orders }: { turnId: string; characterId: string; orders: StandingOrders }) {
    const userId = await ports.identity()
    if (!userId) throw new Error("Unauthorized")
    const { turn } = await assertAdventureAccessByTurn(userId, turnId)
    assertPlayerCharacterControl(userId, turn, characterId)
    const standingOrders = standingOrdersSchema.parse(orders)
    await ports.store.updateTurn({
      turnId,
      patch: { characters: (turn.characters as TurnCharacter[]).map((character) => (character.id === characterId ? { ...character, standingOrders } : character)), updatedAt: Date.now() },
    })
    return { standingOrders }
  }

  // A player takes a level their hero is owed, with their own choices for it. The engine checks them: what stops the
  // level comes back as `problems`, and nothing is written. The levelled sheet is kept as the hero's own, for the
  // adventures to come.
  async function levelUpHero({ turnId, characterId, choices }: { turnId: string; characterId: string; choices: LevelUpChoices }) {
    const userId = await ports.identity()
    if (!userId) throw new Error("Unauthorized")
    const { turn } = await assertAdventureAccessByTurn(userId, turnId)
    const character = assertPlayerCharacterControl(userId, turn, characterId) as TurnCharacter
    if (!levelOwed(character)) throw new Error("No level is owed to this hero.")
    if (inFight(turn as Parameters<typeof inFight>[0])) throw new Error("A level is taken once the fight is over.")
    const taken = takeLevel(character, choices)
    if ("problems" in taken) return { problems: taken.problems }
    const levelled = taken.character
    await ports.store.updateTurn({
      turnId,
      patch: { characters: (turn.characters as TurnCharacter[]).map((other) => (other.id === characterId ? levelled : other)), updatedAt: Date.now() },
    })
    await ports.store.keepHero({ adventureId: turn.adventureId, characterId, sheet: levelled.sheet })
    return { sheet: levelled.sheet }
  }

  return { processTurnReply, processPlayerReply, createAdventureWithFirstTurn, resolvePlayerRollResult, answerReaction, setStandingOrders, levelUpHero }
}
