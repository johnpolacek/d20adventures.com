import { type ClassValue, clsx } from "clsx"
import type { AnimationEvent, CSSProperties } from "react"
import { extendTailwindMerge } from "tailwind-merge"

// `rounded-hud` is our own radius (components/theme.css). Untold, the merge keeps it beside the one it replaces.
const twMerge = extendTailwindMerge({ extend: { theme: { radius: ["hud"] } } })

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

const SMALL_WORDS = new Set(["a", "an", "and", "at", "by", "for", "from", "in", "into", "of", "on", "the", "to", "toward", "towards", "with"])

/** "the bushes at the treeline" reads "The Bushes at the Treeline". */
export function titleCase(text: string): string {
  return text
    .split(" ")
    .map((word, index) => {
      if (index > 0 && SMALL_WORDS.has(word.toLowerCase())) return word.toLowerCase()
      return word
        .split("-")
        .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : part))
        .join("-")
    })
    .join(" ")
}

const NAME_SUFFIX = /^(?:jr\.?|sr\.?|ii|iii|iv|v|phd|md|esq\.?)$/i
const graphemeSegmenter = typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : null

function firstGrapheme(word: string): string {
  if (!word) return ""
  if (graphemeSegmenter) {
    for (const seg of graphemeSegmenter.segment(word)) return seg.segment
  }
  return Array.from(word)[0] ?? ""
}

/** Grapheme-safe initials (1-2 chars) from a person or hero name: skips extra spaces and suffixes like Jr/III, uppercases letters, preserves emoji. */
export function initials(name: string | null | undefined, fallback = "?"): string {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean)
  if (!words.length) return fallback
  const core = words.length > 1 && NAME_SUFFIX.test(words[words.length - 1]) ? words.slice(0, -1) : words
  const first = firstGrapheme(core[0] ?? "")
  const last = core.length > 1 ? firstGrapheme(core[core.length - 1] ?? "") : ""
  const out = `${first}${last}`.toLocaleUpperCase()
  return out || fallback
}

/** First whitespace-separated word of a name, trimmed so leading spaces never return an empty string. */
export function firstWord(name: string | null | undefined, fallback = ""): string {
  const trimmed = (name ?? "").trim()
  if (!trimmed) return fallback
  return trimmed.split(/\s+/)[0] || fallback
}

/** Ref callback that catches images which already failed during SSR before React attached `onError`. */
export function onBrokenImage(onBroken: () => void) {
  return (el: HTMLImageElement | null) => {
    if (el && el.complete && el.naturalWidth === 0) onBroken()
  }
}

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
