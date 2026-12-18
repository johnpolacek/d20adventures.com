// A single list for adventure packages, Stage and the Asset Library. The key is the sheet equipment id.
export const BAKED_WEAPONS = ["greatsword", "scimitar", "sickle", "handaxe", "greataxe", "mace", "flail", "spear", "javelin"] as const
export type BakedWeapon = typeof BAKED_WEAPONS[number]
export const WEAPONS = {
  shortsword: "cut", longsword: "cut", scimitar: "cut", dagger: "stab", sickle: "hook",
  handaxe: "chop", mace: "chop", warhammer: "chop", flail: "flail",
  greataxe: "heavy", greatsword: "heavy", quarterstaff: "staff", spear: "thrust", javelin: "thrust",
  shortbow: "bow", longbow: "bow", sling: "sling",
} as const
export type WeaponId = keyof typeof WEAPONS
export const weaponIds = Object.keys(WEAPONS) as WeaponId[]
export const isWeapon = (id: string): id is WeaponId => Object.hasOwn(WEAPONS, id)
export const throwable = (id: WeaponId) => ["handaxe", "spear", "javelin", "dagger"].includes(id)
export const rangedWeapon = (id: WeaponId) => WEAPONS[id] === "bow" || id === "sling"
export const twoHanded = (id: WeaponId) => WEAPONS[id] === "heavy" || WEAPONS[id] === "bow"
export const weaponName = (id: WeaponId) => id[0].toUpperCase() + id.slice(1)

// Roll.check is the rules' attack name. Match whole words so "sword" and "bow" never choose a variant.
export function attackWeapon(using?: string) {
  const words = using?.toLowerCase().split(/[^a-z]+/)
  return words?.find(isWeapon)
}

// The four existing sockets each have a calibrated palm position and finger curl.
export function weaponGripClip(id: WeaponId, attacking: boolean) {
  if (WEAPONS[id] === "bow") return attacking ? "Shoot" : "Bow Idle"
  if (id === "sling") return "Sling"
  if (id === "dagger") return "Stab"
  return attacking ? "Swing" : "Sword Idle"
}

export function weaponMove(id: WeaponId, thrown = false) {
  if (thrown && throwable(id)) return { clip: "Throw", land: 0.42, duration: 1.15 }
  switch (WEAPONS[id]) {
    case "bow": return { clip: "Shoot", land: 1.5, duration: 2.1 }
    case "sling": return { clip: "Sling", land: 0.38, duration: 1.2 }
    case "stab": return { clip: "Stab", land: 0.6, duration: 1.18 }
    case "thrust": return { clip: "Thrust", land: 0.54, duration: 1.16 }
    case "staff": return { clip: "Staff strike", land: 0.61, duration: 1.34 }
    case "heavy": return { clip: "Cleave", land: 0.73, duration: 1.62 }
    case "flail": return { clip: "Flail strike", land: 0.69, duration: 1.48 }
    case "chop": return { clip: "Chop", land: 0.55, duration: 1.25 }
    case "hook": return { clip: "Hook", land: 0.5, duration: 1.15 }
    case "cut": return { clip: "Swing", land: 0.4, duration: 1.25 }
  }
}
