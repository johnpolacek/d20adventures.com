import { checkBonus } from "../sheet/check"
import { classBonusCast, classConcentrationModes } from "../sheet/class-rules"
import { costWhenCountered, reactionsToCast } from "../sheet/counterspell"
import { afterHarm } from "../sheet/death"
import { useBonusAction } from "../sheet/features"
import type { Ask } from "../sheet/reactions"
import { areEnemies } from "../sheet/sides"
import type { Lighting } from "../sheet/sight"
import type { Floor } from "../sheet/space"
import { settleConcentration } from "../sheet/spell-effects"
import { castInSpace } from "../sheet/spell-space"
import { againOf, attacksWhenCast, type CastCost, castAgain, castCost, castSpell, spellById, withCastPaid } from "../sheet/spells"
import type { StoryBeat, StoryBy } from "../story/beats"
import type { StoryNames } from "../story/render"
import { spokenCast } from "../story/spell-words"
import { castAnswerBeats, castBeats, concentrationBeat, concentrationEndedBeat } from "../story/turn"
import type { TurnCharacter } from "../types/adventure"
import { hasFled, isDead, isDown } from "../utils/turn-actors"

/**
 * A Bonus Action used beside the turn's action, a hero's or an NPC's by the one path: a feature (Cunning Action, a
 * stat block's Nimble Escape, Second Wind) or a spell that takes one (Healing Word, a Priest's Bless by Divine Aid).
 * The spell is cast by the same rules as any other, and the story keeps it with no telling of its own: the turn's
 * action is told after. A spell they hold is used again with no cost (Spiritual Weapon's attack). One cast is measured
 * where the caster now stands, may be countered by the other side, and Magic Missile may draw Shield, each answered by
 * `ask`. `floor` is fetched only for a spell. Everyone comes back as it left them, with the beats to tell and the fact
 * of a feature used, for the game master.
 */
export async function useBonus(args: {
  characters: TurnCharacter[]
  actorId: string
  bonus: { feature: string; target?: string; targets?: string[]; choice?: string }
  floor: () => Promise<Floor | undefined>
  ask: Ask
  d20: () => number
  roll: (sides: number) => number
  by: StoryBy
  names: StoryNames
  // The round so far, for the words a player gave their hero to say (../story/spell-words).
  story?: readonly StoryBeat[]
  lighting?: Lighting
}): Promise<{ characters: TurnCharacter[]; beats: StoryBeat[]; fact?: string }> {
  let characters = args.characters
  const { bonus } = args
  const actor = characters.find((character) => character.id === args.actorId)
  const spell = spellById.get(bonus.feature)
  if (!spell) {
    const used = useBonusAction({ characters, actorId: args.actorId, feature: bonus.feature, target: bonus.target, roll: args.roll })
    const beats: StoryBeat[] = used.use
      ? [
          {
            kind: "feature",
            by: args.by,
            character: args.actorId,
            name: used.use.name,
            text: used.use.fact,
            ...(used.use.drank ? { drank: true as const } : {}),
            ...(used.use.target ? { target: used.use.target } : {}),
            ...(used.use.harm ? { harm: used.use.harm } : {}),
          },
        ]
      : []
    return { characters: used.characters, beats, ...(used.use ? { fact: used.use.fact } : {}) }
  }
  const again = actor ? againOf(actor).find((entry) => entry.spell.id === spell.id) : undefined
  const cost = actor && !again ? castCost(actor, spell.id, false, undefined, false, false, { lighting: args.lighting, present: characters }) : undefined
  if (!actor || !(again || (cost && !("problem" in cost)))) return { characters, beats: [] }
  const paid = cost && !("problem" in cost) ? cost : undefined
  // A spell of an action is cast with the Bonus Action only by a feature that allows it (Quickened Spell), whose price
  // is paid as it is cast, never the slot the cast spends.
  const quickened = paid && spell.castingTime.unit !== "bonus-action" && !paid.known.bonusAction ? classBonusCast(actor, spell) : undefined
  if (paid && spell.castingTime.unit !== "bonus-action" && !paid.known.bonusAction && !quickened) return { characters, beats: [] }
  const everyone = characters.filter((character) => !isDead(character) && !hasFled(character))
  // Who it is cast on: those named, or for a spell attack the only foe here, and otherwise the caster.
  const foes = everyone.filter((character) => areEnemies(character, actor) && !isDown(character))
  // One whose attack comes only as it is used again (Flame Blade) strikes no one as it is cast, and is the caster's.
  const attacking = again ? !!spell.attack : attacksWhenCast(spell)
  const named = bonus.targets ?? (bonus.target ? [bonus.target] : attacking ? (foes.length === 1 ? [foes[0].id] : []) : [actor.id])
  const floor = again?.unplaced ? undefined : await args.floor()
  const spaced = floor ? castInSpace({ spell, caster: actor, everyone, named, floor, again: !!again }) : undefined
  if (spaced?.problem || !named.length) {
    const problem = spaced?.problem ?? { name: "No One To Cast On", text: `${actor.name} has no one to cast ${spell.name} on.` }
    return { characters, beats: [{ kind: "feature", by: args.by, character: actor.id, name: problem.name, text: problem.text }] }
  }
  const targets = spaced?.targets ?? named
  const priced = quickened?.pay(actor, paid?.cost.kind === "slot" ? paid.cost.level : undefined)
  if (quickened && !priced)
    return { characters, beats: [{ kind: "feature", by: args.by, character: actor.id, name: "Not Quickened", text: `${actor.name} cannot pay to cast ${spell.name} with the Bonus Action.` }] }
  if (priced) characters = characters.map((character) => (character.id === actor.id ? priced.character : character))
  const quickBeats: StoryBeat[] = priced ? [{ kind: "feature", by: args.by, character: actor.id, name: "Quickened Spell", text: priced.fact }] : []
  const answered = paid ? reactionsToCast({ characters, casterId: actor.id, spell, targets, ask: args.ask, d20: args.d20, roll: args.roll, lighting: args.lighting }) : undefined
  if (answered) characters = answered.characters
  const reacted = [...(paid && paid.cost.kind !== "item" ? spokenCast(args.by, actor, spell, args.story) : []), ...(answered ? castAnswerBeats(args.by, answered, args.names) : [])]
  // What paying for the cast comes to: an item's last charge may destroy it.
  let paidFacts: string[] = []
  const pay = (character: TurnCharacter, cost: CastCost): TurnCharacter => {
    const done = withCastPaid(character, cost, args.roll)
    paidFacts = done.facts
    return done.character
  }
  if (answered?.countered && paid) {
    characters = characters.map((character) => (character.id === actor.id ? pay(character, costWhenCountered(paid.cost)) : character))
    const facts = [...(priced ? [priced.fact] : []), ...paidFacts]
    return { characters, beats: [...quickBeats, ...reacted], ...(facts.length ? { fact: facts.join(" ") } : {}) }
  }
  const how = {
    characters,
    casterId: actor.id,
    targets,
    d20: args.d20,
    roll: args.roll,
    ...(spaced && Object.keys(spaced.cover).length ? { cover: spaced.cover } : {}),
    ...(spaced?.measured ? { measured: true } : {}),
    ...(spaced?.at ? { at: spaced.at } : {}),
    ...(spaced?.to ? { to: spaced.to } : {}),
    ...(paid?.cost.kind === "item" ? { item: true } : {}),
    // A casting that spends no slot though the spell has a level: a feature's or an invocation's at will.
    ...(paid && paid.cost.kind !== "slot" && paid.cost.kind !== "item" ? { noSlot: true } : {}),
    ...(bonus.choice ? { choice: bonus.choice } : {}),
  }
  // Cast at the slot it spends: a Healing Word from a level 2 slot heals as a level 2 casting. One from an item at the item's level.
  const level = paid?.cost.kind === "slot" || paid?.cost.kind === "item" ? paid.cost.level : undefined
  const cast = again ? castAgain({ ...how, spellId: spell.id }) : castSpell({ ...how, spell, level })
  const spent = cast.characters.map((character) => (character.id === actor.id && paid ? pay(character, paid.cost) : character))
  // A caster the spell hurt saves to keep Concentration.
  const kept = settleConcentration({
    before: characters,
    after: spent.map(afterHarm),
    bonus: (caster) => checkBonus(caster, { kind: "save", ability: "con" }),
    modes: classConcentrationModes,
    d20: args.d20,
    by: actor.id,
  })
  return {
    characters: kept.characters,
    beats: [
      ...quickBeats,
      ...reacted,
      ...castBeats(args.by, actor, spell, cast, args.names, "casts", undefined, spaced),
      ...kept.saves.map((save) => concentrationBeat(args.by, save, args.names)),
      ...kept.ended.map((loss) => concentrationEndedBeat(args.by, loss, args.names)),
    ],
    fact: [...(priced ? [priced.fact] : []), `${actor.name} casts ${spell.name} as a Bonus Action.`, ...cast.facts, ...paidFacts].join(" "),
  }
}
