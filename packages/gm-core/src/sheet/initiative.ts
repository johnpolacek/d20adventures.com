import { isDead, hasFled } from "../utils/turn-actors"
import { classInitiativeAdvantage } from "./class-rules"
import { isHidden } from "./conditions"
import { itemInitiativeAdvantage } from "./item-effects"
import { areEnemies } from "./sides"
import { canSee, type Lighting, type SightCreature } from "./sight"
import { initiativeAdvantageBySpell } from "./spell-effects"
import { initiativeBonusOf } from "./stat-block"

/**
 * A character's Initiative for an encounter: the d20 it rolled as the encounter began, plus its bonus (./stat-block
 * `initiativeBonusOf`). It is kept until the encounter ends.
 *
 * Advantage sources: class features (Feral Instinct, Remarkable Athlete), worn magic items (Sentinel Shield, Weapon of
 * Warning), or lasting spells (Enhance Ability on Dexterity).
 * Disadvantage source: Surprise (SRD 5.2.1, p. 190: caught unawares at the start of combat).
 * Advantage and Disadvantage cancel each other out to a normal roll.
 */
export function rollInitiative(
  character: Parameters<typeof initiativeBonusOf>[0],
  die: number,
  second?: number,
  options?: { surprised?: boolean }
): number {
  const advantage = classInitiativeAdvantage(character) || itemInitiativeAdvantage(character.sheet) || initiativeAdvantageBySpell(character)
  const disadvantage = !!options?.surprised
  const kept =
    second === undefined || advantage === disadvantage
      ? die
      : advantage
        ? Math.max(die, second)
        : Math.min(die, second)
  return kept + initiativeBonusOf(character)
}

/**
 * Who is Surprised when `instigator` opens combat from hiding (SRD 5.2.1, p. 27 & p. 190):
 * If the instigator is Hidden (`isHidden`), every living opposing creature who cannot see them is caught unawares
 * and rolls Initiative with Disadvantage.
 */
export function surprisedByAmbush<T extends SightCreature & { id: string; dead?: true; fled?: true }>(
  characters: readonly T[],
  instigatorId: string | undefined,
  lighting?: Lighting
): string[] {
  if (!instigatorId) return []
  const instigator = characters.find((character) => character.id === instigatorId)
  if (!instigator || !isHidden(instigator)) return []
  return characters
    .filter((other) => other.id !== instigator.id && !isDead(other) && !hasFled(other) && areEnemies(other, instigator) && !canSee(other, instigator, characters, lighting))
    .map((other) => other.id)
}
