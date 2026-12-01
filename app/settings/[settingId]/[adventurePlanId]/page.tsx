import { introTurn } from "@d20/gm-core/story/turn"
import type { Metadata } from "next"
import { notFound, redirect } from "next/navigation"
import AdventureHome from "@/components/views/adventure-home"
import AdventurePreview from "@/components/views/adventure-preview"
import { loadAdventurePlanFromStorage } from "@/lib/adventure-plan-storage"
import { budgetOpen } from "@/lib/gm-server/budget"
import { isMissingS3Object } from "@/lib/s3-utils"
import { activeSponsor } from "@/lib/sponsors/active"
import { getCachedSettingAdventures } from "@/lib/setting-cache"
import { shareImage } from "@/lib/images"
import { demoAdventure, getLocalWikiAdventureDefinition, isLocalWikiAdventure, playsOnSite } from "@/lib/wiki-adventures/local-runtime"
import { loadWikiAdventurePlanView } from "@/lib/wiki-adventures/plan-view"
import type { TurnCharacter } from "@/types/adventure"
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

export default async function AdventureHomePage(props: { params: Promise<{ settingId: string; adventurePlanId: string }>; searchParams?: Promise<{ selectedCharacter?: string }> }) {
  const { settingId, adventurePlanId } = await props.params
  const searchParams = await props.searchParams
  const selectedCharacterId = searchParams?.selectedCharacter

  // With no hero chosen this is the adventure's public page.
  if (!selectedCharacterId) {
    const plan = await published(settingId, adventurePlanId)
    if (plan) {
      const video = getLocalWikiAdventureDefinition(settingId, adventurePlanId)?.video
      const demo = await browserDemo(settingId, adventurePlanId)
      // The adventure played in a browser runs on the site's budget, so it names the sponsor paying for it now.
      const [open, sponsor] = demo === undefined ? await Promise.all([budgetOpen(), activeSponsor()]) : [true, undefined]
      return <AdventurePreview plan={plan} settingId={settingId} video={video} demo={demo} spent={!open} sponsor={sponsor} />
    }
  }

  let adventurePlan: AdventurePlan | null = null
  try {
    adventurePlan = isLocalWikiAdventure(settingId, adventurePlanId) ? await loadWikiAdventurePlanView(settingId, adventurePlanId) : await loadAdventurePlanFromStorage(settingId, adventurePlanId)
  } catch (err) {
    // An address that names no adventure is a page not found, not a fault.
    if (isMissingS3Object(err)) notFound()
    console.error("Error fetching JSON from S3:", err)
    throw err
  }

  // An adventure that is not published has no public page, so it goes straight to character selection.
  if (!selectedCharacterId) {
    redirect(`/settings/${settingId}/${adventurePlanId}/character-select`)
  }

  // Find the selected character or use the first one
  const selectedCharacter = selectedCharacterId ? adventurePlan.premadePlayerCharacters.find((char) => char.id === selectedCharacterId) : adventurePlan.premadePlayerCharacters[0]

  // If we only have one character or none, proceed with demo setup
  const demoAdventure = {
    id: "demo-adventure",
    title: adventurePlan.title,
    adventurePlanId: adventurePlan.id,
    settingId: settingId,
    party: [],
    turns: [],
    startedAt: new Date().toISOString(),
  }

  const demoTurn = {
    id: "demo-turn",
    adventureId: "demo-adventure",
    encounterId: adventurePlan.sections[0].scenes[0].encounters[0].id,
    title: adventurePlan.sections[0].scenes[0].encounters[0].title,
    subtitle: adventurePlan.sections[0].scenes[0].encounters[0].title,
    ...introTurn(adventurePlan.sections[0].scenes[0].encounters[0].intro ?? "", { cast: selectedCharacter ? [{ id: selectedCharacter.id, name: selectedCharacter.name, type: "pc" }] : [] }),
    characters: selectedCharacter
      ? [
          {
            ...selectedCharacter,
            initiative: 10,
          } as TurnCharacter,
        ]
      : [],
  }

  return (
    <div className="flex min-h-screen flex-col relative">
      <AdventureHome adventure={demoAdventure} adventurePlanId={adventurePlanId} settingId={settingId} encounterImage={adventurePlan.image} currentTurn={demoTurn} />
    </div>
  )
}
