import raw from "../data/monsters.json"
import { withCrossbows } from "./house"
import { byId } from "./lookup"
import type { Monster } from "./schema/monsters"

export const monsters: readonly Monster[] = withCrossbows(raw as unknown as readonly Monster[])
export const monsterById = byId(monsters)
