// What D20 Adventures leaves out of the SRD: its two firearms, the Musket and the Pistol, and their bullets. The data in
// `data/` stays the official text, which `pnpm verify` checks. This is applied as the game reads it.
import type { Equipment } from "./schema/equipment"
import type { Monster } from "./schema/monsters"

const FIREARMS = new Set(["musket", "pistol", "bullets-firearm"])

// Drops the ids from every list that names them, such as what Tinker's Tools can craft.
function unlisted<T>(value: T): T {
  if (Array.isArray(value)) return value.filter((v) => !FIREARMS.has(v)).map(unlisted) as T
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, unlisted(v)])) as T
  return value
}

export const withoutFirearms = (equipment: readonly Equipment[]): Equipment[] => equipment.filter((e) => !FIREARMS.has(e.id)).map(unlisted)

// The two captains who carry a Pistol carry a Hand Crossbow, with its range and its d6 in place of the d10.
const CROSSBOW = { normal: 30, long: 120 }
const D6_AVERAGE = 3.5
function crossbow(action: NonNullable<Monster["actions"]>[number]) {
  const text = action.text.replaceAll("Pistol", "Hand Crossbow")
  if (action.name !== "Pistol" || !action.attack) return { ...action, text }
  const damage = action.damage?.map((d) => {
    const [, count, plus] = /^(\d+)d10 \+ (\d+)$/.exec(d.dice ?? "") ?? []
    return count ? { ...d, dice: `${count}d6 + ${plus}`, average: Math.floor(Number(count) * D6_AVERAGE) + Number(plus) } : d
  })
  const [first] = damage ?? []
  return {
    ...action,
    name: "Hand Crossbow",
    text: text.replace(/range \d+\/\d+ ft\./, `range ${CROSSBOW.normal}/${CROSSBOW.long} ft.`).replace(/\d+ \(\d+d10 \+ \d+\)/, `${first?.average} (${first?.dice})`),
    attack: { ...action.attack, range: CROSSBOW },
    damage,
  }
}
export const withCrossbows = (monsters: readonly Monster[]): Monster[] =>
  monsters.map((m) =>
    m.gear?.some((g) => g.id === "pistol")
      ? ({ ...m, gear: m.gear.map((g) => (g.id === "pistol" ? { ...g, id: "hand-crossbow" } : g)), actions: m.actions?.map(crossbow) } as Monster)
      : m
  )
