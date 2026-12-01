"use client"

import { useUser } from "@clerk/nextjs"
import type { LobbyFiguresState } from "@d20/gm-core/host/figures"
import { usePathname } from "next/navigation"
import { useEffect } from "react"
import AdventureLobby, { type LobbyInvite } from "@/components/adventure/adventure-lobby"
import { InviteSignIn } from "@/components/adventure/invite-sign-in"
import { useTurn } from "@/lib/context/TurnContext"
import type { HeroCreation } from "@/lib/heroes/creation"
import type { Adventure } from "@/types/adventure"
import type { AdventurePlan } from "@/types/adventure-plan"

// The lobby, before the game starts: the cover and first sentence over sign in, or over the party and heroes. Once the
// game starts, everyone waiting here leaves for the stage at /play.
function AdventureHomeContent({
  adventure,
  adventurePlan,
  invite,
  hosted,
  hostOnline,
  lobbyFigures,
  creation,
}: {
  adventure: Adventure
  adventurePlan: AdventurePlan
  invite?: LobbyInvite
  // A hosted game plays with the GM in the host's app.
  hosted?: boolean
  // Whether the host's app was open when the page loaded.
  hostOnline?: boolean
  lobbyFigures?: LobbyFiguresState
  creation?: HeroCreation
}) {
  const { isSignedIn, isLoaded } = useUser()
  const pathname = usePathname()
  const started = Boolean(useTurn())
  useEffect(() => {
    if (started) window.location.assign(`/play/${adventure.id}`)
  }, [started, adventure.id])

  const redirectUrl = invite?.as ? `${pathname}?as=${encodeURIComponent(invite.as)}` : pathname
  // Until sign-in is known, nothing paints: the cover and all below it enter together once it is.
  if (!isLoaded) return <div className="min-h-screen" />
  return isSignedIn ? (
    <AdventureLobby adventure={adventure} adventurePlan={adventurePlan} invite={invite} hosted={hosted} hostOnline={hostOnline} lobbyFigures={lobbyFigures} creation={creation} />
  ) : (
    <InviteSignIn plan={adventurePlan} redirectUrl={redirectUrl} />
  )
}

export default AdventureHomeContent
