// A single list for adventure packages, Stage and the Asset Library. The key is the sheet equipment id. It holds every
// SRD weapon but the firearms, which the game leaves out (packages/srd/src/house.ts).
import type { Shot } from "../effects"

export const BAKED_WEAPONS = [
  "greatsword", "scimitar", "sickle", "handaxe", "greataxe", "mace", "flail", "spear", "javelin",
  "rapier", "battleaxe", "light-hammer", "war-pick", "morningstar", "club", "greatclub", "maul", "glaive", "halberd",
  "pike", "lance", "trident", "whip", "dart", "blowgun", "hand-crossbow", "light-crossbow", "heavy-crossbow",
] as const
export type BakedWeapon = typeof BAKED_WEAPONS[number]
export const WEAPONS = {
  shortsword: "cut", longsword: "cut", scimitar: "cut", dagger: "stab", rapier: "stab", sickle: "hook",
  handaxe: "chop", battleaxe: "chop", mace: "chop", club: "chop", "light-hammer": "chop", warhammer: "chop",
  "war-pick": "chop", morningstar: "chop", flail: "flail", whip: "lash",
  greataxe: "heavy", greatsword: "heavy", greatclub: "heavy", maul: "heavy", glaive: "heavy", halberd: "heavy",
  quarterstaff: "staff", spear: "thrust", javelin: "thrust", trident: "thrust", pike: "thrust", lance: "thrust",
  shortbow: "bow", longbow: "bow", sling: "sling", dart: "dart", blowgun: "blow",
  "hand-crossbow": "aim", "light-crossbow": "crossbow", "heavy-crossbow": "crossbow",
} as const
export type WeaponId = keyof typeof WEAPONS
export const weaponIds = Object.keys(WEAPONS) as WeaponId[]
export const isWeapon = (id: string): id is WeaponId => Object.hasOwn(WEAPONS, id)
export const throwable = (id: WeaponId) => ["handaxe", "light-hammer", "spear", "javelin", "trident", "dagger", "dart"].includes(id)
export const rangedWeapon = (id: WeaponId) => ["bow", "sling", "dart", "blow", "aim", "crossbow"].includes(WEAPONS[id])
export const twoHanded = (id: WeaponId) => ["heavy", "bow", "crossbow"].includes(WEAPONS[id]) || id === "pike" || id === "lance"
// Whether the other hand is on the haft too, between blows as well as in them.
export const bothHands = (id: WeaponId, shield: boolean) => twoHanded(id) || (["thrust", "staff"].includes(WEAPONS[id]) && id !== "javelin" && !shield)
export const weaponName = (id: WeaponId) => id[0].toUpperCase() + id.slice(1).replace("-", " ")

// Roll.check is the rules' attack name. Match whole words so "sword" and "bow" never choose a variant, and the longest
// name first, so a "Light Hammer" is one weapon.
const NAMED = weaponIds.map(id => ({ id, words: id.split("-") })).sort((a, b) => b.words.length - a.words.length)
export function attackWeapon(using?: string) {
  const words = using?.toLowerCase().split(/[^a-z]+/) ?? []
  for (const i of words.keys()) {
    const found = NAMED.find(n => n.words.every((word, k) => words[i + k] === word))
    if (found) return found.id
  }
}

// What flies from a weapon where a bow's arrow would, or undefined for the arrow.
export function missileOf(id: WeaponId, thrown: boolean): Shot | undefined {
  if (thrown && throwable(id)) return id === "dagger" ? "knife" : (id as Shot)
  const family = WEAPONS[id]
  return family === "sling" ? "stone" : family === "blow" ? "needle" : family === "aim" || family === "crossbow" ? "bolt" : undefined
}

// The four existing sockets each have a calibrated palm position and finger curl.
export function weaponGripClip(id: WeaponId, attacking: boolean) {
  if (WEAPONS[id] === "bow") return attacking ? "Shoot" : "Bow Idle"
  if (id === "sling") return "Sling"
  if (id === "dagger") return "Stab"
  return attacking ? "Swing" : "Sword Idle"
}

// A cut a figure brings of its own also serves the weapons swung as a sword is. Any other move it has no clip for is
// posed (weapon-poses.ts), so a spear is never swung nor a crossbow slung.
export const swung = (id: WeaponId) => ["cut", "hook", "chop", "flail"].includes(WEAPONS[id])

export function weaponMove(id: WeaponId, thrown = false) {
  if ((thrown && throwable(id)) || id === "dart") return { clip: "Throw", land: 0.42, duration: 1.15 }
  switch (WEAPONS[id]) {
    case "bow": return { clip: "Shoot", land: 1.5, duration: 2.1 }
    case "sling": return { clip: "Sling", land: 0.38, duration: 1.2 }
    // An authored Stab is a dagger's, held point up till it lands. A rapier is posed in a lunge.
    case "stab": return { clip: id === "dagger" ? "Stab" : "Lunge", land: 0.6, duration: 1.18 }
    case "thrust": return { clip: "Thrust", land: 0.54, duration: 1.16 }
    case "staff": return { clip: "Staff strike", land: 0.61, duration: 1.34 }
    case "heavy": return { clip: "Cleave", land: 0.73, duration: 1.62 }
    case "flail": return { clip: "Flail strike", land: 0.69, duration: 1.48 }
    case "chop": return { clip: "Chop", land: 0.55, duration: 1.25 }
    case "hook": return { clip: "Hook", land: 0.5, duration: 1.15 }
    case "lash": return { clip: "Lash", land: 0.66, duration: 1.6 }
    case "aim": return { clip: "Hand shot", land: 0.62, duration: 1.4 }
    case "crossbow": return { clip: "Crossbow shot", land: 0.85, duration: 1.75 }
    case "blow": return { clip: "Blow", land: 0.8, duration: 1.6 }
    default: return { clip: "Swing", land: 0.4, duration: 1.25 }
  }
}
