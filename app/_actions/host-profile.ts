"use server"

import { auth } from "@clerk/nextjs/server"
import { getHostProfileByUserId, type HostProfileRecord, upsertHostProfile } from "@/lib/host/profile"

export async function loadMyHostProfile(): Promise<HostProfileRecord | null> {
  const { userId } = await auth()
  if (!userId) return null
  return getHostProfileByUserId(userId)
}

export async function saveMyHostProfile(input: {
  handle: string
  displayName: string
  bio?: string
  schedule?: string
  heroPolicy?: string
  voicePolicy?: string
}): Promise<{ ok: true; profile: HostProfileRecord } | { ok: false; error: string }> {
  const { userId } = await auth()
  if (!userId) return { ok: false, error: "Sign in to save your host page." }
  return upsertHostProfile({
    userId,
    handle: input.handle,
    displayName: input.displayName,
    bio: input.bio,
    schedule: input.schedule,
    heroPolicy: input.heroPolicy,
    voicePolicy: input.voicePolicy,
  })
}
