import type { Metadata } from "next"
import { notFound } from "next/navigation"
import DemoDoors from "@/components/views/demo-doors"
import { budgetOpen } from "@/lib/gm-server/budget"
import { shareImage } from "@/lib/images"
import { getCachedSettingAdventures } from "@/lib/setting-cache"
import { activeSponsor } from "@/lib/sponsors/active"
import { demoAdventure, getLocalWikiAdventureDefinition } from "@/lib/wiki-adventures/local-runtime"

const SETTING = "realm-of-myr"

export async function generateMetadata(): Promise<Metadata> {
  const demo = demoAdventure(SETTING)
  const adventures = await getCachedSettingAdventures(SETTING).catch(() => [])
  const plan = demo ? adventures.find((a) => a.id === demo.planId && !a.draft) : null
  const title = "Browser Demo — Story & Combat | D20 Adventures"
  const description =
    "Play D20 Adventures free in your browser: try the solo story demo (The Midnight Summons) or jump straight into 5E tactical combat running a full level-3 party (Trial of the Iron Forge-Span)."
  const images = plan?.image ? [shareImage(plan.image)] : undefined
  return {
    title,
    description,
    openGraph: { title, description, images },
    twitter: { card: "summary_large_image", title, description, images },
  }
}

export default async function DemoPage() {
  const demo = demoAdventure(SETTING)
  if (!demo) notFound()
  const [adventures, open, sponsor] = await Promise.all([
    getCachedSettingAdventures(SETTING).catch(() => []),
    budgetOpen(),
    activeSponsor(),
  ])
  const plan = adventures.find((a) => a.id === demo.planId && !a.draft)
  if (!plan) notFound()
  const video = getLocalWikiAdventureDefinition(SETTING, demo.planId)?.video

  // With one premade hero there is nothing to choose, so Play carries that hero past the page that asks.
  const hero = plan.premadePlayerCharacters?.length === 1 ? plan.premadePlayerCharacters[0] : null
  const select = `/settings/${SETTING}/${plan.id}/character-select`
  const storyHref = hero ? `${select}?hero=${encodeURIComponent(hero.id)}` : select

  return <DemoDoors title={plan.title} storyHref={storyHref} video={video} spent={!open} sponsor={sponsor ?? null} />
}
