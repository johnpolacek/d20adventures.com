import { Button } from "@d20/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@d20/ui/dialog"
import { ExternalLink, ShieldCheck } from "@d20/ui/pen-icons"
import { Switch } from "@d20/ui/switch"
import { useState } from "react"
import { openSite } from "./bridge"

export function PlaytestingOptInDialog(props: {
  open: boolean
  saving?: boolean
  onSave: (prefs: { statsAndDiagnostics: boolean; transcripts: boolean }) => Promise<void>
  onDecline: () => Promise<void>
}) {
  const [stats, setStats] = useState(false)
  const [transcripts, setTranscripts] = useState(false)

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && !props.saving) {
      void props.onDecline()
    }
  }

  return (
    <Dialog open={props.open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <div className="flex items-center justify-center gap-2 sm:justify-start">
            <ShieldCheck aria-hidden="true" className="size-5 text-accent-300" />
            <DialogTitle>Help Improve D20 Adventures</DialogTitle>
          </div>
          <DialogDescription className="pt-1 font-sans text-sm leading-relaxed text-white/75">
            Solo play runs locally on your computer and never requires an account. If you&apos;d like to help us catch bugs and improve the AI Game Master, you can opt in below. Both options are <strong className="text-white">off by default</strong> and completely optional.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-1">
          <div className="rounded-lg border border-white/15 bg-white/[0.04] p-4">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0 space-y-1">
                <p id="optin-stats-label" className="font-display text-base text-white">
                  Share gameplay statistics &amp; technical diagnostics
                </p>
                <p className="font-sans text-xs leading-relaxed text-white/70">
                  Sends random pseudonymous install/session IDs, app version, OS/arch, AI provider/model, adventures &amp; encounters reached, durations, round/action/roll counts, suggested vs. custom action counts, playback &amp; graphics settings, GM response times, and sanitized technical errors (WebAssembly, WebGL, asset loading, crashes).
                </p>
                <p className="font-sans text-3xs text-white/50">
                  Never collects API keys, credentials, auth tokens, raw prompts, environment variables, private file paths, or complete saved games.
                </p>
              </div>
              <Switch
                checked={stats}
                onCheckedChange={setStats}
                disabled={props.saving}
                aria-labelledby="optin-stats-label"
                className="mt-1 shrink-0"
              />
            </div>
          </div>

          <div className="rounded-lg border border-white/15 bg-white/[0.04] p-4">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0 space-y-1">
                <p id="optin-transcripts-label" className="font-display text-base text-white">
                  Share adventure transcripts to help improve the AI GM
                </p>
                <p className="font-sans text-xs leading-relaxed text-white/70">
                  Independent permission for <strong className="text-white">solo desktop sessions only</strong>. Shares structured story beats (your actions, GM narration, NPC dialogue, dice rolls, mechanical outcomes, encounter transitions, and timing) so maintainers can review GM quality.
                </p>
                <p className="font-sans text-3xs leading-relaxed text-accent-200/90">
                  Transcripts are not anonymous: your written player actions may contain personal information. Multiplayer games and other players&apos; private content are excluded. Transcripts are not automatically sent to external AI providers.
                </p>
              </div>
              <Switch
                checked={transcripts}
                onCheckedChange={setTranscripts}
                disabled={props.saving}
                aria-labelledby="optin-transcripts-label"
                className="mt-1 shrink-0"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 px-1 font-sans text-3xs text-white/55">
            <span>Change or turn off anytime in Settings, or delete previously shared data with one click.</span>
            <Button
              variant="plain"
              type="button"
              onClick={() => void openSite("/privacy")}
              className="inline-flex items-center gap-1 text-accent-300 underline underline-offset-2 hover:text-accent-200"
            >
              Privacy Policy
              <ExternalLink aria-hidden="true" className="size-3" />
            </Button>
          </div>
        </div>

        <DialogFooter className="pt-1 sm:items-center">
          <Button
            variant="ghost"
            size="sm"
            type="button"
            disabled={props.saving}
            className="sm:mr-auto"
            onClick={() => void props.onDecline()}
          >
            No thanks
          </Button>
          <Button
            variant="primary"
            size="sm"
            type="button"
            loading={props.saving}
            loadingLabel="Saving…"
            onClick={() => void props.onSave({ statsAndDiagnostics: stats, transcripts })}
          >
            {stats || transcripts ? "Save & share selected" : "Continue without sharing"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
