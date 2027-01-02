// Who is hidden by the Hide action, read from their conditions alone. It imports nothing, so Convex may bundle it.

/** Invisible from the Hide action: given by no spell and no class feature (Nature's Veil). */
export const hiddenEntry = (entry: { id: string; spell?: unknown; feature?: unknown }): boolean =>
  entry.id === "invisible" && entry.spell === undefined && entry.feature === undefined

/** Whether a character is hidden by the Hide action: Invisible, and not by a spell or a class feature. */
export const isHidden = (character: { conditions?: readonly { id: string; spell?: unknown; feature?: unknown }[] }): boolean => !!character.conditions?.some(hiddenEntry)
