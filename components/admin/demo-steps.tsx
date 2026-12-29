import type { AdminAdventureRow } from "@/lib/admin/hosted-games"
import { DEMO_STEP_LABELS, DEMO_STEPS, type DemoStep } from "@/lib/demo-next/steps"

// What players do after they finish the web demo: how many took each step, and who (lib/demo-next, convex/demoSteps.ts).

export type PlayerStep = { userId: string; step: string; lastAt: number }
type Person = { userId: string; steps: Set<string>; lastAt: number }

const SHOWN = 10

/** The players who finished the demo or took a step after it, most recent first. */
export function demoPeople(finished: Pick<AdminAdventureRow, "ownerId" | "endedAt" | "updatedAt" | "createdAt">[], steps: PlayerStep[]): Person[] {
  const people = new Map<string, Person>()
  const add = (userId: string, step: string, at: number) => {
    const person = people.get(userId) ?? { userId, steps: new Set<string>(), lastAt: 0 }
    person.steps.add(step)
    person.lastAt = Math.max(person.lastAt, at)
    people.set(userId, person)
  }
  for (const game of finished) add(game.ownerId, "finished", game.endedAt ?? game.updatedAt ?? game.createdAt)
  for (const row of steps) add(row.userId, row.step, row.lastAt)
  return [...people.values()].sort((a, b) => b.lastAt - a.lastAt)
}

export function DemoSteps({ people, visitors, name, ago }: { people: Person[]; visitors: { step: string; count: number }[]; name: (userId: string) => string; ago: (at: number) => string }) {
  const players = (step: string) => people.filter((p) => p.steps.has(step)).length
  const signedOut = (step: DemoStep) => visitors.reduce((sum, row) => sum + (row.step === step ? row.count : 0), 0)
  return (
    <>
      <div className="grid grid-cols-2 gap-3 border-b px-5 py-3.5 sm:grid-cols-4" style={{ borderColor: "var(--up-line)" }}>
        <Count label="Finished Demo" value={players("finished")} />
        {DEMO_STEPS.map((step) => (
          <Count key={step} label={DEMO_STEP_LABELS[step]} value={players(step)} signedOut={signedOut(step)} />
        ))}
      </div>
      {people.length === 0 ? (
        <p className="up-empty">No one yet</p>
      ) : (
        <div className="up-table">
          <table>
            <thead>
              <tr>
                <th>Player</th>
                <th>Steps</th>
                <th align="right">Last Seen</th>
              </tr>
            </thead>
            <tbody>
              {people.slice(0, SHOWN).map((person) => (
                <tr key={person.userId}>
                  <td>{name(person.userId)}</td>
                  <td className="text-xs">{[person.steps.has("finished") && "Finished Demo", ...DEMO_STEPS.map((step) => person.steps.has(step) && DEMO_STEP_LABELS[step])].filter(Boolean).join(" · ")}</td>
                  <td align="right" className="whitespace-nowrap">
                    {ago(person.lastAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}

export const demoPeopleShown = (people: Person[]) => people.slice(0, SHOWN).map((p) => p.userId)

function Count({ label, value, signedOut = 0 }: { label: string; value: number; signedOut?: number }) {
  return (
    <div>
      <p className="up-label !mb-0.5">{label}</p>
      <p className="font-mono text-lg font-medium">{value}</p>
      {signedOut > 0 && <p className="up-small !text-xs">+{signedOut} signed out</p>}
    </div>
  )
}
