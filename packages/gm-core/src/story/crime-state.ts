import { z } from "zod"

// Pure, Convex-safe (ES2021, zero @d20/srd imports) crime, witness, fine, bribe, and jail state machine.

export const crimeOffenseSchema = z.enum(["theft", "trespass", "tampering", "lockpicking"])
export type CrimeOffense = z.infer<typeof crimeOffenseSchema>

export const crimeStatusSchema = z.enum(["reported", "confronted", "bribed", "fined", "talked-down", "jailed", "escaped"])
export type CrimeStatus = z.infer<typeof crimeStatusSchema>

export const crimeIncidentSchema = z.object({
  id: z.string().min(1).max(80),
  encounterId: z.string().min(1),
  offenderId: z.string().min(1),
  offense: crimeOffenseSchema,
  targetId: z.string().min(1).optional(),
  pocketId: z.string().min(1).optional(),
  witnessIds: z.array(z.string().min(1)),
  fineCp: z.number().int().min(0),
  status: crimeStatusSchema,
  guardArrivesRound: z.number().int().min(1).optional(),
  note: z.string().max(240).optional(),
})
export type CrimeIncident = z.infer<typeof crimeIncidentSchema>

export const crimeRuntimeStateSchema = z.object({
  incidents: z.array(crimeIncidentSchema).default([]),
  /** Encounter the party returns to after paying bail or breaking out of the watchhouse cell. */
  returnEncounterId: z.string().min(1).optional(),
})
export type CrimeRuntimeState = z.infer<typeof crimeRuntimeStateSchema>

export const DEFAULT_JAIL_ENCOUNTER_ID = "kordavos-watchhouse-cell"

export function isJailEncounter(encounter?: { id?: string; jail?: boolean }): boolean {
  return Boolean(encounter?.jail || encounter?.id === DEFAULT_JAIL_ENCOUNTER_ID)
}

export const emptyCrimeState = (): CrimeRuntimeState => ({ incidents: [] })

export function normalizeCrimeState(raw?: Partial<CrimeRuntimeState> | null): CrimeRuntimeState {
  if (!raw || typeof raw !== "object") return emptyCrimeState()
  return {
    incidents: Array.isArray(raw.incidents) ? raw.incidents.map((inc) => ({ ...inc, witnessIds: [...inc.witnessIds] })) : [],
    ...(raw.returnEncounterId ? { returnEncounterId: raw.returnEncounterId } : {}),
  }
}

/**
 * The party is locked up for what they did in `encounterId`. What was still open there is now what they are held for,
 * so bail can settle it and it does not follow them back out. They come out at `releaseTo`, or where they were taken.
 */
export function jailed(state: Partial<CrimeRuntimeState> | undefined, encounterId: string, releaseTo?: string): CrimeRuntimeState {
  const crime = normalizeCrimeState(state)
  return {
    incidents: crime.incidents.map((inc) =>
      inc.encounterId === encounterId && (inc.status === "reported" || inc.status === "confronted") ? { ...inc, status: "jailed" as const } : inc
    ),
    returnEncounterId: releaseTo ?? crime.returnEncounterId ?? encounterId,
  }
}

export function activeCrimeIncidents(state: Partial<CrimeRuntimeState> | undefined, encounterId?: string): CrimeIncident[] {
  const list = state?.incidents ?? []
  return list.filter(
    (inc) => (inc.status === "reported" || inc.status === "confronted" || inc.status === "jailed") && (!encounterId || inc.encounterId === encounterId)
  )
}

export function crimeNote(
  state: Partial<CrimeRuntimeState> | undefined,
  encounterId?: string,
  names?: ((id: string) => string) | ReadonlyMap<string, string> | Readonly<Record<string, string | undefined>>
): string {
  const active = activeCrimeIncidents(state, encounterId)
  if (!active.length) return ""
  const nameOf = (id: string) =>
    typeof names === "function" ? names(id) : names instanceof Map ? (names.get(id) ?? id) : ((names as Readonly<Record<string, string | undefined>> | undefined)?.[id] ?? id)
  const lines = active.map((inc) => {
    const witnesses = inc.witnessIds.length ? inc.witnessIds.map(nameOf).join(", ") : "guards alerted"
    const fineGp = Math.round(inc.fineCp / 100)
    const statusLine =
      inc.status === "reported"
        ? `Witnessed (${witnesses}) — guards/watch alerted${inc.guardArrivesRound ? ` (arrive round ${inc.guardArrivesRound})` : ""}`
        : inc.status === "confronted"
          ? `Confronted by watch/guards — hero may talk down (Persuasion/Deception), bribe, pay fine (${fineGp} gp), or surrender (jailed)`
          : "Jailed in the watchhouse cell"
    return `- [${inc.id}] ${nameOf(inc.offenderId)} committed ${inc.offense}: ${statusLine}.${inc.note ? ` ${inc.note}` : ""}`
  })
  return `ACTIVE CRIME / WITNESS ALERT (engine-tracked):\n${lines.join("\n")}\nWitnesses and guards react immediately to reported crimes; never ignore an active alert.`
}

/** Deterministic zero-LLM UI command for paying a fine or posting watchhouse bail. */
export const crimeCommandSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("payFine"),
    incidentId: z.string().min(1),
    characterId: z.string().min(1),
    payFrom: z.enum(["hero", "party"]).default("hero"),
  }),
  z.object({
    kind: z.literal("postBail"),
    characterId: z.string().min(1),
    payFrom: z.enum(["hero", "party"]).default("hero"),
  }),
])
export type CrimeCommand = z.infer<typeof crimeCommandSchema>
