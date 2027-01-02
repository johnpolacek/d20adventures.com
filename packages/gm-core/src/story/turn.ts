import { spellById } from "@d20/srd/spells"
import { z } from "zod"
import type { GmPorts } from "../ports"
import type { Strike } from "../sheet/attack"
import type { CheckResult } from "../sheet/check"
import { floorOf } from "../sheet/drift"
import type { ReactionTaken } from "../sheet/reactions"
import type { ConcentrationLoss, ConcentrationSave } from "../sheet/spell-effects"
import type { RoundFact } from "../sheet/spell-rounds"
import { type ShortWalk, shortWalkWords } from "../sheet/short-walk"
import type { Cast, SaveRoll } from "../sheet/spells"
import { spellRule } from "../sheet/spell-rules"
import { isApart, isDown } from "../utils/turn-actors"
import { authoredStory } from "./authored"
import { type RollBeat, type StoryBeat, type StoryBy, storyOutputSchema } from "./beats"
import { cleanStory, type StoryScene } from "./clean"
import { spokenCast } from "./spell-words"
import { characterStory, nameOf, type StoryNames, storyNames, storyParagraphs, storyText } from "./render"

type StoryTurn = {
  encounterId: string
  story: StoryBeat[]
  characters: readonly { id: string; name: string; type?: string; controlledBy?: string; gender?: string; hitPoints?: number; healthPercent?: number; silent?: boolean; position?: unknown }[]
}

/**
 * Whether the turn ends on a question an NPC put to the players. The game asks the player next, so a round end adds
 * nothing: in Midnight Summons it told Wollandora waiting and the river sliding by between "Will you go?" and the answer.
 * A hero's own question to no one listed is not one: only the round's end can answer for a stallkeeper with no turn. In
 * Welcome to Kordavos Yeva offered the wheel's vendor a hot roll, "Fair trade, aye?", and he never said a word.
 */
export function waitsOnAnswer(story: readonly StoryBeat[]): boolean {
  const last = story[story.length - 1]
  if (last?.kind === "line" && last.by.step === "reply" && !last.to) return false
  return last?.kind === "line" && /\?["”’']?\s*$/.test(last.text)
}

// What a GM step returns when it writes story: its beats, alongside whatever else its schema asks for.
export const beatsField = { beats: storyOutputSchema }
export const storyOutputObject = z.object(beatsField)

// A plan-only encounter still names places in the spatial prompt. Accept those same labels in story beats.
export async function sceneFor(ports: GmPorts, turn: Omit<StoryTurn, "story">): Promise<StoryScene> {
  let places = await ports.content.places?.(turn.encounterId).catch(() => undefined)
  if (!places?.length) {
    const floor = await floorOf(ports.content, turn).catch(() => undefined)
    places = floor?.places.map(({ id, label }) => ({ id, label }))
  }
  return {
    cast: turn.characters.map((c) => ({
      id: c.id,
      name: c.name,
      type: c.type,
      ...(c.gender ? { gender: c.gender } : {}),
      ...(isDown(c) ? { down: true } : {}),
      ...(c.silent ? { silent: true } : {}),
      ...(c.controlledBy === "ai" ? { ai: true } : {}),
      ...(isApart(c, turn.characters) ? { apart: true } : {}),
    })),
    ...(places?.length ? { places } : {}),
  }
}

// A turn's story as a script, for prompts.
export const turnScript = (turn: { story: StoryBeat[]; characters?: StoryTurn["characters"] }) => storyText(turn.story, storyNames(turn.characters ?? []))

// A turn's story as one character knows it, for prompts that play that character.
export const characterScript = (turn: { story: StoryBeat[]; characters?: StoryTurn["characters"] }, id: string) => storyText(characterStory(turn.story, id), storyNames(turn.characters ?? []))

// A turn's story with beats added.
export const withStory = (turn: { story: StoryBeat[] }, beats: readonly StoryBeat[]): { story: StoryBeat[] } => ({ story: [...turn.story, ...beats] })

// Beats as plain prose, paragraphs apart.
export const storyProse = (beats: readonly StoryBeat[]) =>
  storyParagraphs(beats)
    .map((p) => p.text)
    .join("\n\n")

// A resolved check as the story keeps it. Both dice are kept only when two were rolled.
export function rollBeat(
  by: StoryBy,
  roller: { id: string; name: string; image?: string },
  check: string,
  result: CheckResult,
  harm?: RollBeat["harm"],
  conditions?: RollBeat["conditions"]
): RollBeat {
  return {
    kind: "roll",
    by,
    character: roller.id,
    name: roller.name,
    check,
    natural: result.natural,
    ...(result.mode !== "normal" ? { dice: result.dice, mode: result.mode } : {}),
    modifier: result.bonus,
    total: result.total,
    dc: result.dc,
    success: result.success,
    ...(roller.image ? { image: roller.image } : {}),
    ...(harm?.length ? { harm } : {}),
    ...(conditions?.length ? { conditions } : {}),
    ...(result.inspired !== undefined ? { inspired: result.inspired } : {}),
    ...(result.adds?.length ? { adds: result.adds } : {}),
  }
}

// Tie the rules result to the authored tending action, or supply a beat for an unchoreographed rescue.
export function rescueIntro(intro: StoryBeat[], rescued: readonly { id: string; name: string }[]): StoryBeat[] {
  const story = [...intro]
  for (const hero of rescued) {
    const recovery = { kind: "rescue" as const, target: hero.id, from: 0, to: 1 }
    const i = story.findIndex(b => b.kind === "action" && b.target === hero.id && b.posture === "kneel")
    const tending = story[i]
    if (tending?.kind === "action") story[i] = { ...tending, recovery }
    else story.push({
      kind: "feature", by: { step: "intro" }, character: hero.id, name: "Rescued",
      text: `${hero.name} regains consciousness with 1 hit point.`, recovery,
    })
  }
  return story
}

// A turn that opens on an authored intro: its beats for the characters in it.
export const introTurn = (intro: string, scene: StoryScene): { story: StoryBeat[] } => ({ story: cleanStory(authoredStory(intro, scene), scene, { step: "intro" }) })

// A resolved attack as the story keeps it: the roll against Armor Class, and on a hit the damage dice and what was lost.
export function attackBeat(by: StoryBy, roller: { id: string; name: string; image?: string }, target: string, blow: Strike): RollBeat {
  const { roll } = blow
  const strike = blow.attack.kind === "ranged" ? "arrow" : blow.attack.damage[0]?.type === "bludgeoning" ? "impact" : "slash"
  return {
    kind: "roll",
    by,
    character: roller.id,
    name: roller.name,
    check: blow.attack.name,
    natural: roll.natural,
    ...(roll.mode !== "normal" ? { dice: roll.dice, mode: roll.mode } : {}),
    modifier: roll.bonus,
    total: roll.total,
    dc: roll.armorClass,
    success: roll.hit,
    ...(roller.image ? { image: roller.image } : {}),
    attack: { target, strike, ...(roll.critical ? { critical: true as const } : {}), ...(blow.damage ? { damage: blow.damage.parts, taken: blow.taken } : {}) },
    ...(blow.inspired !== undefined ? { inspired: blow.inspired } : {}),
    ...(roll.adds?.length ? { adds: roll.adds } : {}),
    ...(blow.conditions?.length ? { conditions: blow.conditions } : {}),
  }
}

export function weaponSpellBeats(
  by: StoryBy,
  caster: Parameters<typeof spokenCast>[1] & { name: string },
  target: { id: string; name: string },
  blow: Strike,
  story?: readonly StoryBeat[]
): StoryBeat[] {
  const beats: StoryBeat[] = []
  for (const id of blow.spells ?? []) {
    const spell = spellById.get(id)
    if (!spell) continue
    beats.push(...spokenCast(by, caster, spell, story))
    beats.push({ kind: "feature", by, character: caster.id, name: spell.name, spell: id, target: target.id, text: `${caster.name} casts ${spell.name} on ${target.name}.` })
    const save = blow.riders?.find((rider) => rider.id === id)?.save
    const ability = spell.saves?.[0]?.ability
    if (save && ability) beats.push(rollBeat(by, target, `${ABILITY_NAMES[ability]} Saving Throw`, save))
  }
  return beats
}

// Names as a sentence lists them: "Branka", "Branka and Milos", "Branka, Milos and Thalbern".
const listed = (names: string[]) => (names.length < 3 ? names.join(" and ") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`)

const ABILITY_NAMES = { str: "Strength", dex: "Dexterity", con: "Constitution", int: "Intelligence", wis: "Wisdom", cha: "Charisma" } as const

/**
 * A spell cast as the story keeps it. A spell attack is the caster's roll against Armor Class, with its damage, and
 * each of Scorching Ray's rays is a roll of its own. Each target's saving throw is a roll of the target's own, with
 * what it then lost or was given. A spell with no spell attack opens on an entry of its own that names it, with what
 * it dealt or healed with no roll.
 */
export function castBeats(
  by: StoryBy,
  caster: { id: string; name: string; image?: string },
  spell: { id?: string; name: string; damage?: readonly unknown[]; healing?: unknown },
  cast: Cast<{ id: string; name: string; image?: string }>,
  names: StoryNames,
  verb = "casts",
  place?: string,
  floor?: { aim?: { x: number; y: number }; at?: { x: number; y: number }; to?: { x: number; y: number } } | null
): StoryBeat[] {
  const beats: StoryBeat[] = []
  // Each spell attack the spell made: one, or each of Scorching Ray's rays in turn.
  const attacks = cast.rays ?? (cast.attack ? [cast.attack] : [])
  // What the attacks themselves dealt is on their own beats, in the order they fell. The rest belongs to the saves, or
  // to the spell with no roll.
  const rest = cast.harm.slice(attacks.filter((attack) => attack.damage).length)
  const saved = new Set(cast.saves.map((save) => save.target))
  // A condition the attacks gave is told once, on the first beat for its target.
  const told = new Set<string>()
  for (const struck of attacks) {
    const { roll } = struck
    const given = !saved.has(struck.target) && !told.has(struck.target) ? cast.conditions.filter((change) => change.target === struck.target) : []
    told.add(struck.target)
    beats.push({
      kind: "roll",
      by,
      character: caster.id,
      name: caster.name,
      check: spell.name,
      natural: roll.natural,
      ...(roll.mode !== "normal" ? { dice: roll.dice, mode: roll.mode } : {}),
      modifier: roll.bonus,
      total: roll.total,
      dc: roll.armorClass,
      success: roll.hit,
      ...(caster.image ? { image: caster.image } : {}),
      attack: { target: struck.target, ...(roll.critical ? { critical: true as const } : {}), ...(struck.damage ? { damage: struck.damage.parts, taken: struck.taken } : {}) },
      ...(roll.adds?.length ? { adds: roll.adds } : {}),
      spell: spell.name,
      ...(given.length ? { conditions: given } : {}),
    })
  }
  if (!attacks.length) {
    // Everyone the spell took. A spell on its caster alone, or an environmental caster-held spell (Light, Darkness,
    // Daylight, Fog Cloud) with no direct creature effect, names no targets.
    const rule = spell.id ? spellRule(spell.id) : undefined
    const casterAura = Boolean(rule?.held?.byCaster && !cast.saves.length && !cast.conditions.length && !cast.harm.length && !spell.damage?.length && !spell.healing)
    // A caster standing in an area whose spell spares them (Entangle) makes no save with the rest and is not named.
    const spared = cast.saves.length > 0 && !saved.has(caster.id) && ![...cast.harm, ...cast.conditions].some((change) => change.target === caster.id)
    const reached = spared ? cast.targets.filter((id) => id !== caster.id) : cast.targets
    const on = casterAura || (reached.length === 1 && reached[0] === caster.id) ? [] : reached
    const point = floor?.at && floor.to
      ? { x: (floor.at.x + floor.to.x) / 2, y: (floor.at.y + floor.to.y) / 2 }
      : floor?.aim ?? floor?.at
    const direct = rest.filter((harm) => !saved.has(harm.target))
    beats.push({
      kind: "feature",
      by,
      character: caster.id,
      name: spell.name,
      ...(spell.id ? { spell: spell.id } : {}),
      ...(place ? { place } : {}),
      text: `${caster.name} ${verb} ${spell.name}${on.length ? ` on ${listed(on.map((id) => nameOf(names, id)))}` : ""}.`,
      ...(on.length === 1 ? { target: on[0] } : {}),
      ...(spell.id && on.length > 1 ? { targets: on } : {}),
      ...(point ? { point: { x: point.x, y: point.y } } : {}),
      ...(direct.length ? { harm: direct } : {}),
    })
  }
  for (const save of cast.saves) {
    const harm = rest.filter((entry) => entry.target === save.target)
    const conditions = cast.conditions.filter((change) => change.target === save.target)
    const target = cast.characters.find((character) => character.id === save.target)
    beats.push({
      kind: "roll",
      by,
      character: save.target,
      name: target?.name ?? nameOf(names, save.target),
      check: `${ABILITY_NAMES[save.ability]} Saving Throw`,
      natural: save.natural,
      ...(save.mode !== "normal" ? { dice: save.dice, mode: save.mode } : {}),
      modifier: save.bonus,
      total: save.total,
      dc: save.dc,
      success: save.success,
      ...(target?.image ? { image: target.image } : {}),
      ...(save.adds?.length ? { adds: save.adds } : {}),
      spell: spell.name,
      ...(harm.length ? { harm } : {}),
      ...(conditions.length ? { conditions } : {}),
    })
    // A failed save a Legendary creature chose to succeed on, told as the fact it is.
    if (save.legendary) {
      const name = target?.name ?? nameOf(names, save.target)
      beats.push({ kind: "feature", by, character: save.target, name: "Legendary Resistance", text: `${name} fails the saving throw and chooses to succeed instead.` })
    }
    // A failed save a hero's feature rerolled (Indomitable), told as the fact it is.
    if (save.rescued) {
      const name = target?.name ?? nameOf(names, save.target)
      beats.push({ kind: "feature", by, character: save.target, name: save.rescued.name, text: `${name} fails the saving throw and calls on ${save.rescued.name}.` })
    }
  }
  return beats
}

// A resolved utility cast has its own feature beat. Keep the writer's action and any object cue,
// but let the cast supply the effect, even if the action reaches a player before the result.
export function withoutCastEffect(story: StoryBeat[], caster: string): StoryBeat[] {
  return story.map((beat) => {
    if (beat.kind !== "action" || beat.actor !== caster || !beat.effect) return beat
    const { effect, ...action } = beat
    return action
  })
}

/**
 * A hero's reply told as far as their walk got (../sheet/short-walk). Their beats were written beside the walk, from
 * the player's words, and put them at the end of it, so the deeds go and where they got to is told instead. What they
 * said, how they went and what they drew stay. Told `beside` the words, it only follows them.
 */
export function withShortWalk(story: StoryBeat[], hero: { id: string; name: string }, short: ShortWalk): StoryBeat[] {
  const told = { kind: "action" as const, by: { step: "reply" as const, character: hero.id }, actor: hero.id, text: shortWalkWords(hero.name, short) }
  if ("beside" in short && short.beside) return [...story, told]
  const deeds = story.filter((beat): beat is Extract<StoryBeat, { kind: "action" }> => beat.kind === "action" && beat.actor === hero.id)
  const pace = deeds.find((beat) => beat.pace)?.pace
  const ready = deeds.filter((beat) => beat.ready).at(-1)?.ready
  return [
    ...story.filter((beat) => beat.kind !== "action" || beat.actor !== hero.id),
    { ...told, ...(pace ? { pace } : {}), ...(ready ? { ready } : {}) },
  ]
}

export function reactionBeat(by: StoryBy, taken: ReactionTaken): StoryBeat {
  const spell = ["shield", "counterspell", "hellish-rebuke", "feather-fall"].includes(taken.id)
  return { kind: "feature", by, character: taken.by, name: taken.name, text: taken.text, ...(spell ? { spell: taken.id } : {}) }
}

/**
 * The reactions a casting drew, as the story keeps them (../sheet/counterspell `reactionsToCast`): each reaction an
 * entry of its own, and each Constitution save its caster made against Counterspell a roll of theirs.
 */
export function castAnswerBeats(by: StoryBy, answered: { reactions: readonly ReactionTaken[]; saves: readonly SaveRoll[] }, names: StoryNames): StoryBeat[] {
  // Each Counterspell's save, in the order they were cast.
  let next = 0
  return answered.reactions.flatMap((taken): StoryBeat[] => {
    const save = taken.id === "counterspell" ? answered.saves[next++] : undefined
    const entry = reactionBeat(by, taken)
    if (!save) return [entry]
    return [
      entry,
      {
        kind: "roll",
        by,
        character: save.target,
        name: nameOf(names, save.target),
        check: "Constitution Saving Throw",
        natural: save.natural,
        ...(save.mode !== "normal" ? { dice: save.dice, mode: save.mode } : {}),
        modifier: save.bonus,
        total: save.total,
        dc: save.dc,
        success: save.success,
        ...(save.adds?.length ? { adds: save.adds } : {}),
        spell: taken.name,
      },
    ]
  })
}

/**
 * What lasting spells did as a round turned (../sheet/spell-rounds `roundTurns`), as the story keeps it: each fact an
 * entry of its own under the spell's name, about the one it fell on, and each Concentration save a roll of the caster's.
 */
export function roundBeats(turned: { told: readonly RoundFact[]; saves: readonly ConcentrationSave[] }, names: StoryNames): StoryBeat[] {
  return [
    ...turned.told.map((fact): StoryBeat => ({ kind: "feature", by: { step: "round", character: fact.character }, character: fact.character, name: fact.spell, text: fact.text })),
    ...turned.saves.map((save) => concentrationBeat({ step: "round", character: save.character }, save, names)),
  ]
}

/** A caster's saving throw to keep Concentration after taking damage, as the story keeps it. */
export function concentrationBeat(by: StoryBy, save: ConcentrationSave, names: StoryNames): RollBeat {
  return {
    kind: "roll",
    by,
    character: save.character,
    name: nameOf(names, save.character),
    check: "Constitution Saving Throw",
    natural: save.natural,
    modifier: save.bonus,
    total: save.total,
    dc: save.dc,
    success: save.success,
    spell: save.spell,
    concentration: true,
  }
}

/** Concentration ended automatically without a save (e.g. caster dropped to 0 HP or Incapacitated). */
export function concentrationEndedBeat(by: StoryBy, loss: ConcentrationLoss, names: StoryNames): StoryBeat {
  const who = nameOf(names, loss.character)
  return {
    kind: "feature",
    by,
    character: loss.character,
    name: "Concentration Ended",
    text: `${who} loses Concentration, and ${loss.spell} ends.`,
  }
}
