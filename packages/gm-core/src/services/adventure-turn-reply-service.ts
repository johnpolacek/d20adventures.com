import { activeEncounter, openingOf } from "../wiki-adventures/active-encounter"
import { spellById } from "@d20/srd/spells"
import type { GmPorts } from "../ports"
import { diffCharacters } from "../story/merge-turn"
import { HIDE_ROLL, takeAction } from "../sheet/actions"
import { withCondition, withoutCondition } from "../sheet/conditions"
import type { DeathRules } from "../sheet/death"
import { type Drift, floorOf } from "../sheet/drift"
import { choiceRule, type Featured } from "../sheet/class-rules"
import type { ConditionEntry } from "../sheet/condition-entry"
import { type ActiveHotspot, activeHotspots, type EncounterMode, type ModeCharacter, modeOf, type ReplyTarget } from "../sheet/encounter-mode"
import { bonusDisengages } from "../sheet/features"
import { type HazardCharacter } from "../sheet/hazards"
import { type EncounterHazards, type HazardRuntimeState, revealedHotspotIds } from "../sheet/hazards-state"
import { resolveLightAttempt } from "../sheet/mundane-light"
import { resolvePropAttempt } from "../sheet/props"
import { resolvePuzzleAttempt } from "../sheet/puzzles"
import { heard } from "../sheet/hiding"
import { hiddenStrangers } from "../sheet/strangers"
import { ordered } from "../sheet/reactions"
import { afterRuling } from "../sheet/ruled-turns"
import { hasLongRestBeat, partyRest, playersChooseHitDice, restName, restRefused } from "../sheet/rest"
import { expireSummonsOnLongRest } from "../sheet/summoned"
import { advanceRestClock, type AdventureClock, canStartLongRest } from "../sheet/time"
import { effectiveFloor } from "../sheet/traversal"
import { advanceWorldObjectsTime, upsertWorldObject, type WorldObjectsState } from "../sheet/world-objects"
import { normalizeHazardState } from "../sheet/hazards-state"
import { resolveFreedomEscape } from "../sheet/spell-mechanics/escape-actions"
import { speedOf } from "../sheet/space"
import type { Sheet } from "../sheet/sheet"
import type { Lighting } from "../sheet/sight"
import { endConcentration } from "../sheet/spell-effects"
import type { TurnEffect } from "../sheet/turn-effect"
import { authoredText } from "../story/authored"
import type { StoryBeat } from "../story/beats"
import type { CrimeRuntimeState } from "../story/crime-state"
import { type StoryNames, storyNames } from "../story/render"
import { turnScript } from "../story/turn"
import { partyNameNote } from "../story/party-name"
import { activeVariants, applyWorldEffects, evaluateCondition, type WorldState, type WorldStateEffects } from "../story/world-state"
import type { TurnCharacter } from "../types/adventure"
import type { AdventurePlan } from "../types/adventure-plan"
import type { Character } from "../types/character"
import { rollD20, rollDie } from "../utils/game-utils"
import { companyOf, isApart } from "../utils/turn-actors"
import { useBonus } from "./bonus-action"
import { heroMove, heroMoveAfter } from "./hero-move"
import { createRollRequirementService, type TurnReading } from "./roll-requirement-service"

export function createAdventureTurnReplyService(ports: GmPorts) {
  const { readAction } = createRollRequirementService(ports)
  const isLocalWikiAdventure = ports.content.isWikiAdventure.bind(ports.content)
  const loadWikiAdventureRuntime = ports.content.loadWikiRuntime.bind(ports.content)
  async function resolveEncounterContent(
    settingId: string,
    planId: string,
    encounterId: string,
    names: StoryNames,
    worldState?: Partial<WorldState>,
    hazards?: Partial<HazardRuntimeState>
  ): Promise<{ encounterIntro: string; encounterInstructions: string; hotspots?: ActiveHotspot[]; lighting?: Lighting; roundBudget?: number; encounter?: EncounterHazards; judged?: true; strangers?: boolean }> {
    if (isLocalWikiAdventure(settingId, planId)) {
      const { artifacts } = await loadWikiAdventureRuntime(settingId, planId)
      const encounter = activeEncounter(artifacts.encounters[encounterId], worldState)
      if (!encounter) {
        console.error("[processTurnReply] Wiki encounter not found for encounterId:", encounterId)
        throw new Error("Encounter not found")
      }
      const legalTransitions = encounter.transitions.filter((t) => evaluateCondition(worldState, t.requires))
      const revealed = revealedHotspotIds(encounterId, encounter, hazards)
      const hotspots = activeHotspots(encounter.hotspots, legalTransitions, worldState, revealed)
      const variants = activeVariants(worldState, encounter.variants)
      const baseNotes = encounter.sections.gmNotes ?? ""
      const encounterInstructions = variants.gmNotes.length ? [baseNotes, ...variants.gmNotes].filter(Boolean).join("\n\n") : baseNotes
      return {
        encounterIntro: authoredText(openingOf(encounter, worldState) ?? encounter.sections.body ?? "", names),
        encounterInstructions,
        ...(hotspots.length ? { hotspots } : {}),
        ...(encounter.lighting ? { lighting: encounter.lighting } : {}),
        ...(encounter.roundBudget !== undefined ? { roundBudget: encounter.roundBudget } : {}),
        encounter,
        ...(encounter.judge ? { judged: true as const } : {}),
        ...(artifacts.manifest.strangers ? { strangers: true } : {}),
      }
    }

    const planPath = `settings/${settingId}/${planId}.json`
    const plan = (await ports.content.loadLegacyPlan(settingId, planId)) as AdventurePlan
    if (!plan) {
      console.error("[processTurnReply] Adventure plan not found at path:", planPath)
      throw new Error("Adventure plan not found")
    }
    const encounter = plan.sections
      .flatMap((section) => section.scenes)
      .flatMap((scene) => scene.encounters)
      .find((entry) => entry.id === encounterId)
    if (!encounter) {
      console.error("[processTurnReply] Encounter not found for encounterId:", encounterId)
      throw new Error("Encounter not found")
    }
    return { encounterIntro: encounter.intro || "", encounterInstructions: encounter.instructions || "" }
  }

  /** A hero's reply as the game master reads it: the roll it asks for, or the action it takes with no roll. */
  async function readTurnReply(args: {
    turn: {
      encounterId: string
      order?: number
      story: StoryBeat[]
      adventureId: string
      mode?: EncounterMode
      drift?: Drift
      characters?: readonly {
        id: string
        name: string
        type?: "pc" | "npc"
        sheet?: Sheet
        statBlock?: string
        hitPoints?: number
        healthPercent?: number
        dead?: true
        fled?: true
        conditions?: ConditionEntry[]
        turnEffects?: TurnEffect[]
        isComplete?: boolean
        position?: { x: number; y: number }
      }[]
    }
    adventure: {
      settingId: string
      planId: string
      partyName?: string
      worldState?: WorldState
      hazards?: HazardRuntimeState
      crime?: CrimeRuntimeState
      clock?: AdventureClock
      worldObjects?: WorldObjectsState
    }
    characterPerformingAction: {
      name: string
      [key: string]: unknown
    }
    narrativeAction: string
    originalPlayerInput?: string
    target?: ReplyTarget
    // Where the hero's words, as the story has them, leave the hero (../sheet/short-walk `walkTold`).
    ends?: string | Promise<string | undefined>
  }): Promise<TurnReading> {
    const { encounterIntro, encounterInstructions, hotspots, lighting, roundBudget, encounter, judged, strangers } = await resolveEncounterContent(
      args.adventure.settingId,
      args.adventure.planId,
      args.turn.encounterId,
      storyNames(args.turn.characters ?? []),
      args.adventure.worldState,
      args.adventure.hazards
    )

    const allTurns = await ports.store.getTurns({ adventureId: args.turn.adventureId })
    const currentTurnOrder = args.turn.order || 1

    const recentTurnNarratives = allTurns
      .filter((entry) => entry.order <= currentTurnOrder)
      .sort((a, b) => (a.order || 0) - (b.order || 0))
      .slice(-3)
      .map((entry) => turnScript(entry))
      .join("\n\n---\n\n")

    const actionToAnalyze = args.originalPlayerInput?.trim() ? args.originalPlayerInput : args.narrativeAction

    console.log("[LLM] Analyzing action for roll requirement:", {
      action: actionToAnalyze,
      isOriginalInput: !!args.originalPlayerInput?.trim(),
      character: args.characterPerformingAction.name,
      encounter: args.turn.encounterId,
      recentTurnsCount: allTurns.filter((entry) => entry.order <= currentTurnOrder).length,
    })

    const encounterMode = args.turn.characters ? modeOf({ mode: args.turn.mode, characters: args.turn.characters as readonly ModeCharacter[] }) : args.turn.mode
    const encounterTurns = allTurns.filter((entry) => entry.encounterId === args.turn.encounterId && entry.order <= currentTurnOrder)
    const longRestCooldown = args.adventure.clock ? canStartLongRest(args.adventure.clock) : undefined
    const recentLongRest = hasLongRestBeat(encounterTurns) || (longRestCooldown !== undefined && !longRestCooldown.allowed)
    const attitudes = args.adventure.worldState?.attitudes
    // One who rides apart from the others has none of them, nor the ground they stand on, to act on (../sheet/stowaways).
    const everyone = args.turn.characters ?? []
    const self = everyone.find((c) => c.id === args.characterPerformingAction.id)
    const apart = !!self && isApart(self, everyone)
    const unmet = strangers
      ? hiddenStrangers(String(args.characterPerformingAction.id ?? ""), {
          characters: (args.turn.characters ?? []) as readonly TurnCharacter[],
          turns: allTurns,
          knowledge: (await ports.store.getAdventure({ adventureId: args.turn.adventureId }))?.knowledge,
        })
      : []
    return readAction(actionToAnalyze, args.characterPerformingAction as Character, {
      encounterInstructions: [encounterInstructions, apart ? `${self.name} is not with the others. ${self.name} is the hero these notes tell of who is gone from here.` : "", partyNameNote(args.adventure.partyName)].filter(Boolean).join("\n\n"),
      narrativeContext: recentTurnNarratives || turnScript(args.turn),
      encounterIntro,
      present: self ? companyOf(self, everyone) : args.turn.characters,
      ...(unmet.length ? { strangers: unmet } : {}),
      floor: apart ? undefined : await floorOf(ports.content, args.turn),
      encounterMode,
      ...(roundBudget !== undefined ? { roundBudget } : {}),
      ...(recentLongRest ? { recentLongRest } : {}),
      ...(lighting ? { lighting } : {}),
      ...(hotspots?.length && !apart ? { hotspots } : {}),
      ...(args.target && !apart ? { target: args.target } : {}),
      ...(attitudes && Object.keys(attitudes).length ? { attitudes } : {}),
      encounterId: args.turn.encounterId,
      ...(encounter ? { encounter } : {}),
      ...(judged ? { judged, ends: args.ends } : {}),
      ...(args.adventure.hazards ? { hazards: args.adventure.hazards } : {}),
      ...(args.adventure.crime ? { crime: args.adventure.crime } : {}),
      ...(args.adventure.worldObjects ? { worldObjects: args.adventure.worldObjects } : {}),
      ...(args.adventure.worldState ? { worldState: args.adventure.worldState } : {}),
      ...(args.adventure.clock ? { nowSeconds: args.adventure.clock.seconds } : {}),
    })
  }

  /**
   * Apply what a reply did beside any roll, once the reply is stored: a Bonus Action the hero used, and an action
   * that took no roll. What they leave on the characters is written to the turn, and a Bonus Action is told in the
   * story as a beat of its own. `fell` says an Opportunity Attack dropped the hero as they moved: the rest of their
   * turn is lost.
   */
  async function applyReading(args: { turnId: string; characterId: string; reading: TurnReading; rules?: DeathRules; lighting?: Lighting }): Promise<{ fell?: true }> {
    const {
      action,
      bonus,
      spendsBonus,
      move,
      moveAfter,
      ruling,
      rest,
      choices,
      loud,
      shown,
      dropConcentration,
      autoUnlock,
      puzzleAttempt,
      propAttempt,
      lightAttempt,
      worldObjectUpsert,
      surfaceAdd,
      stanceChange,
      freedomEscape,
    } = args.reading
    if (
      !action &&
      !bonus &&
      !spendsBonus &&
      !move &&
      !moveAfter &&
      !ruling &&
      !rest &&
      !choices &&
      !loud &&
      !shown &&
      !dropConcentration &&
      !autoUnlock &&
      !puzzleAttempt &&
      !propAttempt &&
      !lightAttempt &&
      !worldObjectUpsert &&
      !surfaceAdd &&
      !stanceChange &&
      !freedomEscape
    )
      return {}
    const turn = await ports.store.getTurn({ turnId: args.turnId })
    if (!turn) throw new Error("Turn not found")
    // The move comes first: the hero stands where it took them before anything else of the turn is resolved. Those
    // whose reach it leaves may strike as it does, each by their standing order at once, and so may the hero answer
    // them. One who took the Disengage action draws no such attack.
    let characters = turn.characters as TurnCharacter[]
    const leaving: StoryBeat[] = []
    // A class's choices taken with the turn are applied as it is taken: Action Surge's use is spent, and the attack the
    // reading asked for already counts its action.
    const chose: StoryBeat[] = []
    // A hidden hero who spoke above a whisper or came out into view is hidden no more (../sheet/hiding).
    const noise = loud || shown ? heard(characters, args.characterId, !loud) : undefined
    if (noise?.text) {
      characters = noise.characters
      chose.push({ kind: "feature", by: { step: "reply", character: args.characterId }, character: args.characterId, name: loud ? "Heard" : "In the Open", text: noise.text })
    }
    // Voluntarily dropping Concentration ends the held spell and its effects immediately (SRD 5.2.1).
    const droppedConc = dropConcentration ? endConcentration(characters, args.characterId) : undefined
    if (droppedConc?.ended) {
      characters = droppedConc.characters
      const actorName = characters.find((c) => c.id === args.characterId)?.name ?? "They"
      const spellName = spellById.get(droppedConc.ended)?.name ?? droppedConc.ended
      chose.push({ kind: "feature", by: { step: "reply", character: args.characterId }, character: args.characterId, name: "Concentration Ended", text: `${actorName} ends Concentration on ${spellName}.` })
    }
    for (const key of Object.keys(choices ?? {})) {
      const applied = choiceRule(key)?.apply?.(characters as Featured[], args.characterId)
      if (!applied) continue
      characters = applied.characters as TurnCharacter[]
      if (applied.told) chose.push({ kind: "feature", by: { step: "reply", character: args.characterId }, character: args.characterId, name: applied.told.name, text: applied.told.text })
    }
    // Freedom of Movement: spend 5 ft to slip free of nonmagical Grapple/Restraint before moving.
    if (freedomEscape) {
      const freed = resolveFreedomEscape({ characters: characters as Parameters<typeof resolveFreedomEscape>[0]["characters"], actorId: args.characterId })
      if (freed.escaped) {
        characters = freed.characters as TurnCharacter[]
        for (const fact of freed.facts) {
          chose.push({ kind: "feature", by: { step: "reply", character: args.characterId }, character: args.characterId, name: "Freedom of Movement", text: fact })
        }
      }
    }
    // Voluntary Prone stance change (drop-prone costs 0 ft; standing up costs half Speed).
    if (stanceChange === "drop-prone") {
      characters = characters.map((c) => (c.id === args.characterId ? withCondition(c, { id: "prone", span: "turn" }, { acted: true, present: characters }).character : c))
      const actorName = characters.find((c) => c.id === args.characterId)?.name ?? "They"
      chose.push({ kind: "feature", by: { step: "reply", character: args.characterId }, character: args.characterId, name: "Prone", text: `${actorName} drops Prone.` })
    } else if (stanceChange === "stand") {
      const standing = characters.find((c) => c.id === args.characterId)
      const half = standing ? Math.floor((speedOf(standing) ?? 0) / 2) : 0
      if (standing && half > 0) {
        characters = characters.map((c) =>
          c.id === args.characterId ? { ...withoutCondition(c, "prone").character, movementUsed: (c.movementUsed ?? 0) + half } : c
        )
        chose.push({ kind: "feature", by: { step: "reply", character: args.characterId }, character: args.characterId, name: "Stand Up", text: `${standing.name} stands up from Prone (spending ${half} feet of movement).` })
      }
    }
    characters = afterRuling(characters, args.characterId, ruling)
    if (move) {
      const rawFloorForMove = await floorOf(ports.content, turn)
      const advForMove = rawFloorForMove ? await ports.store.getAdventure({ adventureId: turn.adventureId }) : undefined
      const floorForMove = rawFloorForMove
        ? effectiveFloor(rawFloorForMove, {
            encounterId: turn.encounterId,
            characters,
            hazards: advForMove?.hazards,
            worldObjects: advForMove?.worldObjects,
            worldState: advForMove?.worldState,
            nowSeconds: advForMove?.clock?.seconds,
          })
        : undefined
      const went = heroMove({
        characters,
        moverId: args.characterId,
        move,
        // No fight is on, as the game master read the scene: no one strikes as the hero walks off.
        fight: args.reading.fight,
        // The Disengage action, or a Bonus Action that moves without drawing them: Cunning Action's, or Tactical
        // Shift's half Speed taken with Second Wind.
        disengaged:
          action?.action === "disengage" ||
          bonusDisengages(
            characters.find((character) => character.id === args.characterId),
            bonus?.feature,
            move.feet
          ),
        floor: floorForMove,
        hazards: advForMove?.hazards,
        encounterId: turn.encounterId,
        by: { step: "reply", character: args.characterId },
        rules: args.rules,
        lighting: args.lighting,
        // One who goes to hide goes alone: nobody trails after them to the spot.
        turn: args.reading.roll?.rollType === HIDE_ROLL ? undefined : turn,
      })
      characters = went.characters
      leaving.push(...went.beats)
      if (went.hazards && JSON.stringify(went.hazards.surfaces ?? []) !== JSON.stringify(advForMove?.hazards?.surfaces ?? [])) {
        await ports.store.patchAdventure({
          adventureId: turn.adventureId,
          patch: { hazards: went.hazards, updatedAt: Date.now() },
        })
      }
      if (went.stopped) {
        await ports.store.mergeTurn({ turnId: args.turnId, appendStory: leaving, patchCharacters: diffCharacters(turn.characters as TurnCharacter[], characters), updatedAt: Date.now() })
        return { fell: true }
      }
    }
    // A Bonus Action: a feature of the hero's, or one of their spells that takes one, used by the one path an NPC's
    // takes too (./bonus-action). Those the spell may draw a reaction from answer by their standing order at once.
    const used = bonus
      ? await useBonus({
          characters,
          actorId: args.characterId,
          bonus,
          floor: async () => floorOf(ports.content, turn),
          ask: (offer) => ordered(characters.find((character) => character.id === offer.to)?.standingOrders, offer.id, offer.matters),
          d20: rollD20,
          roll: rollDie,
          by: { step: "reply", character: args.characterId },
          names: storyNames(turn.characters),
          story: turn.story,
          lighting: args.lighting,
        })
      : undefined
    if (used) characters = used.characters
    const taken = action ? takeAction(characters, args.characterId, action) : undefined
    if (taken) characters = taken.characters
    // Track Action / Bonus Action spend in combat on the turn slot.
    const spentActionInCombat = args.reading.fight !== false && !!(taken?.fact || lightAttempt?.spendsAction)
    const spentBonusInCombat = args.reading.fight !== false && !!(spendsBonus || used?.fact || used?.beats.length || lightAttempt?.spendsBonus)
    if (spentActionInCombat || spentBonusInCombat) {
      characters = characters.map((character) =>
        character.id === args.characterId
          ? { ...character, ...(spentActionInCombat ? { actionUsed: true } : {}), ...(spentBonusInCombat ? { bonusActionUsed: true } : {}) }
          : character
      )
    }
    // Move-Attack-Move for turns with no pending roll/cast/feature: execute deferred post-action movement now.
    const afterBeats: StoryBeat[] = []
    if (moveAfter && !args.reading.roll && !args.reading.cast && !args.reading.feature) {
      const floor = await floorOf(ports.content, turn)
      const afterMoved = heroMoveAfter({
        characters,
        moverId: args.characterId,
        moveAfter,
        floor,
        by: { step: "reply", character: args.characterId },
        rules: args.rules,
        lighting: args.lighting,
        turn,
      })
      characters = afterMoved.characters
      afterBeats.push(...afterMoved.beats)
      if (afterMoved.stopped) {
        const told = [...leaving, ...chose, ...(used?.beats ?? []), ...afterBeats]
        await ports.store.mergeTurn({ turnId: args.turnId, appendStory: told, patchCharacters: diffCharacters(turn.characters as TurnCharacter[], characters), updatedAt: Date.now() })
        return { fell: true }
      }
    }
    console.log("[LLM] Reading applied:", { bonus: used?.fact ?? "none", action: taken?.fact ?? "none", move: move ?? "none", moveAfter: moveAfter ?? "none", ruling: ruling?.text ?? "none" })
    // A rest is the whole party's: every hero takes it, and each one's gains are told as an entry of their own.
    // Enforce combat & recent Long Rest guards defensively here too so no host can rest in a fight or spam Long Rests.
    const restAdventure = rest ? await ports.store.getAdventure({ adventureId: turn.adventureId }) : null
    const restCooldown = restAdventure?.clock ? canStartLongRest(restAdventure.clock) : undefined
    const restGuard = rest
      ? restRefused({
          kind: rest,
          inFight: modeOf({ mode: turn.mode, characters: characters as readonly ModeCharacter[] }) === "combat",
          recentLongRest: hasLongRestBeat([turn]) || (restCooldown !== undefined && !restCooldown.allowed),
          characterName: characters.find((c) => c.id === args.characterId)?.name,
        })
      : undefined
    const effectiveRest = restGuard ? undefined : rest
    const effectiveRuling = ruling ?? restGuard
    // On a Short Rest each player chooses their own hero's Hit Point Dice as it ends (../sheet/rest `hitDiceOffered`).
    const resting = effectiveRest ? partyRest(characters, effectiveRest, rollDie, { startSeconds: restAdventure?.clock?.seconds, hitDiceToSpend: playersChooseHitDice(characters), difficulty: restAdventure?.difficulty }) : undefined
    const prevClockSeconds = restAdventure?.clock?.seconds ?? 0
    const restedClock = resting && effectiveRest ? advanceRestClock(restAdventure?.clock, effectiveRest).clock : undefined
    const restedWorldObjects =
      restedClock && restAdventure?.worldObjects
        ? advanceWorldObjectsTime(restAdventure.worldObjects, restedClock.seconds - prevClockSeconds, restedClock.seconds).state
        : undefined
    const longRestedIds =
      resting && effectiveRest === "long"
        ? new Set(characters.filter((c) => c.type === "pc" && !c.dead && c.hitPoints > 0).map((c) => c.id))
        : undefined
    const expiredOnRest = resting && longRestedIds?.size ? expireSummonsOnLongRest(resting.characters, longRestedIds) : undefined
    if (resting) characters = expiredOnRest?.characters ?? resting.characters
    const restedEntries = (resting?.rested ?? []).map((entry) => {
      const extra = (expiredOnRest?.expired ?? []).filter((item) => item.summonerId === entry.id).map((item) => item.fact)
      return extra.length ? { ...entry, facts: [...entry.facts, ...extra] } : entry
    })
    const restBeats: StoryBeat[] = restedEntries.map(({ id, facts, recovery }) => ({
      kind: "feature",
      by: { step: "reply", character: args.characterId },
      character: id,
      name: restName(effectiveRest ?? "short"),
      ...(recovery ? { recovery } : {}),
      text: facts.join(" "),
    }))
    // Instant engine-checked puzzle or interactive prop resolution (riddle, sequence, item-slot, door/chest/lever/book).
    let puzzleBeats: StoryBeat[] = []
    let puzzleHazards: HazardRuntimeState | undefined
    let puzzleWorldEffects: WorldStateEffects | undefined
    let puzzleUpdatedHeroSheet: Sheet | undefined
    if (puzzleAttempt || propAttempt) {
      const adv = await ports.store.getAdventure({ adventureId: turn.adventureId })
      if (adv && isLocalWikiAdventure(adv.settingId, adv.planId)) {
        const { artifacts } = await loadWikiAdventureRuntime(adv.settingId, adv.planId)
        const encounter = activeEncounter(artifacts.encounters[turn.encounterId], adv.worldState)
        let curHazards = adv.hazards
        if (puzzleAttempt) {
          const resolved = resolvePuzzleAttempt({
            encounterId: turn.encounterId,
            encounter,
            attempt: puzzleAttempt,
            actorId: args.characterId,
            characters: characters as unknown as HazardCharacter[],
            state: curHazards,
            d20: rollD20,
            roll: rollDie,
            by: { step: "reply", character: args.characterId },
          })
          characters = resolved.characters as unknown as TurnCharacter[]
          puzzleBeats.push(...resolved.beats)
          curHazards = resolved.state
          puzzleHazards = resolved.state
          if (resolved.worldEffects.setFlags) puzzleWorldEffects = resolved.worldEffects
          if (resolved.updatedHeroSheet) puzzleUpdatedHeroSheet = resolved.updatedHeroSheet
        }
        if (propAttempt) {
          const resolved = resolvePropAttempt({
            encounterId: turn.encounterId,
            encounter,
            attempt: propAttempt,
            actorId: args.characterId,
            characters: characters as unknown as HazardCharacter[],
            state: curHazards,
            d20: rollD20,
            roll: rollDie,
            by: { step: "reply", character: args.characterId },
          })
          characters = resolved.characters as unknown as TurnCharacter[]
          puzzleBeats.push(...resolved.beats)
          puzzleHazards = resolved.state
          if (resolved.worldEffects.setFlags) {
            puzzleWorldEffects = { setFlags: { ...(puzzleWorldEffects?.setFlags ?? {}), ...resolved.worldEffects.setFlags } }
          }
          if (resolved.updatedHeroSheet) puzzleUpdatedHeroSheet = resolved.updatedHeroSheet
        }
      }
    }
    // Resolve mundane/object light interaction against persisted worldObjects.
    let lightBeats: StoryBeat[] = []
    let lightWorldObjects: WorldObjectsState | undefined
    if (lightAttempt) {
      const advForLight = restAdventure ?? (await ports.store.getAdventure({ adventureId: turn.adventureId }))
      const actorForLight = characters.find((c) => c.id === args.characterId)
      if (actorForLight) {
        const resolvedLight = resolveLightAttempt({
          encounterId: turn.encounterId,
          actor: {
            id: actorForLight.id,
            name: actorForLight.name,
            sheet: actorForLight.sheet,
            position: actorForLight.position,
          },
          worldObjects: restedWorldObjects ?? advForLight?.worldObjects,
          attempt: lightAttempt,
          by: { step: "reply", character: args.characterId },
        })
        lightWorldObjects = resolvedLight.worldObjects
        lightBeats = [resolvedLight.beat]
      }
    }
    const traversalPersist = Boolean(worldObjectUpsert || surfaceAdd)
    if (!used?.beats.length && !taken?.fact && !move && !afterBeats.length && !spendsBonus && !effectiveRuling && !resting && !choices && !noise?.text && !droppedConc?.ended && !autoUnlock && !puzzleBeats.length && !lightBeats.length && !chose.length && !traversalPersist) return {}
    // What the rules of space would not allow is told as an entry of its own, so the story does not keep an attack that was never made.
    const ruled: StoryBeat[] = effectiveRuling ? [{ kind: "feature", by: { step: "reply", character: args.characterId }, character: args.characterId, name: effectiveRuling.name, text: ruling?.told ?? effectiveRuling.text }] : []
    const unlocked: StoryBeat[] = autoUnlock ? [autoUnlock.beat] : []
    const feature: StoryBeat[] = used?.beats ?? []
    const told = [...leaving, ...chose, ...feature, ...afterBeats, ...ruled, ...unlocked, ...puzzleBeats, ...lightBeats, ...restBeats]
    // Merged, never written whole, so a beat another hero committed meanwhile is kept (../story/merge-turn).
    await ports.store.mergeTurn({ turnId: args.turnId, appendStory: told, patchCharacters: diffCharacters(turn.characters as TurnCharacter[], characters), updatedAt: Date.now() })
    let nextWorldObjects = lightWorldObjects ?? restedWorldObjects
    let extraHazards: HazardRuntimeState | undefined
    if (traversalPersist) {
      const advForTrav = restAdventure ?? (await ports.store.getAdventure({ adventureId: turn.adventureId }))
      if (worldObjectUpsert) {
        nextWorldObjects = upsertWorldObject(nextWorldObjects ?? advForTrav?.worldObjects, worldObjectUpsert)
      }
      if (surfaceAdd) {
        const norm = normalizeHazardState(puzzleHazards ?? autoUnlock?.state ?? advForTrav?.hazards)
        extraHazards = {
          ...norm,
          surfaces: [...(norm.surfaces ?? []).filter((s) => s.id !== surfaceAdd.id), surfaceAdd],
        }
      }
    }
    if (autoUnlock || puzzleHazards || extraHazards || restedClock || nextWorldObjects) {
      const adv = autoUnlock || puzzleHazards ? await ports.store.getAdventure({ adventureId: turn.adventureId }) : restAdventure
      const worldEffects = puzzleWorldEffects ?? autoUnlock?.worldEffects
      const nextWorld = worldEffects ? applyWorldEffects(adv?.worldState, worldEffects) : undefined
      const nextHazards = extraHazards ?? puzzleHazards ?? autoUnlock?.state
      await ports.store.patchAdventure({
        adventureId: turn.adventureId,
        patch: {
          ...(nextHazards ? { hazards: nextHazards } : {}),
          ...(nextWorld ? { worldState: nextWorld } : {}),
          ...(restedClock ? { clock: restedClock } : {}),
          ...(nextWorldObjects ? { worldObjects: nextWorldObjects } : {}),
          updatedAt: Date.now(),
        },
      })
    }
    if (puzzleUpdatedHeroSheet) {
      await ports.store.keepHero({ adventureId: turn.adventureId, characterId: args.characterId, sheet: puzzleUpdatedHeroSheet })
    }
    return {}
  }
  return { readTurnReply, applyReading }
}
