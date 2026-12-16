import { randomBytes } from "node:crypto"
import { auth } from "@clerk/nextjs/server"
import { api } from "@/convex/_generated/api"
import type { Id } from "@/convex/_generated/dataModel"
import { AdventureAccessError, assertAdventureReadAccess } from "@/lib/adventure-access"
import { convex } from "@/lib/convex/server"

// Issues a watch ticket: proof, for Convex's live turn query, that this player may follow this game
// (convex/watch.ts). The page asks for one when it opens and again once its ticket runs out.
export async function POST(_request: Request, { params }: { params: Promise<{ adventureId: string }> }) {
  try {
    const { adventureId } = await params
    const { userId } = await auth()
    if (!adventureId || adventureId.length < 10) return new Response("Invalid adventureId", { status: 400 })
    const { adminViewer } = await assertAdventureReadAccess(userId, adventureId as Id<"adventures">)
    const token = randomBytes(32).toString("base64url")
    await convex.mutation(api.watch.issue, {
      token,
      adventureId: adventureId as Id<"adventures">,
      userId: userId!,
      ...(adminViewer ? { admin: true } : {}),
    })
    return Response.json({ watch: token, serverNow: Date.now() }, { headers: { "Cache-Control": "private, no-store" } })
  } catch (error) {
    if (error instanceof AdventureAccessError) return new Response(error.message, { status: error.status })
    return new Response("Internal Server Error", { status: 500 })
  }
}
