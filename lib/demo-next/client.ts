import type { DemoStep } from "./steps"

/** Tells the site of a step taken on the next adventure's page. It outlives the page, for a press that leaves it. */
export function tellStep(settingId: string, planId: string, step: DemoStep) {
  void fetch("/api/demo-step", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ settingId, planId, step }),
    keepalive: true,
  }).catch(() => {})
}
