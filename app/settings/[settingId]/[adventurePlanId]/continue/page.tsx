import { auth } from "@clerk/nextjs/server"
import type { Metadata } from "next"
import { headers } from "next/headers"
import { redirect } from "next/navigation"
import ContinueAdventure from "@/components/views/continue-adventure"
import { isHandheld } from "@/lib/demo-next/handheld"
import { nextPage } from "@/lib/demo-next/pages"
import { recordDemoSteps } from "@/lib/demo-next/record"
import { viewSteps } from "@/lib/demo-next/steps"
import { continuePrompt } from "@/lib/host-prompt"
import { getCachedSettingAdventures } from "@/lib/setting-cache"

// Where the web demo's ending leads: how to play the next adventure, which runs in the desktop app. Only an adventure
// in lib/demo-next/pages.ts has one. Any other goes to its own public page.

export const metadata: Metadata = { title: "Continue the Story | D20 Adventures", robots: { index: false } }

type Props = { params: Promise<{ settingId: string; adventurePlanId: string }>; searchParams: Promise<{ from?: string | string[] }> }

export default async function ContinuePage({ params, searchParams }: Props) {
  const { settingId, adventurePlanId } = await params
  const page = nextPage(settingId, adventurePlanId)
  const plan = page && (await getCachedSettingAdventures(settingId)).find((a) => a.id === adventurePlanId && !a.draft)
  if (!page || !plan) redirect(`/settings/${settingId}/${adventurePlanId}`)

  const [{ userId }, head, { from }] = await Promise.all([auth(), headers(), searchParams])
  await recordDemoSteps(plan.id, viewSteps(from), userId)
  return (
    <ContinueAdventure
      plan={plan}
      settingId={settingId}
      line={page.line}
      prompt={continuePrompt(plan.title)}
      signedIn={Boolean(userId)}
      handheld={isHandheld(head.get("user-agent"))}
    />
  )
}
