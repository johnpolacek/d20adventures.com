import { checkModesFromActions, hideRoll } from "../sheet/actions"
import { type Check, checkName, combineModes, resolveCheck, sheetModes } from "../sheet/check"
import { classCheckBonus, classCheckModes, classD20Floor, classTotalFloor } from "../sheet/class-rules"
import { checkModesFrom } from "../sheet/conditions"
import type { DeathRules } from "../sheet/death"
import { useBonusAction } from "../sheet/features"
import { applyStakes } from "../sheet/harm"
import type { HazardRuntimeState } from "../sheet/hazards-state"
import { hidingAfterRoll, noticeBeats } from "../sheet/hiding"
import type { EncounterFloor } from "../sheet/placement"
import { type Lighting, sightCheckModes } from "../sheet/sight"
import { checkAdds, saveBonusFor } from "../sheet/spell-effects"
import type { Quiet, Step } from "../sheet/step"
import type { StoryBeat, StoryBy } from "../story/beats"
import { rollBeat } from "../story/turn"
import type { Turn, TurnCharacter } from "../types/adventure"
import { d20sFor, rollD20, rollDie } from "../utils/game-utils"
import { failedCrossing, heroMove } from "./hero-move"

type Taken = { characters: TurnCharacter[]; beats: StoryBeat[]; stopped?: true; hazards?: HazardRuntimeState }

// A check the engine throws for a hero on the spot, with every source its rules give it. The player sees the roll in
// the story, and is asked for nothing.
function thrown(hero: TurnCharacter, check: Check, dc: number, present: readonly TurnCharacter[], lighting?: Lighting) {
  const mode = combineModes(
    [
      ...sheetModes(hero, check),
      ...classCheckModes(hero, check),
      ...checkModesFrom(hero, check, present, lighting),
      ...checkModesFromActions(hero, check, present),
      ...sightCheckModes(hero, check, undefined, present, lighting),
    ].map((source) => source.mode)
  )
  return resolveCheck({
    dice: d20sFor(mode),
    bonus: classCheckBonus(hero, check) + saveBonusFor(hero, check),
    dc,
    mode,
    adds: checkAdds(hero, check, rollDie),
    least: classD20Floor(hero, check),
    leastTotal: classTotalFloor(hero, check),
  })
}

// The Hide action as they go quietly: a Stealth check, and any enemy sharp enough notices at once (../sheet/hiding).
function hide(characters: TurnCharacter[], heroId: string, quiet: Quiet, by: StoryBy, floor: EncounterFloor, lighting?: Lighting): Taken {
  const paid = quiet.bonus ? useBonusAction({ characters, actorId: heroId, feature: quiet.bonus, roll: rollDie }) : undefined
  const spent = (paid?.characters ?? characters).map((character) =>
    character.id === heroId ? { ...character, ...(quiet.spends === "action" ? { actionUsed: true } : {}), ...(quiet.spends === "bonus" ? { bonusActionUsed: true } : {}) } : character
  )
  const hero = spent.find((character) => character.id === heroId)
  if (!hero) return { characters, beats: [] }
  const roll = hideRoll(hero)
  const result = thrown(hero, roll.check, roll.difficulty, spent, lighting)
  const staked = applyStakes({ characters: spent, stakes: roll.stakes, outcome: result.success ? "success" : "failure", roll: rollDie })
  const settled = hidingAfterRoll({ characters: staked.characters, rollerId: heroId, roll, result, conditions: staked.conditions, facts: staked.facts, lighting, floor })
  return {
    characters: settled.characters,
    beats: [
      ...(paid?.use ? [{ kind: "feature" as const, by, character: heroId, name: paid.use.name, text: paid.use.fact }] : []),
      rollBeat(by, hero, roll.rollType, result, staked.harm, settled.conditions),
      ...noticeBeats(by, settled.noticed, settled.characters),
    ],
  }
}

/**
 * A step worked out (../sheet/step `stepOf`), taken: the hero hides, crosses what lies between, and stands where it
 * leaves them, with all their move draws. The engine throws what the way asks of them. One who fails comes down short,
 * as the way says. `stopped` says a blow dropped them.
 */
export function takeStep(args: {
  characters: TurnCharacter[]
  heroId: string
  step: Extract<Step, { ok: true }>
  fight: boolean
  floor: EncounterFloor
  hazards?: Partial<HazardRuntimeState>
  encounterId?: string
  rules?: DeathRules
  lighting?: Lighting
  turn: Pick<Turn, "mode" | "story" | "characters">
}): Taken {
  const { heroId, step, floor, lighting } = args
  const { move, quiet } = step
  const by: StoryBy = { step: "reply", character: heroId, pointed: true }
  let characters = args.characters
  const beats: StoryBeat[] = []
  const hides = (): void => {
    if (!quiet) return
    const hid = hide(characters, heroId, quiet, by, floor, lighting)
    characters = hid.characters
    beats.push(...hid.beats)
  }
  if (quiet?.when === "first") hides()
  const base = { moverId: heroId, floor, hazards: args.hazards, encounterId: args.encounterId, by, rules: args.rules, lighting, ...(args.fight ? {} : { fight: false as const }) }
  // The checks the way asks, one after another, and the first failed ends it.
  for (const asked of move.checksRequired ?? []) {
    const hero = characters.find((character) => character.id === heroId)
    if (!hero) break
    const { skill } = asked.check
    const check: Check = skill === "str" || skill === "dex" ? { kind: "ability", ability: skill } : { kind: "skill", skill }
    const result = thrown(hero, check, asked.check.dc, characters, lighting)
    beats.push(rollBeat(by, hero, `${checkName(check)} (${asked.linkLabel})`, result))
    if (result.success) continue
    const failed = failedCrossing({
      ...base,
      characters,
      crossing: { label: asked.linkLabel, move, ...(asked.short ? { entryAt: asked.short, attemptFeet: move.feet } : {}), ...(asked.onFail ? { onFail: asked.onFail } : {}), ...(args.fight ? {} : { fight: false as const }) },
    })
    return { characters: failed.characters, beats: [...beats, ...failed.beats], ...(failed.stopped ? { stopped: true as const } : {}) }
  }
  // Companions stay where they are while the hero goes quietly, and come along on an open walk.
  const went = heroMove({ ...base, characters, move, ...(quiet ? { pace: "sneak" as const } : { turn: args.turn }) })
  characters = went.characters
  beats.push(...went.beats)
  const hazards = went.hazards ? { hazards: went.hazards } : {}
  if (went.stopped) return { characters, beats, stopped: true, ...hazards }
  const hero = characters.find((character) => character.id === heroId)
  const leapt = move.segments?.some((segment) => segment.method === "jump")
  if (hero && leapt) {
    const through = floor.links?.find((link) => move.usedLinkIds?.includes(link.id))
    beats.push({ kind: "feature", by, character: heroId, name: "Jump", text: through ? `${hero.name} jumps through the ${through.label.toLowerCase()}.` : `${hero.name} jumps ${Math.round(move.feet)} feet.` })
  }
  if (quiet?.when === "after") hides()
  return { characters, beats, ...hazards }
}
