import { auth } from "@clerk/nextjs/server"
import { NextResponse } from "next/server"
import type { Id } from "@/convex/_generated/dataModel"
import { assertAdventureReadAccess } from "@/lib/adventure-access"
import { LINK_KEPT_SECONDS, readVoiceClip, voiceClipLink } from "@/lib/host/voice"

// A sentence of the narrator in a hosted game, as the host's app said it, for a player at the table. 404 until the host's
// app has sent it. The answer is a link to the clip in the bucket, so the audio does not pass through the website.
// With ?relay the website sends the clip itself, for a browser the bucket turns away (narrator-hosted.ts).
export async function GET(request: Request, { params }: { params: Promise<{ adventureId: string; key: string }> }) {
  const { userId } = await auth()
  try {
    const { adventureId, key } = await params
    const { adventure } = await assertAdventureReadAccess(userId, adventureId as Id<"adventures">)
    const missing = () => NextResponse.json({ error: "Not sent yet." }, { status: 404, headers: { "Cache-Control": "no-store" } })
    if (!adventure.host) return missing()
    if (new URL(request.url).searchParams.has("relay")) {
      const clip = await readVoiceClip(adventure._id, key)
      if (!clip) return missing()
      return new Response(Buffer.from(clip), { headers: { "Content-Type": "audio/wav", "Cache-Control": "private, max-age=86400, immutable" } })
    }
    const link = await voiceClipLink(adventure._id, key)
    if (!link) return missing()
    return new Response(null, { status: 302, headers: { Location: link, "Cache-Control": `private, max-age=${LINK_KEPT_SECONDS}` } })
  } catch (error) {
    const status = (error as { status?: number }).status ?? 500
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not load the clip." }, { status })
  }
}
