import { spellById } from "@d20/srd/spells"
import type { Element, StoryEffect } from "./beats"

// Shared by the stage and the library. Only a resolved spell id can turn a feature into a cast.
const signatures: Record<string, StoryEffect> = {
  "detect-magic": { kind: "sense", element: "arcane" },
  identify: { kind: "inspect", element: "arcane" },
  "mage-armor": { kind: "aura", element: "arcane" },
  shield: { kind: "aura", element: "arcane" },
  bless: { kind: "aura", element: "radiant" },
  light: { kind: "aura", element: "radiant" },
  "fog-cloud": { kind: "mist", element: "frost" },
  darkness: { kind: "mist", element: "shadow" },
  "misty-step": { kind: "mist", element: "arcane" },
  "charm-person": { kind: "sparkles", element: "arcane" },
  "ray-of-frost": { kind: "beam", element: "frost" },
  "lightning-bolt": { kind: "beam", element: "lightning" },
  "magic-missile": { kind: "bolt", element: "arcane" },
  fireball: { kind: "burst", element: "fire" },
}
// The library distinguishes a choice made for one spell from a shared rule.
export const hasSpellVisualOverride = (id: string) => Object.hasOwn(signatures, id)

const damageColors: Record<string, Element> = {
  fire: "fire",
  cold: "frost",
  lightning: "lightning",
  thunder: "lightning",
  radiant: "radiant",
  necrotic: "shadow",
  poison: "nature",
  acid: "nature",
}

export function spellVisualEffect(id?: string): StoryEffect | undefined {
  const spell = id && spellById.get(id)
  if (!spell) return
  if (signatures[spell.id]) return signatures[spell.id]
  if (spell.healing) return { kind: "sparkles", element: "radiant" }
  const damage = spell.damage?.[0]?.types?.[0]
  if (damage || spell.attack)
    return {
      kind: spell.range.area?.shape === "line" ? "beam" : spell.range.area ? "burst" : "bolt",
      element: (damage && damageColors[damage]) || "arcane",
    }
  switch (spell.school) {
    case "divination":
      return { kind: "sense", element: "arcane" }
    case "enchantment":
      return { kind: "sparkles", element: "arcane" }
    case "illusion":
      return { kind: "mist", element: "arcane" }
    case "necromancy":
      return { kind: "aura", element: "shadow" }
    case "abjuration":
      return { kind: "aura", element: "radiant" }
    default:
      return { kind: "aura", element: "arcane" }
  }
}
