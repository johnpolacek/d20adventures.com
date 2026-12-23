import { redirect } from "next/navigation"

// Quick shortcut for Quest Browser: opens the solo demo directly.
export default function VRDemoRedirect() {
  redirect("/settings/realm-of-myr/the-midnight-summons")
}
