import { currentUser } from "@clerk/nextjs/server"
import { playableHero } from "@d20/gm-core/character/hero-draft"
import { allowsHero } from "@d20/gm-core/character/hero-make"
import { notFound, redirect } from "next/navigation"
import CharacterSelection from "@/components/adventure/character-selection"
import FullPageImage from "@/components/layout/fullpage-image"
import AccountRequired from "@/components/nav/account-required"
import ChooseCharacterView from "@/components/views/choose-character-view"
import { selectHeroes } from "@/lib/hero-select"
import { isMissingS3Object, listAndReadJsonFilesInS3Directory, readJsonFromS3 } from "@/lib/s3-utils"
import { getImageUrl } from "@/lib/utils"
import { isLocalWikiAdventure, playsOnSite } from "@/lib/wiki-adventures/local-runtime"
import { loadWikiAdventurePlanView } from "@/lib/wiki-adventures/plan-view"
import type { AdventurePlan } from "@/types/adventure-plan"
import type { PCTemplate } from "@/types/character"

interface PageProps {
  params: Promise<{
    settingId: string
    adventurePlanId: string
  }>
}

export default async function CharacterSelectPage({ params }: PageProps) {
  const { settingId, adventurePlanId } = await params
  // Only the demo is played here. Every other adventure is hosted from the desktop app.
  if (!playsOnSite(settingId, adventurePlanId)) redirect("/playtest")
  let adventurePlan: AdventurePlan | null = null
  try {
    adventurePlan = isLocalWikiAdventure(settingId, adventurePlanId)
      ? await loadWikiAdventurePlanView(settingId, adventurePlanId)
      : ((await readJsonFromS3(`settings/${settingId}/${adventurePlanId}.json`)) as AdventurePlan)
  } catch (err) {
    // An address that names no adventure is a page not found, not a fault.
    if (isMissingS3Object(err)) notFound()
    console.error("[CharacterSelectPage] Error loading adventure:", err)
    throw err
  }
  const adventureImage = getImageUrl(adventurePlan.image)

  // Premade heroes only, unless the adventure takes the player's own.
  if (!adventurePlan.availableCharacterOptions) {
    const heroes = await selectHeroes(adventurePlan.premadePlayerCharacters, adventurePlanId)
    return <CharacterSelection adventurePlan={adventurePlan} heroes={heroes} settingId={settingId} adventurePlanId={adventurePlanId} />
  }

  // Otherwise, show user character selection
  const user = await currentUser()
  if (!user) {
    return (
      <FullPageImage overlay={true} image={adventureImage}>
        <AccountRequired className="min-h-[80vh]" />
      </FullPageImage>
    )
  }
  if (!user.username) {
    redirect("/player")
  }

  let characters: PCTemplate[] = []
  let characterFiles: string[] = []
  try {
    const results = await listAndReadJsonFilesInS3Directory(`characters/${user.id}/`)
    // The player's heroes who have a rules sheet and are of a race and class the adventure allows.
    const playable = results.filter((r) => playableHero(r.data as PCTemplate) && allowsHero(adventurePlan.availableCharacterOptions, r.data as PCTemplate))
    characters = playable.map((r) => r.data as PCTemplate)
    characterFiles = playable.map((r) => (r.key.split("/").pop() ?? "").replace(".json", ""))
  } catch {
    characters = []
    characterFiles = []
  }

  return (
    <FullPageImage overlay={true} image={adventureImage}>
      <ChooseCharacterView
        username={user.username}
        characters={characters}
        characterFiles={characterFiles}
        userId={user.id}
        settingId={settingId}
        adventurePlanId={adventurePlanId}
        adventureTitle={adventurePlan.title}
        adventureTeaser={adventurePlan.teaser}
        premadeCompanions={adventurePlan.premadePlayerCharacters ?? []}
        party={adventurePlan.party ?? [1, 1]}
      />
    </FullPageImage>
  )
}
