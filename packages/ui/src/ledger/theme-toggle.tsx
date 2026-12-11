"use client"

import { useEffect, useSyncExternalStore } from "react"
import { Button } from "../button"
import { MoonInk, SunInk } from "./ink"
import { LEDGER_THEME_KEY } from "./theme"

type Look = "light" | "dark"

const LOOKS = [
  { look: "light", name: "Light", Icon: SunInk },
  { look: "dark", name: "Dark", Icon: MoonInk },
] as const

// The look lives on <html>, where ledgerThemeScript (theme.ts) sets it before the page draws.
const readLook = () => document.documentElement.dataset.updateTheme as Look | undefined
const watchLook = (notify: () => void) => {
  const observer = new MutationObserver(notify)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-update-theme"] })
  return () => observer.disconnect()
}

/** The look the page is in, light or dark, kept current as it changes. Undefined until the page has woken. */
export function useLedgerLook(): Look | undefined {
  return useSyncExternalStore(watchLook, readLook, () => undefined)
}

/**
 * Ledger's light and dark switch: both looks side by side, each under a hand-drawn icon (ink.tsx), with a raised thumb
 * under the current one.
 * The stylesheet places the thumb from the look on <html>, so it is right before React wakes.
 */
export function LedgerThemeToggle() {
  const current = useLedgerLook()

  // Keep the mobile browser status bar matched to the active surface (parchment on light Ledger, walnut on dark Ledger, black on Stage).
  useEffect(() => {
    const syncThemeColor = () => {
      const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
      if (!meta) return
      const isLedger = Boolean(document.querySelector(".updates-page"))
      const color = !isLedger ? "#000000" : current === "dark" ? "#0a0806" : "#ffefdd"
      if (meta.content !== color) meta.content = color
    }
    syncThemeColor()
    const observer = new MutationObserver(syncThemeColor)
    observer.observe(document.body, { childList: true, subtree: true })
    return () => observer.disconnect()
  }, [current])

  const choose = (look: Look) => {
    const root = document.documentElement
    if (readLook() === look) return
    const change = () => {
      root.dataset.updateTheme = look
    }
    // The whole window crossfades to the new look (the `up-look-change` rules in ledger.css), where the
    // browser can and the reader has not asked for less motion. Elsewhere the look just changes.
    if (!document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      change()
    } else {
      root.classList.add("up-look-change")
      document.startViewTransition(change).finished.finally(() => root.classList.remove("up-look-change"))
    }
    try {
      localStorage.setItem(LEDGER_THEME_KEY, look)
    } catch {
      // The choice still holds for this visit.
    }
  }
  return (
    <div className="up-theme-switch" role="radiogroup" aria-label="Look">
      {LOOKS.map(({ look, name, Icon }) => (
        <Button key={look} variant="plain" role="radio" aria-checked={current === look} data-look={look} onClick={() => choose(look)}>
          <Icon />
          <span>{name}</span>
        </Button>
      ))}
    </div>
  )
}
