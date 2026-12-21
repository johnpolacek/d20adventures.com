import type { Metadata } from "next"
import { notFound, redirect } from "next/navigation"
import AdventurePreview from "@/components/views/adventure-preview"
import DemoLanding from "@/components/views/demo-landing"
import { adventureLanding } from "@/lib/adventure-landing"
import { loadAdventurePlanFromStorage } from "@/lib/adventure-plan-storage"
import { budgetOpen } from "@/lib/gm-server/budget"
import { isMissingS3Object } from "@/lib/s3-utils"
import { activeSponsor } from "@/lib/sponsors/active"
import { getCachedSettingAdventures } from "@/lib/setting-cache"
import { shareImage } from "@/lib/images"
import { demoAdventure, getLocalWikiAdventureDefinition, isLocalWikiAdventure, playsOnSite } from "@/lib/wiki-adventures/local-runtime"
import type { AdventurePlan } from "@/types/adventure-plan"

type Params = Promise<{ settingId: string; adventurePlanId: string }>

// A published adventure, from the same cache as the setting's adventure list.
async function published(settingId: string, adventurePlanId: string): Promise<AdventurePlan | null> {
  const adventures = await getCachedSettingAdventures(settingId).catch(() => [])
  return adventures.find((a) => a.id === adventurePlanId && !a.draft) ?? null
}

// For an adventure that is not played in a browser: the setting's adventure that is, or null. Undefined when it is.
async function browserDemo(settingId: string, adventurePlanId: string) {
  if (playsOnSite(settingId, adventurePlanId)) return undefined
  const id = demoAdventure(settingId)?.planId
  const title = id && (await published(settingId, id))?.title
  return id && title ? { id, title } : null
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { settingId, adventurePlanId } = await params
  const plan = await published(settingId, adventurePlanId)
  if (!plan) return {}
  const description = plan.teaser || plan.overview
  const images = plan.image ? [shareImage(plan.image)] : undefined
  return {
    title: `${plan.title} | D20 Adventures`,
    description,
    openGraph: { title: plan.title, description, images },
    twitter: { card: "summary_large_image", title: plan.title, description, images },
  }
}

export default async function AdventureHomePage(props: { params: Promise<{ settingId: string; adventurePlanId: string }> }) {
  const { settingId, adventurePlanId } = await props.params

  // A published adventure's public page.
  const plan = await published(settingId, adventurePlanId)
  if (plan) {
    const video = getLocalWikiAdventureDefinition(settingId, adventurePlanId)?.video
    const demo = await browserDemo(settingId, adventurePlanId)
    // The adventure played in a browser runs on the site's budget, so it names the sponsor paying for it now.
    const [open, sponsor] = demo === undefined ? await Promise.all([budgetOpen(), activeSponsor()]) : [true, undefined]
    // Played in a browser and given a pitch of its own: the landing page a stranger meets. Any other keeps the preview.
    const landing = demo === undefined ? adventureLanding(settingId, adventurePlanId) : null
    if (landing) return <DemoLanding plan={plan} settingId={settingId} landing={landing} video={video} spent={!open} sponsor={sponsor ?? null} />
    return <AdventurePreview plan={plan} settingId={settingId} video={video} demo={demo} spent={!open} sponsor={sponsor} />
  }

  // An adventure that is not published has no public page, so it goes straight to character selection.
  try {
    if (!isLocalWikiAdventure(settingId, adventurePlanId)) await loadAdventurePlanFromStorage(settingId, adventurePlanId)
  } catch (err) {
    // An address that names no adventure is a page not found, not a fault.
    if (isMissingS3Object(err)) notFound()
    throw err
  }
  redirect(`/settings/${settingId}/${adventurePlanId}/character-select`)
}
