"use client"

// A character's card, opened by clicking them on the stage or in the party row (the prototype's cards). Under the name,
// how they stand: a hero's hit points with any Temporary Hit Points, Armor Class and Heroic Inspiration, an NPC's wound word, Dying with the
// saves, Stable or Dead. Then their conditions, turn effects and lasting spells in words, and a caster's spellcasting:
// spell save DC, spell attack bonus, the slots of each level left as marks, and the spells they can cast. A hero the
// player plays shows their standing orders for reactions.

import type { InventoryAction, SheetGearView } from "@d20/gm-core/sheet/inventory"
import type { ItemView } from "@d20/gm-core/sheet/items"
import type { SheetBreakdown, SheetSpellcasting } from "@d20/gm-core/sheet/view"
import type { NpcAttitude } from "@d20/gm-core/story/world-state"
import { useState } from "react"
import { CoinsIcon, PackageIcon, StoreIcon, XIcon } from "../pen-icons"
import { Button } from "../button"
import { Presence, Swap } from "../presence"
import { Tip } from "../tooltip"
import { cn, entrance, formatStatParts, onBrokenImage, type MotionProps } from "../utils"
import { eyebrow, panel, Pill } from "./hud"
import { MagicItems } from "./magic-items"
import { StandingOrders } from "./reaction-card"
import type { Order, OrderRow, ReactionId } from "./reaction-view"
import { DeathSaveMarks } from "./roll-parts"
import { type Standing, standingWords, WOUND_TONE } from "./standing"

export type DetailChip = { text: string; tip?: string }
export type DetailItem = string | { chips: DetailChip[] }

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
  // Named parts that sum to each stat on the hero's sheet, for stat-pill tooltips.
  breakdown?: SheetBreakdown
  // A hero the player plays: each reaction they have and the order they follow for it.
  reactions?: OrderRow[]
  // A hero's magic items, from their sheet.
  items?: readonly ItemView[]
  // A hero's equipped armor/shield/weapons, attunement slots, backpack, and coin.
  gear?: SheetGearView
  // True during combat, which blocks armor donning/doffing and attuning.
  inCombat?: boolean
  // True when the current user controls this hero (or is the host managing an AI companion).
  canManageGear?: boolean
  // Present when this NPC operates a merchant stall in the current encounter.
  merchant?: { id: string; name: string }
  lines?: string[]
  details?: Array<{ label: string; items: DetailItem[] }>
}

export function CharacterCard({
  info,
  compact = false,
  onClose,
  onOrders,
  onInventory,
  onOpenPartyPack,
  onBrowseMerchant,
  onRespec,
  className,
  style,
  onAnimationEnd,
}: MotionProps & {
  info: CardInfo
  compact?: boolean
  onClose: () => void
  // Hears the orders changed on the card, for the caller to save.
  onOrders?: (changed: Partial<Record<ReactionId, Order>>) => void
  // Deterministic equip/swap/attune/transfer command for this hero.
  onInventory?: (action: InventoryAction) => Promise<void> | void
  // Opens the shared Party Pack drawer.
  onOpenPartyPack?: () => void
  // Opens this NPC's merchant sheet in exploration mode.
  onBrowseMerchant?: (merchantId: string) => void
  // Opens the mid-campaign Rebuild Hero dialog outside combat.
  onRespec?: () => void
}) {
  const canManage = Boolean(info.canManageGear && onInventory)
  const [failedPortrait, setFailedPortrait] = useState<string | null>(null)
  const portraitFailed = Boolean(info.portrait && failedPortrait === info.portrait)
  return (
    <section
      className={cn(
        panel,
        "absolute z-panel overflow-y-auto overscroll-contain px-6 pt-6 pb-5",
        compact ? "top-12 right-3 bottom-12 w-[min(330px,calc(100%-1.5rem))]" : "top-24 right-3 sm:right-10 max-h-[calc(100%-230px)] w-[min(330px,calc(100%-1.5rem))]",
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
        {info.portrait && !portraitFailed && (
          <img
            ref={onBrokenImage(() => info.portrait && setFailedPortrait(info.portrait))}
            src={info.portrait}
            alt=""
            onError={() => info.portrait && setFailedPortrait(info.portrait)}
            className="-mt-1 mb-3 block h-[132px] w-full border border-primary/50 object-cover object-[50%_15%] [filter:sepia(.2)_saturate(.88)]"
          />
        )}
        <div className={cn(eyebrow, "[overflow-wrap:anywhere]")}>{info.role}</div>
        <h2 dir="auto" className="mt-1.5 mb-2.5 font-display text-xl font-normal leading-tight [overflow-wrap:anywhere]">{info.name}</h2>
        {info.standing && <StandingRow standing={info.standing} attitude={info.attitude} coinLabel={info.gear?.coinLabel} breakdown={info.breakdown} />}
        {!info.standing && info.attitude && info.attitude !== "indifferent" && <AttitudePill attitude={info.attitude} className="mb-2.5" />}
        {onRespec && !info.inCombat && (
          <div className="mb-3">
            <Tip label="Rebuild this hero's class, scores, skills, and spells at their current level">
              <Pill variant="outline" onClick={onRespec}>
                Rebuild Hero
              </Pill>
            </Tip>
          </div>
        )}
        {info.merchant && onBrowseMerchant && !info.inCombat && (
          <div className="mb-3">
            <Tip label={`Browse Wares · ${info.merchant.name}`}>
              <Pill variant="primary" onClick={() => onBrowseMerchant(info.merchant!.id)} className="max-w-full">
                <StoreIcon aria-hidden="true" className="mr-1.5 size-3.5 shrink-0" />
                <span className="truncate">Browse Wares · {info.merchant.name}</span>
              </Pill>
            </Tip>
          </div>
        )}
        <Presence show={Boolean(info.conditions)} motion="fade" initial={false} asChild>
          <p className="mb-2.5 font-serif text-xs text-foreground italic [overflow-wrap:anywhere]">{info.conditions}</p>
        </Presence>
        {info.gear && (
          <GearSection
            gear={info.gear}
            canManage={canManage}
            inCombat={Boolean(info.inCombat)}
            onInventory={onInventory}
            onOpenPartyPack={onOpenPartyPack}
          />
        )}
        {info.spellcasting && <Spellcasting casting={info.spellcasting} breakdown={info.breakdown} />}
        {info.items && (
          <MagicItems
            items={info.items}
            attunement={info.gear?.attunement}
            canManage={canManage}
            inCombat={Boolean(info.inCombat)}
            onAttune={onInventory ? (itemIndex) => void onInventory({ kind: "attune", itemIndex }) : undefined}
            onUnattune={onInventory ? (itemIndex) => void onInventory({ kind: "unattune", itemIndex }) : undefined}
            onDepositItem={
              onInventory ? (index) => void onInventory({ kind: "transfer", op: { direction: "toParty", what: "item", index } }) : undefined
            }
            className="mt-4 mb-2.5"
          />
        )}
        {info.reactions && onOrders && <StandingOrders key={info.id} rows={info.reactions} compact={compact} className="mt-4 mb-2.5" onChange={onOrders} />}
        {info.about && <p className="mb-2 text-2xs leading-[1.7] text-[#e6dac6] [overflow-wrap:anywhere]">{info.about}</p>}
        {info.details?.map((section) => (
          <div key={section.label}>
            <h3 className={cn(eyebrow, "mt-4 mb-2")}>{section.label}</h3>
            <ul className="space-y-2 text-xs leading-relaxed text-foreground">
              {section.items.map((item, index) =>
                typeof item === "string" ? (
                  <li key={`${index}:${item}`}>{item}</li>
                ) : (
                  <li key={`${index}:chips`}>
                    {item.chips.map((chip, chipIndex) => (
                      <span key={`${chipIndex}:${chip.text}`}>
                        {chipIndex > 0 ? ", " : null}
                        <Tip label={chip.tip}>
                          <span>{chip.text}</span>
                        </Tip>
                      </span>
                    ))}
                  </li>
                )
              )}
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

const stat = (label: string, value: string, tip?: string) => (
  <Tip label={tip}>
    <span className="flex items-baseline gap-1.5 rounded-hud border border-foreground/25 bg-black/30 px-2 py-1">
      <span className={cn(eyebrow, "text-muted-foreground")}>{label}</span>
      <span className="font-serif text-sm font-semibold tabular-nums text-foreground">{value}</span>
    </span>
  </Tip>
)
const signed = (n: number) => (n < 0 ? `\u2212${-n}` : `+${n}`)

// The numbers a caster's spells use, each level's slots as marks, filled for those left, and the spells by kind.
function Spellcasting({ casting, breakdown }: { casting: SheetSpellcasting; breakdown?: SheetBreakdown }) {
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
          {stat("Spell Save DC", String(casting.saveDc), formatStatParts(breakdown?.spellSaveDc))}
          {stat("Spell Attack", signed(casting.attackBonus), formatStatParts(breakdown?.spellAttackBonus, true))}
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

function GearSection({
  gear,
  canManage,
  inCombat,
  onInventory,
  onOpenPartyPack,
}: {
  gear: SheetGearView
  canManage: boolean
  inCombat: boolean
  onInventory?: (action: InventoryAction) => Promise<void> | void
  onOpenPartyPack?: () => void
}) {
  const coatableWeapon = gear.weapons.find((w) => w.coatable)
  return (
    <div className="mt-3 mb-2.5">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className={eyebrow}>Gear</h3>
        {onOpenPartyPack && (
          <Pill onClick={onOpenPartyPack}>
            <PackageIcon aria-hidden="true" className="mr-1 size-3" />
            Party Pack
          </Pill>
        )}
      </div>

      {/* Equipped Armor & Shield */}
      <div className="space-y-1.5 text-xs">
        <div className="flex items-start justify-between gap-2 rounded-hud border border-foreground/15 bg-black/20 px-2.5 py-1.5">
          <div className="min-w-0 [overflow-wrap:anywhere]">
            <span className={cn(eyebrow, "mr-2 text-muted-foreground")}>Armor</span>
            <span className="font-serif text-foreground">{gear.armor ? gear.armor.name : "Unarmored"}</span>
          </div>
          {canManage && gear.armor && onInventory && (
            <Pill className="shrink-0" disabled={inCombat} onClick={() => void onInventory({ kind: "equipArmor", equipmentId: null })}>
              Doff
            </Pill>
          )}
        </div>

        {gear.shield && (
          <div className="flex items-center justify-between gap-2 rounded-hud border border-foreground/15 bg-black/20 px-2.5 py-1.5">
            <div className="min-w-0">
              <span className={cn(eyebrow, "mr-2 text-muted-foreground")}>Shield</span>
              <span className="font-serif text-foreground">Shield (+2 AC)</span>
            </div>
            {canManage && onInventory && (
              <Pill className="shrink-0" onClick={() => void onInventory({ kind: "toggleShield", equip: false })}>Stow</Pill>
            )}
          </div>
        )}

        {/* Equipped Weapons */}
        {gear.weapons.length > 0 && (
          <ul className="space-y-1">
            {gear.weapons.map((weapon) => (
              <li key={weapon.id} className="flex items-start justify-between gap-2 rounded-hud border border-foreground/15 bg-black/20 px-2.5 py-1.5">
                <div className="min-w-0 [overflow-wrap:anywhere]">
                  <div className="flex flex-wrap items-baseline gap-x-1.5">
                    <span className="font-serif text-foreground">{weapon.name}</span>
                    <span className="font-serif text-3xs tabular-nums text-accent">{signed(weapon.bonus)}</span>
                    {weapon.damage && <span className="text-3xs text-muted-foreground">{weapon.damage}</span>}
                  </div>
                  {weapon.coated && (
                    <div className="text-4xs uppercase tracking-label text-roll-success">
                      Coated: {weapon.coated.poisonName} ({weapon.coated.hitsLeft})
                    </div>
                  )}
                </div>
                {canManage && onInventory && (
                  <Pill className="shrink-0" onClick={() => void onInventory({ kind: "unequipWeapon", equipmentId: weapon.id })}>Stow</Pill>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Backpack */}
      {gear.pack.length > 0 && (
        <div className="mt-3">
          <h4 className={cn(eyebrow, "mb-1.5 text-muted-foreground")}>Backpack</h4>
          <ul className="space-y-1 text-xs">
            {gear.pack.map((entry) => (
              <li key={`${entry.index}:${entry.kind}:${entry.id}`} className="flex flex-wrap items-center justify-between gap-2 rounded-hud border border-foreground/15 bg-black/20 px-2.5 py-1.5">
                <div className="min-w-0 flex-1 basis-32">
                  <Tip label={entry.name}>
                    <div className="truncate font-serif text-foreground">
                      {entry.name}
                      {entry.count > 1 && <span className="tabular-nums text-muted-foreground"> ×{new Intl.NumberFormat("en-US").format(entry.count)}</span>}
                    </div>
                  </Tip>
                  {entry.description && (
                    <Tip label={entry.description}>
                      <div className="truncate text-3xs text-muted-foreground">{entry.description}</div>
                    </Tip>
                  )}
                </div>
                {canManage && onInventory && (
                  <div className="flex max-w-full shrink-0 flex-wrap items-center gap-1">
                    {entry.equippable === "armor" && (
                      <Pill disabled={inCombat} onClick={() => void onInventory({ kind: "equipArmor", equipmentId: entry.id })}>
                        Equip
                      </Pill>
                    )}
                    {entry.equippable === "shield" && !gear.shield && (
                      <Pill onClick={() => void onInventory({ kind: "toggleShield", equip: true })}>Equip</Pill>
                    )}
                    {entry.equippable === "weapon" && (
                      <Pill onClick={() => void onInventory({ kind: "equipWeapon", equipmentId: entry.id })}>Equip</Pill>
                    )}
                    {entry.coatablePoison && coatableWeapon && (
                      <Tip label={`Coat ${coatableWeapon.name}`}>
                        <Pill className="max-w-36" onClick={() => void onInventory({ kind: "coatWeapon", weaponId: coatableWeapon.id, poisonId: entry.id })}>
                          <span className="truncate">Coat {coatableWeapon.name}</span>
                        </Pill>
                      </Tip>
                    )}
                    <Pill onClick={() => void onInventory({ kind: "transfer", op: { direction: "toParty", what: "pack", index: entry.index, qty: 1 } })}>
                      To Pack
                    </Pill>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

function StandingRow({ standing: s, attitude, coinLabel, breakdown }: { standing: Standing; attitude?: NpcAttitude; coinLabel?: string; breakdown?: SheetBreakdown }) {
  return (
    <div className="mb-2.5 flex flex-wrap items-center gap-2">
      <span className="sr-only">
        {standingWords(s)}
        {coinLabel ? `, Coin ${coinLabel}` : ""}
        {attitude && attitude !== "indifferent" ? `, Attitude ${attitude}` : ""}
      </span>
      <span aria-hidden="true" className="contents">
        {s.kind === "hero" ? (
          <>
            {stat("Hit Points", `${s.hitPoints} / ${s.maximum}`, formatStatParts(breakdown?.hitPointMaximum))}
            {s.temporary ? stat("Temporary Hit Points", String(s.temporary)) : null}
            {stat("Armor Class", String(s.armorClass), formatStatParts(breakdown?.armorClass))}
            {coinLabel ? (
              <span className="flex items-center gap-1 rounded-hud border border-foreground/25 bg-black/30 px-2 py-1">
                <CoinsIcon aria-hidden="true" className="size-3 text-accent" />
                <span className="font-serif text-sm font-semibold tabular-nums text-foreground">{coinLabel}</span>
              </span>
            ) : null}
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
