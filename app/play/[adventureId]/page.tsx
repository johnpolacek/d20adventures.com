import { auth } from "@clerk/nextjs/server"
import { notFound, redirect } from "next/navigation"
import { loadAdventureLobby } from "@/app/_actions/load-adventure"
import { DevMissingAdventure } from "@/components/hosted/dev-missing-adventure"
import { HostedPlay } from "@/components/hosted/hosted-play"
import { SitePlay } from "@/components/site/site-play"
import type { Id } from "@/convex/_generated/dataModel"
import { AdventureAccessError, assertAdventureReadAccess } from "@/lib/adventure-access"
import { trackShareLinkVisit } from "@/lib/host/share-visits"
import type { NextAdventure } from "@/components/site/next-adventure"
import { nextPage, nextPagePath } from "@/lib/demo-next/pages"
import { pictureAt } from "@/lib/images"
import { isCombatDemo, isPlayableLocalWikiAdventure, loadPlayableWikiAdventureRuntime } from "@/lib/wiki-adventures/local-runtime"

export const dynamic = "force-dynamic"

// A game on the stage, as the desktop app plays it. A hosted game's GM runs in the host's app, and any other game's
// on the site.
export default async function PlayPage(props: { params: Promise<{ adventureId: string }> }) {
  const { adventureId } = await props.params
  const { userId } = await auth()
  if (!userId) redirect(`/sign-in?redirect_url=${encodeURIComponent(`/play/${adventureId}`)}`)
  let denied = false
  const access = await assertAdventureReadAccess(userId, adventureId as Id<"adventures">).catch((err) => {
    if (err instanceof AdventureAccessError && err.status === 403) denied = true
    return null
  })
  const adventure = access?.adventure ?? null
  const readOnly = Boolean(access?.adminViewer)
  if (!adventure) {
    if (denied) {
      const dropIn = await loadAdventureLobby(adventureId as Id<"adventures">)
      if (dropIn?.adventure) {
        if (dropIn.adventure.host) {
          await trackShareLinkVisit({
            kind: "invite_play",
            target: adventureId,
            planId: dropIn.adventure.planId,
            hostUserId: dropIn.adventure.host.userId,
            viewerUserId: userId,
          })
        }
        redirect(`/settings/${dropIn.adventure.settingId}/${dropIn.adventure.planId}/${dropIn.adventure._id}`)
      }
    }
    if (process.env.NODE_ENV === "development" && !denied) {
      return <DevMissingAdventure path={`/play/${adventureId}`} adventureId={adventureId} kind="play" />
    }
    notFound()
  }
  if (adventure.host) {
    if (!readOnly && userId !== adventure.host.userId) {
      await trackShareLinkVisit({
        kind: "invite_play",
        target: adventureId,
        planId: adventure.planId,
        hostUserId: adventure.host.userId,
        viewerUserId: userId,
      })
    }
    return <HostedPlay adventureId={adventure._id} readOnly={readOnly} />
  }
  if (!adventure.currentTurnId) redirect(`/settings/${adventure.settingId}/${adventure.planId}/${adventure._id}`)
  let fallbackEncounter: string | undefined = adventure.currentEncounterId
  let nextAdventure: NextAdventure | undefined
  if (isPlayableLocalWikiAdventure(adventure.settingId, adventure.planId)) {
    const runtime = await loadPlayableWikiAdventureRuntime(adventure.settingId, adventure.planId).catch(() => null)
    fallbackEncounter ??= runtime?.artifacts.manifest.startEncounterId
    const nextId = runtime?.artifacts.manifest.nextAdventureId
    if (nextId) {
      const nextRuntime = isPlayableLocalWikiAdventure(adventure.settingId, nextId)
        ? await loadPlayableWikiAdventureRuntime(adventure.settingId, nextId).catch(() => null)
        : null
      const title =
        nextRuntime?.artifacts.manifest.title ??
        nextId
          .split("-")
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
          .join(" ")
      const page = nextPage(adventure.settingId, nextId)
      const image = nextRuntime?.artifacts.manifest.image
      nextAdventure =
        page && image
          ? { href: nextPagePath(adventure.settingId, nextId, "ending"), title, card: { image: pictureAt(image, 560), teaser: page.teaser, refused: page.refused } }
          : { href: `/settings/${adventure.settingId}/${nextId}`, title }
    }
  }
  const combatDemo = isCombatDemo(adventure.settingId, adventure.planId)
  return (
    <SitePlay
      adventureId={adventure._id}
      leaveHref={readOnly ? "/admin/adventures" : combatDemo ? "/play/combat" : `/settings/${adventure.settingId}/${adventure.planId}`}
      fallbackEncounter={fallbackEncounter}
      nextAdventure={readOnly ? undefined : nextAdventure}
      readOnly={readOnly}
    />
  )
}
