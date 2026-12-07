import { type ClassValue, clsx } from "clsx"
import type { AnimationEvent, CSSProperties } from "react"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** What a Presence hands the part it wraps with `asChild`: its motion's class, its stagger, and the end of its exit. */
export type MotionProps = { className?: string; style?: CSSProperties; onAnimationEnd?: (e: AnimationEvent<HTMLElement>) => void }

/** A part's class names with its own entrance. A Presence around the part hands it a motion of its own, and that one is kept instead. */
export function entrance(enter: string, className?: string) {
  return className && /(?:^|\s)(?:enter|exit)-/.test(className) ? className : cn(enter, className)
}

/** The style that makes a part with an `enter-*` class wait its turn in a row or list. */
export const staggered = (index: number) => ({ "--i": Math.min(index, 8) }) as CSSProperties

/** A derived stat's parts written in one line for a tooltip: "Chain Mail 16 + Shield 2 + Defense 1", or "Dexterity +3 + Proficiency 2". */
export function formatStatParts(parts: readonly { from: string; value: number }[] | undefined, signedFirst = false): string {
  if (!parts?.length) return ""
  const [first, ...rest] = parts
  const head = signedFirst ? `${first.from} ${first.value >= 0 ? `+${first.value}` : `−${-first.value}`}` : `${first.from} ${first.value}`
  return rest.reduce((text, part) => {
    const sign = part.value < 0 ? "−" : "+"
    const abs = Math.abs(part.value)
    const shown = part.value > 0 && part.from.endsWith(` +${abs}`) ? part.from : `${part.from} ${abs}`
    return `${text} ${sign} ${shown}`
  }, head)
}
