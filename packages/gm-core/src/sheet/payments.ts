import { z } from "zod"
import type { StoryBeat } from "../story/beats"
import type { TurnCharacter } from "../types/adventure"
import { isDead } from "../utils/turn-actors"
import { formatCopper, toCopper } from "./coins"
import { normalizePartyPack, type PartyPack } from "./party-pack"

// Coins that change hands in the telling: a toll, a bribe, a gift. The round-end GM reads who paid what from the story,
// and the game takes it. A stall's sale, a fine, bail and a fare are taken by their own rules, as they happen.

/** `to`: another hero's id, or whoever has the coins now. */
export const paymentSchema = z.object({
  from: z.string(),
  to: z.string(),
  amount: z.number().positive(),
  unit: z.enum(["cp", "sp", "ep", "gp", "pp"]),
})
export type Payment = z.infer<typeof paymentSchema>
// Required of the model, so it says each round whether coins moved: left optional, Haiku and Luna often forgot a toll
// the story had already told. A reply without it still stands, and takes nothing.
export const paymentsField = { payments: z.array(paymentSchema).max(12).catch([]) }

const isPayer = (character: TurnCharacter) => character.type === "pc" && !!character.sheet && !isDead(character)

/** What each living hero and the Party Pack hold, for the round-end prompt. None when no one has a coin to pay with. */
export function purseWords(characters: readonly TurnCharacter[], partyPack?: PartyPack | null): string | undefined {
  const heroes = characters.filter(isPayer)
  const shared = normalizePartyPack(partyPack).copper
  if (!shared && !heroes.some((hero) => hero.sheet!.copper)) return undefined
  return `${heroes.map((hero) => `${hero.name} (${hero.id}) ${formatCopper(hero.sheet!.copper ?? 0)}`).join(", ")}${shared ? `, and ${formatCopper(shared)} in the Party Pack they share` : ""}.`
}

/**
 * Takes each payment from the hero's purse, then from the Party Pack where the purse falls short, and never more than
 * the two hold. Coins paid to another hero go into that hero's purse. Each is told as a fact, summed by who paid whom.
 */
export function takePayments(args: { payments?: readonly Payment[]; characters: readonly TurnCharacter[]; partyPack?: PartyPack | null }): {
  characters: TurnCharacter[]
  partyPack?: PartyPack
  beats: StoryBeat[]
} {
  const characters = [...args.characters]
  const pack = normalizePartyPack(args.partyPack)
  const paid = new Map<string, { from: TurnCharacter; to?: TurnCharacter; copper: number; shared: number }>()
  const add = (id: string, copper: number) => {
    const at = characters.findIndex((each) => each.id === id)
    const sheet = characters[at].sheet!
    characters[at] = { ...characters[at], sheet: { ...sheet, copper: (sheet.copper ?? 0) + copper } }
  }
  for (const payment of args.payments ?? []) {
    const from = characters.find((each) => each.id === payment.from && isPayer(each))
    if (!from || payment.to === from.id) continue
    const to = characters.find((each) => each.id === payment.to && isPayer(each))
    const owed = toCopper(payment.amount, payment.unit)
    const own = Math.min(owed, from.sheet!.copper ?? 0)
    const shared = Math.min(owed - own, pack.copper)
    if (own + shared <= 0) continue
    add(from.id, -own)
    pack.copper -= shared
    if (to) add(to.id, own + shared)
    const key = `${from.id}>${to?.id ?? ""}`
    const before = paid.get(key)
    paid.set(key, { from, to, copper: (before?.copper ?? 0) + own + shared, shared: (before?.shared ?? 0) + shared })
  }
  return {
    characters,
    ...(args.partyPack ? { partyPack: pack } : {}),
    beats: [...paid.values()].map(({ from, to, copper, shared }): StoryBeat => ({
      kind: "feature",
      by: { step: "round", character: from.id },
      character: from.id,
      ...(to ? { target: to.id } : {}),
      name: to ? "Coins Given" : "Coins Paid",
      text: `${from.name} ${to ? `gives ${to.name}` : "pays"} ${formatCopper(copper)}${shared ? `, ${shared === copper ? "all" : formatCopper(shared)} of it from the Party Pack` : ""}.`,
    })),
  }
}
