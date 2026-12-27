import { Tooltip as BaseTooltip, TooltipContent as BaseTooltipContent, TooltipTrigger } from "@ui-sdk/react/tooltip"
import type { ComponentProps, ReactElement, ReactNode } from "react"
import { cn } from "./utils"

const Tooltip = BaseTooltip

/** A small dark label over its trigger, in the stage's brass line and umber seat. */
export const tooltipClass = cn(
  "rounded-hud border border-brass/50 bg-panel text-white shadow-raised ring-2 ring-umber outline-hidden",
  "max-w-64 origin-(--transform-origin) px-2 py-1 font-sans text-xs transition-[opacity,scale] duration-[125ms] ease-snap data-instant:duration-0 data-starting-style:scale-95 data-starting-style:opacity-0 data-ending-style:scale-[.97] data-ending-style:opacity-0 data-ending-style:duration-100 motion-reduce:transition-opacity motion-reduce:data-starting-style:scale-100 motion-reduce:data-ending-style:scale-100"
)

function TooltipContent({ className, sideOffset = 6, ...props }: Omit<ComponentProps<typeof BaseTooltipContent>, "className" | "children"> & { className?: string; children?: ReactNode }) {
  return <BaseTooltipContent sideOffset={sideOffset} className={cn(tooltipClass, className)} {...props} />
}

/**
 * The common case in one part: `children` is the element to label, and `label` is the text. It replaces a `title`
 * attribute. The element keeps its own tag and props, rendered through the trigger.
 */
function Tip({ label, children, side }: { label: ReactNode; children: ReactElement; side?: ComponentProps<typeof BaseTooltipContent>["side"] }) {
  if (!label) return children
  return (
    <BaseTooltip>
      <TooltipTrigger render={children} />
      <TooltipContent side={side}>{label}</TooltipContent>
    </BaseTooltip>
  )
}

export { Tip, Tooltip, TooltipContent, TooltipTrigger }
