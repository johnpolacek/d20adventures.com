import { auth } from "@clerk/nextjs/server"
import { notFound, redirect } from "next/navigation"
import { HostedPlay } from "@/components/hosted/hosted-play"
import { SitePlay } from "@/components/site/site-play"
import type { Id } from "@/convex/_generated/dataModel"
import { assertAdventureAccess } from "@/lib/adventure-access"

export const dynamic = "force-dynamic"

// A game on the stage, as the desktop app plays it. A hosted game's GM runs in the host's app, and any other game's
// on the site.
export default async function PlayPage(props: { params: Promise<{ adventureId: string }> }) {
  const { adventureId } = await props.params
  const { userId } = await auth()
  if (!userId) redirect(`/sign-in?redirect_url=${encodeURIComponent(`/play/${adventureId}`)}`)
  const adventure = await assertAdventureAccess(userId, adventureId as Id<"adventures">).catch(() => null)
  if (!adventure) notFound()
  if (adventure.host) return <HostedPlay adventureId={adventure._id} />
  if (!adventure.currentTurnId) redirect(`/settings/${adventure.settingId}/${adventure.planId}/${adventure._id}`)
  return <SitePlay adventureId={adventure._id} leaveHref={`/settings/${adventure.settingId}/${adventure.planId}`} />
}
