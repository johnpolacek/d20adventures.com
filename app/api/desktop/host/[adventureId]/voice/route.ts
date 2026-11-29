import { NextResponse } from "next/server"
import { deviceFromRequest } from "@/lib/desktop/server"
import { hostedAdventure, hostErrorResponse } from "@/lib/host/server"
import { saveHostVoice, saveVoiceClip } from "@/lib/host/voice"

// The host's app sets the narrator's voice for its guests, and sends each sentence it says in it.
export async function POST(request: Request, { params }: { params: Promise<{ adventureId: string }> }) {
  const { device, error } = await deviceFromRequest(request)
  if (error) return error
  try {
    const { adventureId } = await params
    await hostedAdventure(adventureId, device.userId)
    const body = (await request.json()) as { voice?: unknown; key?: unknown; data?: unknown }
    if ("voice" in body) await saveHostVoice(adventureId, body.voice)
    else await saveVoiceClip(adventureId, body.key, body.data)
    return NextResponse.json({ ok: true })
  } catch (e) {
    return hostErrorResponse(e)
  }
}
