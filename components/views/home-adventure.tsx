"use client"

import { useUser } from "@clerk/nextjs"
import Link from "next/link"
import { type ReactNode, useEffect, useState } from "react"
import { textShadowSpreadLight } from "@d20/ui/typography/styles"
import { Button } from "@d20/ui/button"
import { Swap } from "@d20/ui/presence"
import type { Adventure } from "@/types/adventure"
import ActiveAdventureCard from "./active-adventure-card"

type HomeAdventureData = { userId: string; activeAdventure: Adventure | null }

export default function HomeAdventure({ children }: { children: ReactNode }) {
  const { user, isLoaded, isSignedIn } = useUser()
  const userId = user?.id
  const [data, setData] = useState<HomeAdventureData | null>(null)
  // The player whose game was asked for, whether or not the answer came.
  const [checked, setChecked] = useState<string | null>(null)

  useEffect(() => {
    setData(null)
    if (!isLoaded || !isSignedIn || !userId) return

    const controller = new AbortController()
    async function loadAdventure() {
      try {
        const response = await fetch("/api/user/active-adventure", { cache: "no-store", signal: controller.signal })
        if (!response.ok) throw new Error("Unable to load your active adventure")
        const result: HomeAdventureData = await response.json()
        if (!controller.signal.aborted && result.userId === userId) setData(result)
      } catch (error) {
        if (!controller.signal.aborted) console.error("[HomeAdventure]", error)
      } finally {
        if (!controller.signal.aborted) setChecked(userId ?? null)
      }
    }
    void loadAdventure()
    return () => controller.abort()
  }, [isLoaded, isSignedIn, userId])

  // The public hero is prerendered; personalized data belongs only to this session.
  const active = isLoaded && isSignedIn && data && data.userId === userId && data.activeAdventure ? data : null

  // Until we know who is here, neither the hero nor the welcome shows, so a player is never told what the game is
  // before being welcomed back. The prerendered hero waits unseen for search engines (home.css shows it after a few
  // seconds if the script never comes), and comes in fresh with its own fade once the answer is in.
  const settled = isLoaded && (!isSignedIn || checked === userId)
  if (!settled) {
    return (
      <div data-home-pending aria-busy="true" className="z-10 pointer-events-none">
        {children}
      </div>
    )
  }

  // Only the welcome rises. The hero holds parts placed against the page, which a moving wrapper would shift.
  return (
    <Swap id={active ? "welcome" : "hero"} motion={active ? "rise" : "fade"} exit="fade" className="z-10">
      {active?.activeAdventure ? (
        <div data-welcome className="mt-32 sm:mt-48 w-screen relative z-10">
          <h2 className="text-4xl sm:text-6xl font-display text-center w-full mb-8" style={textShadowSpreadLight}>
            Welcome Back
          </h2>
          <ActiveAdventureCard adventure={active.activeAdventure} userId={active.userId} />
          <div className="flex justify-center items-center gap-8 py-12">
            <Button variant="epic" size="sm" className="mt-2 text-xs relative z-10 bg-fuchsia-800" render={<Link href={user?.username ? `/player/${user.username}` : "/player"} />}>Your Player Page</Button>
            <Button variant="epic" size="sm" className="mt-2 text-xs relative z-10" render={<Link href="/settings/realm-of-myr/play" />}>Find New Adventure</Button>
          </div>
        </div>
      ) : (
        children
      )}
    </Swap>
  )
}
