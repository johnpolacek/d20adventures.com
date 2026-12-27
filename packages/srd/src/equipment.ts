import raw from "../data/equipment.json"
import { withoutFirearms } from "./house"
import { byId } from "./lookup"
import type { Equipment } from "./schema/equipment"

export const equipment: readonly Equipment[] = withoutFirearms(raw as unknown as readonly Equipment[])
export const equipmentById = byId(equipment)
