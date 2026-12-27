// A roll and a feature as every screen shows them: the roll card, the narration, the journal and the site's turn view.
// The engine's beats carry ids. These carry names and words, ready to show, and one sentence for screen readers.

import type { FeatureBeat, RollBeat } from "@d20/gm-core/story/beats"
import { nameOf, storyNames } from "@d20/gm-core/story/render"
import { conditionWord } from "@d20/gm-core/utils/condition-label"

export type RollMode = "advantage" | "disadvantage"
// A check or a save, an attack against Armor Class, or a dying hero's Death Saving Throw.
export type RollKind = "check" | "attack" | "death"
export interface DeathSavesView {
  successes: number
  failures: number
}
export interface DamageView {
  type: string
  dice: number[]
  sides?: number
  bonus: number
  total: number
}
export interface HarmView {
  target: string
  kind: "damage" | "healing"
  dice: number[]
  sides?: number
  bonus: number
  type?: string
  amount: number
}
export interface ConditionView {
  target: string
  condition: string
  ends?: true
}

// A roll still to make: who rolls what, against which number. An attack names who is attacked, and `dc` is their
// Armor Class. A Death Saving Throw carries the hero's saves so far. `spell` names the spell a roll belongs to: a spell
// attack's own (its `check` too), the one a target saves against, or, with `concentration`, the one a caster's
// Constitution Saving Throw keeps.
export interface RollAsk {
  kind: RollKind
  character: string
  check: string
  modifier?: number
  // Named parts that sum to `modifier`, for tooltips on the dice card.
  modifierParts?: { from: string; value: number }[]
  dc: number
  portrait?: string
  // With Advantage or Disadvantage: what gives it.
  mode?: RollMode
  reasons?: string[]
  target?: string
  deathSaves?: DeathSavesView
  spell?: string
  concentration?: true
  // Bonuses already rolled on the pending roll (e.g. Guidance +1d4 or pre-applied Bardic Inspiration).
  adds?: AddView[]
  inspired?: number
}
// A die a lasting spell added to a roll, or took from it: Bless's 3, Bane's −2.
export interface AddView {
  from: string
  amount: number
}
// A roll made. `natural` is the die that counts, `dice` both d20s with Advantage or Disadvantage. `inspired` is a Bardic
// Inspiration die, and `adds` the dice of lasting spells, already in `total`. A Death Saving Throw's `deathSaves` are the saves after it, and `fate` how it
// left the hero when it ended their dying.
export interface RollView extends RollAsk {
  natural: number
  dice?: number[]
  total: number
  success: boolean
  inspired?: number
  adds?: AddView[]
  // A contest: the other side's total, in words.
  versus?: string
  critical?: true
  damage?: DamageView[]
  taken?: number
  harm?: HarmView[]
  conditions?: ConditionView[]
  fate?: "stable" | "revived" | "dead"
}
export interface FeatureView {
  character: string
  name: string
  target?: string
  harm?: HarmView[]
  // The engine's sentence for it.
  text: string
}

// The die that counts: the higher with Advantage, the lower with Disadvantage.
export const keptDie = (mode: RollMode | undefined, dice: readonly number[]) => (mode === "advantage" ? Math.max(...dice) : mode === "disadvantage" ? Math.min(...dice) : dice[0])
export const modeName = (mode: RollMode) => (mode === "advantage" ? "Advantage" : "Disadvantage")

type Someone = {
  id: string
  name: string
  type?: string
  hitPoints?: number
  healthPercent?: number
  dead?: true
  deathSaves?: { successes: number; failures: number; stable?: true }
  concentration?: { spell: string }
}

const harmView = (harm: NonNullable<RollBeat["harm"]>, names: Record<string, string | undefined>): HarmView[] => harm.map((h) => ({ ...h, amount: h.restored ?? h.amount, target: nameOf(names, h.target) }))

/** A roll beat to show, read with the characters of its turn, which name who is in it and how a dying hero stands. */
export function rollView(beat: RollBeat, characters: readonly Someone[], portrait?: string): RollView {
  const names = storyNames(characters)
  const kind: RollKind = beat.attack ? "attack" : beat.deathSave ? "death" : "check"
  return {
    kind,
    character: beat.name,
    check: beat.check,
    natural: beat.natural,
    ...(beat.dice && beat.dice.length > 1 ? { dice: beat.dice } : {}),
    ...(beat.mode ? { mode: beat.mode } : {}),
    ...(beat.modifier !== undefined && !(kind === "death" && beat.modifier === 0) ? { modifier: beat.modifier } : {}),
    ...(beat.inspired !== undefined ? { inspired: beat.inspired } : {}),
    ...(beat.adds?.length ? { adds: beat.adds } : {}),
    ...(beat.spell ? { spell: beat.spell } : {}),
    ...(beat.concentration ? { concentration: true as const } : {}),
    total: beat.total,
    dc: beat.dc,
    success: beat.success,
    ...(portrait ? { portrait } : {}),
    ...(beat.attack
      ? {
          target: nameOf(names, beat.attack.target),
          ...(beat.attack.critical ? { critical: true as const } : {}),
          ...(beat.attack.damage ? { damage: beat.attack.damage } : {}),
          ...(beat.attack.taken !== undefined ? { taken: beat.attack.taken } : {}),
        }
      : {}),
    ...(beat.harm?.length ? { harm: harmView(beat.harm, names) } : {}),
    ...(beat.conditions?.length ? { conditions: beat.conditions.map((c) => ({ ...c, target: nameOf(names, c.target), condition: conditionWord(c.condition) })) } : {}),
    // The beat keeps the saves as the throw left them, and how it ended the hero's dying. A 20 leaves no marks to show.
    ...(beat.deathSave
      ? {
          ...(beat.deathSave.fate === "revived" ? {} : { deathSaves: { successes: beat.deathSave.successes, failures: beat.deathSave.failures } }),
          ...(beat.deathSave.fate ? { fate: beat.deathSave.fate } : {}),
        }
      : {}),
  }
}

/** A feature beat to show, read with the characters of its turn. */
export function featureView(beat: FeatureBeat, characters: readonly Someone[]): FeatureView {
  const names = storyNames(characters)
  return {
    character: nameOf(names, beat.character),
    name: beat.name,
    ...(beat.target && beat.target !== beat.character ? { target: nameOf(names, beat.target) } : {}),
    ...(beat.harm?.length ? { harm: harmView(beat.harm, names) } : {}),
    text: beat.text,
  }
}

/**
 * A roll made on the card, before the engine answers it: the verdict as the dice read. An attack hits on a 20 and
 * misses on a 1. A Death Saving Throw's saves move on from those before it.
 */
export function thrownView(ask: RollAsk, dice: number[], extra?: { inspired?: number; adds?: AddView[] }): RollView {
  const natural = keptDie(ask.mode, dice)
  const adds = [...(ask.adds ?? []), ...(extra?.adds ?? [])]
  const inspired = extra?.inspired ?? ask.inspired
  const addsSum = adds.reduce((sum, a) => sum + a.amount, 0)
  const total = natural + (ask.modifier ?? 0) + addsSum + (inspired ?? 0)
  const success = ask.kind === "attack" ? natural === 20 || (natural !== 1 && total >= ask.dc) : total >= ask.dc
  const view: RollView = {
    ...ask,
    natural,
    ...(dice.length > 1 ? { dice } : {}),
    ...(adds.length ? { adds } : {}),
    ...(inspired !== undefined ? { inspired } : {}),
    total,
    success,
    ...(ask.kind === "attack" && natural === 20 ? { critical: true as const } : {}),
  }
  if (ask.kind !== "death") return view
  const before = ask.deathSaves ?? { successes: 0, failures: 0 }
  if (natural === 20) return { ...view, deathSaves: undefined, fate: "revived" }
  const after = success ? { ...before, successes: Math.min(3, before.successes + 1) } : { ...before, failures: Math.min(3, before.failures + (natural === 1 ? 2 : 1)) }
  return { ...view, deathSaves: after, ...(after.successes >= 3 ? { fate: "stable" as const } : after.failures >= 3 ? { fate: "dead" as const } : {}) }
}

// The number a roll is made against: Armor Class for an attack, a Difficulty Class otherwise.
export const againstLabel = (kind: RollKind) => (kind === "attack" ? "AC" : "DC")

/** The verdict's words: Hit, Miss or Critical Hit for an attack, Success or Failure for the rest. */
export function verdictOf(roll: Pick<RollView, "kind" | "success" | "critical">): string {
  if (roll.kind === "attack") return roll.success ? (roll.critical ? "Critical Hit" : "Hit") : "Miss"
  return roll.success ? "Success" : "Failure"
}
// A Critical Hit has its own verdict.
export const isCritical = (roll: Pick<RollView, "kind" | "success" | "critical">) => roll.kind === "attack" && roll.success && !!roll.critical
/**
 * A roll that takes the gold: a Critical Hit, or a 20 on the die that succeeds, on a check, a save or a Death Saving
 * Throw. Under the SRD a 20 on a check or a save is no success of itself, so one that still fails is a plain Failure.
 */
export const isGolden = (roll: Pick<RollView, "kind" | "success" | "critical"> & { natural?: number }) => isCritical(roll) || (roll.natural === 20 && roll.success)
/** A roll that takes the char: a 1 on the die that fails. A 1 whose bonus still carries it is a plain Success. */
export const isCharred = (roll: Pick<RollView, "natural" | "success">) => roll.natural === 1 && !roll.success

/**
 * The words beside the verdict. By how much the roll made or missed its number, when that agrees with the verdict.
 * What a 20 or a 1 does to a Death Saving Throw, and how one ended the hero's dying.
 */
export function marginText(roll: RollView): string {
  if (roll.kind === "death") {
    if (roll.natural === 20) return "Natural 20 · Up at 1 Hit Point"
    if (roll.fate === "stable") return "Stable"
    if (roll.fate === "dead") return "Dead"
    if (roll.natural === 1) return "Natural 1 · Two Failures"
    return ""
  }
  // A roll that takes the gold names its die.
  if (isGolden(roll)) return `Natural ${roll.natural}`
  const margin = roll.total - roll.dc
  if (roll.success !== margin >= 0) return ""
  const label = againstLabel(roll.kind)
  return margin === 0 ? `exactly the ${label}` : margin > 0 ? `beat the ${label} by ${margin}` : `missed by ${-margin}`
}

/**
 * What the d20 has to show, said before the roll: "Roll 8 or Higher to Hit". It counts the roll's own modifier and
 * nothing else, so a die a lasting spell adds or takes away can still change the verdict. An attack hits on a 20
 * whatever the Armor Class and misses on a 1. Nothing when every face succeeds, or none can.
 */
export function rollNeed(ask: RollAsk): { number: number; words: string } | null {
  const addsSum = (ask.adds ?? []).reduce((sum, a) => sum + a.amount, 0) + (ask.inspired ?? 0)
  const need = ask.dc - (ask.modifier ?? 0) - addsSum
  const goal = ask.kind === "attack" ? "Hit" : "Succeed"
  const number = ask.kind === "attack" ? Math.min(20, Math.max(2, need)) : need
  if (number < 2 || number > 20) return null
  return { number, words: number === 20 ? `to ${goal}` : `or Higher to ${goal}` }
}

export const signedTerm = (n: number) => `${n < 0 ? "minus" : "plus"} ${Math.abs(n)}`

/**
 * A roll's heading, after the roller's name as the caller gives it: the check, what spell it is against or keeps, and
 * who an attack is on. "Fire Bolt → Owlbear", "Wisdom Saving Throw · Charm Person", "Concentration · Bless".
 */
export function rollHeading(roll: RollAsk, name: string): string {
  const what = roll.concentration && roll.spell ? `Concentration · ${roll.spell}` : roll.spell && roll.spell !== roll.check ? `${roll.check} · ${roll.spell}` : roll.check
  return `${name} · ${what}${roll.target ? ` → ${roll.target}` : ""}`
}
const ABILITIES = ["Strength", "Dexterity", "Constitution", "Intelligence", "Wisdom", "Charisma"]
const signedNumber = (n: number) => (n < 0 ? `\u2212${-n}` : `+${n}`)

/**
 * What a roll is made with: the ability behind it, as the engine names it first among the parts of the modifier or in
 * the check itself. A roll that names none is made with its attack, or with a plain modifier.
 */
export function rollWith(roll: RollAsk): string {
  const ability = [roll.modifierParts?.[0]?.from, roll.check].flatMap((said) => ABILITIES.filter((a) => said?.includes(a)))[0]
  return ability ?? (roll.kind === "attack" ? (roll.spell ? "Spell Attack" : "Attack") : "Modifier")
}

/** The bonus of a roll, said under its heading beside its DC: "Charisma +3". Nothing for a roll that has none. */
export const rollBonus = (roll: RollAsk) => (roll.modifier === undefined ? "" : `${rollWith(roll)} ${signedNumber(roll.modifier)}`)

/** Everything added to the die, each by name, in the order it is counted: the parts of the modifier, then the dice of a Bardic Inspiration and of lasting spells. */
export function rollTerms(roll: RollView): AddView[] {
  const parts = roll.modifierParts?.length ? roll.modifierParts.map((p) => ({ from: p.from, amount: p.value })) : roll.modifier ? [{ from: rollWith(roll), amount: roll.modifier }] : []
  return [...parts, ...(roll.inspired !== undefined ? [{ from: "Inspiration", amount: roll.inspired }] : []), ...(roll.adds ?? [])].filter((t) => t.amount !== 0)
}
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
const diceWords = (dice: number[], sides?: number) => (dice.length ? `${sides ? `d${sides} ` : ""}${dice.join(" and ")}` : "")
const sum = (dice: number[], bonus: number) => dice.reduce((n, d) => n + d, 0) + bonus

/** A harm line's sentence: "Owlbear loses 9 hit points", "Branka regains 6 hit points". */
export const harmSentence = (h: HarmView) => `${h.target} ${h.kind === "healing" ? "regains" : "loses"} ${plural(h.amount, "hit point", "hit points")}`
/**
 * A condition line's sentence: "Thalbern is Poisoned", "Thalbern is no longer Restrained". What the Hide action gives
 * and a Search ends is told as the table says it, by the roll's `check`: "Thalbern is hidden", "Thalbern is found".
 */
export const conditionSentence = (c: ConditionView, check?: string) =>
  check?.startsWith("Hide") && !c.ends && c.condition === "Invisible"
    ? `${c.target} is hidden`
    : check?.startsWith("Search") && c.ends && c.condition === "Invisible"
      ? `${c.target} is found`
      : `${c.target} is ${c.ends ? "no longer " : ""}${c.condition}`
/** Whether what the target lost differs from the damage rolled: Resistance, Vulnerability or Immunity. */
export const takenDiffers = (roll: RollView) => roll.taken !== undefined && roll.taken !== (roll.damage ?? []).reduce((n, d) => n + d.total, 0)

const harmSpeech = (h: HarmView) =>
  `${h.dice.length ? `${diceWords(h.dice, h.sides)}${h.bonus ? ` ${signedTerm(h.bonus)}` : ""} makes ${sum(h.dice, h.bonus)}${h.type ? ` ${h.type}` : ""}. ` : ""}${harmSentence(h)}.`
export const deathSavesSpeech = (s: DeathSavesView) => `${plural(s.successes, "success", "successes")} and ${plural(s.failures, "failure", "failures")}`

/** Everything the roll shows, as one sentence for screen readers. */
export function rollSpeech(roll: RollView): string {
  const first =
    roll.kind === "attack"
      ? roll.spell
        ? `${roll.character} casts ${roll.spell} at ${roll.target}, a spell attack`
        : `${roll.character} attacks ${roll.target} with ${roll.check}`
      : roll.concentration
        ? `${roll.character} rolled ${roll.check} to keep Concentration on ${roll.spell}`
        : `${roll.character} rolled ${roll.check}${roll.spell ? ` against ${roll.spell}` : ""}`
  const dice = roll.dice && roll.dice.length > 1 ? ` with ${modeName(roll.mode ?? "advantage")}: ${roll.dice.join(" and ")}, keeping ${roll.natural}` : `: ${roll.natural}`
  const terms = `${roll.modifier !== undefined ? ` ${signedTerm(roll.modifier)}` : ""}${roll.inspired !== undefined ? ` plus a Bardic Inspiration die of ${roll.inspired}` : ""}${(roll.adds ?? []).map((a) => ` ${signedTerm(a.amount)} from ${a.from}`).join("")}`
  const made = terms ? `${terms} makes ${roll.total}` : ""
  const against = roll.versus ?? (roll.kind === "attack" ? `Armor Class ${roll.dc}` : `DC ${roll.dc}`)
  const parts = [`${first}${dice}${made} against ${against}. ${verdictOf(roll)}.`]
  const margin = marginText(roll)
  if (margin && roll.kind === "death") parts.push(`${margin}.`)
  if (roll.success) for (const d of roll.damage ?? []) parts.push(`${diceWords(d.dice, d.sides)}${d.bonus ? ` ${signedTerm(d.bonus)}` : ""} makes ${d.total} ${d.type} damage.`)
  if (roll.success && takenDiffers(roll)) parts.push(`${roll.target} loses ${plural(roll.taken ?? 0, "hit point", "hit points")}.`)
  for (const h of roll.harm ?? []) parts.push(harmSpeech(h))
  for (const c of roll.conditions ?? []) parts.push(`${conditionSentence(c, roll.check)}.`)
  if (roll.kind === "death" && roll.deathSaves) parts.push(`Death Saving Throws: ${deathSavesSpeech(roll.deathSaves)}.`)
  return parts.join(" ")
}

/** A roll still to make, for screen readers. */
export function askSpeech(ask: RollAsk): string {
  const what =
    ask.kind === "attack"
      ? `${ask.spell ? "Spell Attack, " : ""}${ask.check} against ${ask.target}, Armor Class ${ask.dc}`
      : ask.kind === "death"
        ? ask.check
        : `${ask.check}${ask.concentration ? `, Concentration on ${ask.spell}` : ask.spell ? ` against ${ask.spell}` : ""}, DC ${ask.dc}`
  return `${what}${ask.kind === "death" && ask.deathSaves ? `, ${deathSavesSpeech(ask.deathSaves)} so far` : ""}`
}

/** A feature used, for screen readers. */
export const featureSpeech = (f: FeatureView) => [f.text, ...(f.harm ?? []).map(harmSpeech)].join(" ")
