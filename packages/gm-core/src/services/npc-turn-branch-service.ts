import type { GmPorts } from "../ports"
import { afterRoll, takeAction } from "../sheet/actions"
import { fallen, strikeFacts } from "../sheet/attack"
import { followingRoll, type InScene } from "../sheet/attack-roll"
import { checkBonus, resolveCheck } from "../sheet/check"
import { classConcentrationModes, type Featured } from "../sheet/class-rules"
import { saveFailedBy } from "../sheet/conditions"
import { floorOf } from "../sheet/drift"
import { costWhenCountered, reactionsToCast } from "../sheet/counterspell"
import { afterHarm, killed } from "../sheet/death"
import { d20sOf, replaying } from "../sheet/dice"
import { bonusDisengages, featureResolver } from "../sheet/features"
import { applyStakes } from "../sheet/harm"
import { hidingAfterRoll, noticeBeats } from "../sheet/hiding"
import type { Moved } from "../sheet/moves"
import { type Ask, attackWithReactions, checkWithReactions, moveWithReactions, ordered, type ReactionTaken } from "../sheet/reactions"
import { afterRuling } from "../sheet/ruled-turns"
import type { Lighting } from "../sheet/sight"
import { answeredSave, saveStakesOf, withSaveAnswered } from "../sheet/save-rules"
import { checkAdds, settleConcentration } from "../sheet/spell-effects"
import { areasForced, spellsAtFirstTurn } from "../sheet/spell-rounds"
import { castAgain, castCost, castSpell, isEngineSpell, spellById, withCastSpent } from "../sheet/spells"
import type { EncounterFloor } from "../sheet/placement"
import { effectiveFloor } from "../sheet/traversal"
import type { EncounterTraversalRule } from "../sheet/traversal-types"
import { applySlotEvent } from "../sheet/turn-slot"
import { moveBeats, type StoryBeat, type StoryBy, type StoryOutput } from "../story/beats"
import { cleanStoryMetered, type StoryScene } from "../story/clean"
import { storyNames } from "../story/render"
import { spokenCast } from "../story/spell-words"
import { reactionBeat, attackBeat, castAnswerBeats, castBeats, concentrationBeat, concentrationEndedBeat, rollBeat, turnScript, withoutCastEffect } from "../story/turn"
import type { Turn, TurnCharacter } from "../types/adventure"
import { isDead, isDown } from "../utils/turn-actors"
import { isAttackRoll, isCastRoll, type RequiredRoll } from "../validations/roll-requirement-schema"
import type { SafetyRules } from "../wiki-adventures/player-safety"
import { useBonus } from "./bonus-action"
import { buildNpcOutcomePrompt, createNpcTurnGenerationService } from "./npc-turn-generation-service"
import { applyNpcEffectsToCharacters, type NpcTurnEffect } from "./npc-turn-resolution-service"
import { ReactionPending } from "./reaction-pending"
import { createRollRequirementService, primaryReadingOf, type TurnReading } from "./roll-requirement-service"

export type NpcRollInfo = {
  rollType: string
  difficulty: number
  baseRoll: number
  modifier: number
  result: number
  success: boolean
}

export type NpcTurnBranchResult = {
  updatedCharacters: TurnCharacter[]
  actionSummary: string
  rollInfo?: NpcRollInfo
  effects?: NpcTurnEffect[]
  beatsToAppend: StoryBeat[]
}

type NpcActionResult = {
  actionSummary: string
  beats: StoryOutput
  actionType: "attack" | "skill" | "search" | "skip" | "pass" | "flee" | "leave" | "yield" | "die" | "other"
  // Where it goes, by the id of a place or of someone here (./npc-turn-generation-service `npcWays`).
  moveTo?: string
  effects?: NpcTurnEffect[]
}

/** Whether the turn takes the NPC out of the encounter for good: it runs away, or goes on its way. */
export const leavesForGood = (actionType: NpcActionResult["actionType"]): boolean => actionType === "flee" || actionType === "leave"

// An NPC turn that needs no roll and harms nobody: waiting, holding back, yielding, running away for good, or dying.
// What it hands over as it does (`effects`) still reaches whoever it gives it to.
export function handleSkipPassNpcTurn(args: { turn: Turn; npc: TurnCharacter; actionResult: NpcActionResult; scene: StoryScene; meter?: GmPorts["meter"] }): NpcTurnBranchResult {
  const beatsToAppend = cleanStoryMetered(args.actionResult.beats, args.scene, npcStep(args.npc), args.meter)
  const effects = args.actionResult.effects?.length ? args.actionResult.effects : undefined
  const given = applyNpcEffectsToCharacters({ characters: args.turn.characters, npcId: args.npc.id, effects })
  const updatedCharacters = given.map((character) => {
    if (character.id === args.npc.id) {
      // Skipping or passing changes nothing about the NPC. One who flees or goes on its way is out of the
      // encounter: the next round is built without them. One who dies is dead for good. Thaddeus died of poison on his
      // own turn at 65% health, then sagged to one knee, gasping, in the next roll's outcome.
      const done = applySlotEvent(character, { type: "complete" })
      if (args.actionResult.actionType === "die") return killed(done)
      // One who yields is out of the fight and stays in the scene: no one's foe (../sheet/sides `sideOf`).
      if (args.actionResult.actionType === "yield") return { ...done, yielded: true as const }
      return leavesForGood(args.actionResult.actionType) ? { ...done, fled: true as const } : done
    }
    return character
  })

  console.log("[LLM] NPC turn completed:", {
    action: args.actionResult.actionType,
    npc: args.npc.name,
  })

  return {
    updatedCharacters,
    actionSummary: args.actionResult.actionSummary,
    rollInfo: undefined,
    effects,
    beatsToAppend,
  }
}

const npcStep = (npc: TurnCharacter): StoryBy => ({ step: "npc", character: npc.id })

/** A floor with the scene's own word on its windows and its boat's rail, which a shove may put someone over (../sheet/holds `shovedOut`). */
export const shoveFloor = <F extends EncounterFloor>(floor: F, scene: { traversal?: EncounterTraversalRule[]; waterRecovery?: true; shoveOver?: string } = {}): F =>
  effectiveFloor(floor, { encounter: { traversal: scene.traversal, waterRecovery: scene.waterRecovery, shoveOver: scene.shoveOver } })

export function createNpcTurnBranchService(ports: GmPorts) {
  const { generateNpcOutcome } = createNpcTurnGenerationService(ports)
  const { readAction } = createRollRequirementService(ports)
  async function resolveNpcTurnRollOrDirectBranch(args: {
    turn: Turn
    npc: TurnCharacter
    actionResult: NpcActionResult
    encounterContext?: { intro?: string; instructions?: string; lighting?: Lighting; traversal?: EncounterTraversalRule[]; waterRecovery?: true; shoveOver?: string }
    npcActionContext: {
      contextString: string
      npcDetails: string
      playerCharacters: TurnCharacter[]
    }
    scene: StoryScene
    // The adventure's rules: with `playerDeath: false` a hero this NPC would kill is left Stable instead.
    rules?: SafetyRules
    // The turn played again after a reaction was answered: how the move was read, the dice it rolled, and the answers
    // given so far. Everything up to the last answer then falls as it fell before.
    resume?: { reading: TurnReading; dice: number[]; answers: boolean[] }
    // The turn as already read, with no read of the model's: a move and nothing more, for a turn that only goes somewhere.
    reading?: TurnReading
    // The move the NPC's own turn named (`moveTo`), made where the read made none and the turn is no attack, cast or
    // use of its stat block, whose reach and range the read measured from where it stood.
    own?: Moved
    // Whom its Search can come upon (../sheet/hiding `hidingAfterRoll`).
    among?: readonly string[]
  }): Promise<Omit<NpcTurnBranchResult, "actionSummary">> {
    let beatsToAppend: StoryBeat[] = []
    const script = turnScript(args.turn)
    let updatedCharacters = [...args.turn.characters]
    let rollInfo: NpcRollInfo | undefined
    let effects: NpcTurnEffect[] | undefined

    const floor = await floorOf(ports.content, args.turn)
    const lighting = args.encounterContext?.lighting
    const read =
      args.resume?.reading ??
      args.reading ??
      (await readAction(args.actionResult.actionSummary, args.npc, {
        encounterInstructions: args.encounterContext?.instructions || "",
        encounterIntro: args.encounterContext?.intro || "",
        narrativeContext: script,
        present: args.turn.characters,
        floor,
        hurries: args.actionResult.beats.some((beat) => beat.kind === "action" && beat.who === args.npc.id && (beat.pace === "hurry" || beat.pace === "sprint")),
        ...(lighting ? { lighting } : {}),
      }))
    // The Owlbear's turn told it padding along the trail to the ferns, and the read named no move: it walks there.
    const measured = !!read.cast || !!read.feature || (!!read.roll && (isAttackRoll(read.roll) || isCastRoll(read.roll)))
    const reading = !read.move && args.own && !measured ? { ...read, move: args.own } : read
    const primary = primaryReadingOf(reading)
    const rollRequirement = primary.kind === "roll" ? primary.roll : null
    // The turn's dice are kept, so the turn can be played again the same after a player answers a reaction.
    const dice = replaying(args.resume?.dice)
    const answers = args.resume?.answers ?? []
    let answered = 0
    // How a reaction offered in this turn is answered. An NPC and an AI companion follow their standing order at once,
    // and so does a hero whose order refuses it or to whom it would make no difference. Any other hero's player is
    // asked: the answers already in are taken in order, and at the first one missing the turn stops here to wait.
    const ask: Ask = (offer, text) => {
      const reactor = updatedCharacters.find((character) => character.id === offer.to)
      const order = ordered(reactor?.standingOrders, offer.id, offer.matters)
      if (!reactor || reactor.type !== "pc" || reactor.controlledBy === "ai" || !order || !offer.matters) return order
      if (answered < answers.length) return answers[answered++]
      throw new ReactionPending(offer, text, { reading, dice: [...dice.log], answers: [...answers] })
    }
    const told = (taken: ReactionTaken): StoryBeat => reactionBeat(npcStep(args.npc), taken)
    // The move comes first, and those whose reach it leaves may strike as it does. The NPC stands where the move took
    // it, or where a blow dropped it, before the rest of the turn is resolved.
    const leaving: StoryBeat[] = []
    const leavingFacts: string[] = []
    // A spell laid on it earlier this round takes hold as its turn starts, before it moves or tears free (Ensnaring Strike).
    const laid = args.turn.story.flatMap((beat) => (beat.kind === "feature" && beat.spell && beat.target === args.npc.id ? [beat.spell] : []))
    const began = spellsAtFirstTurn({ characters: updatedCharacters, actorId: args.npc.id, laid, d20: dice.d20, roll: dice.roll, rules: args.rules })
    if (began.told.length) {
      updatedCharacters = began.characters
      leaving.push(...began.told.map((fact): StoryBeat => ({ kind: "feature", by: npcStep(args.npc), character: fact.character, name: fact.spell, text: fact.text })))
      leavingFacts.push(...began.told.map((fact) => fact.text))
      const now = updatedCharacters.find((character) => character.id === args.npc.id)
      if (now && (isDead(now) || isDown(now))) return { updatedCharacters, rollInfo: undefined, effects: undefined, beatsToAppend: leaving }
    }
    if (reading.move) {
      const went = moveWithReactions({
        characters: updatedCharacters,
        moverId: args.npc.id,
        path: reading.move.path,
        // No fight is on, as the game master read the scene: no one strikes as the NPC walks off.
        fight: reading.fight,
        // A spell's teleport walks nothing (../sheet/moves `takeTeleport`).
        teleport: reading.move.teleport,
        dash: reading.move.dash,
        // The Disengage action, or a Bonus Action that takes it (Cunning Action, Nimble Escape).
        disengaged: reading.action?.action === "disengage" || bonusDisengages(args.npc, reading.bonus?.feature, reading.move.feet),
        floor,
        encounterId: args.turn.encounterId,
        ask,
        d20: dice.d20,
        roll: dice.roll,
        rules: args.rules,
        lighting,
      })
      updatedCharacters = went.characters.map(afterHarm)
      leaving.push(
        ...moveBeats(npcStep(args.npc), args.npc.id, went.walked, reading.move.teleport, reading.move.dash ? "hurry" : undefined, reading.move.segments, reading.move.faces),
        ...(went.dragged ?? []).flatMap((drag) => moveBeats(npcStep(args.npc), drag.id, drag.path))
      )
      for (const made of went.attacks) {
        const attacker = updatedCharacters.find((character) => character.id === made.attacker)
        if (!attacker) continue
        leaving.push(
          { kind: "feature", by: npcStep(args.npc), character: attacker.id, name: "Opportunity Attack", text: `${attacker.name} strikes as ${args.npc.name} leaves their reach.`, target: args.npc.id },
          ...made.reactions.map(told),
          attackBeat(npcStep(args.npc), attacker, args.npc.id, made.blow)
        )
        leavingFacts.push(
          `${attacker.name} makes an Opportunity Attack as ${args.npc.name} moves away. ${strikeFacts(attacker.name, args.npc.name, made.blow)}`,
          ...made.reactions.map((taken) => taken.text)
        )
      }
      // What the areas on the floor did to it as it walked (../sheet/spell-rounds `areasWalked`).
      leaving.push(...went.told.map((fact): StoryBeat => ({ kind: "feature", by: npcStep(args.npc), character: fact.character, name: fact.spell, text: fact.text })))
      leavingFacts.push(...went.told.map((fact) => fact.text))
      // An NPC the blow dropped does nothing more: its turn is the fall.
      if (went.stopped) {
        const dropped = [...went.attacks].reverse().find((made) => made.blow.hitPoints.after === 0)
        const droppedBy = dropped ? updatedCharacters.find((character) => character.id === dropped.attacker) : undefined
        if (dropped && droppedBy) {
          const fallText = fallen(args.npc.name, dropped.blow)
          leaving.push(
            { kind: "feature", by: npcStep(args.npc), character: args.npc.id, name: "Down", text: fallText },
            { kind: "action", by: npcStep(args.npc), actor: droppedBy.id, target: args.npc.id, text: `${droppedBy.name}'s ${dropped.blow.attack.name.toLowerCase()} catches ${args.npc.name} as they move away. ${fallText}` }
          )
        } else if (went.told.length) {
          leaving.push({ kind: "narration", by: npcStep(args.npc), text: `${args.npc.name} falls where they moved.` })
        }
        console.log("[LLM] NPC dropped by an Opportunity Attack:", leavingFacts)
        return { updatedCharacters, rollInfo: undefined, effects: undefined, beatsToAppend: leaving }
      }
    }

    // A Bonus Action beside the action, by the path a hero's takes (./bonus-action): a stat block's Cunning Action or
    // Nimble Escape, whose Dash and Disengage the move has already used, or a spell it casts as one (Divine Aid). A
    // Hide it takes is the roll that follows the action's own, below. What it did is told before the action.
    const bonusUsed = reading.bonus
      ? await useBonus({
          characters: updatedCharacters,
          actorId: args.npc.id,
          bonus: reading.bonus,
          floor: async () => floor,
          ask,
          d20: dice.d20,
          roll: dice.roll,
          by: npcStep(args.npc),
          names: storyNames(args.turn.characters),
          lighting,
        })
      : undefined
    if (bonusUsed) updatedCharacters = bonusUsed.characters.map(afterHarm)
    const bonusFacts = bonusUsed?.fact ? [bonusUsed.fact] : []
    // The roll a Bonus Action leaves to follow the action's own (the Hide of Cunning Action), rolled for the NPC as the
    // action's own check is, with what it puts at stake.
    const rollFollow = (next: RequiredRoll | undefined): { beats: StoryBeat[]; facts: string[] } => {
      const npcNow = updatedCharacters.find((character) => character.id === args.npc.id)
      if (!npcNow || !next || !("check" in next)) return { beats: [], facts: [] }
      const thrown = resolveCheck({
        dice: d20sOf(dice, next.mode),
        bonus: next.modifier,
        dc: next.difficulty,
        mode: next.mode,
        fails: !!saveFailedBy(npcNow, next.check),
        adds: checkAdds(npcNow, next.check, dice.roll),
      })
      const staked = applyStakes({ characters: updatedCharacters, stakes: next.stakes, outcome: thrown.success ? "success" : "failure", roll: dice.roll, rules: args.rules })
      // A Hide keeps its total, and a hero whose Passive Perception meets it notices at once (../sheet/hiding).
      const settled = { ...staked, ...hidingAfterRoll({ characters: staked.characters, rollerId: args.npc.id, roll: next, result: thrown, conditions: staked.conditions, facts: staked.facts, lighting, floor }) }
      updatedCharacters = settled.characters
      return {
        beats: [rollBeat(npcStep(args.npc), args.npc, next.rollType, thrown, settled.harm, settled.conditions), ...noticeBeats(npcStep(args.npc), settled.noticed, updatedCharacters)],
        facts: [`${args.npc.name} rolls ${next.rollType}: ${thrown.total} against ${next.difficulty}, ${thrown.success ? "a success" : "a failure"}.`, ...settled.facts],
      }
    }
    const following = (made: RequiredRoll) => {
      const npcNow = updatedCharacters.find((character) => character.id === args.npc.id)
      return rollFollow(npcNow && followingRoll({ character: npcNow as InScene, made, present: updatedCharacters as InScene[], floor, lighting }))
    }

    console.log("[LLM] NPC roll requirement:", {
      requiresRoll: !!rollRequirement,
      rollType: rollRequirement?.rollType,
      difficulty: rollRequirement?.difficulty,
    })

    // A spell of the NPC's stat block: one with a spell attack came back as a roll, and any other as a cast to resolve.
    const casting = primary.kind === "cast" ? primary.cast : primary.kind === "roll" && isCastRoll(primary.roll) ? primary.roll : undefined
    if (casting) {
      // The engine resolves it by the spell's typed data and spends the stat block's count for it. The NPC's spell
      // attack and every target's saving throw are rolled here, a hero's too.
      const spell = spellById.get(casting.cast.spell)
      const again = casting.cast.again === true
      const cost = spell && !again ? castCost(args.npc, spell.id) : undefined
      if (!spell || (cost && "problem" in cost)) throw new Error(cost && "problem" in cost ? cost.problem : `"${casting.cast.spell}" is not a spell.`)
      const names = storyNames(args.turn.characters)
      // The heroes may counter it, and those Magic Missile is aimed at may cast Shield. A player's hero is asked, and
      // the turn waits on the answer as it does for Shield against an attack.
      const answered = cost ? reactionsToCast({ characters: updatedCharacters, casterId: args.npc.id, spell, targets: casting.cast.targets, ask, d20: dice.d20, roll: dice.roll, lighting }) : undefined
      if (answered) updatedCharacters = answered.characters
      const reacted = [...(cost ? spokenCast(npcStep(args.npc), args.npc, spell) : []), ...(answered ? castAnswerBeats(npcStep(args.npc), answered, names) : [])]
      const cast =
        answered?.countered || !(again || cost)
          ? undefined
          : (() => {
              const how = {
                characters: updatedCharacters,
                casterId: args.npc.id,
                targets: casting.cast.targets,
                ...(spell.attack ? { attackDice: d20sOf(dice, casting.mode) } : {}),
                mode: casting.mode,
                d20: dice.d20,
                roll: dice.roll,
                rules: args.rules,
                damageType: casting.cast.damageType,
                skill: casting.cast.skill,
                choice: casting.cast.choice,
                cover: casting.cast.cover,
                measured: casting.cast.measured,
                at: casting.cast.at,
                to: casting.cast.to,
                floor,
              }
              return again ? castAgain({ ...how, spellId: spell.id }) : castSpell({ ...how, spell, level: casting.cast.level })
            })()
      // Countered, the action is spent and the cast is not made, and a slot is not expended.
      const spentCost = cost && (answered?.countered ? costWhenCountered(cost.cost) : cost.cost)
      const spent = (cast?.characters ?? updatedCharacters).map((character) => (character.id === args.npc.id && spentCost ? withCastSpent(character, spentCost) : character))
      // One the spell moved by force (Thunderwave's push) comes into the areas and ground hazards on its way (../sheet/spell-rounds `areasForced`).
      const forced = areasForced({
        before: updatedCharacters,
        after: afterRoll(spent, args.npc.id, casting, 0, floor),
        d20: dice.d20,
        roll: dice.roll,
        rules: args.rules,
        floor,
        encounterId: args.turn.encounterId,
      })
      const kept = settleConcentration({
        before: args.turn.characters,
        after: forced.characters,
        bonus: (caster) => checkBonus(caster, { kind: "save", ability: "con" }),
        modes: classConcentrationModes,
        d20: dice.d20,
        by: args.npc.id,
      })
      updatedCharacters = kept.characters.map((character) => afterHarm(character))
      const thrown = cast?.attack?.roll
      if (thrown) rollInfo = { rollType: spell.name, difficulty: thrown.armorClass, baseRoll: thrown.natural, modifier: thrown.bonus, result: thrown.total, success: thrown.hit }
      const then = following(casting)
      const facts = [...leavingFacts, ...bonusFacts, ...(answered?.facts ?? []), ...(cast?.facts ?? []), ...forced.told.map((fact) => fact.text), ...kept.facts, ...then.facts]
      console.log("[LLM] NPC casts:", { spell: spell.id, targets: casting.cast.targets, facts })
      const outcomeResult = await generateNpcOutcome(
        buildNpcOutcomePrompt({
          contextString: args.npcActionContext.contextString,
          npcDetails: args.npcActionContext.npcDetails,
          playerCharacters: args.npcActionContext.playerCharacters,
          npcName: args.npc.name,
          actionSummary: args.actionResult.actionSummary,
          rollType: spell.name,
          result: thrown?.total ?? 0,
          difficulty: casting.difficulty,
          success: thrown ? thrown.hit : !answered?.countered,
          scene: args.scene,
          spell: { name: spell.name, facts, ...(casting.cast.measured ? { targets: casting.cast.targets.map((id) => names[id] ?? id) } : {}), ...(cast && !isEngineSpell(spell) ? { text: spell.description } : {}) },
        }),
        args.npc.id
      )
      const outcome = cleanStoryMetered(outcomeResult.beats, args.scene, npcStep(args.npc), ports.meter)
      beatsToAppend = [
        ...reacted,
        ...(cast ? castBeats(npcStep(args.npc), args.npc, spell, cast, names, "casts", casting.cast.place, casting.cast) : []),
        ...forced.told.map((fact): StoryBeat => ({ kind: "feature", by: npcStep(args.npc), character: fact.character, name: fact.spell, text: fact.text })),
        ...kept.saves.map((save) => concentrationBeat(npcStep(args.npc), save, names)),
        ...kept.ended.map((loss) => concentrationEndedBeat(npcStep(args.npc), loss, names)),
        ...then.beats,
        ...(primary.kind === "cast" ? withoutCastEffect(outcome, args.npc.id) : outcome),
      ]
      effects = outcomeResult.effects
      updatedCharacters = applyNpcEffectsToCharacters({ characters: updatedCharacters, npcId: args.npc.id, effects })
    } else if (rollRequirement && isAttackRoll(rollRequirement)) {
      // An attack: the engine rolls to hit and for damage, and changes the target's hit points. An NPC whose stat block
      // has a Multiattack makes all of it, and an NPC with a rules sheet attacks as a hero does, twice with Extra
      // Attack. Each attack after the first is the one the rules ask for next (`followingRoll`): at the same target, or
      // once that one is down or out of reach at the nearest enemy in reach, and none when no one is.
      const rolls: StoryBeat[] = []
      const facts: string[] = [...leavingFacts, ...bonusFacts]
      let required: RequiredRoll | undefined = rollRequirement
      const attackNames = storyNames(args.turn.characters)
      let before = args.turn.characters
      let struck = false
      // A caster a blow hurts saves to keep Concentration against that blow alone, and one it drops loses it.
      const settle = () => {
        const kept = settleConcentration({
          before,
          after: updatedCharacters,
          bonus: (caster) => checkBonus(caster, { kind: "save", ability: "con" }),
          modes: classConcentrationModes,
          d20: dice.d20,
          by: args.npc.id,
        })
        updatedCharacters = kept.characters
        before = updatedCharacters
        rolls.push(
          ...kept.saves.map((save) => concentrationBeat(npcStep(args.npc), save, attackNames)),
          ...kept.ended.map((loss) => concentrationEndedBeat(npcStep(args.npc), loss, attackNames))
        )
        facts.push(...kept.facts)
      }
      // What it walked through on the way first.
      settle()
      while (required && isAttackRoll(required)) {
        const { weapon, target: targetId } = required.attack
        const target = updatedCharacters.find((character) => character.id === targetId)
        if (!target || isDead(target)) break
        // The one hit may answer with Shield or Parry before the blow lands.
        const made = attackWithReactions({
          characters: updatedCharacters,
          attackerId: args.npc.id,
          targetId,
          weapon,
          dice: d20sOf(dice, required.mode),
          mode: required.mode,
          roll: dice.roll,
          rules: args.rules,
          cover: required.attack.cover,
          charge: required.attack.charge,
          ask,
        })
        const blow = made.blow
        updatedCharacters = made.characters.map((character) => (character.id === targetId ? afterHarm(character) : character))
        rolls.push(...made.reactions.map(told), attackBeat(npcStep(args.npc), args.npc, targetId, blow))
        facts.push(...made.reactions.map((taken) => taken.text), strikeFacts(args.npc.name, target.name, blow))
        rollInfo = { rollType: blow.attack.name, difficulty: blow.roll.armorClass, baseRoll: blow.roll.natural, modifier: blow.roll.bonus, result: blow.roll.total, success: blow.roll.hit }
        struck ||= blow.roll.hit
        settle()
        const attacker = updatedCharacters.find((character) => character.id === args.npc.id)
        required = attacker && followingRoll({ character: attacker as InScene, made: required, present: updatedCharacters as InScene[], floor, lighting })
      }
      // What the attack used up: an ally's Help against the target, and the NPC's own hiding. Then what a Bonus Action
      // left to follow the attacks: a Hide, which hides it anew.
      updatedCharacters = afterRoll(updatedCharacters, args.npc.id, rollRequirement)
      const then = rollFollow(required)
      facts.push(...then.facts)
      console.log("[LLM] NPC attacks:", facts)

      const outcomeResult = await generateNpcOutcome(
        buildNpcOutcomePrompt({
          contextString: args.npcActionContext.contextString,
          npcDetails: args.npcActionContext.npcDetails,
          playerCharacters: args.npcActionContext.playerCharacters,
          npcName: args.npc.name,
          actionSummary: args.actionResult.actionSummary,
          rollType: rollRequirement.rollType,
          result: rollInfo?.result ?? 0,
          difficulty: rollRequirement.difficulty,
          success: struck,
          scene: args.scene,
          attacks: facts,
        }),
        args.npc.id
      )
      beatsToAppend = [
        ...rolls,
        ...then.beats,
        ...cleanStoryMetered(outcomeResult.beats, args.scene, npcStep(args.npc), ports.meter),
      ]
      // The harm is the engine's. The outcome may still hand over an item.
      effects = outcomeResult.effects
      updatedCharacters = applyNpcEffectsToCharacters({ characters: updatedCharacters, npcId: args.npc.id, effects })
    } else if (rollRequirement && "check" in rollRequirement) {
      // A check or a save: the NPC rolls with its stat block's bonus, which the requirement already carries, and the
      // engine settles what the roll put at stake before anyone tells it.
      const failedBy = saveFailedBy(args.npc, rollRequirement.check)
      const thrown = resolveCheck({
        dice: d20sOf(dice, rollRequirement.mode),
        bonus: rollRequirement.modifier,
        dc: rollRequirement.difficulty,
        mode: rollRequirement.mode,
        fails: !!failedBy,
        adds: checkAdds(args.npc, rollRequirement.check, dice.roll),
      })
      // The heroes' reactions to a check that succeeds: a Bard may take a die off it with Cutting Words.
      const cut = checkWithReactions({ characters: updatedCharacters, rollerId: args.npc.id, result: thrown, roll: dice.roll, ask, save: rollRequirement.check.kind === "save" })
      updatedCharacters = cut.characters
      // A failed save is answered as every save is (../sheet/save-rules `answeredSave`): a Legendary creature may choose
      // to succeed, and a feature may still rescue it, judged on what the read put at stake on the NPC.
      const check = rollRequirement.check
      const saver = updatedCharacters.find((character) => character.id === args.npc.id) ?? args.npc
      const answer =
        check.kind === "save"
          ? answeredSave({
              character: saver,
              ability: check.ability,
              result: cut.result,
              stakes: saveStakesOf(rollRequirement.stakes, args.npc.id),
              failedBy: !!failedBy,
              d20: dice.d20,
              roll: dice.roll,
              present: updatedCharacters,
            })
          : { result: cut.result }
      const answered = withSaveAnswered(updatedCharacters, args.npc.id, answer, answer.result, args.npc.name)
      updatedCharacters = answered.characters
      const rolled = answer.result
      const { natural: baseRoll, bonus: modifier, total: result, success } = rolled
      rollInfo = {
        rollType: rollRequirement.rollType,
        difficulty: rollRequirement.difficulty,
        baseRoll,
        modifier,
        result,
        success,
      }
      const staked = applyStakes({ characters: updatedCharacters, stakes: rollRequirement.stakes, outcome: success ? "success" : "failure", roll: dice.roll, rules: args.rules })
      // A Hide keeps its total and may be noticed at once, and a Search finds who its total meets (../sheet/hiding).
      const settled = {
        ...staked,
        ...hidingAfterRoll({ characters: staked.characters, rollerId: args.npc.id, roll: rollRequirement, result: rolled, conditions: staked.conditions, facts: staked.facts, lighting, floor, among: args.among }),
      }
      const stayed = settleConcentration({
        before: args.turn.characters,
        after: afterRoll(settled.characters, args.npc.id, rollRequirement),
        bonus: (caster) => checkBonus(caster, { kind: "save", ability: "con" }),
        modes: classConcentrationModes,
        d20: dice.d20,
        by: args.npc.id,
      })
      updatedCharacters = stayed.characters
      const then = following(rollRequirement)
      console.log("[LLM] NPC dice roll:", { rollType: rollRequirement.rollType, result, difficulty: rollRequirement.difficulty, success, harm: settled.facts })

      const outcomeResult = await generateNpcOutcome(
        buildNpcOutcomePrompt({
          contextString: args.npcActionContext.contextString,
          npcDetails: args.npcActionContext.npcDetails,
          playerCharacters: args.npcActionContext.playerCharacters,
          npcName: args.npc.name,
          actionSummary: args.actionResult.actionSummary,
          rollType: rollRequirement.rollType,
          result,
          difficulty: rollRequirement.difficulty,
          success,
          scene: args.scene,
          harm: [
            ...leavingFacts,
            ...bonusFacts,
            ...cut.reactions.map((taken) => taken.text),
            ...(failedBy ? [`${args.npc.name} is ${failedBy} and fails this saving throw outright.`] : []),
            ...answered.facts,
            ...settled.facts,
            ...stayed.facts,
            ...then.facts,
          ],
        }),
        args.npc.id
      )
      const checkNames = storyNames(args.turn.characters)
      beatsToAppend = [
        ...cut.reactions.map(told),
        rollBeat(npcStep(args.npc), args.npc, rollRequirement.rollType, rolled, settled.harm, settled.conditions),
        ...noticeBeats(npcStep(args.npc), settled.noticed, updatedCharacters),
        ...stayed.saves.map((save) => concentrationBeat(npcStep(args.npc), save, checkNames)),
        ...stayed.ended.map((loss) => concentrationEndedBeat(npcStep(args.npc), loss, checkNames)),
        ...then.beats,
        ...cleanStoryMetered(outcomeResult.beats, args.scene, npcStep(args.npc), ports.meter),
      ]
      effects = outcomeResult.effects
      updatedCharacters = applyNpcEffectsToCharacters({ characters: updatedCharacters, npcId: args.npc.id, effects })
    } else if (primary.kind === "feature") {
      // An action of the stat block that is a save (a breath weapon): the engine rolls every target's save and the
      // damage, and spends its use, as a hero's Channel Divinity is resolved. It is told by the path of a cast.
      const featureRoll = primary.feature
      const used = featureResolver(featureRoll.feature.id)({
        characters: updatedCharacters as Featured[],
        actorId: args.npc.id,
        feature: featureRoll.feature,
        d20: dice.d20,
        roll: dice.roll,
        rules: args.rules,
        floor: floor && shoveFloor(floor, args.encounterContext),
      })
      const kept = settleConcentration({
        before: args.turn.characters,
        after: (used.characters as TurnCharacter[]).map(afterHarm),
        bonus: (caster) => checkBonus(caster, { kind: "save", ability: "con" }),
        modes: classConcentrationModes,
        d20: dice.d20,
        by: args.npc.id,
      })
      updatedCharacters = kept.characters
      const then = following(featureRoll)
      const names = storyNames(args.turn.characters)
      const facts = [...leavingFacts, ...bonusFacts, ...(used.problem ? [used.problem] : used.facts), ...kept.facts, ...then.facts]
      console.log("[LLM] NPC uses:", { feature: featureRoll.feature, facts })
      const outcomeResult = await generateNpcOutcome(
        buildNpcOutcomePrompt({
          contextString: args.npcActionContext.contextString,
          npcDetails: args.npcActionContext.npcDetails,
          playerCharacters: args.npcActionContext.playerCharacters,
          npcName: args.npc.name,
          actionSummary: args.actionResult.actionSummary,
          rollType: used.name,
          result: 0,
          difficulty: featureRoll.difficulty,
          success: !used.problem,
          scene: args.scene,
          spell: { name: used.name, facts, verb: "uses", targets: featureRoll.feature.targets.map((id) => names[id] ?? id) },
        }),
        args.npc.id
      )
      beatsToAppend = [
        ...castBeats(npcStep(args.npc), args.npc, { name: used.name }, used, names, "uses"),
        ...kept.saves.map((save) => concentrationBeat(npcStep(args.npc), save, names)),
        ...kept.ended.map((loss) => concentrationEndedBeat(npcStep(args.npc), loss, names)),
        ...then.beats,
        ...cleanStoryMetered(outcomeResult.beats, args.scene, npcStep(args.npc), ports.meter),
      ]
      effects = outcomeResult.effects
      updatedCharacters = applyNpcEffectsToCharacters({ characters: updatedCharacters, npcId: args.npc.id, effects })
    } else {
      // What the rules of space would not allow is told as an entry of its own. The NPC's own telling was written before
      // the ruling, as though the act were done (Silas "drives a dagger at Thalbern" from 7 feet off), so the turn is told
      // again from the ruling: what the NPC did instead, and nothing of what was not done.
      updatedCharacters = afterRuling(updatedCharacters, args.npc.id, reading.ruling)
      const rulingTold = reading.ruling?.told ?? reading.ruling?.text ?? ""
      const ruled: StoryBeat[] = reading.ruling ? [{ kind: "feature", by: npcStep(args.npc), character: args.npc.id, name: reading.ruling.name, text: rulingTold }] : []
      // If the NPC declared an attack but no roll, cast, or ruling was produced (e.g., reloading/repositioning without
      // a resolved attack roll), retell the turn so unrolled shot/strike prose never leaks into the story.
      // Likewise, if moving triggered settled effects (such as Grease knocking them Prone or an Opportunity Attack
      // hitting them), retell the turn so pre-move prose never narrates them sprinting or acting as though untouched.
      const unrolledAttack = !reading.ruling && args.actionResult.actionType === "attack"
      const movementInterrupt = !reading.ruling && leavingFacts.length > 0
      const retold =
        reading.ruling || unrolledAttack || movementInterrupt
          ? await generateNpcOutcome(
              buildNpcOutcomePrompt({
                contextString: args.npcActionContext.contextString,
                npcDetails: args.npcActionContext.npcDetails,
                playerCharacters: args.npcActionContext.playerCharacters,
                npcName: args.npc.name,
                actionSummary: args.actionResult.actionSummary,
                rollType: reading.ruling ? reading.ruling.name : movementInterrupt ? "Movement Interrupted" : "No Attack Roll",
                result: 0,
                difficulty: 0,
                success: false,
                scene: args.scene,
                attacks: [
                  ...leavingFacts,
                  reading.ruling
                    ? `${rulingTold} Tell only what ${args.npc.name} does instead, and none of what was not done.`
                    : movementInterrupt
                      ? `The events during ${args.npc.name}'s movement above already happened. Retell ${args.npc.name}'s turn honoring every settled effect (such as falling Prone, taking damage, or being halted) — never narrate them sprinting or acting as though untouched.`
                      : `No attack roll was made on this turn. Tell only ${args.npc.name}'s positioning, reload, or threat without narrating a shot, strike, or blow being fired or landing.`,
                ],
              }),
              args.npc.id
            ).catch(() => undefined)
          : undefined
      beatsToAppend = [...cleanStoryMetered(retold?.beats ?? args.actionResult.beats, args.scene, npcStep(args.npc), ports.meter), ...ruled]
      effects = retold ? retold.effects : args.actionResult.effects
      // An action with no roll (Dodge, Help) is the NPC's whole turn, and leaves its mark.
      if (reading.action) updatedCharacters = takeAction(updatedCharacters, args.npc.id, reading.action).characters

      updatedCharacters = applyNpcEffectsToCharacters({ characters: updatedCharacters, npcId: args.npc.id, effects })
    }

    // What happened as the NPC moved is told first, then its Bonus Action.
    beatsToAppend = [...leaving, ...(bonusUsed?.beats ?? []), ...beatsToAppend]
    return {
      updatedCharacters,
      rollInfo,
      effects,
      beatsToAppend,
    }
  }
  return { resolveNpcTurnRollOrDirectBranch }
}
