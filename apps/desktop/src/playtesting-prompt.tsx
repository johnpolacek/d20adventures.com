import { Button } from "@d20/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@d20/ui/dialog"
import { ShieldCheck } from "@d20/ui/pen-icons"
import { Switch } from "@d20/ui/switch"
import { useState } from "react"
import { openSite } from "./bridge"

export function PlaytestingOptInDialog(props: {
  open: boolean
  saving?: boolean
  onSave: (prefs: { statsAndDiagnostics: boolean; transcripts: boolean }) => Promise<void>
  onDecline: () => Promise<void>
}) {
  const [stats, setStats] = useState(true)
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
            Share play data to help us fix bugs and improve the GM. Never keys or files. Change anytime in Settings.{" "}
            <Button variant="plain" type="button" onClick={() => void openSite("/privacy")} className="inline text-accent-300 underline underline-offset-2 hover:text-accent-200">
              Privacy
            </Button>
          </DialogDescription>
        </DialogHeader>

        <div className="divide-y divide-white/10 rounded-lg border border-white/15 bg-white/[0.04]">
          <OptInRow id="optin-stats-label" label="Gameplay Stats & Errors" checked={stats} onChange={setStats} disabled={props.saving} />
          <OptInRow id="optin-transcripts-label" label="Solo Adventure Transcripts" checked={transcripts} onChange={setTranscripts} disabled={props.saving} />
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
            Not Now
          </Button>
          <Button
            variant="primary"
            size="sm"
            type="button"
            loading={props.saving}
            loadingLabel="Saving…"
            onClick={() => void props.onSave({ statsAndDiagnostics: stats, transcripts })}
          >
            {stats || transcripts ? "Share" : "Continue"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function OptInRow(props: { id: string; label: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4 px-4 py-3">
      <p id={props.id} className="font-sans text-sm text-white">
        {props.label}
      </p>
      <Switch checked={props.checked} onCheckedChange={props.onChange} disabled={props.disabled} aria-labelledby={props.id} className="shrink-0" />
    </div>
  )
}
