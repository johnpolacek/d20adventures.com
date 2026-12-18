// Resolve the staging's cast back to the sheets used to build turn characters.
// Older stagings use first names (lyra) where play uses a sheet id (1749159962941).
import { readdir, readFile } from "node:fs/promises"
import { join } from "node:path"
import { parseVoiceGender, type CastVoiceCharacter } from "@d20/ui/sound/voices"
import type { Character } from "./types"

async function sheets(dir: string) {
  const files = await readdir(dir).catch((error) => {
    if (error.code === "ENOENT") return []
    throw error
  })
  return Promise.all(files.filter((f) => f.endsWith(".json")).map(async (file) =>
    JSON.parse(await readFile(join(dir, file), "utf8")) as CastVoiceCharacter
  ))
}

export async function attachSpeakers(root: string, setting: string, characters: Character[], adventures: string[]) {
  const base = join(root, "content/settings", setting)
  const npcs = await sheets(join(base, "npcs"))
  for (const adventure of adventures) {
    const party = await sheets(join(base, "adventures", adventure, "characters"))
    const cast = [...party, ...npcs]
    for (const c of characters) {
      if (c.group !== adventure) continue
      const sheet = cast.find((s) => s.id === c.id) ?? cast.find((s) => s.name === c.name && s.name.split(" ")[0].toLowerCase() === c.id)
      if (!sheet) continue
      // Leave descriptions and backstories out of the public index.
      const { id, voice, race, archetype } = sheet
      c.speaker = { id, voice, race, archetype, gender: parseVoiceGender(sheet) }
    }
  }
}
