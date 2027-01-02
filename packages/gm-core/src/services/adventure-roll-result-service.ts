import { z } from "zod"
import { sideOf } from "../sheet/sides"
import { type CrimeCharacter, recordWitnessedCrime, resolvePickpocketAfterRoll } from "../sheet/crime"
import { type Drift, floorOf } from "../sheet/drift"
import { awardHazardLoot, type HazardCharacter, type HazardRef, hazardsAfterRoll, hazardsAfterSpell } from "../sheet/hazards"
import type { EncounterHazards, HazardRuntimeState } from "../sheet/hazards-state"
import { puzzleAfterRoll } from "../sheet/puzzles"
import { standingWords } from "../sheet/placement"
import type { Sheet } from "../sheet/sheet"
import { type Lighting, lightingWords } from "../sheet/sight"
import { type CrimeRuntimeState, crimeNote } from "../story/crime-state"
import { applyWorldEffects, type WorldState } from "../story/world-state"
import { withMaterialSpent } from "../sheet/costly-materials"
import type { GmPorts } from "../ports"
import { afterRoll } from "../sheet/actions"
import { withAttackSpent } from "../sheet/ammunition"
import { type Strike, strikeFacts, withArmedWeapon } from "../sheet/attack"
import { followingRoll, type InScene } from "../sheet/attack-roll"
import { checkBonus, resolveCheck } from "../sheet/check"
import {
  afterFelled,
  classCheckBonus,
  classConcentrationModes,
  classD20Floor,
  classTotalFloor,
  type DieHolder,
  type Featured,
  failedRollDieOf,
  rescuedCheck,
  resolveChosenCast,
  shapedCast,
} from "../sheet/class-rules"
import { cannotMove, saveFailedBy } from "../sheet/conditions"
import { costWhenCountered, reactionsToCast } from "../sheet/counterspell"
import { afterHarm, thrownDeathSave } from "../sheet/death"
import { settleFlight } from "../sheet/flight"
import { normalizeHazardState } from "../sheet/hazards-state"
import { upsertWorldObject } from "../sheet/world-objects"
import { featureResolver, inspirationHelps, inspiredCheck } from "../sheet/features"
import { applyStakes } from "../sheet/harm"
import { hidingAfterRoll, noticeBeats } from "../sheet/hiding"
import { hiddenStrangers, spottedBeat } from "../sheet/strangers"
import { legendaryActionsOf } from "../sheet/legendary-actions"
import { hidesFrom, mayHide } from "../sheet/moves"
import { attackWithReactions, featherFallReactions, hellishRebukeOnDamage, ordered } from "../sheet/reactions"
import { answeredSave, auraOnSave, saveStakesOf, withSaveAnswered } from "../sheet/save-rules"
import { checkAdds, saveBonusFor, settleConcentration } from "../sheet/spell-effects"
import { areasForced } from "../sheet/spell-rounds"
import { type CastCost, castAgain, castCost, castSpell, isEngineSpell, spellById, spellcastingFor, withCastPaid } from "../sheet/spells"
import { activeSurfaces, spellElementOf, triggerSurfaceReaction } from "../sheet/surface-reactions"
import { assistAddsOf, assistInspiredOf } from "../sheet/roll-assist"
import { resolveScrollCheck } from "../sheet/scrolls"
import { effectiveFloor } from "../sheet/traversal"
import { withSlot } from "../sheet/turn-slot"
import { type WorldObjectsState, worldObjectsAfterSpell, worldObjectsPromptLines } from "../sheet/world-objects"
import type { StoryBeat } from "../story/beats"
import { cleanStoryMetered, type StoryScene } from "../story/clean"
import { type KnownFact, ledgerNote } from "../story/knowledge"
import { castLimitsNote } from "../story/limits"
import { namesHeard, namesNote } from "../story/names"
import { storyRules } from "../story/prompt"
import { lastStep, storyNames, storyText } from "../story/render"
import { type SceneFact, sceneStateNote } from "../story/scene-state"
import { spokenCast } from "../story/spell-words"
import { reactionBeat, attackBeat, weaponSpellBeats, castAnswerBeats, castBeats, concentrationBeat, concentrationEndedBeat, rollBeat, sceneFor, storyOutputObject, withoutCastEffect, withStory } from "../story/turn"
import type { TurnCharacter } from "../types/adventure"
import type { AdventurePlan } from "../types/adventure-plan"
import { d20sFor, rollD20, rollDie } from "../utils/game-utils"
import { CONTINUITY_RULE, FAILED_ROLL_RULE, KNOWLEDGE_RULE } from "../utils/narrative-utils"
import { modeOf } from "../sheet/encounter-mode"
import { hasFled, isDead, isDown, isHumanOwnedSummon, takesTurn } from "../utils/turn-actors"
import { DEATH_SAVE, isAttackRoll, isCastRoll, isDeathSaveRoll, isFeatureRoll, type RequiredRoll } from "../validations/roll-requirement-schema"
import { gmNotesWithRules } from "../wiki-adventures/player-safety"
import { failedCrossing, heroMove, heroMoveAfter } from "./hero-move"
import { legendaryAfterTurn } from "./legendary-action-service"
import { applyToldMoves, type ToldMove, toldMoves } from "./told-moves"

export function getEncounterInstructionsFromPlan(plan: AdventurePlan, encounterId: string): string {
  for (const section of plan.sections) {
    for (const scene of section.scenes) {
      const encounter = scene.encounters.find((entry: { id: string }) => entry.id === encounterId)
      if (encounter) {
        return encounter.instructions || ""
      }
    }
  }
  return ""
}

export function buildRollOutcomePrompt(args: {
  narrativeContext: string
  encounterInstructions: string
  presentNpcs: string
  // The absolute rules in the present NPCs' behavior.
  cast?: string
  dead: string[]
  playerActionText: string
  characterName: string
  rollType: string
  totalResult: number
  difficulty: number
  margin: number
  scene: StoryScene
  ledger?: string
  // An attack the engine has already resolved, in plain words: the hit or miss, the damage and how the target stands.
  attack?: string
  // What the roll did to hit points and conditions, already settled by the engine, in plain words.
  harm?: string[]
  // A spell cast, already resolved by the engine: its name, what it did in plain words, and for a utility spell the
  // spell's own text, which binds what it can do.
  spell?: { name: string; facts: string[]; text?: string; verb?: string }
  // What else the game settled as this happened: a caster losing Concentration.
  also?: string[]
  // Where everyone stands now, in the engine's words (standingWords). None when the encounter has no floor.
  standing?: string
  // Settled acts, weapons/objects in hand, and escalations in this scene (../story/scene-state).
  sceneState?: string
  // Tail of the immediately preceding round on the same set, so roll narration never contradicts recent events.
  previousRound?: string
  // Living NPCs who still have their own upcoming turn to act/speak this round; leave their dialogue to their turn.
  upcomingNpcs?: string[]
  // True when the roll itself resolves a direct social check (Persuasion, Deception, Intimidation, Performance).
  isSocialCheck?: boolean
}): string {
  const deferDialogue = Boolean(args.upcomingNpcs?.length) && !args.isSocialCheck
  return `
Context:
${args.previousRound ? `Previous Round (same scene, for continuity):\n${args.previousRound}\n\n` : ""}${args.narrativeContext}
${args.sceneState ? `\n${args.sceneState}\n` : ""}${args.ledger ? `\n${args.ledger}\n` : ""}
Encounter Instructions:
${args.encounterInstructions}

CRITICAL: The encounter instructions may contain conditional statements (e.g., "If X is present..."). Only reference characters, objects, or events mentioned in conditionals if those conditions are actually met in the current scene. Do NOT assume conditional elements are present unless explicitly confirmed.

NPCs ACTUALLY PRESENT in this encounter:
${args.presentNpcs || "None"}
${args.cast ? `\n${args.cast}\n` : ""}${args.dead.length ? `\nDEAD: ${args.dead.join(", ")}. The dead do not act, speak or move, and are never described alive.\n` : ""}
IMPORTANT: Only reference NPCs listed above. Do NOT reference characters mentioned in conditional statements unless they are confirmed to be present.
${args.standing ? `\n${args.standing}\nTell each one where this shows them: Silas, gone out on the foredeck, does not stagger against the crate in the cabin. If ${args.characterName}'s move ran short before reaching what their action aimed for, narrate them where this actually shows them rather than arriving somewhere they did not reach.\n` : ""}
Player action (verbatim): """${args.playerActionText}"""
  
${
  args.spell
    ? `${args.characterName} ${args.spell.verb ?? "casts"} ${args.spell.name}.${
        args.spell.facts.length
          ? `\nThe game has already rolled ${args.spell.verb ? "it" : "this spell"}:\n${args.spell.facts.map((line) => `- ${line}`).join("\n")}\nTell it exactly as stated: each hit, miss and save, and how each one stands after it. Add no other harm, healing or condition and undo none of it. When a target succeeds on a saving throw against a spell with no effect on a pass, never describe the spell taking hold, binding, paralyzing, or clamping down on them even briefly in an earlier beat; tell the cast and its failure to take hold together. Give no number.`
          : ""
      }${
        args.spell.text
          ? `\nThe spell does what its own text says and no more:\n"""${args.spell.text}"""\nIt changes no one's hit points or conditions. Tell what it shows or does here, from the encounter instructions and the story so far, and invent nothing it would reveal.`
          : ""
      }`
    : args.attack
      ? `${args.attack}\nThe game has already rolled this attack and its damage. Tell the blow exactly as stated: the hit or the miss, and how the target stands after it. Add no other harm and undo none of it. Give no number.`
      : `A dice roll was made for ${args.characterName}: ${args.rollType} (Result: ${args.totalResult}, Difficulty: ${args.difficulty}, Margin: ${args.margin}).${
          args.harm?.length
            ? `\nThe game has already settled what this did to hit points and conditions:\n${args.harm.map((line) => `- ${line}`).join("\n")}\nTell it exactly as stated. Add no other harm, healing or condition and undo none of it. Give no number.`
            : "\nThis roll changes no one's hit points or conditions. No one is wounded, healed, knocked down, knocked out or killed by it."
        }`
}
${args.also?.length ? `\nThe game has also settled this, which holds as stated:\n${args.also.map((line) => `- ${line}`).join("\n")}\n` : ""}
  Guidelines:
  - Narrate the immediate physical, sensory, or mechanical result of ${args.characterName}'s roll (what they perceive, accomplish, fail to conceal, or land, plus any immediate physical effect on the scene).
  - ${
    deferDialogue
      ? `UPCOMING NPC TURNS THIS ROUND: ${args.upcomingNpcs!.join(", ")}. Do NOT put spoken dialogue ("line" beats), searches, threats, confrontations, or tactical decisions onto these NPCs inside this roll outcome — show at most a brief involuntary physical notice (a turned head, eyes narrowing, a hand tensing on a hilt) and leave their words, searches, and decisions for their own turns.`
      : `Include a brief spoken NPC reaction ONLY when this roll directly resolves a social exchange or immediately requires an answer; otherwise prefer concise physical or environmental narration.`
  }
  - Do not narrate speech or actions for player characters.
  - Return no beats only if the action is EXCLUSIVELY between player characters with no NPC involvement AND no environmental consequences.
  - Do not invent new objects, people, events, or details. Use only the encounter instructions/intro and established narrative. Someone or something the player's action names that is not established is not there. A position, state or fact the player's action assumes, such as where someone is, holds only if the story shows it. Tell the outcome against the scene as the story shows it.
  - Decide only what this roll decides. Nothing else is resolved here: no one else is killed, captured or beaten. If the player packed a second full Action into the same turn (such as both escaping a grapple AND commanding Mage Hand or casting another spell), narrate ONLY the resolved roll/action above and do not also grant that extra action in this beat. Do not play out an NPC's full search, investigation, or departure inside a hero's roll outcome when that NPC still has a turn of its own this round: show only the immediate result of this roll and let the NPC act on its turn.
  - ${CONTINUITY_RULE}${args.margin < 0 ? `\n  - This roll failed. ${FAILED_ROLL_RULE}` : ""}
  - Only reference NPCs that are actually present (listed above).
  - ${KNOWLEDGE_RULE}

Write the immediate outcome of the roll as beats: at most 2 short sentences of narration and action, 40 words in all. Say what the action did and where it leaves the characters. Do not describe the hero's action or its wind-up again, since the story has just told it, and do not describe again what the Context already describes. ${
    deferDialogue
      ? `Leave spoken lines to each NPC's own turn: emit narration and brief physical action beats only (no "line" beats).`
      : `An NPC's spoken line is optional and brief (1 short sentence, around 20 words), only when this roll directly calls for an immediate answer, and never one that NPC has already said in the Context, in the same or other words.`
  } The hero's own attack already shows as an effect, so give effects only to what an NPC does.

Write in third person PRESENT tense. Do not use semicolons. Never mention game mechanics, dice, or rules.

${storyRules(args.scene)}

Respond as JSON: { "beats": [...] }`.trim()
}

export function sanitizeRollOutcome(text: string): string {
  const rollOutcome = (text || "").trim()
  const metaCommentaryPatterns = [/\[No output provided.*?\]/i, /\[No narrative.*?\]/i, /\[Nothing to output.*?\]/i, /No output provided/i, /No narrative applies/i]
  const isMetaCommentary = metaCommentaryPatterns.some((pattern) => pattern.test(rollOutcome))
  return isMetaCommentary ? "" : rollOutcome
}

export function createAdventureRollResultService(ports: GmPorts) {
  const generateObject = ports.llm.generateObject.bind(ports.llm)
  async function resolvePlayerRollNarrativeAndCharacters(args: {
    turn: {
      _id: string
      encounterId: string
      title: string
      story: StoryBeat[]
      characters: TurnCharacter[]
      adventureId: string
      order?: number
      mode?: "exploration" | "combat"
      isFinalEncounter?: boolean
      sceneFacts?: SceneFact[]
      drift?: Drift
    }
    // Consecutive turns of this encounter up to and including `turn`, for engine-derived scene state.
    sceneTurns?: readonly { story: readonly StoryBeat[]; characters?: readonly TurnCharacter[] }[]
    // What an NPC remembers of the heroes here from earlier scenes (../story/replay), for the one a hero's words are to.
    replayFor?: (npc: TurnCharacter) => string
    character: TurnCharacter & { rollRequired: RequiredRoll }
    characterId: string
    // The d20s the roller threw. Any the roll still needs are rolled here: two with Advantage or Disadvantage.
    dice?: number[]
    // True when a human player saw a missed throw on the roll card and chose Keep Roll instead of spending held Bardic Inspiration.
    keepInspiration?: boolean
    encounterInstructions: string
    // The adventure's `playerDeath` rule. False leaves a hero who would die Stable at 0 hit points instead.
    playerDeath?: boolean
    // The adventure's premise, added to the GM's notes.
    premise?: string
    // What each character knows, so the outcome gives no one what they do not.
    knowledge?: KnownFact[]
    // The adventure's heroes start as strangers: the outcome is told whose names who has not heard.
    strangers?: boolean
    // Authored ambient encounter lighting ("sunlight" | "bright" | "dim" | "dark").
    lighting?: Lighting
    // Authored encounter locks, traps, secrets, and pockets, plus current adventure state.
    encounter?: EncounterHazards
    hazards?: HazardRuntimeState
    crime?: CrimeRuntimeState
    worldState?: WorldState
    worldObjects?: WorldObjectsState
    nowSeconds?: number
  }): Promise<{
    story: StoryBeat[]
    characters: TurnCharacter[]
    hazards?: HazardRuntimeState
    crime?: CrimeRuntimeState
    worldState?: WorldState
    worldObjects?: WorldObjectsState
    updatedHeroSheet?: Sheet
  }> {
    const required = args.character.rollRequired
    const { rollType, mode } = required
    const by = { step: "roll" as const, character: args.character.id }
    const rules = { playerDeath: args.playerDeath }
    // The hero's turn is over: a Legendary creature may act on it, told after the turn's own story (../sheet/legendary-actions).
    const afterTurn = async (done: { story: StoryBeat[]; characters: TurnCharacter[] }) => {
      if (!done.characters.some((character) => legendaryActionsOf(character))) return done
      const acted = legendaryAfterTurn({ characters: done.characters, endedId: args.characterId, floor: await floorOf(ports.content, args.turn), rules })
      return { story: [...done.story, ...acted.beats], characters: acted.characters }
    }
    if (isDeathSaveRoll(required)) {
      // A dying hero's Death Saving Throw: the rules decide it, and the roll beat tells it. No model is asked.
      // With Advantage (Beacon of Hope) the higher of two dice counts, its 1 or 20 too. An aura of one near adds to it,
      // and a feature may still rescue a failure (Indomitable), told before the roll's beat.
      const thrown = thrownDeathSave({ character: args.character, dice: d20sFor(mode, args.dice), mode, present: args.turn.characters, rules, d20: rollD20, roll: rollDie })
      const { saved, result } = thrown
      // The beat keeps the saves as this throw left them, and how it ended the hero's dying.
      const fate = saved.fate === "revived" ? ("revived" as const) : saved.fate === "dies" ? ("dead" as const) : saved.fate === "stable" ? ("stable" as const) : undefined
      const beat: StoryBeat = {
        ...rollBeat(by, args.character, DEATH_SAVE.rollType, { ...result, success: saved.success }),
        deathSave: { ...saved.saves, ...(fate ? { fate } : {}) },
      }
      const settled = args.turn.characters.map((character) =>
        character.id === args.characterId ? withSlot(saved.character, { phase: "complete", rollResult: result.natural }) : character
      )
      const answered = withSaveAnswered(settled, args.characterId, thrown.answer, result, args.character.name)
      const rescue = thrown.answer.rescued
      const told: StoryBeat[] = rescue ? [{ kind: "feature", by, character: rescue.by ?? args.characterId, name: rescue.name, text: answered.facts.join(" ") }] : []
      return afterTurn({ ...withStory(args.turn, [...told, beat]), characters: answered.characters })
    }
    let turnCharacters = args.turn.characters
    // The encounter's floor: what a hit moves is walked over it, and what the roll used up reads it.
    const floor = await floorOf(ports.content, args.turn)
    let blow: Strike | undefined
    let stakeFacts: string[] = []
    let target: TurnCharacter | undefined
    let rolls: StoryBeat[]
    // A spell cast, for the outcome's prompt.
    let spellCast: { name: string; facts: string[]; text?: string; verb?: string } | undefined
    // Everyone the roll fell on, who stay named among those present so the outcome can tell them falling.
    let struckIds: string[] = []
    let numbers: { natural: number; bonus: number; total: number; against: number; success: boolean }
    // What rolling a Bardic Inspiration die on the roller's failed roll spends (./class-rules `failedRollDie`): a held die,
    // or a use of Peerless Skill's where the roll then succeeds.
    let spendDie: (<T extends DieHolder>(character: T) => T) | undefined
    if (isFeatureRoll(required)) {
      // A class feature used as the action (Channel Divinity), or a Beast's breath in Wild Shape: the engine rolls it and
      // every target's save, and spends the use, as it does a spell that asks for no throw. It is told by the same path
      // as a cast.
      const used = featureResolver(required.feature.id)({ characters: turnCharacters as Featured[], actorId: args.characterId, feature: required.feature, d20: rollD20, roll: rollDie, rules, floor: floor && effectiveFloor(floor, { encounter: args.encounter }) })
      turnCharacters = used.characters as typeof turnCharacters
      const { name } = used
      rolls = castBeats(by, args.character, { name }, used, storyNames(args.turn.characters), "uses")
      spellCast = { name, facts: used.problem ? [used.problem] : used.facts, verb: "uses" }
      struckIds = used.targets
      numbers = { natural: 0, bonus: 0, total: 0, against: 0, success: !used.problem }
    } else if (isCastRoll(required)) {
      // A spell: the engine resolves it by its typed data, and spends what it costs. A spell attack takes the caster's
      // d20. Any other takes none, and each target's saving throw is rolled here.
      // A spell the caster holds and uses again (Spiritual Weapon's attack) costs nothing and draws no reaction.
      const spell = spellById.get(required.cast.spell)
      if (!spell) throw new Error(`"${required.cast.spell}" is not a spell.`)
      const again = required.cast.again === true
      const cost = again
        ? undefined
        : castCost(args.character, spell.id, required.cast.ritual === true, required.cast.level, required.cast.item === true, required.cast.called === true, {
            lighting: args.lighting,
            present: turnCharacters,
          })
      if (cost && "problem" in cost) throw new Error(cost.problem)
      const names = storyNames(args.turn.characters)
      // The spell as the caster's choices make it (Metamagic): Subtle Spell's casting draws no Counterspell.
      const chosen = required.cast.choices
      const slot = cost && "cost" in cost && cost.cost.kind === "slot" ? cost.cost.level : undefined
      const shaped = shapedCast(chosen, { spell, level: required.cast.level ?? spell.level, slot, damageType: required.cast.damageType }).spell
      // Those of the other side may counter it, and those Magic Missile is aimed at may cast Shield, each by their
      // standing order at once: no one is asked on another's turn.
      const standing = turnCharacters
      const answered = cost
        ? reactionsToCast({
            characters: turnCharacters,
            casterId: args.characterId,
            spell: shaped,
            targets: required.cast.targets,
            ask: (offer) => ordered(standing.find((character) => character.id === offer.to)?.standingOrders, offer.id, offer.matters),
            d20: rollD20,
            roll: rollDie,
            lighting: args.lighting,
          })
        : undefined
      if (answered) turnCharacters = answered.characters
      // Their words come first: a countered spell was still spoken. An item is used with none.
      const reacted = [...(cost && !required.cast.item ? spokenCast(by, args.character, shaped, args.turn.story) : []), ...(answered ? castAnswerBeats(by, answered, names) : [])]
      // What paying for the cast comes to: an item's last charge may destroy it.
      let paidFacts: string[] = []
      const pay = <C extends (typeof turnCharacters)[number]>(character: C, paying: CastCost): C => {
        const paid = withCastPaid(character, paying, rollDie)
        paidFacts = paid.facts
        return paid.character
      }
      if (answered?.countered && cost) {
        // Countered: the action is spent and the cast is not made, and a slot is not expended.
        turnCharacters = turnCharacters.map((character) => (character.id === args.characterId ? pay(character, costWhenCountered(cost.cost)) : character))
        rolls = reacted
        spellCast = { name: spell.name, facts: [...answered.facts, ...paidFacts] }
        numbers = { natural: 0, bonus: 0, total: 0, against: 0, success: false }
      } else {
        // Higher-level Spell Scroll (above caster's highest slot): requires a spellcasting ability check DC = 10 + spellLevel.
        // On failure, per SRD 5.2.1, the scroll disintegrates with no effect.
        const scrollCheck =
          cost && "cost" in cost && cost.cost.kind === "item" && cost.cost.scroll && cost.known.item?.scrollCheckDc && args.character.sheet
            ? resolveScrollCheck(args.character.sheet, cost.cost.index, rollD20())
            : undefined
        if (scrollCheck && !("problem" in scrollCheck) && !scrollCheck.passed) {
          turnCharacters = turnCharacters.map((character) =>
            character.id === args.characterId ? { ...character, sheet: scrollCheck.sheet } : character
          )
          rolls = reacted
          spellCast = { name: spell.name, facts: [...(answered?.facts ?? []), scrollCheck.fact] }
          numbers = { natural: scrollCheck.natural, bonus: scrollCheck.modifier, total: scrollCheck.total, against: scrollCheck.dc, success: false }
        } else {
          const scrollFacts = scrollCheck && !("problem" in scrollCheck) ? [scrollCheck.fact] : []
          const assistInspired = assistInspiredOf(required)
          const how = {
            characters: turnCharacters,
            casterId: args.characterId,
            targets: required.cast.targets,
            ...(spell.attack ? { attackDice: d20sFor(mode, args.dice) } : {}),
            ...(spell.attack && assistInspired !== undefined ? { inspiredRoll: assistInspired } : {}),
            ...(spell.attack && args.keepInspiration ? { keepInspiration: true } : {}),
            mode,
            d20: rollD20,
            roll: rollDie,
            rules,
            damageType: required.cast.damageType,
            skill: required.cast.skill,
            choice: required.cast.choice,
            cover: required.cast.cover,
            measured: required.cast.measured,
            at: required.cast.at,
            to: required.cast.to,
            weapon: required.cast.weapon,
            floor,
            ...(required.cast.item ? { item: true } : {}),
            // A casting that spends no slot though the spell has a level: a feature's, a Ritual, an invocation's at will.
            ...(cost && "cost" in cost && cost.cost.kind !== "slot" && cost.cost.kind !== "item" ? { noSlot: true } : {}),
          }
          // A cast with the choices that ride it (Metamagic), each wrapped around the engine's own resolution.
          const cast = again
            ? castAgain({ ...how, spellId: spell.id })
            : resolveChosenCast({ choices: chosen, input: { ...how, spell, level: required.cast.level }, slot, resolve: (input) => castSpell(input) })
          const beforeCast = turnCharacters
          turnCharacters = cast.characters.map((character) => (character.id === args.characterId && cost ? pay(character, cost.cost) : character))
          // Hellish Rebuke: any creature damaged by the spell who can see the caster within 60 feet may react.
          const rebukeReactions: StoryBeat[] = []
          const rebukeFacts: string[] = []
          for (const targetId of required.cast.targets) {
            if (targetId === args.characterId) continue
            const prevHp = beforeCast.find((c) => c.id === targetId)?.hitPoints
            const nextHp = turnCharacters.find((c) => c.id === targetId)?.hitPoints
            if (prevHp !== undefined && nextHp !== undefined && nextHp < prevHp) {
              const rebuked = hellishRebukeOnDamage({
                characters: turnCharacters,
                hurtId: targetId,
                strikerId: args.characterId,
                d20: rollD20,
                roll: rollDie,
                rules,
                ask: (offer) => ordered(turnCharacters.find((character) => character.id === offer.to)?.standingOrders, offer.id, offer.matters),
                lighting: args.lighting,
              })
              turnCharacters = rebuked.characters
              for (const taken of rebuked.reactions) {
                rebukeReactions.push(reactionBeat(by, taken))
                rebukeFacts.push(taken.text)
              }
            }
          }
          // The costly material the spell consumes leaves the caster's pack (../sheet/costly-materials).
          let materialFacts: string[] = []
          if (required.cast.materials?.length) {
            turnCharacters = turnCharacters.map((character) => {
              if (character.id !== args.characterId || !character.sheet) return character
              const spent = withMaterialSpent(character.sheet, required.cast.materials!)
              materialFacts = spent.facts
              return { ...character, sheet: spent.sheet }
            })
          }
          rolls = [...reacted, ...castBeats(by, args.character, spell, cast, names, "casts", required.cast.place, required.cast), ...rebukeReactions]
          spellCast = { name: spell.name, facts: [...(answered?.facts ?? []), ...scrollFacts, ...cast.facts, ...paidFacts, ...materialFacts, ...rebukeFacts], ...(isEngineSpell(spell) ? {} : { text: spell.description }) }
          struckIds = required.cast.targets
          const thrown = cast.attack?.roll
          numbers = thrown
            ? { natural: thrown.natural, bonus: thrown.bonus, total: thrown.total, against: thrown.armorClass, success: thrown.hit }
            : { natural: 0, bonus: 0, total: 0, against: 0, success: true }
        }
      }
    } else if (isAttackRoll(required)) {
      // An attack: the engine rolls to hit against the target's Armor Class and, on a hit, the damage. The target's
      // hit points change here and nowhere else.
      target = turnCharacters.find((character) => character.id === required.attack.target)
      if (!target) throw new Error("The one attacked is no longer here.")
      // The one hit may answer with Parry or Shield before the blow lands. An NPC, and a hero on another hero's
      // turn, follow their standing order at once.
      const standing = turnCharacters
      const assistInspired = assistInspiredOf(required)
      const die = assistInspired !== undefined || args.keepInspiration ? undefined : failedRollDieOf(args.character, "attack")
      const made = attackWithReactions({
        characters: turnCharacters,
        attackerId: args.characterId,
        targetId: target.id,
        weapon: required.attack.weapon,
        dice: d20sFor(mode, args.dice),
        mode,
        roll: rollDie,
        rules,
        inspiration: die,
        ...(assistInspired !== undefined ? { inspiredRoll: assistInspired } : {}),
        cover: required.attack.cover,
        choices: required.attack.choices,
        charge: required.attack.charge,
        currentOrder: args.turn.order,
        offHand: required.attack.offHand,
        nick: required.attack.nick,
        cleave: required.attack.cleave,
        lighting: args.lighting,
        ask: (offer) => ordered(standing.find((character) => character.id === offer.to)?.standingOrders, offer.id, offer.matters),
      })
      blow = made.blow
      // The arrow is spent, or the dagger thrown lands where its target stands (../sheet/ammunition).
      const landsAt = target.position
      made.characters = made.characters.map((character) =>
        character.id === args.characterId
          ? withArmedWeapon(withAttackSpent(character, required.attack.weapon, { thrown: required.attack.thrown, landsAt }), required.attack.weapon, { thrown: required.attack.thrown })
          : character
      )
      if (die && made.blow.inspired !== undefined) spendDie = (character) => die.spend(character, made.blow.roll.hit)
      turnCharacters = made.characters.map((character) => (character.id === required.attack.target ? afterHarm(character) : character))
      rolls = [...made.reactions.map((taken) => reactionBeat(by, taken)), attackBeat(by, args.character, target.id, blow), ...weaponSpellBeats(by, args.character, target, blow, args.turn.story)]
      struckIds = [target.id]
      numbers = { natural: blow.roll.natural, bonus: blow.roll.bonus, total: blow.roll.total, against: blow.roll.armorClass, success: blow.roll.hit }
    } else {
      // The bonus is read from the sheet as the die lands, so the sheet is always the one source of it.
      // A condition may make the roller fail a saving throw outright, whatever the dice show.
      const failedBy = saveFailedBy(args.character, required.check)
      const assistAdds = assistAddsOf(required)
      const hasAssistGuidance = assistAdds.some((a) => a.from === "Guidance")
      const rawAdds = checkAdds(args.character, required.check, rollDie)
      const combinedAdds = [...(hasAssistGuidance ? rawAdds.filter((a) => a.from !== "Guidance") : rawAdds), ...assistAdds]
      const thrown = resolveCheck({
        dice: d20sFor(mode, args.dice),
        // Slow's −2 on a Dexterity save, and an aura of one near on any save (Aura of Protection).
        bonus: classCheckBonus(args.character, required.check) + saveBonusFor(args.character, required.check) + auraOnSave(args.character, required.check, args.turn.characters),
        dc: required.difficulty,
        mode,
        fails: !!failedBy,
        adds: combinedAdds,
        // Reliable Talent: a low die on a trained skill counts as a 10.
        least: classD20Floor(args.character, required.check),
        // Indomitable Might: a Strength check or save totals at least the Strength score.
        leastTotal: classTotalFloor(args.character, required.check),
      })
      // A player-applied Bardic Inspiration assist, or an automatic held/Peerless Skill die on a turnable failure.
      const assistInspired = assistInspiredOf(required)
      const die = assistInspired !== undefined || args.keepInspiration ? undefined : failedRollDieOf(args.character, required.check.kind === "save" ? "save" : "check")
      const lifted =
        assistInspired !== undefined
          ? { ...thrown, total: thrown.total + assistInspired, success: !failedBy && thrown.total + assistInspired >= thrown.dc, inspired: assistInspired }
          : !failedBy && !thrown.success && inspirationHelps(die, thrown.dc - thrown.total)
            ? inspiredCheck(thrown, die, rollDie)
            : thrown
      if (die && lifted.inspired !== undefined) spendDie = (character) => die.spend(character, lifted.success)
      // What the roller's class may still do for a failed check: a Fighter's Tactical Mind takes a d10, paid for with
      // Second Wind only when it then succeeds.
      const check = required.check
      const minded = failedBy
        ? undefined
        : rescuedCheck({
            character: args.character,
            check,
            result: lifted,
            roll: rollDie,
            staked: !!required.stakes?.some((stake) => stake.on === "failure" && stake.target === args.characterId && stake.kind !== "healing" && stake.kind !== "stabilize"),
          })
      const after = minded?.after
      if (after) turnCharacters = turnCharacters.map((character) => (character.id === args.characterId ? after(character) : character))
      // A failed save is answered as every save the engine rolls is (../sheet/save-rules `answeredSave`): a feature of
      // the roller's or of one near may still rescue it (Indomitable, Countercharm, Heroic Inspiration), judged on what
      // the read put at stake on them, and once what was already rolled for it is spent.
      const spentSoFar = die && lifted.inspired !== undefined ? die.spend(args.character, lifted.success) : args.character
      const answer =
        check.kind === "save"
          ? answeredSave({
              character: after ? after(spentSoFar) : spentSoFar,
              ability: check.ability,
              result: minded?.result ?? lifted,
              stakes: saveStakesOf(required.stakes, args.characterId),
              failedBy: !!failedBy,
              d20: rollD20,
              roll: rollDie,
              present: turnCharacters,
            })
          : { result: minded?.result ?? lifted }
      const result = answer.result
      const answered = withSaveAnswered(turnCharacters, args.characterId, answer, result, args.character.name)
      turnCharacters = answered.characters
      // Feather Fall: offer Reaction before falling stakes land (up to 5 visible falling creatures within 60 feet).
      const outcome = result.success ? "success" : "failure"
      const fallingIds = (required.stakes ?? [])
        .filter((stake) => (stake.on === "always" || stake.on === outcome) && stake.kind === "damage" && stake.cause === "fall")
        .map((stake) => stake.target)
      const fallAnswered = fallingIds.length
        ? featherFallReactions({
            characters: turnCharacters,
            fallingIds,
            ask: (offer) => ordered(turnCharacters.find((character) => character.id === offer.to)?.standingOrders, offer.id, offer.matters),
            lighting: args.lighting,
          })
        : undefined
      if (fallAnswered) turnCharacters = fallAnswered.characters
      const effectiveStakes =
        fallAnswered && fallAnswered.saved.size > 0
          ? (required.stakes ?? []).filter((stake) => {
              if (!fallAnswered.saved.has(stake.target)) return true
              if (stake.kind === "damage" && stake.cause === "fall") return false
              if (stake.kind === "condition" && stake.condition === "prone" && !stake.ends) return false
              return true
            })
          : required.stakes
      // What the roll put at stake is settled here, by the engine: who it hurts or heals, and how they stand after.
      const staked = applyStakes({ characters: turnCharacters, stakes: effectiveStakes, outcome, roll: rollDie, rules })
      // A Hide keeps its total and may be noticed at once, and a Search finds who its total meets (../sheet/hiding).
      const strangers = args.strangers ? hiddenStrangers(args.characterId, { characters: staked.characters, turns: [...(args.sceneTurns ?? []), args.turn], knowledge: args.knowledge }) : []
      const settled = {
        ...staked,
        ...hidingAfterRoll({ characters: staked.characters, rollerId: args.characterId, roll: required, result, conditions: staked.conditions, facts: staked.facts, lighting: args.lighting, floor, strangers }),
      }
      turnCharacters = settled.characters
      stakeFacts = [
        ...(failedBy ? [`${args.character.name} is ${failedBy} and fails this saving throw outright.`] : []),
        ...answered.facts,
        ...(fallAnswered?.reactions.map((r) => r.text) ?? []),
        ...settled.facts,
      ]
      const rescue = answer.rescued
      rolls = [
        ...(rescue ? [{ kind: "feature" as const, by, character: rescue.by ?? args.characterId, name: rescue.name, text: answered.facts.join(" ") }] : []),
        ...(fallAnswered?.reactions.map((taken) => reactionBeat(by, taken)) ?? []),
        {
          ...rollBeat(by, args.character, rollType, result, settled.harm, settled.conditions),
          ...(settled.stabilized ? { stabilized: settled.stabilized } : {}),
          ...(required.hazard?.kind === "pickpocket" && required.hazard.targetId ? { theft: { target: required.hazard.targetId } } : {}),
        },
        ...noticeBeats(by, settled.noticed, turnCharacters),
        ...(settled.spotted ?? []).flatMap((id) => {
          const other = turnCharacters.find((character) => character.id === id)
          return other ? [spottedBeat(args.character, other)] : []
        }),
      ]
      numbers = { natural: result.natural, bonus: result.bonus, total: result.total, against: result.dc, success: result.success }
    }
    let hazardFacts: string[] = []
    let nextHazards: HazardRuntimeState | undefined = args.hazards
    let nextCrime: CrimeRuntimeState | undefined = args.crime
    let nextWorldState: WorldState | undefined = args.worldState
    let nextWorldObjects: WorldObjectsState | undefined = args.worldObjects
    let updatedHeroSheet: Sheet | undefined
    let hazardsChanged = false
    let crimeChanged = false
    let worldChanged = false
    let worldObjectsChanged = false

    // Elemental spell casts react deterministically with overlapping ground surfaces & water (fire+oil/grease/web, cold+water, fire+ice, lightning+water, water/cold+fire).
    if (isCastRoll(required) && spellCast && (floor?.hazards?.length || floor?.water?.length || nextHazards?.surfaces?.length || activeSurfaces({ floor, characters: turnCharacters, state: nextHazards, encounterId: args.turn.encounterId }).length > 0)) {
      const castSpellObj = spellById.get(required.cast.spell)
      const spellDmgType = required.cast.damageType ?? castSpellObj?.damage?.[0]?.types?.[0]
      const element = spellElementOf(required.cast.spell, spellDmgType)
      if (element && castSpellObj) {
        const hitPoints = required.cast.at
          ? [required.cast.at]
          : required.cast.targets
              .map((id) => turnCharacters.find((c) => c.id === id)?.position)
              .filter((p): p is { x: number; y: number } => Boolean(p))
        const radius = castSpellObj.range.area?.size ?? 5
        const castDc = spellcastingFor(args.character, castSpellObj.id)?.saveDc ?? 12
        for (const pt of hitPoints) {
          const reacted = triggerSurfaceReaction({
            encounterId: args.turn.encounterId,
            element,
            area: { kind: "circle", x: pt.x, y: pt.y, radius },
            intense: castSpellObj.level >= 2,
            dc: castDc,
            by: args.characterId,
            characters: turnCharacters,
            floor,
            state: nextHazards,
            d20: rollD20,
            roll: rollDie,
            rules,
          })
          if (reacted.reactions.length > 0) {
            turnCharacters = reacted.characters
            nextHazards = reacted.state
            hazardsChanged = true
            hazardFacts.push(...reacted.facts)
            rolls = [...rolls, ...reacted.facts.map((text): StoryBeat => ({ kind: "feature", by, character: args.characterId, name: "Surface Reaction", text }))]
          }
        }
      }
    }

    // What the roll used up: an ally's Help, and the roller's own hiding when they attacked.
    turnCharacters = afterRoll(turnCharacters, args.characterId, required, blow?.taken, floor)
    // One the roll moved by force (a push, a Withdraw) comes into the areas and ground hazards on its way (../sheet/spell-rounds `areasForced`).
    const forced = areasForced({
      before: args.turn.characters,
      after: turnCharacters,
      d20: rollD20,
      roll: rollDie,
      rules,
      floor,
      hazards: nextHazards,
      encounterId: args.turn.encounterId,
    })
    turnCharacters = forced.characters
    if (forced.hazards && JSON.stringify(forced.hazards.surfaces ?? []) !== JSON.stringify(nextHazards?.surfaces ?? [])) {
      nextHazards = forced.hazards
      hazardsChanged = true
    }
    rolls = [...rolls, ...forced.told.map((fact): StoryBeat => ({ kind: "feature", by, character: fact.character, name: fact.spell, text: fact.text }))]
    // Concentration: a caster who lost hit points saves to keep their spell, and one now down or unable to act loses it.
    const held = settleConcentration({
      before: args.turn.characters,
      after: turnCharacters,
      bonus: (caster) => checkBonus(caster, { kind: "save", ability: "con" }),
      modes: classConcentrationModes,
      d20: rollD20,
      by: args.characterId,
    })
    turnCharacters = held.characters
    const heldNames = storyNames(args.turn.characters)
    rolls = [...rolls, ...held.saves.map((save) => concentrationBeat(by, save, heldNames)), ...held.ended.map((loss) => concentrationEndedBeat(by, loss, heldNames))]
    // Airborne creatures knocked Prone, Incapacitated, 0 HP, or losing Concentration on Fly fall immediately (SRD 5.2.1).
    const groundedFlight = settleFlight({
      characters: turnCharacters as Parameters<typeof settleFlight>[0]["characters"],
      floor,
      roll: rollDie,
      d20: rollD20,
      rules,
      ask: (offer) => ordered(turnCharacters.find((c) => c.id === offer.to)?.standingOrders, offer.id, offer.matters),
      lighting: args.lighting,
    })
    if (groundedFlight.falls.length) {
      turnCharacters = groundedFlight.characters as TurnCharacter[]
      rolls = [
        ...rolls,
        ...groundedFlight.reactions.map((taken) => reactionBeat(by, taken)),
        ...groundedFlight.facts.map((text): StoryBeat => ({ kind: "feature", by, character: args.characterId, name: "Fall", text })),
      ]
    }
    // Risky traversal check resolution (authored link DC or GM-adjudicated creative traversal):
    // - Success: executes traversal move and persists any approved environmental change (worldObject/surface).
    // - Failure: preserves legitimate partial execution (attempted movement spent, optional Prone/Fall/Water consequence).
    const traversalSpec = "check" in required ? required.traversal : undefined
    const traversalFacts: string[] = [...groundedFlight.facts]
    if (traversalSpec) {
      if (numbers.success) {
        if (traversalSpec.worldObject) {
          nextWorldObjects = upsertWorldObject(nextWorldObjects, traversalSpec.worldObject)
          worldObjectsChanged = true
        }
        if (traversalSpec.surface) {
          const norm = normalizeHazardState(nextHazards)
          nextHazards = {
            ...norm,
            surfaces: [...(norm.surfaces ?? []).filter((s) => s.id !== traversalSpec.surface!.id), traversalSpec.surface],
          }
          hazardsChanged = true
        }
        if (traversalSpec.fact) {
          traversalFacts.push(traversalSpec.fact)
          rolls = [...rolls, { kind: "feature", by, character: args.characterId, name: "Traversal", text: traversalSpec.fact }]
        }
        if (traversalSpec.move) {
          const traversed = heroMove({
            characters: turnCharacters,
            moverId: args.characterId,
            move: traversalSpec.move,
            fight: traversalSpec.fight,
            disengaged: traversalSpec.disengaged,
            floor,
            hazards: nextHazards,
            encounterId: args.turn.encounterId,
            by,
            rules,
            lighting: args.lighting,
            turn: args.turn,
          })
          turnCharacters = traversed.characters
          rolls = [...rolls, ...traversed.beats]
          traversalFacts.push(...traversed.facts)
          if (traversed.hazards && JSON.stringify(traversed.hazards.surfaces ?? []) !== JSON.stringify(nextHazards?.surfaces ?? [])) {
            nextHazards = traversed.hazards
            hazardsChanged = true
          }
        }
      } else {
        // Failed risky traversal: spend attempted movement and apply legitimate onFail consequences (partial execution!).
        const failed = failedCrossing({
          characters: turnCharacters,
          moverId: args.characterId,
          crossing: traversalSpec,
          floor,
          hazards: nextHazards,
          encounterId: args.turn.encounterId,
          by,
          rules,
          lighting: args.lighting,
        })
        turnCharacters = failed.characters
        rolls = [...rolls, ...failed.beats]
        traversalFacts.push(...failed.facts)
      }
    }
    // Free of the grapple, the roller makes the move their words asked for, with all a move draws: the one who held
    // them may strike as they leave his reach (./roll-requirement-service `freedMove`).
    const freeing = "check" in required ? required.free : undefined
    const loose = freeing && numbers.success ? turnCharacters.find((character) => character.id === args.characterId) : undefined
    const freed =
      freeing && loose && !cannotMove(loose)
        ? heroMove({
            characters: turnCharacters,
            moverId: args.characterId,
            move: freeing.move,
            fight: freeing.fight,
            disengaged: freeing.disengaged,
            floor,
            hazards: nextHazards,
            encounterId: args.turn.encounterId,
            by,
            rules,
            lighting: args.lighting,
            turn: args.turn,
          })
        : undefined
    if (freed) {
      turnCharacters = freed.characters
      rolls = [...rolls, ...freed.beats]
      if (freed.hazards && JSON.stringify(freed.hazards.surfaces ?? []) !== JSON.stringify(nextHazards?.surfaces ?? [])) {
        nextHazards = freed.hazards
        hazardsChanged = true
      }
    }

    // Post-roll / post-cast hazard & pickpocket state transitions (locks, traps, secrets, stolen items, witnesses).
    if ("check" in required && required.hazard && args.encounter) {
      const h = required.hazard
      if (h.kind === "pickpocket") {
        const picked = resolvePickpocketAfterRoll({
          encounterId: args.turn.encounterId,
          encounter: args.encounter,
          pocketId: h.id,
          actorId: args.characterId,
          characters: turnCharacters as unknown as CrimeCharacter[],
          result: { total: numbers.total, success: numbers.success },
          hazards: nextHazards,
          crime: nextCrime,
          worldState: nextWorldState,
          lighting: args.lighting,
          round: args.turn.order,
        })
        turnCharacters = picked.characters as unknown as TurnCharacter[]
        nextHazards = picked.hazards
        nextCrime = picked.crime
        nextWorldState = picked.worldState
        hazardsChanged = true
        if (picked.incident) crimeChanged = true
        if (picked.incident || picked.worldEffects.setFlags) worldChanged = true
        if (picked.updatedHeroSheet) updatedHeroSheet = picked.updatedHeroSheet
        hazardFacts.push(...picked.facts)
        rolls = [...rolls.map((b) => (b.kind === "roll" && b.theft && !picked.incident ? { ...b, private: true as const } : b)), ...picked.beats]
      } else if (h.kind === "puzzle") {
        const res = puzzleAfterRoll({
          encounterId: args.turn.encounterId,
          encounter: args.encounter,
          hazard: h as HazardRef,
          characters: turnCharacters as unknown as HazardCharacter[],
          rollerId: args.characterId,
          result: { total: numbers.total, success: numbers.success },
          state: nextHazards,
          d20: rollD20,
          roll: rollDie,
        })
        turnCharacters = res.characters as unknown as TurnCharacter[]
        nextHazards = res.state
        hazardsChanged = true
        hazardFacts.push(...res.facts)
        if (res.loot.length) {
          const awarded = awardHazardLoot({
            loot: res.loot,
            recipientId: args.characterId,
            characters: turnCharacters as unknown as HazardCharacter[],
            by,
          })
          turnCharacters = awarded.characters as unknown as TurnCharacter[]
          if (awarded.updatedHeroSheet) updatedHeroSheet = awarded.updatedHeroSheet
          hazardFacts.push(...awarded.facts)
          rolls = [...rolls, ...awarded.beats]
        }
        if (res.worldEffects.setFlags) {
          nextWorldState = applyWorldEffects(nextWorldState, res.worldEffects)
          worldChanged = true
        }
        if (res.alertGuard) {
          const witnessed = recordWitnessedCrime({
            encounterId: args.turn.encounterId,
            offenderId: args.characterId,
            offense: "tampering",
            targetId: h.id,
            characters: turnCharacters as unknown as CrimeCharacter[],
            alertGuard: true,
            lighting: args.lighting,
            crime: nextCrime,
            worldState: nextWorldState,
            round: args.turn.order,
          })
          if (witnessed.incident) {
            nextCrime = witnessed.crime
            nextWorldState = witnessed.worldState
            crimeChanged = true
            worldChanged = true
            hazardFacts.push(...witnessed.facts)
            rolls = [...rolls, ...witnessed.beats]
          }
        }
      } else {
        const res = hazardsAfterRoll({
          encounterId: args.turn.encounterId,
          encounter: args.encounter,
          hazard: h as HazardRef,
          characters: turnCharacters as unknown as HazardCharacter[],
          rollerId: args.characterId,
          result: { total: numbers.total, success: numbers.success },
          state: nextHazards,
          d20: rollD20,
          roll: rollDie,
        })
        turnCharacters = res.characters as unknown as TurnCharacter[]
        nextHazards = res.state
        hazardsChanged = true
        hazardFacts.push(...res.facts)
        if (res.loot.length) {
          const awarded = awardHazardLoot({
            loot: res.loot,
            recipientId: args.characterId,
            characters: turnCharacters as unknown as HazardCharacter[],
            by,
          })
          turnCharacters = awarded.characters as unknown as TurnCharacter[]
          if (awarded.updatedHeroSheet) updatedHeroSheet = awarded.updatedHeroSheet
          hazardFacts.push(...awarded.facts)
          rolls = [...rolls, ...awarded.beats]
        }
        if (res.worldEffects.setFlags) {
          nextWorldState = applyWorldEffects(nextWorldState, res.worldEffects)
          worldChanged = true
        }
        if (res.alertGuard || res.witnessedLock) {
          const witnessed = recordWitnessedCrime({
            encounterId: args.turn.encounterId,
            offenderId: args.characterId,
            offense: res.witnessedLock ? "lockpicking" : "tampering",
            targetId: h.id,
            characters: turnCharacters as unknown as CrimeCharacter[],
            witnessedBy: res.witnessedLock?.witnessedBy,
            alertGuard: res.alertGuard,
            lighting: args.lighting,
            crime: nextCrime,
            worldState: nextWorldState,
            round: args.turn.order,
          })
          if (witnessed.incident) {
            nextCrime = witnessed.crime
            nextWorldState = witnessed.worldState
            crimeChanged = true
            worldChanged = true
            hazardFacts.push(...witnessed.facts)
            rolls = [...rolls, ...witnessed.beats]
          }
        }
      }
    } else if (isCastRoll(required) && args.encounter && numbers.success) {
      const spellHaz = hazardsAfterSpell({
        encounterId: args.turn.encounterId,
        encounter: args.encounter,
        spellId: required.cast.spell,
        casterName: args.character.name,
        state: nextHazards,
        onCreature: !!required.cast.targets?.length,
      })
      if (spellHaz.facts.length) {
        nextHazards = spellHaz.state
        hazardsChanged = true
        hazardFacts.push(...spellHaz.facts)
        if (spellHaz.loot.length) {
          const awarded = awardHazardLoot({
            loot: spellHaz.loot,
            recipientId: args.characterId,
            characters: turnCharacters as unknown as HazardCharacter[],
            by,
          })
          turnCharacters = awarded.characters as unknown as TurnCharacter[]
          if (awarded.updatedHeroSheet) updatedHeroSheet = awarded.updatedHeroSheet
          hazardFacts.push(...awarded.facts)
          rolls = [...rolls, ...awarded.beats]
        }
        if (spellHaz.worldEffects.setFlags) {
          nextWorldState = applyWorldEffects(nextWorldState, spellHaz.worldEffects)
          worldChanged = true
        }
        if (spellHaz.alertGuard) {
          const witnessed = recordWitnessedCrime({
            encounterId: args.turn.encounterId,
            offenderId: args.characterId,
            offense: "lockpicking",
            characters: turnCharacters as unknown as CrimeCharacter[],
            alertGuard: true,
            lighting: args.lighting,
            crime: nextCrime,
            worldState: nextWorldState,
            round: args.turn.order,
            note: "Loud Knock spell audible 300 feet away.",
          })
          if (witnessed.incident) {
            nextCrime = witnessed.crime
            nextWorldState = witnessed.worldState
            crimeChanged = true
            worldChanged = true
            hazardFacts.push(...witnessed.facts)
            rolls = [...rolls, ...witnessed.beats]
          }
        }
      }
    }

    if (isCastRoll(required) && numbers.success) {
      const castObj = spellById.get(required.cast.spell)
      const saveDc = spellcastingFor(args.character, required.cast.spell)?.saveDc
      const worldObjRes = worldObjectsAfterSpell({
        state: nextWorldObjects,
        encounterId: args.turn.encounterId,
        spellId: required.cast.spell,
        casterId: args.characterId,
        casterName: args.character.name,
        spellLevel: required.cast.level ?? castObj?.level,
        saveDc,
        damageType: required.cast.damageType,
        at: required.cast.at,
        nowSeconds: args.nowSeconds,
      })
      if (worldObjRes.changed) {
        nextWorldObjects = worldObjRes.state
        worldObjectsChanged = true
      }
      if (worldObjRes.facts.length) hazardFacts.push(...worldObjRes.facts)
    }

    // What the classes give once the roll dropped an enemy to 0 hit points (Dark One's Blessing).
    const fell = afterFelled({ before: args.turn.characters, after: turnCharacters, by: args.characterId })
    turnCharacters = fell.characters
    rolls = [...rolls, ...fell.told.map((gain): StoryBeat => ({ kind: "feature", by, character: gain.by, name: gain.name, text: gain.text }))]
    const spent = spendDie
    if (spent) turnCharacters = turnCharacters.map((character) => (character.id === args.characterId ? spent(character) : character))
    // What the turn still holds after this roll: the rest of an Attack action, off-hand Light attack, Horde Breaker, a Hide.
    const rollerAfter = turnCharacters.find((character) => character.id === args.characterId)
    let next =
      rollerAfter && !isFeatureRoll(required)
        ? followingRoll({ character: rollerAfter as InScene, made: required, present: turnCharacters as InScene[], floor, lighting: args.lighting, hit: numbers.success })
        : undefined
    // Move-Attack-Move: once the final roll of the turn resolves, spend remaining Speed on any deferred post-action move.
    // One who hides with a Bonus Action goes into cover first, and the Hide is made from there, or not at all.
    let afterMoveFacts: string[] = []
    const hides = !!next && !!required.after?.hide && !next.after?.hide
    if (next && hides && required.after?.moveAfter && !required.after.moveAfter.hide) next = { ...next, after: { ...next.after, moveAfter: required.after.moveAfter } }
    else if (required.after?.moveAfter && (!next || hides)) {
      const retreated = heroMoveAfter({
        characters: turnCharacters,
        moverId: args.characterId,
        moveAfter: required.after.moveAfter,
        floor,
        by,
        rules,
        lighting: args.lighting,
        turn: args.turn,
      })
      turnCharacters = retreated.characters
      rolls = [...rolls, ...retreated.beats]
      afterMoveFacts = [
        ...(retreated.moved ? [`After acting, ${args.character.name} moves ${Math.round(retreated.moved.feet)} feet.`] : []),
        ...retreated.facts,
      ]
      const hider = hides ? turnCharacters.find((character) => character.id === args.characterId) : undefined
      if (hider) {
        const others = turnCharacters.filter((character) => character.id !== hider.id && !isDead(character) && !hasFled(character))
        const hidden = !isDown(hider) && (!floor || mayHide({ floor, mover: hider, others, from: hidesFrom(hider, others), lighting: args.lighting }))
        if (!hidden) {
          next = undefined
          afterMoveFacts.push(`${args.character.name} is not in cover, so no Hide is made.`)
        }
      }
    }
    const { total: totalResult, against: difficulty } = numbers
    const margin = totalResult - difficulty
    const story = args.turn.story
    const names = storyNames(args.turn.characters)
    const playerActionText = storyText(lastStep(story), names)
    const narrativeContext = storyText(story, names).split(/\n\n+/).slice(-8).join("\n\n")
    const scene = await sceneFor(ports, args.turn)
    let added: StoryBeat[] = rolls
    // The dead are named apart, so an outcome does not have one gasp or stand again.
    // The one just struck down is still named among those present, so the outcome can tell them falling.
    const presentNpcs = turnCharacters
      .filter((character) => character.type === "npc" && (!isDown(character) || struckIds.includes(character.id)) && !hasFled(character))
      .map((character) => character.name)
      .join(", ")
    const deadNames = turnCharacters.filter((character) => isDead(character) && !struckIds.includes(character.id)).map((character) => character.name)

    const social = "check" in required && required.check.kind === "skill" && (required.check.skill === "intimidation" || required.check.skill === "persuasion")
    const isSocialCheck =
      "check" in required &&
      required.check.kind === "skill" &&
      (required.check.skill === "persuasion" || required.check.skill === "deception" || required.check.skill === "intimidation" || required.check.skill === "performance")
    // Whoever the hero talks to may answer in the outcome, and answers as one who remembers them.
    const spokenTo = isSocialCheck ? lastStep(story).flatMap((b) => (b.kind === "line" ? [b.to] : b.kind === "action" ? [b.target] : [])).filter(Boolean).pop() : undefined
    const listener = turnCharacters.find((character) => character.id === spokenTo && character.type === "npc" && !isDown(character))
    const upcomingNpcs = isSocialCheck
      ? []
      : turnCharacters
          .filter(
            (character) =>
              character.type === "npc" &&
              !isHumanOwnedSummon(character, turnCharacters) &&
              !isDown(character) &&
              !hasFled(character) &&
              !struckIds.includes(character.id) &&
              takesTurn(character) &&
              !(character as TurnCharacter & { silent?: true }).silent
          )
          .map((character) => character.name)
    const prevTurn = args.sceneTurns && args.sceneTurns.length >= 2 ? args.sceneTurns[args.sceneTurns.length - 2] : undefined
    const previousRound = prevTurn
      ? storyText(prevTurn.story, prevTurn.characters ? storyNames(prevTurn.characters) : names)
          .split("\n\n")
          .slice(-4)
          .join("\n\n")
      : ""
    const canYield = social && numbers.success
      ? turnCharacters.filter((c) => c.type === "npc" && !c.neverYields && sideOf(c) === "foe" && !isDown(c) && !hasFled(c))
      : []
    const rollOutcomePrompt = buildRollOutcomePrompt({
      narrativeContext,
      ...(previousRound ? { previousRound } : {}),
      ...(upcomingNpcs.length ? { upcomingNpcs } : {}),
      ...(isSocialCheck ? { isSocialCheck: true } : {}),
      encounterInstructions: gmNotesWithRules(args, args.encounterInstructions, turnCharacters) ?? "",
      presentNpcs,
      cast: castLimitsNote(args.turn.characters),
      dead: deadNames,
      playerActionText,
      characterName: args.character.name,
      rollType,
      totalResult,
      difficulty,
      margin,
      scene,
      attack: blow && target ? strikeFacts(args.character.name, target.name, blow) : undefined,
      harm: stakeFacts,
      spell: spellCast,
      also: [
        ...forced.told.map((fact) => fact.text),
        ...held.facts,
        ...traversalFacts,
        ...(freed && freeing ? [`Free of the grapple, ${args.character.name} moves ${Math.round(freeing.move.feet)} feet.`, ...freed.facts] : []),
        ...afterMoveFacts,
        ...hazardFacts,
        ...fell.told.map((gain) => gain.text),
      ],
      ...(() => {
        const objLines = worldObjectsPromptLines(nextWorldObjects, args.turn.encounterId, args.nowSeconds ?? 0)
        const parts = [
          floor ? standingWords(turnCharacters, floor, { hazards: nextHazards, encounterId: args.turn.encounterId }) : undefined,
          args.lighting ? lightingWords(args.lighting, turnCharacters) : undefined,
          objLines.length ? `Active World Objects:\n${objLines.join("\n")}` : undefined,
        ].filter(Boolean)
        return parts.length ? { standing: parts.join("\n") } : {}
      })(),
      sceneState: [
        sceneStateNote({
          sceneTurns: args.sceneTurns ?? [args.turn],
          characters: turnCharacters,
          sceneFacts: args.turn.sceneFacts,
        }),
        crimeNote(nextCrime, args.turn.encounterId, names),
      ]
        .filter(Boolean)
        .join("\n\n"),
      ledger: [ledgerNote(args.knowledge, names), listener ? (args.replayFor?.(listener) ?? "") : "", args.strangers ? namesNote(namesHeard(args.knowledge, args.turn), args.turn.characters) : ""].filter(Boolean).join("\n\n"),
    })

    try {
      // Where the telling may leave someone. An attack and a spell move no one but by their own rules.
      const places = isAttackRoll(required) || isCastRoll(required) ? undefined : toldMoves({ characters: turnCharacters, rollerId: args.characterId, mode: modeOf(args.turn), floor })
      const schema = storyOutputObject.extend({ ...(canYield.length ? { yields: z.array(z.string()).optional() } : {}), ...(places?.field ?? {}) })
      const prompt = canYield.length
        ? `${rollOutcomePrompt}\nIf this success makes a foe surrender now, include their id in "yields". Only a surrender allowed by the encounter and shown in these beats counts. Eligible foes: ${canYield.map((c) => `${c.id} (${c.name})`).join(", ")}.`
        : rollOutcomePrompt
      const { object } = await generateObject({ prompt: `${prompt}${places?.words ?? ""}`, schema })
      if ("yields" in object && Array.isArray(object.yields)) {
        const yielded = new Set(object.yields)
        turnCharacters = turnCharacters.map((c) => canYield.includes(c) && yielded.has(c.id) ? { ...c, yielded: true as const } : c)
      }
      const outcome = cleanStoryMetered(object.beats, scene, by, ports.meter).filter((b) => !("text" in b) || sanitizeRollOutcome(b.text))
      const stagedCast = rolls.some((beat) => beat.kind === "feature" && beat.spell && beat.character === args.characterId)
      const went = places ? applyToldMoves({ moves: (object as { moves?: ToldMove[] }).moves, characters: turnCharacters, rollerId: args.characterId, turn: args.turn, floor, by, lighting: args.lighting }) : undefined
      if (went) turnCharacters = went.characters
      added = [...rolls, ...(stagedCast ? withoutCastEffect(outcome, args.characterId) : outcome), ...(went?.beats ?? [])]
    } catch (error) {
      console.error("[resolvePlayerRollResult] Error generating roll outcome:", error)
    }

    const { story: newStory } = withStory(args.turn, added)

    // Anyone the outcome left down with no Death Saving Throw to make this round is done with it.
    const updatedCharacters = turnCharacters.map((character) =>
      character.id === args.characterId
        ? withSlot(character, next ? { phase: "awaiting_roll", required: next } : { phase: "complete", rollResult: totalResult })
        : afterHarm(character)
    )

    const stateExtras = {
      ...(hazardsChanged && nextHazards ? { hazards: nextHazards } : {}),
      ...(crimeChanged && nextCrime ? { crime: nextCrime } : {}),
      ...(worldChanged && nextWorldState ? { worldState: nextWorldState } : {}),
      ...(worldObjectsChanged && nextWorldObjects ? { worldObjects: nextWorldObjects } : {}),
      ...(updatedHeroSheet ? { updatedHeroSheet } : {}),
    }
    return next
      ? { story: newStory, characters: updatedCharacters, ...stateExtras }
      : { ...(await afterTurn({ story: newStory, characters: updatedCharacters })), ...stateExtras }
  }
  return { resolvePlayerRollNarrativeAndCharacters }
}
