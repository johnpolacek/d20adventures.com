// Line marks for the chart titles, drawn in the text's color.
const Mark = ({ children }: { children: React.ReactNode }) => (
  <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round">
    {children}
  </svg>
)

export const DieMark = () => (
  <Mark>
    <path d="M16 3 27 9.5v13L16 29 5 22.5v-13Z" />
    <path d="M16 3v6.5M16 9.5 9 20.5h14Z M5 9.5l4 11M27 9.5l-4 11M9 20.5 5 22.5M23 20.5l4 2M9 20.5 16 29l7-8.5" />
  </Mark>
)

export const CoinMark = () => (
  <Mark>
    <ellipse cx="16" cy="8" rx="10" ry="3.5" />
    <path d="M6 8v5c0 2 4.5 3.5 10 3.5S26 15 26 13V8M6 13v5c0 2 4.5 3.5 10 3.5S26 20 26 18v-5M6 18v5c0 2 4.5 3.5 10 3.5S26 25 26 23v-5" />
  </Mark>
)

export const HourglassMark = () => (
  <Mark>
    <path d="M7 4h18M7 28h18M9 4c0 7 7 8 7 12s-7 5-7 12M23 4c0 7-7 8-7 12s7 5 7 12" />
    <path d="M12 25c1.5-2 2.5-3 4-3s2.5 1 4 3Z" />
  </Mark>
)
