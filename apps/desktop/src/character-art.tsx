import {
  FIGURE_POLICY_META,
  type FigurePolicy,
  type HostFigureCapabilities,
  PORTRAIT_POLICIES,
  PORTRAIT_POLICY_META,
  PORTRAIT_REPAINT_CHOICES,
  type PortraitPolicy,
  policySupportedBy,
  portraitSupportedBy,
} from "@d20/gm-core/host/figures"
import { Button, buttonClassName, Option } from "@d20/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@d20/ui/dialog"
import { Input } from "@d20/ui/input"
import { siteLabel } from "@d20/ui/site"
import { type ComponentProps, type ReactNode, useState } from "react"

// One row of the host's Player Character Art: a name, its options, and what the chosen one does.
function Row(props: { label: string; meta?: string; summary: string; need?: string; after?: ReactNode; children: ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="font-sans text-xs text-white/80">{props.label}</span>
        {props.meta && <span className="font-sans text-2xs text-white/55">{props.meta}</span>}
      </div>
      <fieldset className="flex flex-wrap gap-1.5" aria-label={props.label}>
        {props.children}
      </fieldset>
      <p className="font-sans text-2xs text-white/55">{props.summary}</p>
      {props.need && <p className="font-sans text-2xs text-accent-200/80">{props.need}</p>}
      {props.after}
    </div>
  )
}

// What this machine lacks for the options it cannot make, said under them. Nothing until it has been probed.
function needs(caps?: HostFigureCapabilities | null) {
  if (!caps) return {}
  const blender = caps.blender.available
  const fal = caps.fal.configured
  return {
    portrait: caps.painter.available ? undefined : "Install Grok or Codex to paint guests' heroes.",
    figure:
      !blender && !fal
        ? "Install Blender and add a fal API key in Hosting for Fast Render and Game Ready."
        : !blender
          ? "Install Blender for Fast Render and Game Ready."
          : !fal
            ? "Add a fal API key for Fast Render and Game Ready. Get one at fal.ai/dashboard/keys."
            : undefined,
  }
}

// The fal key pasted where it is needed. It is kept on this device, and the options it opens unlock once saved.
function FalKeyForm(props: { onSave: (key: string) => Promise<void> }) {
  const [draft, setDraft] = useState("")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const save = async () => {
    const key = draft.trim()
    if (!key) return
    setSaving(true)
    setError(null)
    try {
      await props.onSave(key)
      setDraft("")
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(false)
    }
  }
  return (
    <form
      className="grid gap-1"
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <div className="flex items-center gap-2">
        <Input
          type="password"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Paste your fal API key"
          aria-label="fal API key"
          className="h-8 flex-1 text-xs"
        />
        <Button variant="primary" size="xs" type="submit" loading={saving} disabled={saving || !draft.trim()}>
          Save Key
        </Button>
      </div>
      <p className="font-sans text-2xs text-white/55">Kept only on this computer. It goes to fal to make figures, and to no one else, D20 Adventures included.</p>
      {error && <p className="font-sans text-2xs text-red-300">{error}</p>}
    </form>
  )
}

// A figure choice with its price, as "Fast Render (~$0.40)". Free choices carry no price.
const figureName = (p: FigurePolicy) => {
  const meta = FIGURE_POLICY_META[p]
  return meta.cost === "$0" ? meta.shortLabel : `${meta.shortLabel} (${meta.cost})`
}

const repaintSummary = (n: number) =>
  n === 0 ? "Each guest's hero is painted once, with no repaints." : `A guest may paint their hero again ${n === 1 ? "once" : `up to ${n} times`}. Each repaint uses your image credits.`

// What art guests' heroes get at a hosted table: a painted or stock portrait, how many repaints a guest may ask for,
// and how far 3D figures go. Options this machine cannot make are shown but disabled, with what it needs.
export function CharacterArtPicker(props: {
  portrait: PortraitPolicy
  repaints: number
  figure: FigurePolicy
  capabilities?: HostFigureCapabilities | null
  disabled?: boolean
  onPortrait: (policy: PortraitPolicy) => void
  onRepaints: (repaints: number) => void
  onFigure: (policy: FigurePolicy) => void
  // Saves a fal key from here, where Blender is installed and only the key is missing.
  onSaveFalKey?: (key: string) => Promise<void>
}) {
  const need = needs(props.capabilities)
  // Three figure choices: a shelf figure, recolored where Blender can, and two figures made from the description.
  const free: FigurePolicy = policySupportedBy("variant", props.capabilities) ? "variant" : "stock"
  const figures: FigurePolicy[] = [free, "lowpoly", "hi3d"]
  const isActive = (p: FigurePolicy) => (p === free ? props.figure === "stock" || props.figure === "variant" : props.figure === p)
  return (
    <div className="grid gap-4">
      <Row label="Portrait" summary={PORTRAIT_POLICY_META[props.portrait].summary} need={need.portrait}>
        {PORTRAIT_POLICIES.map((p) => {
          const supported = portraitSupportedBy(p, props.capabilities)
          return (
            <Option
              key={p}
              size="xs"
              active={props.portrait === p}
              aria-pressed={props.portrait === p}
              disabled={props.disabled || !supported}
              title={supported ? PORTRAIT_POLICY_META[p].summary : "Install Grok or Codex to paint guests' heroes."}
              className="px-2.5 py-1 font-sans text-2xs"
              onClick={() => props.onPortrait(p)}
            >
              {PORTRAIT_POLICY_META[p].shortLabel}
            </Option>
          )
        })}
      </Row>
      {props.portrait === "paint" && (
        <Row label="Repaints per Guest Hero" summary={repaintSummary(props.repaints)}>
          {PORTRAIT_REPAINT_CHOICES.map((n) => (
            <Option
              key={n}
              size="xs"
              active={props.repaints === n}
              aria-pressed={props.repaints === n}
              disabled={props.disabled}
              className="px-2.5 py-1 font-sans text-2xs"
              onClick={() => props.onRepaints(n)}
            >
              {n === 0 ? "None" : n}
            </Option>
          ))}
        </Row>
      )}
      <Row label="3D Figure" meta={FIGURE_POLICY_META[props.figure].cost === "$0" ? undefined : `${FIGURE_POLICY_META[props.figure].cost} per hero`} summary={FIGURE_POLICY_META[props.figure].summary}
        need={need.figure}
        after={props.onSaveFalKey && props.capabilities?.blender.available && !props.capabilities.fal.configured ? <FalKeyForm onSave={props.onSaveFalKey} /> : undefined}
      >
        {figures.map((p) => {
          const meta = FIGURE_POLICY_META[p]
          const supported = policySupportedBy(p, props.capabilities)
          return (
            <Option
              key={p}
              size="xs"
              active={isActive(p)}
              aria-pressed={isActive(p)}
              disabled={props.disabled || !supported}
              title={supported ? meta.summary : "Add a fal API key and Blender in Hosting to make 3D figures."}
              className="px-2.5 py-1 font-sans text-2xs"
              onClick={() => props.onFigure(p)}
            >
              {figureName(p)}
            </Option>
          )
        })}
      </Row>
    </div>
  )
}

// Player Character Art in one line, for a bar with no room for the picker: what is chosen and what a hero costs, on a
// button that opens the picker in a dialog. The choices are kept per device, so most hosts set them once.
export function CharacterArtButton(props: ComponentProps<typeof CharacterArtPicker>) {
  const figure = FIGURE_POLICY_META[props.figure]
  return (
    <div className="flex items-center gap-3">
      <span className={siteLabel}>Custom PC Art</span>
      <Dialog>
        <DialogTrigger aria-label="Player Character Art" disabled={props.disabled} className={buttonClassName("outline", "sm", "h-auto gap-2 py-2 text-base shadow-none")}>
          {PORTRAIT_POLICY_META[props.portrait].shortLabel} · {figure.shortLabel}
          {figure.cost !== "$0" && <span className="text-sm text-white/60">{figure.cost}</span>}
        </DialogTrigger>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Player Character Art</DialogTitle>
            <DialogDescription>What your guests’ heroes look like at this table.</DialogDescription>
          </DialogHeader>
          <CharacterArtPicker {...props} />
        </DialogContent>
      </Dialog>
    </div>
  )
}
