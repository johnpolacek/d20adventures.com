// What a figure wears and fights with when its story says otherwise than its model or its stat block does. Varchk is a
// Tough by the rules, whose block names a mace, and his model has a curved sword. An archer's block names a shortsword.
// Only what is seen changes here: an attack keeps the name, the roll and the damage the rules give it.
//
// A kit belongs to the figure, so it goes wherever the figure does. One figure can play several people who are armed
// differently, and `as` says so by cast id. Plain data: the desktop app reads it too (stage-equipment.ts).

import { rangedWeapon, throwable, type WeaponId } from "./armory"

type Point = readonly [number, number, number]

// Where something hangs on a figure, in its own space as it was modelled, in its own units: its left is +x, up is +y and
// it faces +z. An extra stands on 0 and is measured in metres. A Hi3D figure is 2 tall and stands on -1.
export interface Place {
  // Where the belt has it: the mouth of its sheath, or the loop its haft goes through.
  at: Point
  // The way its blade or its head lies from there.
  points: Point
  // The way one of its flat faces is turned. Out from the body when left out.
  faces?: Point
  bone?: "Hips" | "Spine2"
}
export interface Hung extends Place {
  weapon: WeaponId
}

// Something the figure was modelled with, by its name in the mesh ("gear-sword", modelled.ts).
export interface Own {
  // The weapon it is, which is then drawn in place of the stock one.
  is?: WeaponId
  // It hangs here in a sheath until it is drawn, though it was modelled in the hand.
  hangs?: Place
  // It is never seen.
  away?: true
}

export interface Kit {
  // What it fights with, the one it draws first at the front. An attack named for another weapon shows one of these.
  weapons?: readonly WeaponId[]
  own?: Readonly<Record<string, Own>>
  // What hangs on it and comes away in its hand.
  hung?: readonly Hung[]
  // A shield on its arm at all times.
  shield?: "round" | "wood"
  // The staff it leans on, as the skeleton would say it: "walking:R:1.9" (props.ts heldBy). Empty takes away the one it
  // was made with.
  holds?: string
  // How long its dagger's blade is, in metres, when it is no ordinary one.
  dagger?: number
}

// Places are found with asset-library/pipeline/hang.ts. A mace or a club goes through its loop head up, and stands off
// the clothes by as much as its head is wide.
const KITS: Record<string, Kit & { as?: Record<string, Kit> }> = {
  // Covert Cargo
  "reinhard-jerkin": {
    // His crossbow is aboard the tug, so it is never on him.
    weapons: ["mace", "heavy-crossbow"],
    hung: [{ weapon: "mace", at: [-0.262, 0.191, 0.035], points: [0.187, 0.977, 0.103] }],
  },
  silas: {
    // His crossbow is under his coat until he aims it.
    weapons: ["shortsword", "hand-crossbow"],
    hung: [{ weapon: "shortsword", at: [0.228, 0.178, 0.01], points: [0.129, -0.906, -0.403] }],
  },
  aelar: {
    weapons: ["shortsword"],
    hung: [{ weapon: "shortsword", at: [0.205, 0.2, 0.01], points: [0.209, -0.85, -0.48] }],
  },
  // Foes in Kordavos and the skirmishes
  "covenant-torchbearer": { weapons: ["dagger"], own: { "gear-knife": { is: "dagger" } } },
  "covenant-swordsman": { weapons: ["shortsword"], own: { "gear-sword": { is: "shortsword" } } },
  "covenant-assassin": { weapons: ["dagger", "hand-crossbow"], own: { "gear-dagger": { is: "dagger" } } },
  "covenant-rogue": { weapons: ["dagger", "hand-crossbow"], own: { "gear-knife": { is: "dagger" } } },
  "astrid-blackthorn": {
    weapons: ["scimitar", "longbow"],
    own: { "gear-sword": { is: "scimitar", hangs: { at: [0.164, 1.104, 0.014], points: [0.158, -0.855, -0.494] } } },
  },
  "warehouse-thug": {
    weapons: ["mace"],
    own: { "gear-sword": { away: true } },
    hung: [{ weapon: "mace", at: [0.282, 1.047, 0.014], points: [-0.109, 0.989, 0.104] }],
  },
  "thug-b": {
    weapons: ["mace"],
    own: { "gear-sword": { away: true }, "gear-knife": { away: true } },
    hung: [{ weapon: "mace", at: [0.268, 1.046, 0.014], points: [-0.06, 0.993, 0.104] }],
  },
  "thug-c": {
    weapons: ["mace"],
    own: { "gear-sword": { away: true } },
    hung: [{ weapon: "mace", at: [0.25, 1.092, 0.014], points: [-0.148, 0.984, 0.103] }],
  },
  "scarface-alaric": {
    weapons: ["shortsword", "hand-crossbow"],
    own: { "gear-sword": { is: "shortsword", hangs: { at: [0.214, 1.03, 0.0], points: [-0.02, -0.899, -0.438] } } },
  },
  "ancient-undead": {
    as: {
      // The Ancient Undead Archer.
      "ancient-undead-2": {
        weapons: ["shortbow", "shortsword"],
        own: {
          "gear-sword": { is: "shortsword", hangs: { at: [0.22, 1.073, 0.014], points: [-0.03, -0.913, -0.407] } },
          "gear-shield": { away: true },
        },
      },
    },
  },
  // Bystanders
  aldith: {
    // Varchk, who never carries a blade.
    weapons: ["mace"],
    own: { "gear-sword": { away: true } },
    hung: [{ weapon: "mace", at: [-0.308, 1.148, 0.06], points: [0.139, 0.985, 0.104] }],
  },
  guard: {
    as: Object.fromEntries(
      ["clan-watch-a", "clan-watch-b", "clan-watch-c"].map((id) => [id, { weapons: ["club"], hung: [{ weapon: "club", at: [0.236, 0.116, 0.008], points: [-0.04, 0.989, 0.139] }] } satisfies Kit])
    ),
  },
  "garlan-hi3d": {
    as: {
      "captain-toma-kral": { weapons: ["longsword", "club"], hung: [{ weapon: "club", at: [-0.256, 0.193, 0.048], points: [0.187, 0.979, 0.086] }] },
    },
  },
  "raskov-guard": {
    // The six who watch the auction's walls. The club at their belt is the one they were modelled with.
    as: Object.fromEntries(["a", "b", "c", "d", "e", "f"].map((k) => [`auction-guard-${k}`, { weapons: ["light-crossbow", "club"] } satisfies Kit])),
  },
  "sister-mira": {
    weapons: ["mace"],
    hung: [{ weapon: "mace", at: [-0.262, 0.187, 0.09], points: [0.2, 0.972, 0.12] }],
    shield: "wood",
    holds: "",
  },
  "blackthorn-guard": { weapons: ["halberd", "longsword"] },
  "door-guard": { weapons: ["longsword"] },
  garrick: {
    weapons: ["dagger"],
    own: { "gear-sword": { away: true } },
    hung: [{ weapon: "dagger", at: [0.235, 1.114, 0.044], points: [0.215, -0.955, -0.203] }],
    dagger: 0.33,
  },
  silverhand: { weapons: ["rapier"] },
  "cowl-archer": { weapons: ["longbow"] },
  liora: { weapons: ["longbow"] },
  "rae-the-scarred": { weapons: ["dagger"] },
  elaraen: {
    weapons: ["rapier", "dagger"],
    hung: [
      { weapon: "rapier", at: [0.254, 0.153, 0.064], points: [-0.09, -0.91, -0.405] },
      { weapon: "dagger", at: [-0.242, 0.153, 0.094], points: [-0.04, -0.989, -0.139] },
    ],
  },
  borina: { weapons: ["quarterstaff"], holds: "gnarled:R:1.7" },
  // Heroes, whose sheets say what they fight with
  "milos-hi3d": { holds: "walking:R:1.8" },
  "branka-hi3d": { weapons: ["warhammer"], shield: "round" },
}

const found = new Map<string, Kit | undefined>()

/** The kit of a figure, by its id or by its model's path, as the cast member who wears it has it. */
export function kitOf(figure: string | undefined, cast?: string): Kit | undefined {
  if (!figure) return undefined
  const key = `${figure} ${cast ?? ""}`
  if (!found.has(key)) {
    const name = /\/asset-library\/characters\/([a-z0-9-]+)(?:\/|$)/.exec(figure)?.[1] ?? figure
    const kit = Object.hasOwn(KITS, name) ? KITS[name] : undefined
    const worn = kit && { ...kit, ...(cast && kit.as && Object.hasOwn(kit.as, cast) ? kit.as[cast] : undefined) }
    if (worn) delete worn.as
    found.set(key, worn && Object.keys(worn).length ? worn : undefined)
  }
  return found.get(key)
}

/** Every figure with a kit, and every cast id one is told apart by. */
export const kitted = () => Object.entries(KITS).map(([figure, { as }]) => ({ figure, as: Object.keys(as ?? {}) }))

/** The weapon a figure is seen with for the one its rules name. */
export function lookOf(kit: Kit | undefined, named: WeaponId, thrown = false): WeaponId {
  const own = kit?.weapons
  if (!own?.length || own.includes(named)) return named
  // What it has nothing to throw or to shoot with is seen as it is.
  if (thrown) return own.find(throwable) ?? named
  if (rangedWeapon(named)) return own.find(rangedWeapon) ?? named
  return own.find((w) => !rangedWeapon(w)) ?? own[0]
}
