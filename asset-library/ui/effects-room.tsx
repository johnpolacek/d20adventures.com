"use client"

import { effectColor, ELEMENTS, type Element, type Shot } from "@d20/stage/effects"
import { isWeapon, missileOf } from "@d20/stage/figures/armory"
import { CAMERA_KEYS_HINT } from "@d20/stage/kit/camera-keys"
import type { TierName } from "@d20/stage/quality"
import { Button } from "@d20/ui/button"
import { audio } from "@d20/ui/sound/engine"
import { setSoundOn, soundOn } from "@d20/ui/sound/settings"
import { useEffect, useRef, useState } from "react"
import { effectCards, effectElement, effectFields, effectImage, spellCoverage, type EffectCard } from "../effects"
import type { Fields } from "../types"
import { createEffectsScene } from "./effects-scene"
import { useVfxSwitch } from "./vfx-switch"
import { useToneMapping } from "./tone-mapping"

const pill = (on: boolean) => `up-lib-pill${on ? " is-on" : ""}`
export const effectTiers = [
  ["ultra", "Ultra"],
  ["high", "High"],
  ["balanced", "Medium"],
  ["mobile", "Low"],
] as const
// What a weapon's own card lets fly, or undefined for an arrow.
function ownShot(weapon = ""): Shot | undefined {
  if (weapon === "dagger") return "knife"
  const id = weapon.replace(/^throw-/, "")
  return isWeapon(id) ? missileOf(id, id !== weapon || id === "dart") : undefined
}
const title = (s: string) => s[0].toUpperCase() + s.slice(1)
const swatch = (element?: Element) => <span className="up-lib-swatch" style={{ backgroundColor: effectColor(element) }} />

export function EffectTile({ card, onClick }: { card: EffectCard; onClick: () => void }) {
  return (
    <Button variant="plain" className="up-card text-left" onClick={onClick}>
      <img src={effectImage(card)} alt="" loading="lazy" width={480} height={270} className="block w-full" />
      <span className="up-card-body block">
        <span className="up-lib-card-name">{card.name}</span>
        <span className="up-lib-card-sub capitalize">
          {swatch(card.element)}
          {card.element ?? "Steel"} · {card.spell ? card.kind : card.group}
          {card.spell && (card.level ? ` · Level ${card.level}` : " · Cantrip")}
        </span>
        <span className="up-lib-card-sub up-lib-fx-description mt-1">{card.description}</span>
      </span>
    </Button>
  )
}

const filters = {
  all: "All spells",
  explicit: "Authored",
  missing: "Missing",
  attack: "Attack rolls",
}
export type CoverageFilter = keyof typeof filters
export function coverageFilter(value?: string): CoverageFilter {
  return value && Object.hasOwn(filters, value) ? (value as CoverageFilter) : "all"
}

export function filterCoverage(results: typeof spellCoverage, key: CoverageFilter, attackSpellIds: string[]) {
  return results.filter((s) => key === "all" || (key === "attack" ? attackSpellIds.includes(s.id) : s.mapping === key))
}

export function SpellCoverage({
  results,
  searching,
  attackSpellIds,
  filter,
  select,
  preview,
}: {
  results: typeof spellCoverage
  searching: boolean
  attackSpellIds: string[]
  filter: CoverageFilter
  select: (filter: CoverageFilter) => void
  preview: (card: EffectCard) => void
}) {
  const rows = (key: CoverageFilter) => filterCoverage(results, key, attackSpellIds)
  const visible = rows(filter)
  return (
    <section>
      <h2 className="up-label">Spell coverage</h2>
      <div className="up-chips" role="group" aria-label="Spell coverage">
        {(Object.keys(filters) as CoverageFilter[]).map((key) => (
          <Button variant="plain" className="up-chip" key={key} aria-pressed={key === filter} onClick={() => select(key)}>
            {filters[key]} · {rows(key).length}
          </Button>
        ))}
      </div>
      {visible.length === 0 ? (
        <p className="up-meta mt-5" role="status">
          {filter === "missing" && !searching ? "Every SRD spell has a visual mapping." : "No spells match these filters."}
        </p>
      ) : (
        <div className="up-table !mt-4">
          <table className="up-lib-spell-table" aria-label="Spell effects">
            <thead>
              <tr>
                <th>Spell</th>
                <th className="hidden md:table-cell">School</th>
                <th>Effect</th>
                <th className="hidden sm:table-cell">Mapping</th>
                <th className="hidden lg:table-cell">In play</th>
                <th className="hidden lg:table-cell">Motion</th>
                <th>
                  <span className="sr-only">Preview</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map(({ id, name, school, level, card, mapping }) => (
                <tr key={id}>
                  <td>
                    <strong>{name}</strong>
                    <span className="up-lib-card-sub">{level ? `Level ${level}` : "Cantrip"}</span>
                  </td>
                  <td className="hidden capitalize md:table-cell">{school}</td>
                  <td className="capitalize">
                    {card ? (
                      <>
                        <span className="whitespace-nowrap">
                          {swatch(card.element)}
                          {card.element ?? "Steel"}
                        </span>{" "}
                        {card.kind}
                      </>
                    ) : (
                      <span className="up-pill is-warn">Missing</span>
                    )}
                    {card && <span className="up-lib-card-sub sm:!hidden">{filters[mapping]}</span>}
                  </td>
                  <td className="hidden sm:table-cell">{filters[mapping]}</td>
                  <td className="hidden lg:table-cell">{attackSpellIds.includes(id) ? "Attack roll" : "Cast"}</td>
                  <td className="hidden capitalize lg:table-cell">{card?.signature?.motion}</td>
                  <td>
                    {card && (
                      <Button variant="plain" className="up-btn is-xs" aria-label={`Preview ${name}`} onClick={() => preview(card)}>
                        Preview
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

// A preview can play samples without changing the visitor's saved mute choice.
export function usePreviewSound() {
  const [sound, setSound] = useState(false)
  const restoreMute = useRef(false)
  useEffect(() => () => {
    if (restoreMute.current) setSoundOn(false)
  }, [])
  const toggleSound = () => {
    if (!sound) {
      restoreMute.current = !soundOn()
      if (restoreMute.current) setSoundOn(true)
      audio()
    } else if (restoreMute.current) {
      setSoundOn(false)
      restoreMute.current = false
    }
    setSound(!sound)
  }
  return { sound, toggleSound }
}

export function EffectsRoom({
  card,
  write,
  propsFiles,
  params,
  sequence,
  choose,
}: {
  sequence: EffectCard[]
  choose: (card: EffectCard) => void
  card: EffectCard
  write: (fields: Fields) => void
  propsFiles: string
  params: Fields
}) {
  const host = useRef<HTMLDivElement>(null)
  const room = useRef<ReturnType<typeof createEffectsScene> | null>(null)
  const [element, setElement] = useState(() => effectElement(card, params.element))
  const { beforeVfx, controls: vfxControls } = useVfxSwitch(params.vfx)
  const [tier, setTier] = useState<TierName>(effectTiers.find(([value]) => value === params.tier)?.[0] ?? "high")
  const [self, setSelf] = useState(params.target === "self")
  const [shot, setShot] = useState<Shot | undefined>(ownShot(card.weapon) ?? (params.shot === "knife" || params.shot === "stone" ? params.shot : undefined))
  const [loop, setLoop] = useState(false)
  const { sound, toggleSound } = usePreviewSound()
  const [error, setError] = useState("")
  const { kind } = card
  const canSelf = ["inspect", "sense", "aura", "sparkles", "mist", "burst"].includes(kind)
  const base = effectCards.find((c) => !c.spell && c.kind === kind)!
  const index = sequence.indexOf(card)
  const step = (offset: number) => {
    const next = sequence[(index + offset + sequence.length) % sequence.length]
    setElement(next.element)
    setSelf(false)
    choose(next)
  }
  const examples = card.spell ? [] : spellCoverage
    .filter((s) => s.id !== card.spell && s.card?.kind === kind && s.card.element === element && s.card.darts === card.darts)
    .slice(0, 6)
    .map((s) => s.name)
  useEffect(() => {
    const scene = createEffectsScene(host.current!, propsFiles, setError)
    room.current = scene
    return () => {
      room.current = null
      scene.dispose()
    }
  }, [propsFiles])
  const tone = useToneMapping(room)
  useEffect(() => {
    // A sling's stone and a dagger's flight are the weapon's own.
    const thrown = kind === "arrow" && !ownShot(card.weapon)
    write({
      ...effectFields(card, element),
      vfx: beforeVfx ? "before" : undefined,
      tier: tier === "high" ? undefined : tier,
      target: self && canSelf ? "self" : undefined,
      shot: thrown ? shot : undefined,
    })
    room.current?.configure({ kind, signature: card.signature, darts: card.darts, element, tier, beforeVfx, self: canSelf && self, shot, loop, sound })
  }, [card, write, beforeVfx, kind, canSelf, self, shot, tier, element, loop, sound, tone.aces])
  return (
    <>
      <div ref={host} className="up-lib-dark absolute inset-0" />
      <div className="up-lib-panel absolute top-3 left-3 w-72">
        <div className="flex flex-wrap items-center gap-1">
          <Button variant="plain" className="up-btn is-xs" onClick={() => room.current?.replay()}>
            Replay
          </Button>
          <Button variant="plain" className={pill(loop)} aria-pressed={loop} onClick={() => setLoop(!loop)}>
            Loop
          </Button>
          <Button
            variant="plain"
            className={pill(sound)}
            aria-pressed={sound}
            onClick={toggleSound}
          >
            {sound ? "Mute" : "Sound"}
          </Button>
        </div>
        <div className="flex flex-wrap gap-1" role="group" aria-label="Element">
          {(base.element ? ELEMENTS : [undefined, ...ELEMENTS]).map((el) => (
            <Button key={el ?? "steel"} variant="plain" className={pill(element === el) + " capitalize"} aria-pressed={el === element} onClick={() => setElement(el)}>
              {swatch(el)}
              {title(el ?? "steel")}
            </Button>
          ))}
        </div>
        {kind === "arrow" && !ownShot(card.weapon) && (
          <div className="flex gap-1" role="group" aria-label="Shot">
            {([undefined, "stone", "knife"] as const).map((item) => (
              <Button variant="plain" key={item ?? "arrow"} aria-pressed={item === shot} className={pill(item === shot) + " capitalize"} onClick={() => setShot(item)}>
                {title(item ?? "arrow")}
              </Button>
            ))}
          </div>
        )}
        {canSelf && (
          <div className="flex gap-1" role="group" aria-label="Target">
            <Button variant="plain" className={pill(self)} aria-pressed={self} onClick={() => setSelf(true)}>
              Self
            </Button>
            <Button variant="plain" className={pill(!self)} aria-pressed={!self} onClick={() => setSelf(false)}>
              Crate
            </Button>
          </div>
        )}
        <div className="flex items-center gap-1" role="group" aria-label="Quality">
          <span className="w-10 opacity-60">Quality</span>
          {effectTiers.map(([value, label]) => (
            <Button key={value} variant="plain" className={pill(tier === value)} aria-pressed={tier === value} onClick={() => setTier(value)}>
              {label}
            </Button>
          ))}
        </div>
        {vfxControls}
        {tone.controls}
        <div className="up-lib-hint text-4xs opacity-65">
          Space replays · Drag to orbit · Scroll to zoom
          <br />
          {CAMERA_KEYS_HINT} · H hides panels
        </div>
      </div>
      <div className="up-lib-panel absolute right-3 w-64">
        <div className="up-lib-title">{card.name}</div>
        <div>{card.description}</div>
        {index >= 0 && sequence.length > 1 && (
          <div className="flex items-center justify-between gap-1">
            <Button variant="plain" className="up-btn is-xs" onClick={() => step(-1)}>Previous</Button>
            <span className="tabular-nums">{index + 1} / {sequence.length}</span>
            <Button variant="plain" className="up-btn is-xs" onClick={() => step(1)}>Next</Button>
          </div>
        )}
        {error && <div role="alert">{error}</div>}
        {examples.length > 0 && <div className="opacity-75">Spells using this base effect include {examples.join(", ")}.</div>}
      </div>
    </>
  )
}
