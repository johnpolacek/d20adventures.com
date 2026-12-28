// Icons drawn for the game rather than taken from a set. /ui shows them with the rest, under Shared.

import { D20_EDGES } from "./d20-edges"

/** A locked adventure's padlock, set inline before its words. */
export function LockIcon({ className = "-mt-0.5 mr-1.5 inline h-3 w-3" }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" className={`fill-current ${className}`}>
      <path d="M4 7V5a4 4 0 1 1 8 0v2h.5A1.5 1.5 0 0 1 14 8.5v5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 13.5v-5A1.5 1.5 0 0 1 3.5 7H4Zm2 0h4V5a2 2 0 1 0-4 0v2Z" />
    </svg>
  )
}

/** A twenty-sided die in lines one pixel wide at any size, its inner edges fainter. Beside the title of the Stage HUD it goes Home. */
export function D20Icon({ className = "h-[22px] w-[22px]" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path data-d20="facets" d={D20_EDGES.flat.facets} vectorEffect="non-scaling-stroke" opacity="0.5" />
      <path data-d20="rim" d={D20_EDGES.flat.rim} vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

/** A faceted twenty-sided die badge with a rolled number centered on its front triangular face. */
export function D20RollIcon({ value, className = "size-9" }: { value?: number | string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <polygon points="12,2.2 20.49,7.1 20.49,16.9 12,21.8 3.51,16.9 3.51,7.1" fill="currentColor" fillOpacity="0.1" />
      <path data-d20="facets" d={D20_EDGES.flat.facets} stroke="currentColor" strokeWidth="0.9" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" opacity="0.38" />
      <path data-d20="rim" d={D20_EDGES.flat.rim} stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      {value !== undefined && (
        <text
          x="12"
          y="13.6"
          textAnchor="middle"
          fill="currentColor"
          fontSize="6.6"
          fontWeight="700"
          fontFamily="var(--font-mono, ui-monospace, monospace)"
        >
          {value}
        </text>
      )}
    </svg>
  )
}
