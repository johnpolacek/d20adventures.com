import { auth } from "@clerk/nextjs/server"
import { notFound, redirect } from "next/navigation"
import { loadAdventureLobby } from "@/app/_actions/load-adventure"
import { DevMissingAdventure } from "@/components/hosted/dev-missing-adventure"
import { HostedPlay } from "@/components/hosted/hosted-play"
import { SitePlay } from "@/components/site/site-play"
import type { Id } from "@/convex/_generated/dataModel"
import { AdventureAccessError, assertAdventureAccess } from "@/lib/adventure-access"

export const dynamic = "force-dynamic"

// A game on the stage, as the desktop app plays it. A hosted game's GM runs in the host's app, and any other game's
// on the site.
export default async function PlayPage(props: { params: Promise<{ adventureId: string }> }) {
  const { adventureId } = await props.params
  const { userId } = await auth()
  if (!userId) redirect(`/sign-in?redirect_url=${encodeURIComponent(`/play/${adventureId}`)}`)
  let denied = false
  const adventure = await assertAdventureAccess(userId, adventureId as Id<"adventures">).catch((err) => {
    if (err instanceof AdventureAccessError && err.status === 403) denied = true
    return null
  })
  if (!adventure) {
    if (denied) {
      const dropIn = await loadAdventureLobby(adventureId as Id<"adventures">)
      if (dropIn?.adventure) {
        redirect(`/settings/${dropIn.adventure.settingId}/${dropIn.adventure.planId}/${dropIn.adventure._id}`)
      }
    }
    if (process.env.NODE_ENV === "development" && !denied) {
      return <DevMissingAdventure path={`/play/${adventureId}`} adventureId={adventureId} kind="play" />
    }
    notFound()
  }
  if (adventure.host) return <HostedPlay adventureId={adventure._id} />
  if (!adventure.currentTurnId) redirect(`/settings/${adventure.settingId}/${adventure.planId}/${adventure._id}`)
  return <SitePlay adventureId={adventure._id} leaveHref={`/settings/${adventure.settingId}/${adventure.planId}`} />
}
