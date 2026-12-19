"use client"

// The Inventory tab of the Party panel. Only heroes the player controls can move gear and coin.

import { formatCopper } from "@d20/gm-core/sheet/coins"
import { packEntryName, type TransferOp } from "@d20/gm-core/sheet/inventory"
import { itemName } from "@d20/gm-core/sheet/items"
import { normalizePartyPack, packEntryCount, type PartyPack } from "@d20/gm-core/sheet/party-pack"
import type { OwnedItem } from "@d20/gm-core/sheet/sheet"
import { CoinsIcon } from "../pen-icons"
import { useEffect, useState } from "react"
import { cn, firstWord } from "../utils"
import { eyebrow, Pill } from "./hud"

export interface PartyPackHero {
  id: string
  name: string
  copper: number
  controlled: boolean
}

export function PartyPackContents({
  pack,
  heroes,
  initialHeroId,
  onTransfer,
}: {
  pack?: Partial<PartyPack> | null
  heroes: readonly PartyPackHero[]
  initialHeroId?: string
  onTransfer?: (characterId: string, op: TransferOp) => Promise<void> | void
}) {
  const normalized = normalizePartyPack(pack)
  const controlled = heroes.filter((h) => h.controlled)
  const [heroId, setHeroId] = useState<string>(() => {
    if (initialHeroId && controlled.some((h) => h.id === initialHeroId)) return initialHeroId
    return controlled[0]?.id ?? ""
  })
  const [busyKey, setBusyKey] = useState<string | null>(null)

  useEffect(() => {
    if (!controlled.some((h) => h.id === heroId)) {
      setHeroId(controlled[0]?.id ?? "")
    }
  }, [controlled, heroId])

  const activeHero = controlled.find((h) => h.id === heroId)

  const run = async (key: string, op: TransferOp) => {
    if (!activeHero || !onTransfer || busyKey) return
    setBusyKey(key)
    try {
      await onTransfer(activeHero.id, op)
    } finally {
      setBusyKey(null)
    }
  }

  return (
    <>
      <h3 className="mb-3 font-display text-lg">Party Pack</h3>
      {controlled.length > 0 && (
        <div className="mb-4">
          <div className={cn(eyebrow, "mb-1.5 text-muted-foreground")}>Active Hero</div>
          <div className="flex flex-wrap gap-1.5">
            {controlled.map((hero) => (
              <Pill key={hero.id} active={hero.id === heroId} onClick={() => setHeroId(hero.id)}>
                {firstWord(hero.name, "Hero")} · {formatCopper(hero.copper)}
              </Pill>
            ))}
          </div>
        </div>
      )}

      {/* Shared Coin */}
      <div className="mb-4 rounded-hud border border-foreground/20 bg-black/25 p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5">
            <CoinsIcon aria-hidden="true" className="size-3.5 text-accent" />
            <span className={cn(eyebrow, "text-muted-foreground")}>Party Coin</span>
          </span>
          <span className="font-serif text-sm font-semibold tabular-nums text-foreground">{formatCopper(normalized.copper)}</span>
        </div>
        {activeHero && onTransfer && (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {normalized.copper >= 100 && (
              <Pill disabled={Boolean(busyKey)} onClick={() => void run("take-1gp", { direction: "fromParty", what: "copper", amount: 100 })}>
                Take 1 gp
              </Pill>
            )}
            {normalized.copper >= 500 && (
              <Pill disabled={Boolean(busyKey)} onClick={() => void run("take-5gp", { direction: "fromParty", what: "copper", amount: 500 })}>
                Take 5 gp
              </Pill>
            )}
            {normalized.copper > 0 && (
              <Pill disabled={Boolean(busyKey)} onClick={() => void run("take-all", { direction: "fromParty", what: "copper", amount: normalized.copper })}>
                Take All
              </Pill>
            )}
            {activeHero.copper >= 100 && (
              <Pill disabled={Boolean(busyKey)} onClick={() => void run("dep-1gp", { direction: "toParty", what: "copper", amount: 100 })}>
                Deposit 1 gp
              </Pill>
            )}
            {activeHero.copper >= 500 && (
              <Pill disabled={Boolean(busyKey)} onClick={() => void run("dep-5gp", { direction: "toParty", what: "copper", amount: 500 })}>
                Deposit 5 gp
              </Pill>
            )}
          </div>
        )}
      </div>

      {/* Shared Magic Items (Overflow Loot) */}
      <div className="mb-4">
        <h3 className={cn(eyebrow, "mb-2")}>Magic Items ({normalized.items.length})</h3>
        {normalized.items.length === 0 ? (
          <p className="font-serif text-xs text-muted-foreground italic">No magic items stored.</p>
        ) : (
          <ul className="space-y-1.5">
            {normalized.items.map((raw, index) => {
              const owned = raw as OwnedItem
              const label = itemName(owned)
              const count = owned.count ?? 1
              return (
                <li key={`${index}:${owned.id}:${owned.variant ?? ""}:${owned.base ?? ""}`} className="flex items-center justify-between gap-2 rounded-hud border border-foreground/15 bg-black/20 px-2.5 py-1.5">
                  <span className="min-w-0 font-serif text-xs text-foreground [overflow-wrap:anywhere]">
                    {label}
                    {count > 1 && <span className="tabular-nums text-muted-foreground"> ×{count}</span>}
                  </span>
                  {activeHero && onTransfer && (
                    <Pill className="shrink-0" disabled={Boolean(busyKey)} onClick={() => void run(`item-${index}`, { direction: "fromParty", what: "item", index })}>
                      Take
                    </Pill>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </div>

      {/* Shared Mundane Gear & Valuables */}
      <div>
        <h3 className={cn(eyebrow, "mb-2")}>Pack Gear ({normalized.gear.length})</h3>
        {normalized.gear.length === 0 ? (
          <p className="font-serif text-xs text-muted-foreground italic">No gear stored.</p>
        ) : (
          <ul className="space-y-1.5">
            {normalized.gear.map((entry, index) => {
              const count = packEntryCount(entry)
              return (
                <li key={`${index}:${entry.kind}:${entry.id}`} className="flex items-center justify-between gap-2 rounded-hud border border-foreground/15 bg-black/20 px-2.5 py-1.5">
                  <div className="min-w-0">
                    <div className="truncate font-serif text-xs text-foreground">
                      {packEntryName(entry)}
                      {count > 1 && <span className="text-muted-foreground"> ×{count}</span>}
                    </div>
                    {entry.description && <div className="truncate text-3xs text-muted-foreground">{entry.description}</div>}
                  </div>
                  {activeHero && onTransfer && (
                    <Pill className="shrink-0" disabled={Boolean(busyKey)} onClick={() => void run(`gear-${index}`, { direction: "fromParty", what: "pack", index, qty: 1 })}>
                      Take
                    </Pill>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </>
  )
}
