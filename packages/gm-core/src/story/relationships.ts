import { z } from "zod"

/**
 * Authored pre-existing relationship between two characters at the start of an adventure.
 * Stored as compact structured data so scene rosters, action suggestions, NPC turns, and Ask the GM
 * never drop a known bond across encounter transitions.
 */
export const relationshipDeclSchema = z.object({
  actor: z.string().min(1).max(80),
  with: z.string().min(1).max(80),
  standing: z.string().min(1).max(80),
  note: z.string().min(1).max(240).optional(),
  /** When false, applies only from `actor`'s point of view. Defaults to symmetric (both know each other). */
  symmetric: z.boolean().optional(),
})

export type RelationshipDecl = z.infer<typeof relationshipDeclSchema>

export type ResolvedRelationship = {
  otherId: string
  standing: string
  note?: string
}

/** Return structured relationships known to `viewerId` for anyone present in `presentIds`. */
export function relationshipsFor(
  relationships: readonly RelationshipDecl[] | undefined,
  viewerId: string,
  presentIds?: ReadonlySet<string>
): ResolvedRelationship[] {
  if (!relationships?.length) return []
  const out: ResolvedRelationship[] = []
  const seen = new Set<string>()
  for (const rel of relationships) {
    let otherId: string | undefined
    if (rel.actor === viewerId) otherId = rel.with
    else if (rel.with === viewerId && rel.symmetric !== false) otherId = rel.actor
    if (!otherId || otherId === viewerId) continue
    if (presentIds && !presentIds.has(otherId)) continue
    if (seen.has(otherId)) continue
    seen.add(otherId)
    out.push({ otherId, standing: rel.standing, ...(rel.note ? { note: rel.note } : {}) })
  }
  return out
}

/** Compact inline tag for a roster entry (e.g. "trusted old friend"), or undefined when none is declared. */
export function relationshipTag(
  relationships: readonly RelationshipDecl[] | undefined,
  viewerId: string,
  otherId: string
): string | undefined {
  if (!relationships?.length || viewerId === otherId) return undefined
  for (const rel of relationships) {
    if (rel.actor === viewerId && rel.with === otherId) return rel.standing
    if (rel.with === viewerId && rel.actor === otherId && rel.symmetric !== false) return rel.standing
  }
  return undefined
}

/** Concise prompt note listing known bonds between `viewer` and people currently present. Empty when none apply. */
export function relationshipsNote(
  relationships: readonly RelationshipDecl[] | undefined,
  viewer: { id: string; name: string },
  present: readonly { id: string; name: string }[]
): string {
  const byId = new Map(present.map((c) => [c.id, c.name]))
  const matches = relationshipsFor(relationships, viewer.id, new Set(byId.keys()))
  if (!matches.length) return ""
  const lines = matches.map((m) => {
    const name = byId.get(m.otherId) ?? m.otherId
    return `- ${name}: ${m.standing}${m.note ? ` (${m.note})` : ""}.`
  })
  return `KNOWN RELATIONSHIPS (${viewer.name} already knows these people; they are NOT strangers):\n${lines.join("\n")}`
}
