"use client"

import { useRouter, useSearchParams } from "next/navigation"
import { useState } from "react"
import { AdminUserList } from "@/components/admin/user-list"
import { CharacterSelectCard } from "@/components/adventure/character-select-card"
import { HeroCard, HeroRow, HeroTag } from "@/components/adventure/hero-row"
import { SponsorBanner } from "@/components/sponsors/sponsor-banner"
import ActiveAdventureCard from "@/components/views/active-adventure-card"
import { LedgerLeaderboard } from "@d20/ui/ledger/leaderboard"
import { CharacterCard } from "@d20/ui/stage/character-card"
import { TurnOrder } from "@d20/ui/stage/turn-order"
import {
  type BreakMode,
  DEMO_ADVENTURE,
  DEMO_CARD,
  DEMO_HEROES,
  DEMO_LEADERBOARD,
  DEMO_ORDER,
  DEMO_SPONSOR,
  DEMO_USERS,
  THOUSAND_USERS,
  WORST_ADVENTURE,
  WORST_CARD,
  WORST_HEROES,
  WORST_LEADERBOARD,
  WORST_ORDER,
  WORST_SPONSOR,
  WORST_USERS,
} from "./fixtures"

const MODES: { id: BreakMode; label: string }[] = [
  { id: "demo", label: "Demo" },
  { id: "worst", label: "Worst case" },
  { id: "empty", label: "Empty" },
  { id: "one", label: "One" },
  { id: "thousand", label: "1,000 rows" },
]

export function BreakUiLab({ initialMode }: { initialMode: BreakMode }) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const param = searchParams.get("data") as BreakMode | null
  const [mode, setMode] = useState<BreakMode>(MODES.some((m) => m.id === param) ? (param as BreakMode) : initialMode)

  const pick = (next: BreakMode) => {
    setMode(next)
    router.replace(`/dev/break-ui?data=${next}`, { scroll: false })
  }

  const users =
    mode === "demo"
      ? DEMO_USERS
      : mode === "worst"
        ? WORST_USERS
        : mode === "empty"
          ? []
          : mode === "one"
            ? [WORST_USERS[0]]
            : THOUSAND_USERS

  const order = mode === "demo" ? DEMO_ORDER : mode === "worst" ? WORST_ORDER : mode === "empty" ? [] : mode === "one" ? [WORST_ORDER[0]] : WORST_ORDER
  const card = mode === "demo" ? DEMO_CARD : WORST_CARD
  const heroes = mode === "demo" ? DEMO_HEROES : mode === "worst" ? WORST_HEROES : mode === "empty" ? [] : [WORST_HEROES[0]]
  const adventure = mode === "demo" ? DEMO_ADVENTURE : WORST_ADVENTURE
  const leaderboard =
    mode === "demo"
      ? DEMO_LEADERBOARD
      : mode === "worst"
        ? WORST_LEADERBOARD
        : mode === "empty"
          ? []
          : mode === "one"
            ? [WORST_LEADERBOARD[0]]
            : WORST_LEADERBOARD
  const sponsor = mode === "demo" ? DEMO_SPONSOR : mode === "empty" ? null : WORST_SPONSOR

  return (
    <div className="min-h-screen bg-black px-4 pt-24 pb-28 text-white">
      <div className="mx-auto flex max-w-6xl flex-col gap-12">
        <header className="space-y-1">
          <p className="font-mono text-xs uppercase tracking-label text-white/60">Dev Stress Test · {mode}</p>
          <h1 className="font-display text-3xl text-accent-300">Break UI Workbench</h1>
        </header>

        {/* 1. Admin Players Table (Ledger surface) */}
        <section data-surface="admin-users" className="up-surface" data-up-theme="light">
          <h2 className="up-title mb-3">1. Admin Players ({users.length})</h2>
          <AdminUserList key={mode} initialUsers={users} />
        </section>

        {/* 2. Stage TurnOrder + CharacterCard */}
        <section data-surface="stage-hud" className="space-y-4">
          <h2 className="font-display text-xl text-accent-300">2. Stage Turn Order &amp; Character Card</h2>
          <div className="relative h-[560px] w-full overflow-hidden rounded-xl border border-white/15 bg-[#08080c]">
            <TurnOrder
              order={order}
              activeId={order[0]?.id ?? null}
              turnId={order[0]?.id ?? null}
              label={order[0]?.name}
              passed={mode === "worst" ? "Aleksandra Wiśniewska-Kowalczyk (Stunned), Christopher Alexander Montgomery III (Incapacitated)" : undefined}
              onPick={() => {}}
            />
            {mode !== "empty" && (
              <CharacterCard
                info={card}
                onClose={() => {}}
                onInventory={() => {}}
                onOpenPartyPack={() => {}}
                onBrowseMerchant={() => {}}
              />
            )}
          </div>
        </section>

        {/* 3. Lobby HeroRow, HeroCard & CharacterSelectCard */}
        <section data-surface="hero-cards" className="space-y-4">
          <h2 className="font-display text-xl text-accent-300">3. Lobby Hero Row, Hero Card &amp; Select Card</h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {heroes.map((h) => (
              <HeroRow
                key={h.id}
                character={h}
                mine={h.id === heroes[0]?.id}
                tag={<HeroTag tone="player">{mode === "worst" ? "thisisaverylongusernamethatisallowed" : "lyra_vale"}</HeroTag>}
                action={{ label: mode === "worst" ? "Benachrichtigungseinstellungen" : "Remove", onClick: () => {} }}
              />
            ))}
          </ul>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {heroes.map((h) => (
              <HeroCard
                key={h.id}
                character={h}
                badge={mode === "worst" ? "Invitation expired 12 days ago" : "Your Hero"}
                action={{ label: mode === "worst" ? "Ask to Join as Aleksandra" : "Join as Lyra", onClick: () => {} }}
              />
            ))}
          </ul>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {heroes.map((h) => (
              <CharacterSelectCard
                key={h.id}
                character={h}
                buttonLabel={mode === "worst" ? "Paramètres de confidentialité" : "Edit"}
                onDelete={() => {}}
              />
            ))}
          </div>
        </section>

        {/* 4. ActiveAdventureCard & SponsorBanner */}
        <section data-surface="active-and-sponsor" className="space-y-6">
          <h2 className="font-display text-xl text-accent-300">4. Active Adventure &amp; Sponsor Banner</h2>
          <ActiveAdventureCard adventure={adventure} userId="u-1" />
          <SponsorBanner sponsor={sponsor} />
        </section>

        {/* 5. LedgerLeaderboard */}
        <section data-surface="leaderboard" className="up-surface" data-up-theme="light">
          <h2 className="up-title mb-4">5. Ledger Leaderboard</h2>
          <div className="up-boards">
            <LedgerLeaderboard
              title={mode === "worst" ? "Benachrichtigungseinstellungen Leaderboard" : "Story Craft"}
              note={mode === "worst" ? "Scores across 1,284 runs and extreme edge values." : "Weighted average across runs."}
              entries={leaderboard}
              max={mode === "worst" ? 1284 : 100}
            />
          </div>
        </section>
      </div>

      {/* Dev-only segmented control, fixed bottom-center, neutral chrome */}
      <div
        role="group"
        aria-label="Test dataset"
        style={{
          position: "fixed",
          bottom: 16,
          left: "50%",
          transform: "translateX(-50%)",
          zIndex: 9999,
          display: "inline-flex",
          maxWidth: "calc(100vw - 16px)",
          overflowX: "auto",
          gap: 2,
          padding: 4,
          borderRadius: 999,
          background: "#e5e7eb",
          boxShadow: "0 6px 24px rgba(0,0,0,0.45)",
          fontFamily: "system-ui, -apple-system, sans-serif",
          fontSize: 12,
          color: "#111827",
        }}
      >
        {MODES.map((m) => {
          const active = mode === m.id
          return (
            <button
              key={m.id}
              type="button"
              aria-pressed={active}
              onClick={() => pick(m.id)}
              style={{
                padding: "5px 11px",
                borderRadius: 999,
                border: 0,
                background: active ? "#ffffff" : "transparent",
                color: active ? "#111827" : "#4b5563",
                fontWeight: active ? 600 : 500,
                boxShadow: active ? "0 1px 2px rgba(0,0,0,0.12)" : "none",
                whiteSpace: "nowrap",
              }}
            >
              {m.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}
