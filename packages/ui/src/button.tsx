import { Button as BaseButton } from "@ui-sdk/react/button"
import { Loader2, Sparkles } from "./pen-icons"
import type { ComponentProps, CSSProperties, ReactNode } from "react"
import { emboss } from "./graphics/styles"
import { D20Icon } from "./icons"
import { textShadow } from "./typography/styles"
import { cn } from "./utils"

// One button, in a rank of looks. Pick the lowest rank that reads.
//   epic         the one call of a screen: start, continue, sign in
//   d20          an epic that throws a die: roll, reroll. It brings its own D20, in a circle over its left end.
//   ring         the second choice beside an epic: the epic's pill and caps, drawn as an empty ring
//   caps         the third, beside an epic: back, cancel, later, as display caps on a hairline
//   primary      the main action of a panel or form, and the default
//   ai           anything the player clicks to have AI make something: generate, suggest, paint. It brings its own
//                sparkles, which spin into a loader while `loading`.
// Buttons in a row take the family of the one that leads it: an epic leads ring and caps, a primary leads
// outline and ghost.
//   outline      a secondary action, or one choice among several (with `active`)
//   ghost        a quiet action: back, cancel, later
//   destructive  delete, leave, ban
//   emboss       the nav's sign-in and sign-up
//   plain        no look at all, for a control with one of its own, like a stage card or a map pin
// A button never changes width while its action runs. It takes `loading` and a short `loadingLabel` ("Saving…"),
// shown centred in the room of its resting label. Its children are not swapped by hand.
export type ButtonVariant = "epic" | "d20" | "ring" | "caps" | "primary" | "ai" | "outline" | "ghost" | "destructive" | "emboss" | "plain"
export type ButtonSize = "xs" | "sm" | "default" | "lg" | "icon"

export type ButtonProps = Omit<ComponentProps<typeof BaseButton>, "className" | "style" | "children"> & {
  variant?: ButtonVariant
  size?: ButtonSize
  /** Chosen, for a button that is one choice among several. */
  active?: boolean
  /** Working. With a `loadingLabel` the button shows that in place of its label. An `ai` button's sparkles also turn to a spinner and its face shimmers. */
  loading?: boolean
  /** A short label for while it works: "Saving…". It is centred in the room of the resting label, so the button keeps its width. */
  loadingLabel?: ReactNode
  className?: string
  style?: CSSProperties
  children?: ReactNode
}

// Disabled keeps its colour, dimmed and desaturated, so it reads as not yet rather than broken.
const disabled =
  "disabled:cursor-not-allowed disabled:opacity-60 disabled:saturate-[.7] data-disabled:pointer-events-none data-disabled:opacity-60 data-disabled:saturate-[.7]"
const base = cn(
  "inline-flex select-none items-center justify-center gap-1.5 transition-[scale,color,background-color,border-color,opacity,filter,box-shadow] duration-150 ease-snap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400/70",
  disabled
)

// The plain controls: one face, one border, one press.
const control = "rounded-md border-2 font-sans font-medium leading-tight not-disabled:active:scale-[0.97]"

const epicLook =
  "duration-200 ease-snap not-disabled:active:duration-100 rounded-full border-[rgba(0,0,0,.66)] bg-action-600 tex-buried font-display font-bold tracking-label text-action-50 brightness-110 saturate-[1.2] scale-105 not-disabled:hover:scale-110 not-disabled:hover:text-white not-disabled:active:scale-100"

const looks: Record<Exclude<ButtonVariant, "plain">, string> = {
  // Snappy ease-out hover and instant press feedback, staying under 300ms.
  epic: epicLook,
  d20: cn("relative", epicLook),
  ring: "rounded-full border-2 border-action-200/35 bg-black/30 font-display font-bold uppercase tracking-label text-action-50 shadow-[0_0_0_3px_rgba(0,0,0,.55)] not-disabled:hover:border-action-200/70 not-disabled:hover:bg-action-950/60 not-disabled:hover:text-white not-disabled:active:scale-[0.97]",
  caps: "rounded-sm font-display font-bold uppercase tracking-label text-action-100/80 underline decoration-action-200/30 decoration-1 underline-offset-[6px] not-disabled:hover:text-white not-disabled:hover:decoration-accent-300 not-disabled:active:scale-[0.97]",
  primary: cn(control, "stage-stone font-display font-bold"),
  ai: "rounded-md border font-sans font-medium leading-tight not-disabled:active:scale-[0.97] stage-ai",
  outline: cn(control, "border-action-200/20 bg-action-950/70 text-action-50 not-disabled:hover:border-action-200/35 not-disabled:hover:bg-action-950/90 not-disabled:hover:text-white"),
  ghost: cn(control, "border-transparent bg-transparent text-action-50/80 not-disabled:hover:bg-white/5 not-disabled:hover:text-white"),
  destructive: cn(control, "border-red-400/50 bg-red-950/70 text-red-100 not-disabled:hover:border-red-400/80 not-disabled:hover:bg-red-800/80 not-disabled:hover:text-white"),
  emboss: emboss.className,
}

// The chosen state of a choice, in the primary colour of selection.
const chosen: Partial<Record<ButtonVariant, string>> = {
  outline: "border-primary-400 bg-primary-600 text-white not-disabled:hover:border-primary-300 not-disabled:hover:bg-primary-600",
  ghost: "bg-white/10 text-white",
}

const controlSizes: Record<ButtonSize, string> = {
  xs: "min-h-7 px-2.5 py-0.5 text-xs",
  sm: "min-h-8 px-3 py-1 text-sm",
  default: "min-h-9 px-4 py-1.5 text-sm",
  lg: "min-h-11 px-6 py-2 text-base",
  icon: "size-9 p-0",
}

const epicSizes: Record<ButtonSize, string> = {
  xs: "border-2 px-4 py-1 text-xs",
  sm: "border-[3px] px-6 py-2 text-sm",
  default: "border-4 px-8 py-3 text-base",
  lg: "border-4 px-10 py-4 text-lg",
  icon: "border-2 size-10 p-0",
}

// The epic's sizes, with room on the left for the die.
const d20Sizes: Record<ButtonSize, string> = {
  xs: "border-2 py-1 pr-4 pl-9 text-xs",
  sm: "border-[3px] py-2 pr-6 pl-13 text-sm",
  default: "border-4 py-3 pr-8 pl-17 text-base",
  lg: "border-4 py-4 pr-10 pl-21 text-lg",
  icon: "border-2 size-10 p-0",
}

// A step below the epic: the ring sits a little shorter, and caps shorter again.
const ringSizes: Record<ButtonSize, string> = {
  xs: "px-3.5 py-1 text-[11px]",
  sm: "px-5 py-1.5 text-xs",
  default: "px-7 py-3 text-sm",
  lg: "px-9 py-3.5 text-base",
  icon: "size-10 p-0",
}

const capsSizes: Record<ButtonSize, string> = {
  xs: "px-1.5 py-1 text-[11px]",
  sm: "px-2 py-1.5 text-xs",
  default: "px-3 py-2 text-sm",
  lg: "px-4 py-2.5 text-base",
  icon: "size-9 p-0 no-underline",
}

export const epicButtonStyle = {
  ...textShadow,
  boxShadow: "-4px -8px 0px 0px #0006 inset, 4px 4px 0px 0px #FFF7 inset, -4px -8px 36px 0px rgba(0,0,0,.5) inset, -3px -3px 6px 1px rgba(255,255,255,0.5) inset",
}
// The full bevel and outline at two thirds, so a small button reads like a big one shrunk down.
export const epicReducedButtonStyle = {
  textShadow: Array(6).fill("0 0 1.3px #000").join(", "),
  boxShadow: "-2.6px -5.3px 0px 0px #0006 inset, 2.6px 2.6px 0px 0px #FFF7 inset, -2.6px -5.3px 24px 0px rgba(0,0,0,.5) inset, -2px -2px 4px 0.7px rgba(255,255,255,0.5) inset",
}
// The smallest epic button's bevel is half as deep, so the shine along its top stays thin.
export const epicSmallButtonStyle = {
  ...textShadow,
  boxShadow: "-2px -4px 0px 0px #0006 inset, 2px 2px 0px 0px #FFF7 inset, -2px -4px 18px 0px rgba(0,0,0,.5) inset, -2px -2px 4px 0px rgba(255,255,255,0.5) inset",
}

/** The class names of a button, for an element that only looks like one. */
export function buttonClassName(variant: ButtonVariant = "primary", size?: ButtonSize, className?: string, active?: boolean) {
  if (variant === "plain") return cn(size && controlSizes[size], className)
  const sizes = variant === "epic" ? epicSizes : variant === "d20" ? d20Sizes : variant === "ring" ? ringSizes : variant === "caps" ? capsSizes : variant === "emboss" ? undefined : controlSizes
  return cn(base, looks[variant], sizes?.[size ?? "default"], active && chosen[variant], className)
}

/** The inline style of a button, for an element that only looks like one. */
export function buttonStyle(variant: ButtonVariant = "primary", size?: ButtonSize): CSSProperties | undefined {
  if (variant === "epic" || variant === "d20") return size === "xs" || size === "icon" ? epicSmallButtonStyle : size === "sm" ? epicReducedButtonStyle : epicButtonStyle
  if (variant === "emboss") return emboss.style
  if (variant === "ring" || variant === "caps") return textShadow
  return undefined
}

// The `ai` button's mark, sized to its text.
function AiMark({ loading, size }: { loading?: boolean; size?: ButtonSize }) {
  const cls = cn("shrink-0", size === "xs" || size === "sm" ? "size-3.5" : "size-4", loading && "animate-spin")
  return loading ? <Loader2 aria-hidden="true" className={cls} /> : <Sparkles aria-hidden="true" className={cls} />
}

// The `d20` button's die. Its circle shares the centre of the button's left end and is scaled past it, so no button shows around it.
function D20Mark() {
  return (
    <span aria-hidden="true" className="absolute inset-y-0 left-0 flex aspect-square scale-[1.35] items-center justify-center rounded-full border border-action-200/60 bg-action-950 shadow-[inset_0_1px_5px_#000,0_1px_4px_#000a]">
      <D20Icon className="size-3/4" />
    </span>
  )
}

/**
 * A label and the short one it gives way to while its action runs, laid in one cell: the wider of the two sets the
 * width, so neither moves what is around it. Only one is seen, and read out, at a time. A button does this itself with
 * `loadingLabel`. This is for a control that is not one: a menu item, a file input's face.
 */
export function Steady({ busy, label, children }: { busy?: boolean; label: ReactNode; children?: ReactNode }) {
  const cell = "col-start-1 row-start-1 inline-flex items-center justify-center gap-[inherit]"
  return (
    <span className="inline-grid place-items-center gap-[inherit]">
      <span className={cn(cell, busy && "invisible")}>{children}</span>
      <span className={cn(cell, !busy && "invisible")}>{label}</span>
    </span>
  )
}

export function Button({ variant = "primary", size, active, loading, loadingLabel, className, style, children, ...props }: ButtonProps) {
  const ai = variant === "ai"
  return (
    <BaseButton
      aria-busy={loading || undefined}
      {...props}
      data-loading={ai && loading ? "true" : undefined}
      className={buttonClassName(variant, size, className, active)}
      style={style ?? buttonStyle(variant, size)}
    >
      {ai && <AiMark loading={loading} size={size} />}
      {variant === "d20" && <D20Mark />}
      {loadingLabel === undefined ? (
        children
      ) : (
        <Steady busy={loading} label={loadingLabel}>
          {children}
        </Steady>
      )}
    </BaseButton>
  )
}

/** One choice among several: the outline button, filled with the selection colour when chosen. */
export function Option({ active, size = "sm", ...rest }: Omit<ButtonProps, "variant">) {
  return <Button variant="outline" type="button" size={size} active={active} {...rest} />
}
