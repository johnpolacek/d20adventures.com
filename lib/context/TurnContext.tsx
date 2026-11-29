import { useUser } from "@clerk/nextjs"
import { useQuery } from "convex/react"
import type React from "react"
import { createContext, useContext, useEffect, useState } from "react"
import { api } from "@/convex/_generated/api"
import { useWatch } from "@/lib/context/use-watch"
import { mapConvexTurnToTurn } from "@/lib/utils"
import type { Turn } from "@/types/adventure"

type TurnContextType = {
  currentTurn: Turn | null
  disableSSE: boolean
  isConnected: boolean
}

const TurnContext = createContext<TurnContextType | undefined>(undefined)

/**
 * The game's current turn, followed live through Convex (convex/watch.ts). The site issues a watch ticket, and
 * Convex sends the turn again each time it changes. `disableSSE` (named for the stream this replaced) shows a
 * past turn as given, with nothing followed.
 */
export const TurnProvider = ({ adventureId, initialTurn, disableSSE = false, children }: { adventureId: string; initialTurn: Turn | null; disableSSE?: boolean; children: React.ReactNode }) => {
  const { isSignedIn, isLoaded } = useUser()
  const [currentTurn, setCurrentTurn] = useState<Turn | null>(initialTurn)
  const follows = !disableSSE && isLoaded && Boolean(isSignedIn) && Boolean(adventureId) && adventureId !== "demo-adventure"
  const { watch, renew } = useWatch(adventureId, follows)

  // Sync currentTurn with initialTurn when viewing a historical turn.
  useEffect(() => {
    if (!disableSSE) return
    setCurrentTurn((prev) => (prev?.id === initialTurn?.id && Boolean(prev) === Boolean(initialTurn) ? prev : initialTurn))
  }, [initialTurn, disableSSE])

  const live = useQuery(api.watch.turn, follows && watch ? { watch } : "skip")

  useEffect(() => {
    if (!live) return
    if (live.status === "expired") return renew()
    if (live.status !== "ok") return
    const turn = mapConvexTurnToTurn(live.turn)
    if (turn !== null) setCurrentTurn(turn)
  }, [live, renew])

  const isConnected = follows && live?.status === "ok"
  return <TurnContext.Provider value={{ currentTurn, disableSSE, isConnected }}>{children}</TurnContext.Provider>
}

export const useTurn = () => {
  const context = useContext(TurnContext)
  if (!context) {
    throw new Error("useTurn must be used within a TurnProvider")
  }
  return context.currentTurn
}

export const useTurnContext = () => {
  const context = useContext(TurnContext)
  if (!context) {
    throw new Error("useTurnContext must be used within a TurnProvider")
  }
  return context
}
