import { auth } from "@clerk/nextjs/server"
import { NextResponse } from "next/server"
import type { Id } from "@/convex/_generated/dataModel"
import { assertAdventureAccess } from "@/lib/adventure-access"
import { readVoiceClip } from "@/lib/host/voice"

// A sentence of the narrator in a hosted game, as the host's app said it, for a player at the table. 404 until the host's
// app has sent it. A clip never changes once sent, so the browser keeps it.
export async function GET(_request: Request, { params }: { params: Promise<{ adventureId: string; key: string }> }) {
  const { userId } = await auth()
  try {
    const { adventureId, key } = await params
    const adventure = await assertAdventureAccess(userId, adventureId as Id<"adventures">)
    const clip = adventure.host ? await readVoiceClip(adventure._id, key) : null
    if (!clip) return NextResponse.json({ error: "Not sent yet." }, { status: 404, headers: { "Cache-Control": "no-store" } })
    return new Response(Buffer.from(clip), { headers: { "Content-Type": "audio/wav", "Cache-Control": "private, max-age=86400, immutable" } })
  } catch (error) {
    const status = (error as { status?: number }).status ?? 500
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not load the clip." }, { status })
  }
}
