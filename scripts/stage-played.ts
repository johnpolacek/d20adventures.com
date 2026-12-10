// A set as the game builds it: its played look's materials, the sets joined to it and the look's changes to its parts
// (asset-library/play.ts), so a check or a floor plan sees what stands in play and not only what the set's own file
// says. A set with no played look is itself.
import { LOOKS } from "../asset-library/looks"
import { applyLook, editLook, joinLook, lookParams } from "../asset-library/play"

export async function asPlayed(raw: unknown): Promise<unknown> {
  const { settingId, id } = raw as { settingId?: string; id?: string }
  const look = LOOKS[`${settingId}/${id}`]
  if (!look?.play) return raw
  const set = structuredClone(raw) as Parameters<typeof editLook>[0]
  applyLook(set, look, lookParams(look))
  await joinLook(set, look)
  editLook(set, look)
  return set
}
