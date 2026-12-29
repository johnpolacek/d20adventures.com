"use server"

import { auth, currentUser } from "@clerk/nextjs/server"
import { siteConfig } from "@/lib/config"
import { api, convex } from "@/lib/convex/server"
import { sendNextAdventureEmail } from "@/lib/demo-next/email"
import { nextPage, nextPagePath } from "@/lib/demo-next/pages"
import { getCachedSettingAdventures } from "@/lib/setting-cache"

/** Emails a signed-in player the link to the next adventure's page, at their account's own address and no other. */
export async function emailNextAdventure(settingId: string, planId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const { userId } = await auth()
  if (!userId) return { ok: false, error: "Sign in first, so we know where to send it." }
  if (!nextPage(settingId, planId)) return { ok: false, error: "The email could not be sent." }
  try {
    const [user, adventures] = await Promise.all([currentUser(), getCachedSettingAdventures(settingId)])
    const to = user?.primaryEmailAddress?.emailAddress
    const title = adventures.find((a) => a.id === planId && !a.draft)?.title
    if (!to) return { ok: false, error: "Your account has no email address." }
    if (!title) return { ok: false, error: "The email could not be sent." }
    if (!(await convex.mutation(api.demoSteps.claimEmail, { userId, planId }))) return { ok: false, error: "We just sent it. Check your inbox and your spam folder." }
    if (await sendNextAdventureEmail(to, title, `https://${siteConfig.url}${nextPagePath(settingId, planId, "email")}`)) return { ok: true }
    await convex.mutation(api.demoSteps.releaseEmail, { userId, planId })
  } catch (error) {
    console.error("[demo-next] email failed", error)
  }
  return { ok: false, error: "The email could not be sent. Try again in a minute." }
}
