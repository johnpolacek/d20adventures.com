import { assertPlayerCharacterControl } from "../access"
import type { TurnRecord } from "../ports"
import { type StandingOrders, standingOrdersSchema } from "../sheet/turn-effect"

type TurnCharacter = TurnRecord["characters"][number]

/**
 * A player's standing orders for their own hero in a hosted game: what the hero does when a reaction offer goes
 * unanswered. Returns the hero as the turn holds it and as it is with the orders kept, so the caller can commit one
 * against the other. Throws when the orders are not valid, or the hero is not this player's to order: another
 * player's, an AI companion or an NPC.
 */
export function hostedStandingOrders(userId: string | null | undefined, turn: TurnRecord, characterId: string, orders: unknown): { was: TurnCharacter; next: TurnCharacter; standingOrders: StandingOrders } {
  const was = assertPlayerCharacterControl(userId, turn, characterId)
  const standingOrders = standingOrdersSchema.parse(orders)
  return { was, next: { ...was, standingOrders }, standingOrders }
}
