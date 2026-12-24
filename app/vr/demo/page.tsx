import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { HEADSET_BROWSER } from "@/apps/desktop/src/vr-invite"
import { budgetOpen } from "@/lib/gm-server/budget"

const DEMO = "/settings/realm-of-myr/the-midnight-summons"

// The solo demo's short address. A headset's browser goes past the demo's web page into the game, where the stage
// asks to enter VR (apps/desktop/src/vr-invite.tsx). Any other browser, or a day whose budget is spent, gets the page.
export default async function VRDemoRedirect() {
  const headset = HEADSET_BROWSER.test((await headers()).get("user-agent") ?? "")
  redirect(headset && (await budgetOpen()) ? `${DEMO}/character-select?hero=thalbern` : DEMO)
}
