import type { SheetView } from "@d20/gm-core/sheet/view"
import type { ReactNode } from "react"
import { Tip } from "../tooltip"
import { cn, formatStatParts } from "../utils"

// A hero's rules read back, for a screen that reviews them: the ability scores as tiles, and what they are trained
// in, cast, can do and carry as lists. Nothing here is edited.

const signed = (n: number) => (n >= 0 ? `+${n}` : `−${-n}`)
const heading = "mb-2 font-mono text-4xs uppercase tracking-label text-primary-200"
const chip = "rounded-md border border-white/10 bg-white/[0.06] px-2 py-0.5 font-sans text-xs text-white/85"

/** The six ability scores, each with its modifier and saving throw. A saving throw the hero is trained in is lit. */
export function HeroScores({ view, className }: { view: SheetView; className?: string }) {
  return (
    <div className={cn("grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-6", className)}>
      {view.abilities.map((ability) => {
        const scoreParts = view.breakdown.abilities[ability.id]
        const scoreTip = scoreParts && (scoreParts.length > 1 || scoreParts[0]?.from !== "Score") ? formatStatParts(scoreParts) : ""
        return (
          <div key={ability.id} className="grid justify-items-center gap-1.5 rounded-lg border border-white/10 bg-black/30 px-1.5 py-3">
            <span className="font-mono text-4xs uppercase tracking-label text-white/75">{ability.name}</span>
            <Tip label={scoreTip}>
              <span className="font-display text-3xl leading-none font-bold text-accent-300 tabular-nums">{ability.score}</span>
            </Tip>
            <span className="rounded-full bg-white/10 px-2.5 py-0.5 font-sans text-xs font-medium tabular-nums text-white/90">
              <span className="sr-only">Modifier </span>
              {signed(ability.modifier)}
            </span>
            <Tip label={formatStatParts(view.breakdown.saves[ability.id], true)}>
              <span className={cn("font-sans text-xs tabular-nums", ability.saveProficient ? "font-medium text-accent-200" : "text-white/45")}>
                Save {signed(ability.save)}
                {ability.saveProficient && <span className="sr-only">, trained</span>}
              </span>
            </Tip>
          </div>
        )
      })}
    </div>
  )
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-5 break-inside-avoid last:mb-0">
      <h4 className={heading}>{title}</h4>
      {children}
    </section>
  )
}

function Chips({ items }: { items: readonly string[] }) {
  return (
    <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
      {items.map((item, index) => (
        // Gear can hold the same thing twice.
        <li key={`${item}-${index}`} className={chip}>
          {item}
        </li>
      ))}
    </ul>
  )
}

/** The trained skills, spells, features and gear of a hero, in two columns. `gear` is what they carry, by name. */
export function HeroDetails({ view, gear, className }: { view: SheetView; gear?: readonly string[]; className?: string }) {
  const skills = view.skills.filter((skill) => skill.proficient)
  const casting = view.spellcasting
  return (
    <div className={cn("gap-x-10 rounded-xl border border-white/10 bg-black/35 p-4 sm:columns-2 sm:p-5", className)}>
      <Part title="Trained Skills">
        <ul className="m-0 list-none p-0 font-sans text-sm text-white/85">
          {skills.map((skill) => (
            <Tip key={skill.id} label={formatStatParts(view.breakdown.skills[skill.id], true)}>
              <li className="flex items-baseline justify-between gap-3 border-b border-white/[0.06] py-1">
                <span>
                  {skill.name}
                  <span className="ml-1.5 font-mono text-4xs uppercase tracking-label text-white/45">{skill.ability}</span>
                  {skill.expertise && <span className="ml-1.5 font-mono text-4xs uppercase tracking-label text-accent-200">Expertise</span>}
                </span>
                <span className="font-medium tabular-nums text-white">{signed(skill.bonus)}</span>
              </li>
            </Tip>
          ))}
          <Tip label={formatStatParts(view.breakdown.passivePerception)}>
            <li className="flex items-baseline justify-between gap-3 py-1 text-white/60">
              <span>Passive Perception</span>
              <span className="tabular-nums">{view.passivePerception}</span>
            </li>
          </Tip>
        </ul>
      </Part>
      {view.tools && view.tools.length > 0 && (
        <Part title="Tools">
          <ul className="m-0 list-none p-0 font-sans text-sm text-white/85">
            {view.tools.map((tool) => (
              <Tip key={tool.id} label={formatStatParts(tool.parts, true) || undefined}>
                <li className="flex items-baseline justify-between gap-3 border-b border-white/[0.06] py-1">
                  <span>
                    {tool.name}
                    <span className="ml-1.5 font-mono text-4xs uppercase tracking-label text-white/45">{tool.ability}</span>
                    {tool.carried && <span className="ml-1.5 font-mono text-4xs uppercase tracking-label text-accent-200">Carried</span>}
                  </span>
                  <span className="font-medium tabular-nums text-white">{signed(tool.bonus)}</span>
                </li>
              </Tip>
            ))}
          </ul>
        </Part>
      )}
      {casting && (
        <Part title="Spells">
          <p className="m-0 mb-2 font-sans text-xs text-white/60">
            <Tip label={formatStatParts(view.breakdown.spellSaveDc)}>
              <span>Save DC {casting.saveDc}</span>
            </Tip>
            {" · "}
            <Tip label={formatStatParts(view.breakdown.spellAttackBonus, true)}>
              <span>Attack {signed(casting.attackBonus)}</span>
            </Tip>
            {casting.slots.map((slot) => ` · ${slot.total} Level ${slot.level} ${slot.total === 1 ? "Slot" : "Slots"}`).join("")}
          </p>
          {casting.cantrips.length > 0 && (
            <div className="mb-2">
              <div className="mb-1 font-sans text-xs text-white/50">Cantrips</div>
              <Chips items={casting.cantrips} />
            </div>
          )}
          {casting.prepared.length > 0 && (
            <div>
              <div className="mb-1 font-sans text-xs text-white/50">Prepared</div>
              <Chips items={casting.prepared} />
            </div>
          )}
        </Part>
      )}
      {view.features.length > 0 && (
        <Part title="Features">
          <ul className="m-0 list-none p-0 font-sans text-sm text-white/85">
            {view.features.map((feature) => (
              <li key={`${feature.from}-${feature.name}`} className="flex items-baseline justify-between gap-3 border-b border-white/[0.06] py-1 last:border-b-0">
                <span>{feature.name}</span>
                <span className="shrink-0 font-mono text-4xs uppercase tracking-label text-white/45">{feature.from}</span>
              </li>
            ))}
          </ul>
        </Part>
      )}
      {gear && gear.length > 0 && (
        <Part title="Gear">
          <Chips items={gear} />
        </Part>
      )}
    </div>
  )
}
