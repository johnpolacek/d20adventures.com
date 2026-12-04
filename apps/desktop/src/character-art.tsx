import {
  FIGURE_POLICIES,
  FIGURE_POLICY_META,
  type FigurePolicy,
  type HostFigureCapabilities,
  PORTRAIT_POLICIES,
  PORTRAIT_POLICY_META,
  type PortraitPolicy,
  policySupportedBy,
  portraitSupportedBy,
} from "@d20/gm-core/host/figures"
import { Option } from "@d20/ui/button"
import type { ReactNode } from "react"

// One row of the host's Player Character Art: a name, its options, and what the chosen one does.
function Row(props: { label: string; meta?: string; summary: string; children: ReactNode }) {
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
    </div>
  )
}

// What art guests' heroes get at a hosted table: a painted or stock portrait, and how far 3D figures go. Options this
// machine cannot make are shown but disabled, with what it needs.
export function CharacterArtPicker(props: {
  portrait: PortraitPolicy
  figure: FigurePolicy
  capabilities?: HostFigureCapabilities | null
  disabled?: boolean
  onPortrait: (policy: PortraitPolicy) => void
  onFigure: (policy: FigurePolicy) => void
}) {
  return (
    <div className="grid gap-4">
      <Row label="Portrait" summary={PORTRAIT_POLICY_META[props.portrait].summary}>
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
      <Row label="3D Figure" meta={FIGURE_POLICY_META[props.figure].cost} summary={FIGURE_POLICY_META[props.figure].summary}>
        {FIGURE_POLICIES.map((p) => {
          const meta = FIGURE_POLICY_META[p]
          const supported = policySupportedBy(p, props.capabilities)
          return (
            <Option
              key={p}
              size="xs"
              active={props.figure === p}
              aria-pressed={props.figure === p}
              disabled={props.disabled || !supported}
              title={
                supported
                  ? `${meta.label} (${meta.cost}). ${meta.summary}`
                  : meta.needs === "blender"
                    ? "Install Blender in Hosting to allow free 3D variants."
                    : "Add a fal.ai key and Blender in Hosting to allow custom 3D sculpts."
              }
              className="px-2.5 py-1 font-sans text-2xs"
              onClick={() => props.onFigure(p)}
            >
              {meta.shortLabel}
            </Option>
          )
        })}
      </Row>
    </div>
  )
}
