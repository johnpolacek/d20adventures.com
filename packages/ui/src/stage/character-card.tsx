"use client"

// A character's card, opened by clicking them on the stage or in the party row (the prototype's cards). Under the name,
// how they stand: a hero's hit points with any Temporary Hit Points, Armor Class and Heroic Inspiration, an NPC's wound word, Dying with the
// saves, Stable or Dead. Then their conditions, turn effects and lasting spells in words, and a caster's spellcasting:
// spell save DC, spell attack bonus, the slots of each level left as marks, and the spells they can cast. A hero the
// player plays shows their standing orders for reactions.

import type { ItemView } from "@d20/gm-core/sheet/items"
import type { SheetSpellcasting } from "@d20/gm-core/sheet/view"
import type { NpcAttitude } from "@d20/gm-core/story/world-state"
import { XIcon } from "lucide-react"
import { Button } from "../button"
import { Presence, Swap } from "../presence"
import { cn, entrance, type MotionProps } from "../utils"
import { eyebrow, panel } from "./hud"
import { MagicItems } from "./magic-items"
import { StandingOrders } from "./reaction-card"
import type { Order, OrderRow, ReactionId } from "./reaction-view"
import { DeathSaveMarks } from "./roll-parts"
import { type Standing, standingWords, WOUND_TONE } from "./standing"

export interface CardInfo {
  id: string
  name: string
  role: string
  portrait?: string
  about?: string
  // Left out where the game has none, as in the scripted demo, and for a hero whose sheet is not read yet.
  standing?: Standing
  // Tracked 5e 2024 SRD NPC attitude toward the party (friendly, helpful, unfriendly, hostile, indifferent).
  attitude?: NpcAttitude
  // In words: "Prone, Poisoned, Dodging, Bless, Concentrating On Bless".
  conditions?: string
  // A hero's, from their sheet. An NPC shows none.
  spellcasting?: SheetSpellcasting
  // A hero the player plays: each reaction they have and the order they follow for it.
  reactions?: OrderRow[]
  // A hero's magic items, from their sheet.
  items?: readonly ItemView[]
  lines?: string[]
  details?: Array<{ label: string; items: string[] }>
}

export function CharacterCard({
  info,
  compact = false,
  onClose,
  onOrders,
  className,
  style,
  onAnimationEnd,
}: MotionProps & {
  info: CardInfo
  compact?: boolean
  onClose: () => void
  // Hears the orders changed on the card, for the caller to save.
  onOrders?: (changed: Partial<Record<ReactionId, Order>>) => void
}) {
  return (
    <section
      className={cn(
        panel,
        "absolute z-panel overflow-y-auto px-6 pt-6 pb-5",
        compact ? "top-12 right-3 bottom-12 w-[min(330px,55vw)]" : "top-24 right-10 max-h-[calc(100%-230px)] w-[330px]",
        entrance("enter-right", className)
      )}
      style={style}
      onAnimationEnd={onAnimationEnd}
    >
      {/* Centered in the corner, as far from the top as from the right. */}
      <Button
        variant="plain"
        type="button"
        onClick={onClose}
        aria-label="Close card"
        className="absolute top-0 right-0 z-10 grid size-6 place-items-center text-muted-foreground transition-[color,scale] duration-150 ease-snap hover:text-foreground active:scale-90"
      >
        <XIcon aria-hidden="true" className="size-4" />
      </Button>
      {/* Another character's card takes this one's place. */}
      <Swap id={info.id}>
        {info.portrait && (
          <img src={info.portrait} alt="" className="-mt-1 mb-3 block h-[132px] w-full border border-primary/50 object-cover object-[50%_15%] [filter:sepia(.2)_saturate(.88)]" />
        )}
        <div className={eyebrow}>{info.role}</div>
        <h2 className="mt-1.5 mb-2.5 font-display text-xl font-normal leading-tight">{info.name}</h2>
        {info.standing && <StandingRow standing={info.standing} attitude={info.attitude} />}
        {!info.standing && info.attitude && info.attitude !== "indifferent" && <AttitudePill attitude={info.attitude} className="mb-2.5" />}
        <Presence show={Boolean(info.conditions)} motion="fade" initial={false} asChild>
          <p className="mb-2.5 font-serif text-xs text-foreground italic">{info.conditions}</p>
        </Presence>
        {info.spellcasting && <Spellcasting casting={info.spellcasting} />}
        {info.items && <MagicItems items={info.items} className="mt-4 mb-2.5" />}
        {info.reactions && onOrders && <StandingOrders key={info.id} rows={info.reactions} compact={compact} className="mt-4 mb-2.5" onChange={onOrders} />}
        {info.about && <p className="mb-2 text-2xs leading-[1.7] text-[#e6dac6]">{info.about}</p>}
        {info.details?.map((section) => (
          <div key={section.label}>
            <h3 className={cn(eyebrow, "mt-4 mb-2")}>{section.label}</h3>
            <ul className="space-y-2 text-xs leading-relaxed text-foreground">
              {section.items.map((item, index) => (
                <li key={`${index}:${item}`}>{item}</li>
              ))}
            </ul>
          </div>
        ))}
        {info.lines && info.lines.length > 0 && (
          <>
            <h3 className={cn(eyebrow, "mt-4 mb-2")}>Says</h3>
            <ul>
              {info.lines.map((l) => (
                <li key={l} className="font-serif text-xs leading-[1.75] text-[#eee1ca] italic">
                  “{l}”
                </li>
              ))}
            </ul>
          </>
        )}
      </Swap>
    </section>
  )
}

const stat = (label: string, value: string) => (
  <span className="flex items-baseline gap-1.5 rounded-hud border border-foreground/25 bg-black/30 px-2 py-1">
    <span className={cn(eyebrow, "text-muted-foreground")}>{label}</span>
    <span className="font-serif text-sm font-semibold tabular-nums text-foreground">{value}</span>
  </span>
)
const signed = (n: number) => (n < 0 ? `\u2212${-n}` : `+${n}`)

// The numbers a caster's spells use, each level's slots as marks, filled for those left, and the spells by kind.
function Spellcasting({ casting }: { casting: SheetSpellcasting }) {
  const lists: [string, string[]][] = [
    ["Cantrips", casting.cantrips],
    ["Prepared", casting.prepared],
    ["Rituals", casting.rituals],
  ]
  const speech = [
    `Spell Save DC ${casting.saveDc}, Spell Attack ${signed(casting.attackBonus)}`,
    ...casting.slots.map((s) => `Level ${s.level} Spell Slots, ${s.left} of ${s.total} left`),
    ...lists.filter(([, names]) => names.length).map(([label, names]) => `${label}: ${names.join(", ")}`),
  ].join(". ")
  return (
    <div className="mb-2.5">
      <h3 className={cn(eyebrow, "mt-4 mb-2")}>Spellcasting</h3>
      <span className="sr-only">{speech}.</span>
      <div aria-hidden="true">
        <div className="flex flex-wrap items-center gap-2">
          {stat("Spell Save DC", String(casting.saveDc))}
          {stat("Spell Attack", signed(casting.attackBonus))}
        </div>
        {casting.slots.map((s) => (
          <div key={s.level} className="mt-2 flex items-center gap-2">
            <span className={cn(eyebrow, "text-muted-foreground")}>Level {s.level} Slots</span>
            <span className="inline-flex items-center gap-1.5">
              {Array.from({ length: s.total }, (_, i) => (
                <span
                  key={i}
                  className="inline-block h-2 w-2 rotate-45 border border-accent"
                  style={{ backgroundColor: i < s.left ? "var(--color-accent)" : "transparent", boxShadow: i < s.left ? "0 0 6px color-mix(in srgb, var(--color-accent) 40%, transparent)" : undefined }}
                />
              ))}
            </span>
            <span className="font-serif text-xs tabular-nums text-foreground">
              {s.left} / {s.total}
            </span>
          </div>
        ))}
        <ul className="mt-2 space-y-1 text-xs leading-relaxed text-foreground">
          {lists
            .filter(([, names]) => names.length)
            .map(([label, names]) => (
              <li key={label}>
                <span className={cn(eyebrow, "mr-2 text-muted-foreground")}>{label}</span>
                {names.join(", ")}
              </li>
            ))}
        </ul>
      </div>
    </div>
  )
}

const ATTITUDE_TONE: Record<NpcAttitude, string> = {
  helpful: "var(--color-roll-success)",
  friendly: "var(--color-roll-success)",
  indifferent: "var(--color-muted-foreground)",
  unfriendly: "var(--color-roll-failure)",
  hostile: "var(--color-roll-failure)",
}

function AttitudePill({ attitude, className }: { attitude: NpcAttitude; className?: string }) {
  const tone = ATTITUDE_TONE[attitude]
  return (
    <span
      className={cn("inline-flex items-baseline gap-1.5 rounded-hud border bg-black/30 px-2 py-0.5 font-display text-4xs font-bold tracking-wide uppercase", className)}
      style={{ color: tone, borderColor: tone }}
    >
      {attitude}
    </span>
  )
}

function StandingRow({ standing: s, attitude }: { standing: Standing; attitude?: NpcAttitude }) {
  return (
    <div className="mb-2.5 flex flex-wrap items-center gap-2">
      <span className="sr-only">{standingWords(s)}{attitude && attitude !== "indifferent" ? `, Attitude ${attitude}` : ""}</span>
      <span aria-hidden="true" className="contents">
        {s.kind === "hero" ? (
          <>
            {stat("Hit Points", `${s.hitPoints} / ${s.maximum}`)}
            {s.temporary ? stat("Temporary Hit Points", String(s.temporary)) : null}
            {stat("Armor Class", String(s.armorClass))}
            {s.inspired ? (
              <span className="flex items-baseline rounded-hud border border-foreground/25 bg-black/30 px-2 py-1">
                <span className={cn(eyebrow, "text-foreground")}>Heroic Inspiration</span>
              </span>
            ) : null}
          </>
        ) : (
          <>
            <span
              className="font-display text-xs font-bold tracking-wide uppercase"
              style={{ color: s.kind === "wound" ? WOUND_TONE[s.word] : s.kind === "stable" ? "var(--color-roll-success)" : WOUND_TONE.Dead }}
            >
              {standingWords(s).split(",")[0]}
            </span>
            {attitude && attitude !== "indifferent" && <AttitudePill attitude={attitude} />}
          </>
        )}
        {s.kind === "dying" && <DeathSaveMarks saves={s} compact />}
      </span>
    </div>
  )
}
