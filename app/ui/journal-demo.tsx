"use client"

// The Stage Journal on /ui: the real drawer over a stand-in stage, with its Quests and Lore pages fed from Welcome to
// Kordavos fixtures (app/dev/turn/journal-mock.ts), and the two pages bare beside it at the drawer's width.

import { type CSSProperties, useEffect, useMemo, useState } from "react"
import { Pill, panel } from "@d20/ui/stage/hud"
import { type ChatLine, Journal, type JournalTab, type JournalTurn } from "@d20/ui/stage/journal"
import { LoreBook } from "@d20/ui/stage/lore-book"
import { QuestJournalView } from "@d20/ui/stage/quest-journal"
import { TURNS } from "@/app/dev/turn/gates-mock"
import { FIRST_TURN, loreBook, loreTitle, MID_ADVENTURE, MORE } from "@/app/dev/turn/journal-mock"
import { cn } from "@/lib/utils"

// The Story tab: the gate's first turns as /dev/turn tells them, with Yeva's roll where it was called for.
const STORY: JournalTurn[] = [
  { number: 0, title: TURNS[0].title, paragraphs: TURNS[0].narrative(null, null, {}) },
  { number: 1, title: TURNS[1].title, paragraphs: TURNS[1].narrative(null, null, {}), reply: { name: "Branka Stoneveil", text: "“Looks like we’ll be standing together a while. Branka Stoneveil.”" } },
  { number: 2, title: TURNS[2].title, paragraphs: TURNS[2].narrative(null, null, {}), reply: { name: "Cassia Verane", text: "“Cassia Verane, cartographer.”" } },
  {
    number: 3,
    title: TURNS[3].title,
    reply: { name: "Yeva Softstep", text: "Yeva drifts closer to the merchant, all smiles." },
    paragraphs: [
      { roll: { kind: "check", character: "Yeva Softstep", check: "Sleight of Hand", dc: 13, natural: 14, modifier: 5, total: 19, success: true, versus: "Oskar’s 13" } },
      ...TURNS[3].narrative(null, { total: 19, success: true }, { pickpocket: true }),
    ],
  },
]
const CHAT: ChatLine[] = [
  { from: "Cassia", text: "I’m getting my folio out, obviously." },
  { from: "Yeva", text: "nobody tell Garlan about the purse" },
  { from: "Milos", text: "I have the marks, let’s not start a riot on day one" },
]

// A stand-in for the stage behind the drawer: dusk over the gate.
const STAGE: CSSProperties = { background: "radial-gradient(ellipse at 30% 70%, #3a2a1c 0%, #15100c 45%, #000 80%)" }
const caption = "font-mono text-3xs tracking-label text-white/50 uppercase"

type Start = "first" | "mid"

export function JournalDemo() {
  const [start, setStart] = useState<Start>("mid")
  const [added, setAdded] = useState(0)
  const [tab, setTab] = useState<JournalTab>("quests")
  const [unread, setUnread] = useState<{ quests?: boolean; lore?: boolean }>({})
  const [compact, setCompact] = useState(false)
  const [open, setOpen] = useState(true)
  // Bumped on a jump between states, so the pages mount afresh rather than taking every entry as newly learned.
  const [run, setRun] = useState(0)
  const [chat, setChat] = useState(CHAT)

  const base = start === "first" ? FIRST_TURN : MID_ADVENTURE
  const quests = useMemo(() => ({ ...base.quests, facts: [...base.quests.facts, ...MORE.slice(0, added).map((m) => m.fact)] }), [base, added])
  const lore = useMemo(() => loreBook(new Set([...base.found, ...MORE.slice(0, added).map((m) => m.unlock)])), [base, added])
  const next = MORE[added]
  const showing = open ? tab : null

  const jump = (to: Start) => {
    setStart(to)
    setAdded(0)
    setUnread({})
    setRun((r) => r + 1)
  }
  const addFact = () => {
    if (!next) return
    setAdded((n) => n + 1)
    // A page in view is read as it changes. Any other gets its brass dot.
    setUnread((u) => ({ quests: u.quests || showing !== "quests", lore: u.lore || showing !== "lore" }))
  }
  // Opening a page reads it.
  useEffect(() => {
    if (showing === "quests" || showing === "lore") setUnread((u) => (u[showing] ? { ...u, [showing]: false } : u))
  }, [showing, unread])

  return (
    <div id="journal-demo" className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-2">
        <Pill active={start === "first"} onClick={() => jump("first")}>
          First Turn
        </Pill>
        <Pill active={start === "mid"} onClick={() => jump("mid")}>
          Mid-Adventure
        </Pill>
        <span aria-hidden="true" className="mx-1 h-5 w-px bg-white/15" />
        <Pill variant="primary" disabled={!next} onClick={addFact}>
          Add a Fact
        </Pill>
        <span className="font-serif text-2xs text-white/55 italic">{next ? `Next: ${loreTitle(next.unlock)}` : "Every fact is written."}</span>
        <span aria-hidden="true" className="mx-1 h-5 w-px bg-white/15" />
        <Pill active={compact} onClick={() => setCompact((c) => !c)}>
          Compact
        </Pill>
        {!open && <Pill onClick={() => setOpen(true)}>Open the Journal</Pill>}
      </div>

      {/* The stage keeps the size play gives it, so on a phone it scrolls sideways rather than squeezing the drawer. */}
      <div className="max-w-full overflow-x-auto">
        <p className={cn(caption, "mb-2")}>{compact ? "In Play, a Short Screen (844 × 390)" : "In Play, the Drawer and the Lore Folio"}</p>
        <div className={cn("relative overflow-hidden rounded-md border border-white/10", compact ? "h-[390px] w-[844px]" : "h-[760px] w-full min-w-[460px]")} style={STAGE}>
          <span className={cn(caption, "absolute bottom-4 left-5 text-white/25")}>The Stage</span>
          {open && (
            <Journal
              key={`${run}-${compact}`}
              turns={STORY}
              chat={chat}
              quests={quests}
              lore={lore}
              unread={unread}
              compact={compact}
              tab={tab}
              onTab={setTab}
              onChat={async (text) => {
                setChat((c) => [...c, { from: "You", text }])
                return true
              }}
              onClose={() => setOpen(false)}
            />
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-6">
        <div id="journal-demo-quests" className="w-[380px] max-w-full">
          <p className={cn(caption, "mb-2")}>Quest Journal View, Bare</p>
          <div className={cn(panel, "h-[640px] w-full overflow-y-auto px-5 py-4 [scrollbar-width:thin]")}>
            <QuestJournalView key={run} quests={quests} />
          </div>
        </div>
        <div id="journal-demo-lore" className="w-[380px] max-w-full">
          <p className={cn(caption, "mb-2")}>Lore Book, Narrow</p>
          <div className={cn(panel, "flex h-[640px] w-full flex-col overflow-clip [container-type:size]")}>
            <LoreBook key={run} entries={lore} />
          </div>
        </div>
      </div>
    </div>
  )
}
