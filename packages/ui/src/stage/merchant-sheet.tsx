"use client"

// Interactive Merchant Sheet panel: triggered from a merchant NPC card or stage hotspot in exploration mode.
// Two tabs (Buy / Sell), shows hero & party coin, honors `haggle: false` by hiding/locking haggling completely,
// and executes deterministic zero-LLM trades with instant feedback.

import { formatCopper } from "@d20/gm-core/sheet/coins"
import { type MerchantDef, merchantView, type TradeAction } from "@d20/gm-core/sheet/merchants"
import type { MerchantRuntimeState, PartyPack } from "@d20/gm-core/sheet/party-pack"
import type { Sheet } from "@d20/gm-core/sheet/sheet"
import { CoinsIcon, LockIcon, StoreIcon, XIcon } from "../pen-icons"
import { useEffect, useMemo, useState } from "react"
import { Button } from "../button"
import { cn, entrance, firstWord, type MotionProps } from "../utils"
import { eyebrow, panel, Pill } from "./hud"

export interface MerchantHero {
  id: string
  name: string
  sheet?: Sheet
  controlled: boolean
}

export function MerchantSheet({
  merchant,
  state,
  heroes,
  partyPack,
  initialHeroId,
  inCombat = false,
  compact = false,
  onClose,
  onTrade,
  className,
  style,
  onAnimationEnd,
}: MotionProps & {
  merchant: MerchantDef
  state?: MerchantRuntimeState
  heroes: readonly MerchantHero[]
  partyPack?: Partial<PartyPack> | null
  initialHeroId?: string
  inCombat?: boolean
  compact?: boolean
  onClose: () => void
  onTrade?: (characterId: string, action: TradeAction) => Promise<boolean | string> | boolean | void
}) {
  const controlled = useMemo(() => heroes.filter((h) => h.controlled && Boolean(h.sheet)), [heroes])
  const [heroId, setHeroId] = useState<string>(() => {
    if (initialHeroId && controlled.some((h) => h.id === initialHeroId)) return initialHeroId
    return controlled[0]?.id ?? ""
  })
  const [tab, setTab] = useState<"buy" | "sell">("buy")
  const [payFrom, setPayFrom] = useState<"hero" | "party">("hero")
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    if (!controlled.some((h) => h.id === heroId)) {
      setHeroId(controlled[0]?.id ?? "")
    }
  }, [controlled, heroId])

  const view = useMemo(() => merchantView(merchant, state, heroes, partyPack), [merchant, state, heroes, partyPack])
  const activeHero = controlled.find((h) => h.id === heroId)
  const heroCopper = activeHero?.sheet?.copper ?? 0
  const sellables = activeHero ? (view.sellableByHero[activeHero.id] ?? []) : []

  const runTrade = async (key: string, action: TradeAction, okText: string) => {
    if (!activeHero || !onTrade || busyKey || inCombat) return
    setBusyKey(key)
    setNotice(null)
    try {
      const result = await onTrade(activeHero.id, action)
      if (typeof result === "string") setNotice(result)
      else if (result !== false) setNotice(okText)
    } finally {
      setBusyKey(null)
    }
  }

  const haggle = () => {
    if (!view.canHaggle || inCombat) return
    const d20 = Math.floor(Math.random() * 20) + 1
    const second = Math.floor(Math.random() * 20) + 1
    void runTrade("haggle", { kind: "haggle", merchantId: merchant.id, d20, second }, "Persuasion roll settled.")
  }

  return (
    <section
      className={cn(
        panel,
        "absolute z-panel overflow-y-auto overscroll-contain px-6 pt-6 pb-5",
        compact ? "top-12 right-3 bottom-12 w-[min(400px,calc(100%-1.5rem))]" : "top-24 right-3 sm:right-10 max-h-[calc(100%-230px)] w-[min(400px,calc(100%-1.5rem))]",
        entrance("enter-right", className)
      )}
      style={style}
      onAnimationEnd={onAnimationEnd}
    >
      <Button
        variant="plain"
        type="button"
        onClick={onClose}
        aria-label="Close Merchant"
        className="absolute top-0 right-0 z-10 grid size-6 place-items-center text-muted-foreground transition-[color,scale] duration-150 ease-snap hover:text-foreground active:scale-90"
      >
        <XIcon aria-hidden="true" className="size-4" />
      </Button>

      <div className="flex items-center gap-2">
        <StoreIcon aria-hidden="true" className="size-4 text-accent" />
        <span className={eyebrow}>Merchant</span>
        {view.fixedPrice && (
          <span className="inline-flex items-center gap-1 rounded-hud border border-foreground/20 bg-black/30 px-1.5 py-0.5 font-sans text-4xs uppercase tracking-label text-muted-foreground">
            <LockIcon aria-hidden="true" className="size-2.5" />
            Fixed Prices
          </span>
        )}
        {!view.fixedPrice && view.hagglePct !== undefined && view.hagglePct < 0 && (
          <span className="rounded-hud border border-roll-success/40 bg-black/30 px-1.5 py-0.5 font-sans text-4xs uppercase tracking-label text-roll-success">
            {view.hagglePct}% Discount
          </span>
        )}
      </div>

      <h2 dir="auto" className="mt-1 mb-3 font-display text-xl font-normal leading-tight [overflow-wrap:anywhere]">{view.name}</h2>

      {inCombat && (
        <p className="mb-3 rounded-hud border border-roll-failure/40 bg-black/30 px-2.5 py-1.5 font-serif text-xs text-roll-failure">
          Trading is unavailable while in combat.
        </p>
      )}

      {/* Hero selector & Purse summary */}
      {controlled.length > 0 && (
        <div className="mb-3">
          <div className={cn(eyebrow, "mb-1.5 text-muted-foreground")}>Trading As</div>
          <div className="flex flex-wrap gap-1.5">
            {controlled.map((hero) => (
              <Pill key={hero.id} active={hero.id === heroId} onClick={() => setHeroId(hero.id)}>
                {firstWord(hero.name, "Hero")} · {formatCopper(hero.sheet?.copper ?? 0)}
              </Pill>
            ))}
          </div>
        </div>
      )}

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-hud border border-foreground/20 bg-black/25 px-3 py-2 text-xs">
        <div className="flex items-center gap-2">
          <CoinsIcon aria-hidden="true" className="size-3.5 text-accent" />
          <span className="font-serif tabular-nums text-foreground">Hero: {formatCopper(heroCopper)}</span>
          <span className="text-muted-foreground">·</span>
          <span className="font-serif tabular-nums text-foreground">Party: {view.partyCoinLabel}</span>
        </div>
        {!view.fixedPrice && view.canHaggle && activeHero && onTrade && !inCombat && (
          <Pill disabled={Boolean(busyKey)} onClick={haggle}>
            Haggle (Persuasion · DC {view.haggleDc})
          </Pill>
        )}
      </div>

      {/* Tabs + Payment Source */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1.5">
          <Pill active={tab === "buy"} onClick={() => setTab("buy")}>
            Buy ({view.stock.filter((s) => s.qtyLeft > 0).length})
          </Pill>
          <Pill active={tab === "sell"} onClick={() => setTab("sell")}>
            Sell ({sellables.length})
          </Pill>
        </div>
        {tab === "buy" && (
          <div className="flex gap-1">
            <Pill active={payFrom === "hero"} onClick={() => setPayFrom("hero")}>
              Hero Coin
            </Pill>
            <Pill active={payFrom === "party"} onClick={() => setPayFrom("party")}>
              Party Coin
            </Pill>
          </div>
        )}
      </div>

      {notice && (
        <p className="mb-3 rounded-hud border border-accent/35 bg-black/30 px-2.5 py-1.5 font-serif text-xs text-foreground">
          {notice}
        </p>
      )}

      {/* Buy Tab */}
      {tab === "buy" && (
        <ul className="space-y-1.5">
          {view.stock.map((item) => {
            const affordable = payFrom === "party" ? item.affordableByParty : Boolean(activeHero && item.affordableByHero[activeHero.id])
            const soldOut = item.qtyLeft <= 0
            return (
              <li
                key={item.key}
                className={cn(
                  "flex items-center justify-between gap-2 rounded-hud border border-foreground/15 bg-black/20 px-2.5 py-2",
                  soldOut && "opacity-50"
                )}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-baseline gap-x-1.5">
                    <span className="font-serif text-xs text-foreground">{item.name}</span>
                    {item.buyback && <span className="text-4xs uppercase tracking-label text-accent">Buyback</span>}
                    <span className="text-3xs text-muted-foreground">{soldOut ? "Sold out" : `×${item.qtyLeft}`}</span>
                  </div>
                  {item.description && <p className="mt-0.5 text-3xs leading-snug text-muted-foreground">{item.description}</p>}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="font-serif text-xs font-semibold tabular-nums text-accent">{item.priceLabel}</span>
                  {activeHero && onTrade && (
                    <Pill
                      variant={affordable && !soldOut && !inCombat ? "primary" : "outline"}
                      disabled={inCombat || soldOut || !affordable || Boolean(busyKey)}
                      onClick={() =>
                        void runTrade(
                          `buy:${item.key}`,
                          { kind: "buy", merchantId: merchant.id, stockKey: item.key, payFrom },
                          `Purchased ${item.name} for ${item.priceLabel}.`
                        )
                      }
                    >
                      Buy
                    </Pill>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {/* Sell Tab */}
      {tab === "sell" && (
        <>
          <p className="mb-2 text-3xs text-muted-foreground">
            Pays {Math.round(view.buyRate * 100)}% of base value ({view.buys.join(", ")}). Sold items remain available for buyback.
          </p>
          {sellables.length === 0 ? (
            <p className="font-serif text-xs text-muted-foreground italic">No carried items this merchant will buy.</p>
          ) : (
            <ul className="space-y-1.5">
              {sellables.map((entry) => (
                <li
                  key={`${entry.source}:${entry.index}:${entry.name}`}
                  className="flex items-center justify-between gap-2 rounded-hud border border-foreground/15 bg-black/20 px-2.5 py-2"
                >
                  <div className="min-w-0">
                    <div className="truncate font-serif text-xs text-foreground">
                      {entry.name}
                      {entry.count > 1 && <span className="text-muted-foreground"> ×{entry.count}</span>}
                    </div>
                    {entry.blockedReason && <div className="text-4xs text-roll-failure">{entry.blockedReason}</div>}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="font-serif text-xs font-semibold tabular-nums text-accent">{entry.sellPriceLabel}</span>
                    {activeHero && onTrade && (
                      <Pill
                        disabled={inCombat || Boolean(entry.blockedReason) || Boolean(busyKey)}
                        onClick={() =>
                          void runTrade(
                            `sell:${entry.source}:${entry.index}`,
                            { kind: "sell", merchantId: merchant.id, source: entry.source, index: entry.index },
                            `Sold ${entry.name} for ${entry.sellPriceLabel}.`
                          )
                        }
                      >
                        Sell
                      </Pill>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  )
}
