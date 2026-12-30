import type { DropIn } from "../runtime/drop-in"
import type { Packs } from "../runtime/game"

// What a drop asks for, as drops.json keeps it. Heroes are ids or first names.
export type Drop = DropIn & { adventure?: string; party?: string[]; ai?: string[] }

/** The play the app starts from (src/autopilot.ts): the adventure the encounter is in, and each hero by id. */
export function dropSpec(packs: Packs, drop: Drop) {
  const { adventure: wanted, party: names, ai = [], ...dropIn } = drop
  const adventure = wanted ?? Object.keys(packs).find((id) => Object.hasOwn(packs[id].artifacts.encounters, dropIn.encounter))
  if (!adventure || !packs[adventure]) throw new Error(`No adventure has an encounter “${dropIn.encounter}”.`)
  const heroes = new Map(Object.values(packs).flatMap((p) => Object.values(p.artifacts.characterSheets.premadeCharacters).map(({ sheet }) => [sheet.id, sheet.name] as const)))
  const idOf = (name: string) => {
    // A roster hero is named by id, and the runtime checks it.
    if (heroes.has(name) || name.startsWith("hero-")) return name
    const found = [...heroes].find(([, full]) => full.split(" ")[0].toLowerCase() === name.toLowerCase())
    if (!found) throw new Error(`No hero called “${name}”. There are ${[...heroes.values()].map((n) => n.split(" ")[0]).join(", ")}.`)
    return found[0]
  }
  const party = (names ?? packs[adventure].artifacts.manifest.premadeCharacterIds.slice(0, 1)).map(idOf)
  const played = ai.map(idOf)
  for (const id of played) if (!party.includes(id)) throw new Error(`${heroes.get(id) ?? id} is not in the party.`)
  return { adventure, party, ai: played, dropIn }
}

/** What an AI player's drop comes to: the replies it makes over so many rounds, and about how many model calls that is. */
export function playSize(packs: Packs, spec: ReturnType<typeof dropSpec>, rounds: number) {
  const foes = packs[spec.adventure].artifacts.encounters[spec.dropIn.encounter].npcRefs.length
  // A hero's turn is chosen, read and told. A foe's is played and, when it rolls, told. Each round is then closed.
  const calls = rounds * (spec.party.length * 3 + foes * 2 + 1)
  return { replies: rounds * (spec.party.length - spec.ai.length), calls }
}
