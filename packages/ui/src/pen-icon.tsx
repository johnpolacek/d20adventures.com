import type { ReactElement, SVGProps } from "react"

// What every icon in pen-icons.tsx is: one path drawn by Ledger's pen on a 24 grid, in the colour of the words around
// it. It needs no stylesheet, so it draws the same in the game, in Ledger and in the desktop app.
export type PenIconProps = Omit<SVGProps<SVGSVGElement>, "children"> & { size?: number | string }
/** `d` is the drawing itself, for a canvas, which cannot hold a component. */
export type PenIcon = ((props: PenIconProps) => ReactElement) & { d: string }

/** An icon from its drawing. It is 24px unless `size` or a class says otherwise, and hidden from readers unless named. */
export function penIcon(d: string): PenIcon {
  function PenIcon({ size = 24, ...props }: PenIconProps) {
    const named = props["aria-label"] || props["aria-labelledby"] || props.role
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" overflow="visible" aria-hidden={named ? undefined : true} {...props}>
        <path d={d} />
      </svg>
    )
  }
  PenIcon.d = d
  return PenIcon
}
