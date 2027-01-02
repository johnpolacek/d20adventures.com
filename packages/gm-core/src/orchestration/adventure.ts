import { BORINA, findReadingPayer, paidReading } from "../story/road"
import { activeEncounter } from "../wiki-adventures/active-encounter"
import { assertGearControl, assertPlayerCharacterControl, createAdventureAccess } from "../access"
import type { AdventureRecord, GmPorts, Store, TurnLocks } from "../ports"
import { createAdventureFirstTurnService } from "../services/adventure-first-turn-service"
import { createAdventureRollResultService, getEncounterInstructionsFromPlan } from "../services/adventure-roll-result-service"
import { createAdventureTurnReplyService } from "../services/adventure-turn-reply-service"
import { createLegendaryActionService } from "../services/legendary-action-service"
import { createStrangerService } from "../services/stranger-service"
import { takeStep } from "../services/hero-step"
import { createNarrativeGenerationService, type WrittenReply } from "../services/narrative-generation-service"
import { characterKey, createNpcTurnService } from "../services/npc-turn-service"
import { primaryReadingOf, readingStartsCombat } from "../services/roll-requirement-service"
import { canActInTurn, canCommandSummon, enterCombat, hadCombatBeat, harmedOther, inCombat, isOpenSpotlight, isParallelExploration, type ReplyTarget, reopenNpcs, type SpotlightMode } from "../sheet/encounter-mode"
import { rollInitiative, surprisedByAmbush } from "../sheet/initiative"
import {
  attuneItem,
  equipArmor,
  equipWeapon,
  type InventoryAction,
  inventoryActionSchema,
  toggleShield,
  transferBetweenHeroAndPack,
  unattuneItem,
  unequipWeapon,
} from "../sheet/inventory"
import { coatWeapon, resolveWeaponPoison } from "../sheet/poisons"
import { withReadyWeapon } from "../sheet/attack"
import { resolveCrimeResponse } from "../sheet/crime"
import { deriveSheet } from "../sheet/derive"
import { isPartyWiped, recordHonourWipe, resolveDeathRules } from "../sheet/difficulty"
import { floorOf } from "../sheet/drift"
import type { EncounterHazards } from "../sheet/hazards-state"
import { applyHaggleRoll, buyItem, haggleNatural, merchantRefusal, sellItem, type TradeAction, tradeActionSchema } from "../sheet/merchants"
import { influenceRollMode } from "../story/world-state"
import { npcReplay, placesOf } from "../story/replay"
import { sameSetPredicate, sceneTurnsOf } from "../story/scene-state"
import type { LevelUpChoices } from "../sheet/level-up"
import { inFight } from "../sheet/level-owed"
import { levelOwed, takeLevel } from "../sheet/milestone"
import { reactionGuardMessage } from "../sheet/reaction-state"
import { standingOrdersSchema } from "../sheet/reactions"
import type { StandingOrders } from "../sheet/turn-effect"
import { type Focus, focusWays, isFocusGathering, startFocus } from "../sheet/focus"
import { slotOf, withSlot } from "../sheet/turn-slot"
import { type StepCommand, stepCommandSchema, stepOf } from "../sheet/step"
import { effectiveFloor } from "../sheet/traversal"
import { applyOfferedRestSpells, spendOfferedHitDice } from "../sheet/rest"
import { resolveSummonCommand, type SummonCommand, summonCommandSchema } from "../sheet/summoned"
import { spendOnThrow } from "../sheet/heroic-inspiration"
import { type AppliedRollAssist, applyRollAssist, availableRollAssists, removeRollAssist } from "../sheet/roll-assist"
import type { StoryBeat, WayPick } from "../story/beats"
import { type CrimeCommand, crimeCommandSchema } from "../story/crime-state"
import { diffCharacters } from "../story/merge-turn"
import { namesHeard, unheardNote } from "../story/names"
import { storyProse, withoutCastEffect, withShortWalk } from "../story/turn"
import type { Lighting } from "../sheet/sight"
import type { TurnCharacter } from "../types/adventure"
import { rollD20, rollDie } from "../utils/game-utils"
import type { RequiredCast, RequiredFeature, RequiredRoll, RollRequirement } from "../validations/roll-requirement-schema"

export function createAdventure(ports: GmPorts) {
  const { assertAdventureAccessByTurn } = createAdventureAccess(ports)
  const { buildFirstTurnSetup } = createAdventureFirstTurnService(ports)
  const { resolvePlayerRollNarrativeAndCharacters } = createAdventureRollResultService(ports)
  const { readTurnReply, applyReading } = createAdventureTurnReplyService(ports)
  const { processNpcTurnsAfterCurrent, processScopedNpcAnswer, scopedNpcsFor } = createNpcTurnService(ports)
  const { writeReply } = createNarrativeGenerationService(ports)
  const { afterHeroTurn } = createLegendaryActionService(ports)
  const { noticeStrangers } = createStrangerService(ports)
  const loadAdventurePlanForRuntime = ports.content.loadPlan.bind(ports.content)
  const encounterFor = async (
    settingId: string,
    planId: string,
    encounterId: string,
    world?: import("../story/world-state").WorldState
  ): Promise<{ lighting?: Lighting; encounter?: EncounterHazards; judged?: boolean; sameScene?: (encounterId: string) => boolean; placeOf?: (encounterId: string) => string | undefined }> => {
    if (!ports.content.isWikiAdventure(settingId, planId)) return {}
    const runtime = await ports.content.loadWikiRuntime(settingId, planId).catch(() => undefined)
    const enc = runtime?.artifacts.encounters[encounterId]
    return {
      lighting: enc?.lighting,
      encounter: enc && activeEncounter(enc, world),
      judged: !!enc?.judge,
      sameScene: runtime ? sameSetPredicate(runtime.artifacts.encounters, encounterId) : undefined,
      placeOf: runtime && placesOf(runtime.artifacts),
    }
  }
  const encounterLighting = async (settingId: string, planId: string, encounterId: string): Promise<Lighting | undefined> =>
    (await encounterFor(settingId, planId, encounterId)).lighting

  // A release that lets go once, however often it is called.
  const once = (release: () => void) => {
    let done = false
    return () => {
      if (done) return
      done = true
      release()
    }
  }
  // The turn's commit: alone among the turn's writes on a host running parallel exploration (../ports `TurnLocks`).
  const commit = <T>(turnId: string, fn: () => Promise<T>) => (ports.locks ? ports.locks.commit(turnId, fn) : fn())
  // Saves gear or coin that changed hands, all of it or none, and only while what it was worked out from still stands.
  const saveGear = async (gear: Parameters<Store["commitGear"]>[0]): Promise<{ ok: true } | { ok: false; reason: string }> =>
    (await commit(gear.turnId, () => ports.store.commitGear(gear))) ? { ok: true } : { ok: false, reason: "Something changed while you were busy. Try again." }
  const gearOver = (adventure: AdventureRecord) => adventure.status === "completed" || adventure.endedAt !== undefined
  // The host's locks when this turn runs heroes' beats side by side, and none otherwise.
  const parallelLocks = (turn: { mode?: "exploration" | "combat"; characters: readonly unknown[] }, spotlight: SpotlightMode | undefined) =>
    ports.locks && isParallelExploration(turn as Parameters<typeof isParallelExploration>[0], spotlight) ? ports.locks : undefined
  const tagged = (beats: readonly StoryBeat[], focusId: string | undefined): StoryBeat[] => (focusId ? beats.map((b) => ({ ...b, by: { ...b.by, focus: focusId } })) : [...beats])

  // Switches an exploration turn into combat and rolls fresh initiative when blades come out. Merged, never written
  // whole, so another hero's beat committed meanwhile is kept.
  async function startCombatIfNeeded(turnId: string, instigatorId?: string): Promise<boolean> {
    const latest = await ports.store.getTurn({ turnId })
    if (!latest || inCombat(latest)) return false
    const ambush = surprisedByAmbush(latest.characters as TurnCharacter[], instigatorId)
    const started = enterCombat(
      latest.characters as TurnCharacter[],
      (c, ctx) => rollInitiative(c, rollD20(), rollD20(), ctx),
      undefined,
      { surprised: ambush }
    )
    await ports.store.mergeTurn({ turnId, mode: started.mode, patchCharacters: diffCharacters(latest.characters as TurnCharacter[], started.characters), updatedAt: Date.now() })
    return true
  }

  // After a hero completes a beat: a focus moment has pulled them in, and in an Open Spotlight exploration beat that
  // started no fight, the NPCs are ready to answer it. The other heroes keep their own beats this round. In parallel
  // exploration each beat was answered as it was taken, so no NPC is readied, and a focus moment pulls in only a hero
  // whose beat began in it or reached it (`inFocus`): one that began elsewhere before it started is not.
  async function beatDone(turnId: string, characterId: string, spotlight: SpotlightMode | undefined, inFocus = true): Promise<void> {
    // Where the hero now stands, one they have never met may notice them, or be noticed (../sheet/strangers).
    await noticeStrangers(turnId)
    const latest = await ports.store.getTurn({ turnId })
    if (!latest) return
    const parallel = !!parallelLocks(latest, spotlight)
    const open = isOpenSpotlight(latest, spotlight)
    const pull = !!latest.focus && (!parallel || inFocus)
    const characters = latest.characters as TurnCharacter[]
    const reopened = open && !parallel ? diffCharacters(characters, reopenNpcs(characters)) : []
    if (!reopened.length && !pull) return
    await ports.store.mergeTurn({ turnId, patchCharacters: reopened, ...(pull ? { focus: { pullIn: characterId } } : {}), updatedAt: Date.now() })
  }

  // A hero who speaks to or acts on an NPC, a hotspot or a way out the encounter marks `focus` starts a focus moment
  // that pulls the whole party in (../sheet/focus): one they clicked, or an NPC their beats speak to or act on. Returns
  // the focus moment the beat started or reached, if any.
  async function focusOnTarget(
    turn: { _id: string; encounterId: string; focus?: Focus; characters: readonly { id: string; type: string; name?: string }[] },
    adventure: { settingId: string; planId: string },
    characterId: string,
    target: ReplyTarget | undefined,
    story: readonly StoryBeat[]
  ): Promise<string | undefined> {
    if (!ports.content.isWikiAdventure(adventure.settingId, adventure.planId)) return undefined
    const { artifacts } = await ports.content.loadWikiRuntime(adventure.settingId, adventure.planId)
    const encounter = artifacts.encounters[turn.encounterId]
    if (!encounter) return undefined
    const spot = target && target.kind !== "npc" ? encounter.hotspots?.find((h) => h.id === target.id) : undefined
    const spotFocus = !!spot && (!!spot.focus || (spot.kind === "exit" && focusWays(encounter.transitions, encounter).some((way) => way.toEncounterId === spot.to && way.focus)))
    const focusNpcs = new Set(encounter.npcRefs.filter((ref) => ref.focus).map((ref) => ref.id))
    const addressed = story.flatMap((beat) => (beat.kind === "line" && beat.to ? [beat.to] : beat.kind === "action" && beat.target ? [beat.target] : []))
    const npcId = [target?.kind === "npc" ? target.id : undefined, ...addressed].find((id): id is string => !!id && focusNpcs.has(id))
    const npc = npcId ? turn.characters.find((c) => c.id === npcId && c.type === "npc") : undefined
    const next = spotFocus && target ? target : npc ? { id: npc.id, kind: "npc" as const, label: npc.name ?? npc.id } : undefined
    if (!next) return undefined
    if (turn.focus?.id === next.id) return next.id
    // Turning from one focus to another, as from Barok to Larya in one confrontation, keeps the party drawn in.
    const started = startFocus(next, characterId)
    await ports.store.mergeTurn({ turnId: turn._id, focus: { set: turn.focus ? { ...started, pulled: [...new Set([...turn.focus.pulled, characterId])] } : started }, updatedAt: Date.now() })
    return next.id
  }

  // The keys a beat holds in parallel exploration (../ports `TurnLocks`): its hero, what it was clicked on, and every
  // character its beats and its reading name by id. A rest is the whole party's.
  function beatKeys(characters: readonly { id: string; type: string }[], heroId: string, target: ReplyTarget | undefined, beats: readonly StoryBeat[], reading?: unknown): string[] {
    const ids = new Set(characters.map((c) => c.id))
    const keys = new Set([characterKey(heroId)])
    if (target) keys.add(target.kind === "npc" ? characterKey(target.id) : `${target.kind}:${target.id}`)
    for (const beat of beats) {
      for (const id of [beat.kind === "line" ? beat.to : undefined, beat.kind === "action" ? beat.target : undefined]) if (id && ids.has(id)) keys.add(characterKey(id))
    }
    // The reading's structured fields name characters by id: a target, the targets of a spell, where a move goes.
    const walk = (value: unknown, depth: number) => {
      if (depth > 6 || value === null || value === undefined) return
      if (typeof value === "string") {
        if (ids.has(value)) keys.add(characterKey(value))
      } else if (Array.isArray(value)) for (const item of value) walk(item, depth + 1)
      else if (typeof value === "object") for (const item of Object.values(value)) walk(item, depth + 1)
    }
    walk(reading, 0)
    if (reading && typeof reading === "object" && "rest" in reading && reading.rest) for (const c of characters) if (c.type === "pc") keys.add(characterKey(c.id))
    return [...keys]
  }

  // After a hero's beat: the NPCs answer it. In one lane, every NPC and AI companion up to the next hero plays. In
  // parallel exploration only the NPCs this beat names, or its one lead, answer it, holding their keys (`hold`), which
  // it lets go once they have.
  async function answerBeat(turnId: string, heroId: string, focusId: string | undefined, hold?: { locks: TurnLocks; keys: string[]; release: () => void }, clicked?: ReplyTarget) {
    if (ports.npcTurnsPerCall !== undefined) return
    if (!hold) {
      await processNpcTurnsAfterCurrent(turnId)
      return
    }
    const npcIds = await scopedNpcsFor(turnId, heroId, clicked?.kind === "npc" ? clicked.id : undefined, clicked?.kind)
    const missing = npcIds.map(characterKey).filter((key) => !hold.keys.includes(key))
    let release = hold.release
    if (missing.length) {
      // Never wait for a key while holding one: let all go, then take the whole set at once.
      release()
      release = once(await hold.locks.acquire([...hold.keys, ...missing]))
    }
    try {
      await processScopedNpcAnswer({ turnId, heroId, npcIds, focusId })
    } finally {
      release()
    }
  }

  // A beat on a turn that moved on while its hero's words were being read is not written: the round ended, the scene
  // changed, or combat broke out. The hero keeps their beat and the player their words.
  async function liveFor(turnId: string, adventureId: string, heroId: string, phase: "pending" | "awaiting_roll", wasCombat: boolean) {
    const latest = await ports.store.getTurn({ turnId })
    const live = await ports.store.getAdventure({ adventureId })
    const hero = (latest?.characters as TurnCharacter[] | undefined)?.find((c) => c.id === heroId)
    const current = (live as { currentTurnId?: string } | null)?.currentTurnId
    if (!latest || !live || (current !== undefined && current !== turnId) || !hero || slotOf(hero).phase !== phase) throw new Error("The party moved on from this scene before this action ran.")
    if (phase === "pending" && inCombat(latest) && !wasCombat) throw new Error("Combat broke out. Your draft is still here.")
    return latest
  }

  // `story` is the reply as the hero's beats, from writeReply. The player's own words go before it. It may be given
  // still in writing: the game master reads the player's own words for the roll, so the two calls run at once, about
  // 3 seconds sooner a reply. Only a reply with no words of the player's waits for the beats to read.
  //
  // In parallel exploration (../ports `TurnLocks`) the beat is taken in phases: the model reads and writes it holding
  // nothing, then its keys are held while it is written in the turn's commit and answered by its NPCs.
  async function processTurnReply({
    turnId,
    characterId,
    originalPlayerInput,
    story: writing,
    target,
    pick,
  }: {
    turnId: string
    characterId: string
    originalPlayerInput?: string
    story: StoryBeat[] | WrittenReply | Promise<StoryBeat[] | WrittenReply>
    target?: ReplyTarget
    // The way on the player clicked in a judged scene (../services/way-offer), which the caller has checked.
    pick?: WayPick
  }) {
    const userId = await ports.identity()
    if (!userId) {
      console.error("[processTurnReply] Unauthorized access attempt.")
      throw new Error("Unauthorized")
    }

    const { turn, adventure } = await assertAdventureAccessByTurn(userId, turnId)

    const characterPerformingAction = assertPlayerCharacterControl(userId, turn, characterId)
    const locks = parallelLocks(turn, adventure.spotlight)
    // A focus moment going as the beat began, or still gathering the party in: the beat is part of it.
    const focusAtStart = turn.focus?.id
    const gathering = isFocusGathering(turn.focus, turn.characters as TurnCharacter[])
    const reply = Promise.resolve(writing).then((given): WrittenReply => (Array.isArray(given) ? { beats: given } : given))
    // Where the words leave the hero, for the read to walk them there. A reply that failed to write fails below.
    const ends = reply.then((given) => given.ends, () => undefined)
    const read = (narrativeAction: string) => readTurnReply({ turn, adventure, characterPerformingAction, narrativeAction, originalPlayerInput, target, ends })
    const [{ beats: written }, reading] = await Promise.all([reply, originalPlayerInput?.trim() ? read(originalPlayerInput) : reply.then(({ beats }) => read(storyProse(beats)))])
    // Movement and speech are read in parallel. Keep an explicit addressee, even when the
    // hero walks to one person and speaks to another.
    const story = reading.approached && !written.some((b) => (b.kind === "line" && b.to) || (b.kind === "action" && b.target))
      ? written.map((b) => {
          if (b.kind === "line" && b.speaker === characterId) return { ...b, to: reading.approached }
          if (b.kind === "action" && b.actor === characterId && b.pace) return { ...b, target: reading.approached }
          return b
        })
      : written
    const primary = primaryReadingOf(reading)
    // Pre-attempt refusal (`revise: true`): explicit/conditional route blocked, needs Dash while wanting to attack,
    // or Action already spent — NEVER silently substitute another route, NEVER spend movement or resources, and NEVER
    // end the hero's turn! Post a private advisory beat so the player sees the explanation + alternatives and can revise.
    if (primary.kind === "ruling" && primary.ruling.revise) {
      const hasInlineAlt = primary.ruling.text.includes("Alternative:")
      const altSuffix = !hasInlineAlt && primary.ruling.alternatives?.length ? ` Alternatives: ${primary.ruling.alternatives.join(" · ")}.` : ""
      const advisory: StoryBeat = {
        kind: "feature",
        private: true,
        by: { step: "reply", character: characterId },
        character: characterId,
        name: primary.ruling.name,
        text: `${primary.ruling.text}${altSuffix}`,
      }
      await commit(turnId, async () => {
        await ports.store.mergeTurn({
          turnId,
          appendStory: [advisory],
          updatedAt: Date.now(),
        })
      })
      return {
        rollRequired: null,
        revised: {
          name: primary.ruling.name,
          text: primary.ruling.text,
          ...(primary.ruling.alternatives?.length ? { alternatives: primary.ruling.alternatives } : {}),
        },
      }
    }
    // When the engine refuses the hero's action (e.g. Out Of Reach, Out Of Range, Action Already Used), drop the
    // parallel writeReply action prose that narrated the refused strike/cast as happening — keep spoken lines and let
    // the ruling beat tell what happened instead of contradicting it. If the hero still moved before coming up short,
    // record a brief factual move beat so their movement is visible in the story.
    // Keep writeReply action prose on informational hazard notices (where the hero genuinely inspected/approached an
    // already-spotted trap, secret, or unlocked door) while stripping contradicted action prose on refused strikes/casts.
    const keepActionRulings = new Set(["Trap Already Spotted", "Trap Already Inert", "Secret Already Found", "Already Unlocked", "Already Open", "Still Hidden"])
    // A turn a spell rules (Fear's flight) is never the one the player wrote: Vesper, Frightened, was told as loosing an
    // arrow and then as fleeing.
    const stripActionForRuling = reading.ruledTurn || (primary.kind === "ruling" && !keepActionRulings.has(primary.ruling.name))
    const movedShort: StoryBeat[] =
      stripActionForRuling && primary.kind === "ruling" && reading.move && reading.move.feet > 0
        ? [
            {
              kind: "action",
              by: { step: "reply", character: characterId },
              actor: characterId,
              text:
                primary.ruling.name === "Out Of Reach" || primary.ruling.name === "Out Of Range"
                  ? `${characterPerformingAction.name} moves ${reading.move.feet} ${reading.move.feet === 1 ? "foot" : "feet"} forward, coming up short.`
                  : `${characterPerformingAction.name} moves ${reading.move.feet} ${reading.move.feet === 1 ? "foot" : "feet"}.`,
            },
          ]
        : []
    const told = stripActionForRuling ? [...story.filter((b) => b.kind !== "action"), ...movedShort] : primary.kind === "cast" ? withoutCastEffect(story, characterId) : story
    // The words are written beside the reading, and may pick another of several foes than the attack goes to.
    const aimedAt = primary.kind === "roll" && primary.roll && "attack" in primary.roll ? primary.roll.attack?.target : undefined
    const foe = (id?: string) => !!id && id !== aimedAt && turn.characters.some((c) => c.id === id && c.type === "npc")
    const aimed = aimedAt ? told.map((beat) => (beat.kind === "action" && beat.actor === characterId && foe(beat.target) ? { ...beat, target: aimedAt } : beat)) : told
    const visibleStory = reading.short && !stripActionForRuling ? withShortWalk(aimed, characterPerformingAction, reading.short) : aimed
    const by = { step: "reply" as const, character: characterId }
    // Preserve departure choices ("gate", "river", "row") and explicit "stay" even when the hero also casts a spell or
    // rolls a check; only refused actions drop roadAction, and paid card readings stay plain non-combat turns.
    const isNonReadingRoadAction =
      reading.roadAction === "gate" || reading.roadAction === "river" || reading.roadAction === "row" || reading.roadAction === "stay"
    const choice = primary.kind === "none" ? reading.roadAction : primary.kind !== "ruling" && isNonReadingRoadAction ? reading.roadAction : undefined
    const readingPayer = paidReading(choice) ? findReadingPayer(characterId, turn.characters as TurnCharacter[], adventure.partyPack) : undefined
    const refused = paidReading(choice) && !readingPayer
    const roadAction = refused ? "stay" : choice
    const readingText = refused
      ? "There is not enough silver for a reading."
      : readingPayer?.source === "party-pack"
        ? `One silver piece from the Party Pack pays Borina for ${characterPerformingAction.name}'s reading.`
        : readingPayer?.source === "companion"
          ? `${readingPayer.payerName} pays Borina one silver piece for ${characterPerformingAction.name}'s reading.`
          : `${characterPerformingAction.name} pays Borina one silver piece.`
    const replyBeats: StoryBeat[] = [
      ...(originalPlayerInput || roadAction ? [{ kind: "reply" as const, by, character: characterId, text: originalPlayerInput || storyProse(story), ...(roadAction ? { roadAction } : {}), ...(pick ? { pick } : {}) }] : []),
      ...(refused ? [] : paidReading(roadAction) ? visibleStory.map(b => {
        if (b.kind === "line" && b.speaker === characterId && !b.to) return { ...b, to: BORINA }
        if (b.kind === "action" && b.actor === characterId && !b.target) return { ...b, target: BORINA }
        return b
      }) : visibleStory),
      ...(refused || paidReading(roadAction) ? [{
        kind: "feature" as const, by, character: characterId, name: "Card reading",
        text: readingText,
      }] : []),
    ]
    // With `playerDeath: false` (or Story difficulty) a blow the hero draws as they move leaves them Stable instead of dead.
    const rules = resolveDeathRules((await loadAdventurePlanForRuntime(adventure.settingId, adventure.planId))?.playerDeath, adventure.difficulty)
    const lighting = await encounterLighting(adventure.settingId, adventure.planId, turn.encounterId)
    const keys = locks ? beatKeys(turn.characters as TurnCharacter[], characterId, target, visibleStory, reading) : []
    const hold = locks ? { locks, keys, release: once(await locks.acquire(keys)) } : undefined
    // The reply's own write: checked against the turn as it now stands, its focus moment, then the reply and what it
    // did beside any roll (`after`).
    const write = (after: (at: { inFocus: boolean }) => Promise<{ fell?: true }>) =>
      commit(turnId, async () => {
        const latest = locks ? await liveFor(turnId, turn.adventureId, characterId, "pending", inCombat(turn)) : turn
        const reached = await focusOnTarget(latest, adventure, characterId, target, story)
        const focusId = locks ? (reached ?? (gathering ? focusAtStart : undefined)) : undefined
        const inFocus = !!focusAtStart || !!reached
        await ports.store.submitReply({
          turnId,
          characterId,
          story: tagged(replyBeats, focusId),
          // The target the reply was clicked on rides with the roll, so the hosted GM queues the roll on its lane. A
          // spell or feature with no throw is owed as a roll is, so the hero's turn is not spent until it resolves.
          rollRequirement:
            primary.kind === "roll" ? (target && primary.roll ? { ...primary.roll, target } : primary.roll) : primary.kind === "cast" ? primary.cast : primary.kind === "feature" ? primary.feature : undefined,
        })
        const lastReady = [...replyBeats]
          .reverse()
          .find((b): b is Extract<StoryBeat, { kind: "action" }> => b.kind === "action" && b.actor === characterId && !!b.ready)?.ready
        if (lastReady) {
          // Only the weapon is written: `latest` was read before the reply, and has no roll owed on it.
          const hero = (latest.characters as TurnCharacter[]).find((c) => c.id === characterId)
          if (hero) {
            const readied = withReadyWeapon(hero, lastReady)
            if (readied.armedWeapon !== hero.armedWeapon) {
              await ports.store.mergeTurn({ turnId, patchCharacters: diffCharacters([hero], [readied]), updatedAt: Date.now() })
            }
          }
        }
        if (!inCombat(latest) && readingStartsCombat(reading)) await startCombatIfNeeded(turnId, characterId)
        const done = await after({ inFocus })
        return { ...done, focusId, inFocus }
      })

    try {
      switch (primary.kind) {
        case "roll": {
          const { fell, focusId } = await write(async ({ inFocus }) => {
            // A Bonus Action used beside the roll is applied now, before the die is thrown. A hero dropped as they moved
            // throws nothing: their turn is over, and the others play on.
            const applied = await applyReading({ turnId, characterId, reading, rules, lighting })
            // A fall ends the hero's turn: a Legendary creature may act on it (../sheet/legendary-actions).
            if (applied.fell) {
              await afterHeroTurn(turnId, characterId)
              await beatDone(turnId, characterId, adventure.spotlight, inFocus)
            }
            return applied
          })
          if (fell) await answerBeat(turnId, characterId, focusId, hold, target)
          ports.narration.afterTurn(turnId)
          return { rollRequired: fell ? null : primary.roll }
        }
        case "cast":
        case "feature": {
          const quiet = primary.kind === "cast" ? primary.cast : primary.feature
          const { fell, focusId, inFocus } = await write(() => applyReading({ turnId, characterId, reading, rules, lighting }))
          // A spell or a feature that asks for no throw is resolved now: the engine rolls it, and the GM tells it.
          if (!fell) await resolveCast({ turnId, characterId, cast: quiet, focusId })
          // What the turn still holds for the hero once the cast is resolved, such as a Hide taken with Cunning Action: the
          // hero throws it next, and the others wait on it.
          const owed = await commit(turnId, async () => {
            const after = !fell ? await ports.store.getTurn({ turnId }) : undefined
            const left = (after?.characters as TurnCharacter[] | undefined)?.find((entry) => entry.id === characterId)?.rollRequired ?? null
            // A cast it resolved has had its Legendary Actions taken with the roll's outcome; a fall while moving has not.
            if (fell) await afterHeroTurn(turnId, characterId)
            if (!left) await beatDone(turnId, characterId, adventure.spotlight, inFocus)
            return left
          })
          if (!owed) await answerBeat(turnId, characterId, focusId, hold, target)
          ports.narration.afterTurn(turnId)
          return { rollRequired: owed }
        }
        case "action":
        case "rest":
        case "ruling":
        case "none": {
          const { focusId } = await write(async ({ inFocus }) => {
            // An action with no roll (Dodge, Help) is the hero's whole turn: what it leaves is written before anyone else acts.
            await applyReading({ turnId, characterId, reading, rules, lighting })
            await afterHeroTurn(turnId, characterId)
            await beatDone(turnId, characterId, adventure.spotlight, inFocus)
            return {}
          })
          await answerBeat(turnId, characterId, focusId, hold, target)
          ports.narration.afterTurn(turnId)
          return { rollRequired: null }
        }
      }
    } finally {
      hold?.release()
    }
  }

  // A player's reply in their own words: written into the story as their hero's beats, then taken as the hero's turn.
  async function processPlayerReply({ turnId, characterId, playerInput, target }: { turnId: string; characterId: string; playerInput: string; target?: ReplyTarget }) {
    const userId = await ports.identity()
    if (!userId) throw new Error("Unauthorized")
    const { turn, adventure } = await assertAdventureAccessByTurn(userId, turnId)
    const character = assertPlayerCharacterControl(userId, turn, characterId) as TurnCharacter
    const plan = await ports.content.loadPlan(adventure.settingId, adventure.planId).catch(() => undefined)
    const unheard = plan?.strangers ? unheardNote(namesHeard(adventure.knowledge, turn), character, turn.characters as TurnCharacter[]) : undefined
    const { judged } = await encounterFor(adventure.settingId, adventure.planId, turn.encounterId)
    const story = writeReply({ character, playerInput, turn: { ...turn, characters: turn.characters as TurnCharacter[] }, target, judged, ...(unheard ? { unheard } : {}) })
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
            ...(await writeReply({ character: hero, playerInput: payload.playerInput, turn: payload.turn })).beats,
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

  // A spell cast that takes no d20 of the caster's: resolved as the reply is read, with the turn as it then stands. The
  // GM tells it holding no commit, and what it did is merged into the turn: its beats, and the characters it changed.
  async function resolveCast({ turnId, characterId, cast, focusId }: { turnId: string; characterId: string; cast: RequiredCast | RequiredFeature; focusId?: string }) {
    const turn = await ports.store.getTurn({ turnId })
    if (!turn) throw new Error("Turn not found")
    const adventure = await ports.store.getAdventure({ adventureId: turn.adventureId })
    if (!adventure) throw new Error("Adventure not found")
    const character = (turn.characters as TurnCharacter[]).find((entry) => entry.id === characterId)
    if (!character) throw new Error("Character not found")
    const plan = await loadAdventurePlanForRuntime(adventure.settingId, adventure.planId)
    if (!plan || !Array.isArray(plan.sections)) throw new Error("Adventure plan not found or invalid")
    const allTurns = await ports.store.getTurns({ adventureId: turn.adventureId })
    const { lighting, encounter, sameScene } = await encounterFor(adventure.settingId, adventure.planId, turn.encounterId, adventure.worldState)
    const resolution = await resolvePlayerRollNarrativeAndCharacters({
      turn: {
        _id: turn._id,
        encounterId: turn.encounterId,
        title: turn.title,
        story: turn.story,
        characters: turn.characters as TurnCharacter[],
        adventureId: turn.adventureId,
        order: turn.order,
        mode: turn.mode,
        isFinalEncounter: turn.isFinalEncounter,
        sceneFacts: turn.sceneFacts,
        drift: turn.drift,
      },
      sceneTurns: sceneTurnsOf(allTurns, turn, sameScene),
      character: { ...character, rollRequired: cast },
      characterId,
      encounterInstructions: getEncounterInstructionsFromPlan(plan, turn.encounterId),
      playerDeath: resolveDeathRules(plan.playerDeath, adventure.difficulty).playerDeath,
      premise: plan.premise,
      knowledge: adventure.knowledge,
      strangers: plan.strangers,
      lighting,
      encounter,
      hazards: adventure.hazards,
      crime: adventure.crime,
      worldState: adventure.worldState,
      worldObjects: adventure.worldObjects,
      nowSeconds: adventure.clock?.seconds,
    })
    const newBeats = resolution.story.slice(turn.story.length)
    await commit(turnId, async () => {
      await ports.store.mergeTurn({ turnId, appendStory: tagged(newBeats, focusId), patchCharacters: diffCharacters(turn.characters as TurnCharacter[], resolution.characters), updatedAt: Date.now() })
      if (resolution.hazards || resolution.crime || resolution.worldState || resolution.worldObjects) {
        await ports.store.patchAdventure({
          adventureId: turn.adventureId,
          patch: {
            ...(resolution.hazards ? { hazards: resolution.hazards } : {}),
            ...(resolution.crime ? { crime: resolution.crime } : {}),
            ...(resolution.worldState ? { worldState: resolution.worldState } : {}),
            ...(resolution.worldObjects ? { worldObjects: resolution.worldObjects } : {}),
            updatedAt: Date.now(),
          },
        })
      }
      if (!inCombat(turn) && (hadCombatBeat(newBeats) || harmedOther(turn.characters as TurnCharacter[], resolution.characters, characterId))) {
        await startCombatIfNeeded(turnId, characterId)
      }
    })
    if (resolution.updatedHeroSheet) {
      await ports.store.keepHero({ adventureId: turn.adventureId, characterId, sheet: resolution.updatedHeroSheet })
    }
  }

  // `result` is the d20 the player rolled, and `second` the other one of a roll with Advantage or Disadvantage.
  // `result` is the d20 the player rolled, and `second` the other one of a roll with Advantage or Disadvantage.
  // `rerolled` is the d20 a player set aside to spend their hero's Heroic Inspiration (../sheet/heroic-inspiration
  // `spendOnThrow`): the dice hold the new one, and the new roll stands. It is refused when the hero holds none.
  // `bardicAssist` applies Bardic Inspiration after seeing a missed throw (SRD 5.2.1), with the rolled die value.
  //
  // In parallel exploration (../ports `TurnLocks`) the roll holds its hero and what it is rolled against while the GM
  // tells it, so no other beat changes them meanwhile, and what it did is merged into the turn.
  async function resolvePlayerRollResult({
    turnId,
    characterId,
    result,
    second,
    rerolled,
    bardicAssist,
    keepInspiration,
  }: {
    turnId: string
    characterId: string
    result: number
    second?: number
    rerolled?: number
    bardicAssist?: { assistId: string; rolled: number }
    keepInspiration?: boolean
  }) {
    const userId = await ports.identity()
    if (!userId) throw new Error("Unauthorized")

    // 1. Fetch and authorize turn access + character control
    const first = await assertAdventureAccessByTurn(userId, turnId)
    const { adventure } = first
    const asked = assertPlayerCharacterControl(userId, first.turn, characterId)
    const locks = parallelLocks(first.turn, adventure.spotlight)
    const required = (asked as TurnCharacter).rollRequired
    const keys = locks ? beatKeys(first.turn.characters as TurnCharacter[], characterId, required && "target" in required ? required.target : undefined, [], required) : []
    const hold = locks ? { locks, keys, release: once(await locks.acquire(keys)) } : undefined
    try {
      // The turn as it stands once the roll's keys are held.
      const turn = locks ? ((await ports.store.getTurn({ turnId })) ?? first.turn) : first.turn
      const found = (turn.characters as TurnCharacter[]).find((c) => c.id === characterId) ?? asked
      const slot = slotOf(found)
      if (slot.phase === "complete") throw new Error("Roll already completed")
      if (slot.phase !== "awaiting_roll") throw new Error("No roll required for this character")
      // Heroic Inspiration the player spent on this throw: expended before the roll is resolved, and told first.
      const inspired = rerolled === undefined ? undefined : spendOnThrow(found as TurnCharacter, rerolled)
      if (inspired && "problem" in inspired) throw new Error(inspired.problem)
      let character: TurnCharacter = (inspired ? inspired.character : found) as TurnCharacter
      let rolling: TurnCharacter[] = inspired
        ? (turn.characters as TurnCharacter[]).map((c) => (c.id === characterId ? character : c))
        : ([...(turn.characters as TurnCharacter[])] as TurnCharacter[])
      // Bardic Inspiration spent after seeing a missed throw (SRD 5.2.1): validated and applied before resolution.
      if (bardicAssist && character.rollRequired) {
        const applied = applyRollAssist({
          characters: rolling,
          rollerId: characterId,
          roll: character.rollRequired,
          assistId: bardicAssist.assistId,
          inCombat: inCombat(turn),
          afterMiss: true,
          rollDie: () => bardicAssist.rolled,
        })
        if ("problem" in applied) throw new Error(applied.problem)
        rolling = applied.characters.map((c) => (c.id === characterId ? { ...c, rollRequired: applied.roll } : c))
        character = rolling.find((c) => c.id === characterId) ?? character
      }
      const assistBeats: StoryBeat[] = ((character.rollRequired as (RequiredRoll & { assists?: readonly AppliedRollAssist[] }) | undefined)?.assists ?? []).map((assist) => {
        if (assist.kind === "help") {
          return {
            kind: "feature",
            by: { step: "roll", character: characterId },
            character: assist.by,
            target: characterId,
            name: "Help",
            text: `${assist.byName} helps ${character.name} on the ${character.rollRequired?.rollType ?? "roll"}.`,
          }
        }
        if (assist.kind === "guidance") {
          return {
            kind: "feature",
            by: { step: "roll", character: characterId },
            character: assist.by,
            target: characterId,
            name: "Guidance",
            text: `${assist.byName} casts Guidance on ${character.name}, adding +${assist.bonus ?? 1} (1d4).`,
          }
        }
        return {
          kind: "feature",
          by: { step: "roll", character: characterId },
          character: assist.source === "held" ? characterId : assist.by,
          ...(assist.source === "held" ? {} : { target: characterId }),
          name: "Bardic Inspiration",
          text:
            assist.source === "held"
              ? `${character.name} expends Bardic Inspiration (1d${assist.die ?? 6}), adding +${assist.bonus ?? 1}.`
              : `${assist.byName} grants ${character.name} Bardic Inspiration (1d${assist.die ?? 6}), adding +${assist.bonus ?? 1}.`,
        }
      })
      const inspiredBeat: StoryBeat[] = [
        ...assistBeats,
        ...(inspired ? [{ kind: "feature" as const, by: { step: "roll" as const, character: characterId }, character: characterId, name: inspired.name, text: inspired.text }] : []),
      ]
      const focusId = locks && turn.focus && (isFocusGathering(turn.focus, turn.characters as TurnCharacter[]) || turn.focus.pulled.includes(characterId)) ? turn.focus.id : undefined

      // 2. Fetch the adventure plan (wiki runtime for migrated adventures, legacy S3 JSON otherwise)
      const plan = await loadAdventurePlanForRuntime(adventure.settingId, adventure.planId)
      if (!plan || !Array.isArray(plan.sections)) throw new Error("Adventure plan not found or invalid")

      // 3. Extract encounter instructions
      const encounterInstructions = getEncounterInstructionsFromPlan(plan, turn.encounterId)

      // 4. Resolve narrative + character updates for the roll
      const allTurns = await ports.store.getTurns({ adventureId: turn.adventureId })
      const { lighting, encounter, sameScene, placeOf } = await encounterFor(adventure.settingId, adventure.planId, turn.encounterId, adventure.worldState)
      const rollResolution = await resolvePlayerRollNarrativeAndCharacters({
        turn: {
          _id: turn._id,
          encounterId: turn.encounterId,
          title: turn.title,
          story: turn.story,
          characters: rolling,
          adventureId: turn.adventureId,
          order: turn.order,
          mode: turn.mode,
          isFinalEncounter: turn.isFinalEncounter,
          sceneFacts: turn.sceneFacts,
          drift: turn.drift,
        },
        sceneTurns: sceneTurnsOf(allTurns, turn, sameScene),
        replayFor: (npc) => npcReplay(npc, rolling, { turns: allTurns, turn, sameScene, placeOf }),
        character: character as TurnCharacter & { rollRequired: RequiredRoll },
        characterId,
        dice: second === undefined ? [result] : [result, second],
        ...(keepInspiration ? { keepInspiration: true } : {}),
        encounterInstructions,
        playerDeath: resolveDeathRules(plan.playerDeath, adventure.difficulty).playerDeath,
        premise: plan.premise,
        knowledge: adventure.knowledge,
        strangers: plan.strangers,
        lighting,
        encounter,
        hazards: adventure.hazards,
        crime: adventure.crime,
        worldState: adventure.worldState,
        worldObjects: adventure.worldObjects,
        nowSeconds: adventure.clock?.seconds,
      })

      // 5. Merge the roll's beats and the characters it changed into the turn, never writing it whole.
      const told = rollResolution.story.slice(turn.story.length)
      // The Heroic Inspiration spent goes just before the roll it changed.
      const at = told.findIndex((beat) => beat.kind === "roll")
      const newBeats = at < 0 ? [...inspiredBeat, ...told] : [...told.slice(0, at), ...inspiredBeat, ...told.slice(at)]
      const complete = await commit(turnId, async () => {
        if (locks) await liveFor(turnId, turn.adventureId, characterId, "awaiting_roll", inCombat(turn))
        await ports.store.mergeTurn({
          turnId,
          appendStory: tagged(newBeats, focusId),
          patchCharacters: diffCharacters(turn.characters as TurnCharacter[], rollResolution.characters),
          updatedAt: Date.now(),
        })
        const honourWipe =
          adventure.difficulty === "honour" && !adventure.honour?.failed && isPartyWiped(rollResolution.characters)
            ? recordHonourWipe(adventure.difficulty, adventure.honour, { encounterId: turn.encounterId, turnOrder: turn.order })
            : undefined
        if (rollResolution.hazards || rollResolution.crime || rollResolution.worldState || rollResolution.worldObjects || honourWipe) {
          await ports.store.patchAdventure({
            adventureId: turn.adventureId,
            patch: {
              ...(rollResolution.hazards ? { hazards: rollResolution.hazards } : {}),
              ...(rollResolution.crime ? { crime: rollResolution.crime } : {}),
              ...(rollResolution.worldState ? { worldState: rollResolution.worldState } : {}),
              ...(rollResolution.worldObjects ? { worldObjects: rollResolution.worldObjects } : {}),
              ...(honourWipe ? { honour: honourWipe } : {}),
              updatedAt: Date.now(),
            },
          })
        }
        if (!inCombat(turn) && (hadCombatBeat(newBeats) || harmedOther(turn.characters as TurnCharacter[], rollResolution.characters, characterId))) {
          await startCombatIfNeeded(turnId, characterId)
        }
        const afterChar = rollResolution.characters.find((c) => c.id === characterId)
        const done = !!afterChar && slotOf(afterChar).phase === "complete"
        if (done) await beatDone(turnId, characterId, adventure.spotlight, !!focusId || !!turn.focus)
        return done
      })
      if (rollResolution.updatedHeroSheet) {
        await ports.store.keepHero({ adventureId: turn.adventureId, characterId, sheet: rollResolution.updatedHeroSheet })
      }

      // After marking player complete, process NPCs. One lane plays on to the next hero, as before.
      if (complete || !locks) await answerBeat(turnId, characterId, focusId, hold, required && "target" in required ? required.target : undefined)
    } finally {
      hold?.release()
    }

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
    const answered = await ports.store.answerReaction({ turnId, characterId, take })
    if (!answered.ok) throw new Error(reactionGuardMessage(answered.reason))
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
    // Merged onto the hero as the turn now stands, so a beat another hero commits meanwhile is kept.
    await commit(turnId, async () => {
      const latest = (await ports.store.getTurn({ turnId })) ?? turn
      const hero = (latest.characters as TurnCharacter[]).find((c) => c.id === characterId)
      if (hero) await ports.store.mergeTurn({ turnId, patchCharacters: [{ id: characterId, character: { ...hero, standingOrders } }], updatedAt: Date.now() })
    })
    return { standingOrders }
  }

  // A player spends the Hit Point Dice a Short Rest offered their hero (../sheet/rest `hitDiceOffered`): as many as
  // they chose, or as many as the engine would with no count, which a scripted player's host asks for. No model is asked.
  async function spendHitPointDice({ turnId, characterId, count }: { turnId: string; characterId: string; count?: number }) {
    const userId = await ports.identity()
    if (!userId) throw new Error("Unauthorized")
    const { turn } = await assertAdventureAccessByTurn(userId, turnId)
    assertPlayerCharacterControl(userId, turn, characterId)
    // Read again inside the commit, so a beat another hero commits meanwhile is kept.
    return commit(turnId, async () => {
      const latest = (await ports.store.getTurn({ turnId })) ?? turn
      const spent = spendOfferedHitDice({ mode: latest.mode, story: latest.story, characters: latest.characters as TurnCharacter[] }, characterId, count, rollDie)
      if ("problem" in spent) return { ok: false as const, reason: spent.problem }
      if (spent.beat) await ports.store.mergeTurn({ turnId, patchCharacters: [{ id: characterId, character: spent.character }], appendStory: [spent.beat], updatedAt: Date.now() })
      return { ok: true as const, spent: spent.spent, rolls: spent.rolls, regained: spent.regained, left: spent.left }
    })
  }

  // A player changes their hero's prepared spells after a Long Rest (or Wizard Memorize Spell after a Short Rest).
  // Validates against SRD 5.2.1 rules, updates the turn and persists the hero sheet for future adventures. Zero LLM calls.
  async function prepareRestSpells({ turnId, characterId, spells, classId }: { turnId: string; characterId: string; spells: readonly string[]; classId?: string }) {
    const userId = await ports.identity()
    if (!userId) throw new Error("Unauthorized")
    const { turn } = await assertAdventureAccessByTurn(userId, turnId)
    assertPlayerCharacterControl(userId, turn, characterId)
    const applied = await commit(turnId, async () => {
      const latest = (await ports.store.getTurn({ turnId })) ?? turn
      const res = applyOfferedRestSpells(
        { mode: latest.mode, story: latest.story, characters: latest.characters as TurnCharacter[] },
        characterId,
        spells,
        classId
      )
      if ("problem" in res) return { ok: false as const, reason: res.problem }
      if (res.beat) {
        await ports.store.mergeTurn({
          turnId,
          patchCharacters: [{ id: characterId, character: res.character }],
          appendStory: [res.beat],
          updatedAt: Date.now(),
        })
      }
      return { ok: true as const, added: res.added, removed: res.removed, sheet: res.character.sheet }
    })
    if (applied.ok && applied.sheet && (applied.added.length > 0 || applied.removed.length > 0)) {
      await ports.store.keepHero({ adventureId: turn.adventureId, characterId, sheet: applied.sheet })
    }
    return applied.ok ? { ok: true as const, added: applied.added, removed: applied.removed } : applied
  }

  // A player takes a level their hero is owed, with their own choices for it. The engine checks them: what stops the
  // level comes back as `problems`, and nothing is written. The levelled sheet is kept as the hero's own, for the
  // adventures to come.
  async function levelUpHero({ turnId, characterId, choices }: { turnId: string; characterId: string; choices: LevelUpChoices }) {
    const userId = await ports.identity()
    if (!userId) throw new Error("Unauthorized")
    const first = await assertAdventureAccessByTurn(userId, turnId)
    assertPlayerCharacterControl(userId, first.turn, characterId)
    // Taken from the hero as the turn now stands, and merged, so a beat another hero commits meanwhile is kept.
    const taken = await commit(turnId, async () => {
      const turn = (await ports.store.getTurn({ turnId })) ?? first.turn
      const character = assertPlayerCharacterControl(userId, turn, characterId) as TurnCharacter
      if (!levelOwed(character)) throw new Error("No level is owed to this hero.")
      if (inFight(turn as Parameters<typeof inFight>[0])) throw new Error("A level is taken once the fight is over.")
      const taken = takeLevel(character, choices)
      if (!("problems" in taken)) await ports.store.mergeTurn({ turnId, patchCharacters: [{ id: characterId, character: taken.character }], updatedAt: Date.now() })
      return taken
    })
    if ("problems" in taken) return { problems: taken.problems }
    await ports.store.keepHero({ adventureId: first.turn.adventureId, characterId, sheet: taken.character.sheet })
    return { sheet: taken.character.sheet }
  }

  // Deterministic inventory mutation (equip, swap, attune, unattune, transfer). Zero LLM calls.
  async function applyInventoryAction({
    turnId,
    characterId,
    action,
  }: {
    turnId: string
    characterId: string
    action: InventoryAction
  }): Promise<{ ok: true; summary: string; warnings?: string[] } | { ok: false; reason: string }> {
    const userId = await ports.identity()
    if (!userId) throw new Error("Unauthorized")
    const parsed = inventoryActionSchema.parse(action)
    const { adventure, turn } = await assertAdventureAccessByTurn(userId, turnId)
    const actor = assertGearControl(userId, adventure, turn, characterId) as TurnCharacter
    if (!actor.sheet) return { ok: false, reason: "This hero has no rules sheet." }
    if (actor.dead || actor.fled) return { ok: false, reason: "This hero cannot manage gear right now." }
    if (gearOver(adventure)) return { ok: false, reason: "This adventure is complete." }

    const fighting = inCombat(turn)
    const characters = turn.characters as TurnCharacter[]
    let nextCharacters = characters
    let nextPartyPack = adventure.partyPack
    let packChanged = false
    const updatedHeroes: Array<{ id: string; sheet: NonNullable<TurnCharacter["sheet"]> }> = []
    let summary = ""
    let warnings: string[] | undefined

    if (parsed.kind === "transfer") {
      let other: TurnCharacter | undefined
      if (parsed.op.direction === "toHero") {
        if (!parsed.op.targetHeroId || parsed.op.targetHeroId === characterId) {
          return { ok: false, reason: "Choose another hero to transfer to." }
        }
        other = characters.find((c) => c.type === "pc" && c.id === parsed.op.targetHeroId && !c.dead && !c.fled)
        if (!other?.sheet) return { ok: false, reason: "Target hero is not available in this scene." }
      }
      const res = transferBetweenHeroAndPack(actor.sheet, adventure.partyPack, parsed.op, other?.sheet)
      if (!res.ok) return res
      summary = `${actor.name} ${res.summary.charAt(0).toLowerCase()}${res.summary.slice(1)}`
      if (parsed.op.direction === "toHero" && other && res.to) {
        const stem = res.summary.endsWith(".") ? res.summary.slice(0, -1) : res.summary
        summary = `${actor.name} ${stem.charAt(0).toLowerCase()}${stem.slice(1)} to ${other.name}.`
      }
      nextCharacters = characters.map((c) => {
        if (c.id === actor.id) return { ...c, sheet: res.from }
        if (other && res.to && c.id === other.id) return { ...c, sheet: res.to }
        return c
      })
      updatedHeroes.push({ id: actor.id, sheet: res.from })
      if (other && res.to) updatedHeroes.push({ id: other.id, sheet: res.to })
      if (parsed.op.direction !== "toHero") {
        nextPartyPack = res.partyPack
        packChanged = true
      }
    } else {
      const actionAvailable = !fighting || (!actor.isComplete && !actor.actionUsed)
      const bonusActionAvailable = !fighting || (!actor.isComplete && !actor.bonusActionUsed)
      const res =
        parsed.kind === "equipArmor"
          ? equipArmor(actor.sheet, parsed.equipmentId, { inCombat: fighting })
          : parsed.kind === "toggleShield"
            ? toggleShield(actor.sheet, parsed.equip, { inCombat: fighting, actionAvailable })
            : parsed.kind === "equipWeapon"
              ? equipWeapon(actor.sheet, parsed.equipmentId)
              : parsed.kind === "unequipWeapon"
                ? unequipWeapon(actor.sheet, parsed.equipmentId)
                : parsed.kind === "attune"
                  ? attuneItem(actor.sheet, parsed.itemIndex, { inCombat: fighting })
                  : parsed.kind === "unattune"
                    ? unattuneItem(actor.sheet, parsed.itemIndex)
                    : coatWeapon(actor.sheet, parsed.weaponId, parsed.poisonId, {
                        inCombat: fighting,
                        currentOrder: turn.order,
                        actionAvailable,
                        bonusActionAvailable,
                      })
      if (!res.ok) return res
      const spentAction = fighting && (parsed.kind === "toggleShield" || (parsed.kind === "coatWeapon" && resolveWeaponPoison(parsed.poisonId)?.activation === "action"))
      const spentBonus = fighting && parsed.kind === "coatWeapon" && resolveWeaponPoison(parsed.poisonId)?.activation === "bonus-action"
      summary = `${actor.name} ${res.summary.charAt(0).toLowerCase()}${res.summary.slice(1)}`
      warnings = "warnings" in res ? res.warnings : undefined
      nextCharacters = characters.map((c) =>
        c.id === actor.id
          ? { ...c, sheet: res.sheet, ...(spentAction ? { actionUsed: true } : {}), ...(spentBonus ? { bonusActionUsed: true } : {}) }
          : c
      )
      updatedHeroes.push({ id: actor.id, sheet: res.sheet })
    }

    const patchCharacters = updatedHeroes.map(({ id }) => ({
      id,
      character: nextCharacters.find((c) => c.id === id)!,
    }))
    const saved = await saveGear({
      adventureId: turn.adventureId,
      turnId,
      patchCharacters,
      ...(packChanged && nextPartyPack ? { partyPack: nextPartyPack } : {}),
      expected: {
        ...(packChanged ? { partyPack: adventure.partyPack ?? null } : {}),
        characters: updatedHeroes.map(({ id }) => ({ id, character: characters.find((c) => c.id === id) ?? null })),
      },
    })
    if (!saved.ok) return saved
    for (const hero of updatedHeroes) {
      await ports.store.keepHero({ adventureId: turn.adventureId, characterId: hero.id, sheet: hero.sheet })
    }
    return { ok: true, summary, ...(warnings?.length ? { warnings } : {}) }
  }

  // Deterministic merchant buy/sell/haggle action. Zero LLM calls.
  async function applyTradeAction({
    turnId,
    characterId,
    action,
  }: {
    turnId: string
    characterId: string
    action: TradeAction
  }): Promise<{ ok: true; summary: string; discountPct?: number; rollTotal?: number } | { ok: false; reason: string }> {
    const userId = await ports.identity()
    if (!userId) throw new Error("Unauthorized")
    const parsed = tradeActionSchema.parse(action)
    const { adventure, turn } = await assertAdventureAccessByTurn(userId, turnId)
    const actor = assertGearControl(userId, adventure, turn, characterId) as TurnCharacter
    if (!actor.sheet) return { ok: false, reason: "This hero has no rules sheet." }
    if (actor.dead || actor.fled) return { ok: false, reason: "This hero cannot trade right now." }
    if (gearOver(adventure)) return { ok: false, reason: "This adventure is complete." }

    const fighting = inCombat(turn)
    if (fighting) return { ok: false, reason: "You cannot trade with a merchant while in combat." }

    const runtime = await ports.content.loadWikiRuntime(adventure.settingId, adventure.planId)
    const encounter = runtime.artifacts.encounters[turn.encounterId]
    const merchant = encounter?.merchants?.find((m) => m.id === parsed.merchantId)
    if (!merchant) return { ok: false, reason: "That merchant is not here." }
    const characters = turn.characters as TurnCharacter[]
    const refused = merchantRefusal(merchant, { characters, worldState: adventure.worldState })
    if (refused) return { ok: false, reason: refused }

    const currentMerchants = adventure.merchants ?? {}
    const currentState = currentMerchants[merchant.id]

    if (parsed.kind === "haggle") {
      const persuasionBonus = deriveSheet(actor.sheet).skills.persuasion.bonus
      const kept = haggleNatural(influenceRollMode(adventure.worldState?.attitudes?.[merchant.npcId]), parsed.d20, parsed.second)
      if ("reason" in kept) return { ok: false, reason: kept.reason }
      const rollTotal = kept.natural + persuasionBonus
      const res = applyHaggleRoll(merchant, currentState, rollTotal, { inCombat: fighting })
      if (!res.ok) return res
      const summary = `${actor.name} ${res.summary}`
      const nextMerchants = { ...currentMerchants, [merchant.id]: res.state }
      const beat: StoryBeat = {
        kind: "feature",
        by: { step: "reply", character: actor.id },
        character: actor.id,
        name: "Haggle",
        text: summary,
      }
      const saved = await saveGear({
        adventureId: turn.adventureId,
        turnId,
        patchCharacters: [],
        appendStory: [beat],
        merchants: nextMerchants,
        expected: { merchants: adventure.merchants ?? null },
      })
      if (!saved.ok) return saved
      return { ok: true, summary, discountPct: res.discountPct, rollTotal }
    }

    const res =
      parsed.kind === "buy"
        ? buyItem(merchant, currentState, actor.sheet, adventure.partyPack, parsed.stockKey, parsed.payFrom, { inCombat: fighting })
        : sellItem(merchant, currentState, actor.sheet, adventure.partyPack, { source: parsed.source, index: parsed.index }, { inCombat: fighting })
    if (!res.ok) return res

    const summary = `${actor.name} ${res.summary}`
    const updatedActor: TurnCharacter = { ...actor, sheet: res.hero }
    const nextMerchants = { ...currentMerchants, [merchant.id]: res.state }
    const beat: StoryBeat = {
      kind: "feature",
      by: { step: "reply", character: actor.id },
      character: actor.id,
      name: merchant.name,
      text: summary,
    }
    const saved = await saveGear({
      adventureId: turn.adventureId,
      turnId,
      patchCharacters: [{ id: actor.id, character: updatedActor }],
      appendStory: [beat],
      partyPack: res.partyPack,
      merchants: nextMerchants,
      expected: { partyPack: adventure.partyPack ?? null, merchants: adventure.merchants ?? null, characters: [{ id: actor.id, character: actor }] },
    })
    if (!saved.ok) return saved
    await ports.store.keepHero({ adventureId: turn.adventureId, characterId: actor.id, sheet: res.hero })
    return { ok: true, summary }
  }

  /** Deterministic zero-LLM command for paying a watch fine or posting watchhouse bail. */
  async function applyCrimeAction({
    turnId,
    action,
  }: {
    turnId: string
    action: CrimeCommand
  }): Promise<{ ok: true; summary: string; transitionTo?: string } | { ok: false; reason: string }> {
    const userId = await ports.identity()
    if (!userId) throw new Error("Unauthorized")
    const parsed = crimeCommandSchema.parse(action)
    const { adventure, turn } = await assertAdventureAccessByTurn(userId, turnId)
    const actor = assertGearControl(userId, adventure, turn, parsed.characterId) as TurnCharacter
    if (!actor.sheet) return { ok: false, reason: "This hero has no rules sheet." }
    if (gearOver(adventure)) return { ok: false, reason: "This adventure is complete." }
    const res = resolveCrimeResponse({
      incidentId: parsed.kind === "payFine" ? parsed.incidentId : undefined,
      action: parsed.kind === "payFine" ? "pay-fine" : "post-bail",
      sheet: actor.sheet,
      partyPack: adventure.partyPack,
      payFrom: parsed.payFrom,
      crime: adventure.crime,
    })
    if (!res.ok) return res
    const updatedActor: TurnCharacter = { ...actor, sheet: res.sheet }
    const beat: StoryBeat = {
      kind: "feature",
      by: { step: "reply", character: actor.id },
      character: actor.id,
      name: parsed.kind === "payFine" ? "Fine Paid" : "Bail Posted",
      text: `${actor.name}: ${res.fact}`,
    }
    const saved = await saveGear({
      adventureId: turn.adventureId,
      turnId,
      patchCharacters: [{ id: actor.id, character: updatedActor }],
      appendStory: [beat],
      crime: res.crime,
      ...(res.partyPack ? { partyPack: res.partyPack } : {}),
      expected: {
        crime: adventure.crime ?? null,
        ...(res.partyPack ? { partyPack: adventure.partyPack ?? null } : {}),
        characters: [{ id: actor.id, character: actor }],
      },
    })
    if (!saved.ok) return saved
    await ports.store.keepHero({ adventureId: turn.adventureId, characterId: actor.id, sheet: res.sheet })
    return { ok: true, summary: res.fact, ...(res.transitionTo ? { transitionTo: res.transitionTo } : {}) }
  }

  // Deterministic teammate roll assist (Help, Guidance, Bardic Inspiration) applied or toggled right on a pending roll. Zero LLM calls.
  async function toggleRollAssist({
    turnId,
    characterId,
    assistId,
    remove,
  }: {
    turnId: string
    characterId: string
    assistId: string
    remove?: boolean
  }) {
    const userId = await ports.identity()
    if (!userId) throw new Error("Unauthorized")
    const first = await assertAdventureAccessByTurn(userId, turnId)
    assertPlayerCharacterControl(userId, first.turn, characterId)
    return commit(turnId, async () => {
      const latest = (await ports.store.getTurn({ turnId })) ?? first.turn
      const characters = latest.characters as TurnCharacter[]
      const actor = characters.find((c) => c.id === characterId)
      if (!actor) return { ok: false as const, reason: "Character not found in this turn." }
      const slot = slotOf(actor)
      if (slot.phase !== "awaiting_roll") return { ok: false as const, reason: "There is no pending roll to assist." }
      const required = slot.required
      const existing = required.assists?.find((a) => a.id === assistId)
      const shouldRemove = remove === true || (remove === undefined && existing?.kind === "help")
      const fight = inCombat(latest)
      let nextCharacters: TurnCharacter[]
      let nextRoll: RequiredRoll
      if (shouldRemove) {
        const undone = removeRollAssist({ characters, roll: required, assistId })
        if ("problem" in undone) return { ok: false as const, reason: undone.problem }
        nextRoll = undone.roll
        nextCharacters = undone.characters.map((c) => (c.id === characterId ? { ...c, rollRequired: nextRoll } : c))
      } else {
        const applied = applyRollAssist({ characters, rollerId: characterId, roll: required, assistId, inCombat: fight, rollDie })
        if ("problem" in applied) return { ok: false as const, reason: applied.problem }
        nextRoll = applied.roll
        nextCharacters = applied.characters.map((c) => (c.id === characterId ? { ...c, rollRequired: nextRoll } : c))
      }
      await ports.store.mergeTurn({
        turnId,
        patchCharacters: diffCharacters(characters, nextCharacters),
        updatedAt: Date.now(),
      })
      return {
        ok: true as const,
        rollRequired: nextRoll,
        assists: availableRollAssists({ characters: nextCharacters, rollerId: characterId, roll: nextRoll, inCombat: fight }),
      }
    })
  }

  /** Deterministic zero-LLM command for a human player's familiar, steed, summon, or animal companion. */
  async function commandSummon({
    turnId,
    summonId,
    command,
  }: {
    turnId: string
    summonId: string
    command: SummonCommand
  }): Promise<{ ok: true; summary: string; facts: string[] } | { ok: false; reason: string }> {
    const userId = await ports.identity()
    if (!userId) throw new Error("Unauthorized")
    const parsed = summonCommandSchema.parse(command)
    const { adventure, turn } = await assertAdventureAccessByTurn(userId, turnId)
    const summon = canCommandSummon(turn, summonId, adventure.spotlight, { kind: parsed.kind })
    if (!summon) return { ok: false, reason: "This companion cannot take that command right now." }
    const summonerId = summon.master?.summonerId ?? summon.master?.id
    if (!summonerId) return { ok: false, reason: "This companion has no summoner to obey." }
    assertPlayerCharacterControl(userId, turn, summonerId)
    const floor = await floorOf(ports.content, turn)
    const plan = await loadAdventurePlanForRuntime(adventure.settingId, adventure.planId).catch(() => null)
    const rules = resolveDeathRules(plan?.playerDeath, adventure.difficulty)
    const lighting = await encounterLighting(adventure.settingId, adventure.planId, turn.encounterId)

    const outcome = await commit(turnId, async () => {
      const latest = (await ports.store.getTurn({ turnId })) ?? turn
      const chars = latest.characters as TurnCharacter[]
      const resolved = resolveSummonCommand({
        characters: chars,
        summonId,
        command: parsed,
        floor,
        d20: rollD20,
        roll: rollDie,
        rules,
        lighting,
        inCombat: inCombat(latest),
      })
      if (!resolved.ok) return resolved
      await ports.store.mergeTurn({
        turnId,
        appendStory: resolved.beats,
        patchCharacters: diffCharacters(chars, resolved.characters),
        updatedAt: Date.now(),
      })
      if (!inCombat(latest) && (hadCombatBeat(resolved.beats) || harmedOther(chars, resolved.characters, summonId))) {
        await startCombatIfNeeded(turnId, summonId)
      }
      const honourWipe =
        adventure.difficulty === "honour" && !adventure.honour?.failed && isPartyWiped(resolved.characters)
          ? recordHonourWipe(adventure.difficulty, adventure.honour, { encounterId: latest.encounterId, turnOrder: latest.order })
          : undefined
      if (honourWipe) {
        await ports.store.patchAdventure({ adventureId: turn.adventureId, patch: { honour: honourWipe, updatedAt: Date.now() } })
      }
      return resolved
    })

    if (!outcome.ok) return { ok: false, reason: outcome.problem }
    ports.narration.afterTurn(turnId)
    if (ports.npcTurnsPerCall === undefined) await processNpcTurnsAfterCurrent(turnId)
    return { ok: true, summary: outcome.summary, facts: outcome.facts }
  }

  /**
   * A step the player took by pointing at the scene: walk here, jump there, go quietly (../sheet/step). The engine makes
   * it with no game master, and the hero's turn is still theirs. In a fight it spends their feet, and hiding their Action.
   */
  async function moveHero({ turnId, characterId, command }: { turnId: string; characterId: string; command: StepCommand }): Promise<{ ok: true } | { ok: false; reason: string }> {
    const userId = await ports.identity()
    if (!userId) throw new Error("Unauthorized")
    const parsed = stepCommandSchema.parse(command)
    const { adventure, turn } = await assertAdventureAccessByTurn(userId, turnId)
    assertPlayerCharacterControl(userId, turn, characterId)
    const floor = await floorOf(ports.content, turn)
    if (!floor) return { ok: false, reason: "There is no floor to walk here." }
    const plan = await loadAdventurePlanForRuntime(adventure.settingId, adventure.planId).catch(() => null)
    const rules = resolveDeathRules(plan?.playerDeath, adventure.difficulty)

    const outcome = await commit(turnId, async (): Promise<{ ok: true; stopped: boolean } | { ok: false; reason: string }> => {
      const latest = (await ports.store.getTurn({ turnId })) ?? turn
      const game = (await ports.store.getAdventure({ adventureId: turn.adventureId })) ?? adventure
      const characters = latest.characters as TurnCharacter[]
      const hero = canActInTurn({ ...latest, characters }, characterId, adventure.spotlight)
      if (!hero || slotOf(hero).phase !== "pending") return { ok: false, reason: "Not this hero's turn." }
      const { lighting, encounter } = await encounterFor(adventure.settingId, adventure.planId, latest.encounterId, game.worldState)
      const fight = inCombat({ ...latest, characters })
      const ground = effectiveFloor(floor, { encounterId: latest.encounterId, encounter, characters, hazards: game.hazards, worldObjects: game.worldObjects, worldState: game.worldState, nowSeconds: game.clock?.seconds })
      const step = stepOf({ floor: ground, hero, others: characters.filter((other) => other.id !== characterId), command: parsed, fight, lighting, hazards: game.hazards, encounterId: latest.encounterId })
      if (!step.ok) return step
      const taken = takeStep({ characters, heroId: characterId, step, fight, floor: ground, hazards: game.hazards, encounterId: latest.encounterId, rules, lighting, turn: { ...latest, characters } })
      // One a blow dropped has no more turn to take.
      const after = taken.stopped ? taken.characters.map((character) => (character.id === characterId ? withSlot(character, { phase: "complete" }) : character)) : taken.characters
      await ports.store.mergeTurn({ turnId, appendStory: taken.beats, patchCharacters: diffCharacters(characters, after), updatedAt: Date.now() })
      const burning = !!taken.hazards && JSON.stringify(taken.hazards.surfaces ?? []) !== JSON.stringify(game.hazards?.surfaces ?? [])
      const honour =
        adventure.difficulty === "honour" && !game.honour?.failed && isPartyWiped(after)
          ? recordHonourWipe(adventure.difficulty, game.honour, { encounterId: latest.encounterId, turnOrder: latest.order })
          : undefined
      if (burning || honour) {
        await ports.store.patchAdventure({ adventureId: turn.adventureId, patch: { ...(burning ? { hazards: taken.hazards } : {}), ...(honour ? { honour } : {}), updatedAt: Date.now() } })
      }
      if (taken.stopped) {
        await afterHeroTurn(turnId, characterId)
        await beatDone(turnId, characterId, adventure.spotlight)
      } else await noticeStrangers(turnId)
      return { ok: true, stopped: !!taken.stopped }
    })
    if (!outcome.ok) return outcome
    if (outcome.stopped) {
      ports.narration.afterTurn(turnId)
      if (ports.npcTurnsPerCall === undefined) await processNpcTurnsAfterCurrent(turnId)
    }
    return { ok: true }
  }

  return {
    moveHero,
    processTurnReply,
    processPlayerReply,
    createAdventureWithFirstTurn,
    resolvePlayerRollResult,
    toggleRollAssist,
    answerReaction,
    setStandingOrders,
    spendHitPointDice,
    prepareRestSpells,
    levelUpHero,
    applyInventoryAction,
    applyTradeAction,
    applyCrimeAction,
    commandSummon,
  }
}
