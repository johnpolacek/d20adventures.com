// Icons drawn for the game rather than taken from a set. /ui shows them with the rest, under Shared.

/** A locked adventure's padlock, set inline before its words. */
export function LockIcon({ className = "-mt-0.5 mr-1.5 inline h-3 w-3" }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" className={`fill-current ${className}`}>
      <path d="M4 7V5a4 4 0 1 1 8 0v2h.5A1.5 1.5 0 0 1 14 8.5v5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 13.5v-5A1.5 1.5 0 0 1 3.5 7H4Zm2 0h4V5a2 2 0 1 0-4 0v2Z" />
    </svg>
  )
}

/** A twenty-sided die emblem with "20" in display type, beside the title of the Stage HUD, where it goes Home. A large one wants a finer `line`. */
export function D20Icon({ className = "h-[22px] w-[22px]", line = 1.7 }: { className?: string; line?: number }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <polygon points="12,2.2 20.4,7 20.4,17 12,21.8 3.6,17 3.6,7" strokeWidth={line} />
      <path d="M12 2.2v2.4M3.6 7l2.1 1.2M20.4 7l-2.1 1.2M3.6 17l2.1-1.2M20.4 17l-2.1-1.2M12 21.8v-2.4" strokeWidth={line * 0.62} opacity="0.42" />
      <text
        x="12"
        y="15.2"
        textAnchor="middle"
        fill="currentColor"
        stroke="none"
        fontSize="9.2"
        fontWeight="700"
        style={{ fontFamily: "var(--font-display), Georgia, serif", letterSpacing: "-0.03em" }}
      >
        20
      </text>
    </svg>
  )
}
