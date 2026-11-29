import { NextResponse } from "next/server"
import { deviceFromRequest } from "@/lib/desktop/server"
import { hostedAdventure, hostErrorResponse } from "@/lib/host/server"
import { saveHostVoice, saveVoiceClip, voiceClipUploadLink } from "@/lib/host/voice"

// The host's app sets the narrator's voice for its guests, and sends each sentence it says in it. It names a clip's size
// and is answered with a link to send the clip to the bucket by. An app from before that sends the clip here.
export async function POST(request: Request, { params }: { params: Promise<{ adventureId: string }> }) {
  const { device, error } = await deviceFromRequest(request)
  if (error) return error
  try {
    const { adventureId } = await params
    await hostedAdventure(adventureId, device.userId)
    const body = (await request.json()) as { voice?: unknown; key?: unknown; data?: unknown; size?: unknown }
    if ("voice" in body) await saveHostVoice(adventureId, body.voice)
    else if ("size" in body) return NextResponse.json({ link: await voiceClipUploadLink(adventureId, body.key, body.size) })
    else await saveVoiceClip(adventureId, body.key, body.data)
    return NextResponse.json({ ok: true })
  } catch (e) {
    return hostErrorResponse(e)
  }
}
