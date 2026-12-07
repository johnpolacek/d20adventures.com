import type { SheetView } from "@d20/gm-core/sheet/view"
import { Tip } from "../tooltip"
import { cn, formatStatParts } from "../utils"

const signed = (n: number) => (n >= 0 ? `+${n}` : `−${-n}`)

// A new hero at a glance while their rules are chosen: who they are, and the numbers the choices move. Without a
// `view` the choices make no legal hero yet, and it says so. `title` takes the place of "Level 1 Human Cleric", for
// a screen that knows more of them: the people they come from, their subclass.
export function HeroVitals({ view, title, className }: { view?: SheetView; title?: string; className?: string }) {
  if (!view)
    return <div className={cn("rounded-xl border border-accent-300/40 bg-accent-300/10 px-4 py-3 font-sans text-sm text-accent-200", className)}>These choices do not make a legal hero yet.</div>
  const saves = view.abilities.filter((ability) => ability.saveProficient).map((ability) => ability.name)
  const vitals = [
    { label: "Hit Points", value: String(view.hitPoints.maximum), tip: formatStatParts(view.breakdown.hitPointMaximum) },
    { label: "Armor Class", value: String(view.armorClass), tip: formatStatParts(view.breakdown.armorClass) },
    { label: "Speed", value: `${view.speed} ft.`, tip: formatStatParts(view.breakdown.speed) },
    { label: "Initiative", value: signed(view.initiative), tip: formatStatParts(view.breakdown.initiative, true) },
    { label: "Proficiency", value: signed(view.proficiencyBonus), tip: `Level ${view.level}` },
  ]
  return (
    <div className={cn("flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-xl border border-white/10 bg-black/45 px-4 py-3 sm:px-5", className)}>
      <div>
        <div className="font-display text-lg font-bold tracking-wide text-white">
          {title ?? `Level ${view.level} ${view.speciesName} ${view.className}`}
        </div>
        <div className="mt-0.5 font-sans text-xs text-white/60">
          d{view.hitDie} Hit Die
          {saves.length > 0 && ` · Saving Throws: ${saves.join(", ")}`}
        </div>
      </div>
      <dl className="m-0 flex flex-wrap gap-x-5 gap-y-2">
        {vitals.map((vital) => (
          <Tip key={vital.label} label={vital.tip}>
            <div className="flex flex-col-reverse items-center">
              <dt className="font-mono text-4xs uppercase tracking-label text-white/55">{vital.label}</dt>
              <dd className="m-0 font-display text-xl leading-tight font-bold text-accent-300 tabular-nums">{vital.value}</dd>
            </div>
          </Tip>
        ))}
      </dl>
    </div>
  )
}
