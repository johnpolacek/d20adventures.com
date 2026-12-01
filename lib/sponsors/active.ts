import { api } from "@/convex/_generated/api"
import { convex } from "@/lib/convex/server"
import { serverSecret } from "@/lib/convex/server-secret"

/** The sponsor paying for the demo now, as the public sees them, or null. A failure to find out shows no one. */
export async function activeSponsor() {
  try {
    return await convex.query(api.sponsors.activeSponsor, { secret: serverSecret() })
  } catch (error) {
    console.error("sponsors: could not read the active sponsor:", error)
    return null
  }
}
