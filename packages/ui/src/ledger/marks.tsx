import type { ReactNode } from "react"

// Line marks drawn on a 32x32 grid in currentColor, for Ledger plaques, charts, tiles and lists.
const Mark = ({ className, children }: { className?: string; children: ReactNode }) => (
  <svg
    className={className}
    viewBox="0 0 32 32"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinejoin="round"
    strokeLinecap="round"
    aria-hidden
  >
    {children}
  </svg>
)

export const DieMark = ({ className }: { className?: string }) => (
  <Mark className={className}>
    <path d="M16 3 27 9.5v13L16 29 5 22.5v-13Z" />
    <path d="M16 3v6.5M16 9.5 9 20.5h14Z M5 9.5l4 11M27 9.5l-4 11M9 20.5 5 22.5M23 20.5l4 2M9 20.5 16 29l7-8.5" />
  </Mark>
)

export const CoinMark = ({ className }: { className?: string }) => (
  <Mark className={className}>
    <ellipse cx="16" cy="8" rx="10" ry="3.5" />
    <path d="M6 8v5c0 2 4.5 3.5 10 3.5S26 15 26 13V8M6 13v5c0 2 4.5 3.5 10 3.5S26 20 26 18v-5M6 18v5c0 2 4.5 3.5 10 3.5S26 25 26 23v-5" />
  </Mark>
)

export const HourglassMark = ({ className }: { className?: string }) => (
  <Mark className={className}>
    <path d="M7 4h18M7 28h18M9 4c0 7 7 8 7 12s-7 5-7 12M23 4c0 7-7 8-7 12s7 5 7 12" />
    <path d="M12 25c1.5-2 2.5-3 4-3s2.5 1 4 3Z" />
  </Mark>
)

export const BookMark = ({ className }: { className?: string }) => (
  <Mark className={className}>
    <path d="M4 7c4-1.5 8-1.5 12 1 4-2.5 8-2.5 12-1v18c-4-1.5-8-1.5-12 1-4-2.5-8-2.5-12-1Z" />
    <path d="M16 8v18" />
  </Mark>
)

export const ScalesMark = ({ className }: { className?: string }) => (
  <Mark className={className}>
    <path d="M16 4v23M10 27h12M6 9h20M16 6.5 6 9M16 6.5 26 9" />
    <path d="M6 9 2.5 18h7Z M26 9l-3.5 9h7Z" />
    <path d="M2.5 18a3.5 3 0 0 0 7 0M22.5 18a3.5 3 0 0 0 7 0" />
  </Mark>
)

export const SwordsMark = ({ className }: { className?: string }) => (
  <Mark className={className}>
    <path d="M5 5l15 15M5 5h4l13 13M5 5v4l13 13" />
    <path d="M27 5 12 20M27 5h-4L10 18M27 5v4L14 22" />
    <path d="M17 21l6 6M21 25l-3 3M24 22l3-3M15 21l-6 6M11 25l3 3M8 22l-3-3" />
  </Mark>
)

export const WandMark = ({ className }: { className?: string }) => (
  <Mark className={className}>
    <path d="M5 27 19 13M17 11l4 4" />
    <path d="M23 3v4M23 11v4M17 9h4M25 9h4M8 6v3M6.5 7.5h3M26 20v3M24.5 21.5h3" />
  </Mark>
)

export const ShieldMark = ({ className }: { className?: string }) => (
  <Mark className={className}>
    <path d="M16 4 6 8v8c0 6.5 4.3 10.6 10 12.5 5.7-1.9 10-6 10-12.5V8Z" />
    <path d="M16 9v14M11 14h10" />
  </Mark>
)

// GitHub's own mark, filled rather than stroked, for links to the source.
export const GitHubMark = ({ size = 16, className }: { size?: number; className?: string }) => (
  <svg className={className} viewBox="0 0 16 16" width={size} height={size} fill="currentColor" aria-hidden="true">
    <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
  </svg>
)
