import { Button } from "@d20/ui/button"
import { Heading } from "@d20/ui/typography/heading"

/** A headset's own browser: Meta Quest, Pico or Wolvic. Any other keeps only the Enter VR button in the top bar. */
export const HEADSET_BROWSER = /OculusBrowser|PicoBrowser|Wolvic/i

/**
 * Asks a player in a headset to step inside, once the stage is up. A browser starts VR only from a press on the page
 * the stage is on, so no link from another page can do it.
 */
export function VRInvite({ onEnter, onDecline }: { onEnter: () => void; onDecline: () => void }) {
  return (
    <div role="dialog" aria-label="Enter VR" className="fixed inset-0 z-gate flex flex-col items-center justify-center gap-6 bg-black px-8 text-center">
      <Heading variant="h2">Your Scene Is Ready</Heading>
      <Button variant="epic" size="lg" type="button" autoFocus onClick={onEnter}>
        Enter VR
      </Button>
      <Button variant="ghost" size="sm" type="button" onClick={onDecline}>
        Play on the Flat Screen
      </Button>
    </div>
  )
}
