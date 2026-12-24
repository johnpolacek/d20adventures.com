"use client"

import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs"
import { type ReactNode, useEffect, useState } from "react"
import { cn } from "../utils"

export type LedgerTab = {
  value: string
  label: ReactNode
  /** A count or a date after the name, small and faint. */
  note?: ReactNode
  panel: ReactNode
}

/**
 * Ledger's tabs: words in a row over a rule, the current one underlined, and one panel under them. The arrow keys move
 * between them. Every panel stays in the page, so nothing in one is lost by looking at another. Give `param` to keep the
 * choice in the address, as /assets?version=1. The first tab leaves the address clean.
 */
export function LedgerTabs({ label, tabs, param, className }: { label: string; tabs: LedgerTab[]; param?: string; className?: string }) {
  const first = tabs[0]?.value ?? null
  const [value, setValue] = useState<string | null>(first)
  const values = tabs.map((tab) => tab.value).join("\n")

  useEffect(() => {
    if (!param) return
    const read = () => {
      const given = new URLSearchParams(window.location.search).get(param)
      setValue(given && values.split("\n").includes(given) ? given : first)
    }
    read()
    window.addEventListener("popstate", read)
    return () => window.removeEventListener("popstate", read)
  }, [param, values, first])

  const choose = (next: string | null) => {
    setValue(next)
    if (!param) return
    const url = new URL(window.location.href)
    if (next === null || next === first) url.searchParams.delete(param)
    else url.searchParams.set(param, next)
    // A jump link's place belongs to the panel being left.
    url.hash = ""
    window.history.replaceState(null, "", url)
  }

  return (
    <Tabs value={value} onValueChange={choose} className={cn("up-tabbed", className)}>
      <TabsList aria-label={label} className="up-tabs">
        {tabs.map((tab) => (
          <TabsTab key={tab.value} value={tab.value}>
            {tab.label}
            {tab.note !== undefined && <span className="up-count">{tab.note}</span>}
          </TabsTab>
        ))}
      </TabsList>
      {tabs.map((tab) => (
        <TabsPanel key={tab.value} value={tab.value} keepMounted>
          {tab.panel}
        </TabsPanel>
      ))}
    </Tabs>
  )
}
