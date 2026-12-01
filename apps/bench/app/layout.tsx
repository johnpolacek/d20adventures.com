import { LedgerBar } from "@d20/ui/ledger/ledger-bar"
import { ledgerThemeScript } from "@d20/ui/ledger/theme"
import type { Metadata } from "next"
import { JetBrains_Mono, Literata, Rethink_Sans, Syne_Mono } from "next/font/google"
import localFont from "next/font/local"
import type { ReactNode } from "react"
import "./globals.css"

// The game site's faces (app/layout.tsx at the repo root): the re-kerned Cinzel display face, Literata to read,
// Rethink Sans for the interface, Syne Mono, and Ledger's plain mono for figures.
const rethinkSans = Rethink_Sans({ subsets: ["latin"], variable: "--font-rethink-sans" })
const literata = Literata({ subsets: ["latin"], variable: "--font-literata", style: ["normal", "italic"], axes: ["opsz"] })
const cinzel = localFont({ src: "../../../packages/ui/fonts/d20-display.woff2", variable: "--font-cinzel", display: "swap", weight: "400" })
const syne = Syne_Mono({ subsets: ["latin"], variable: "--font-syne-mono", display: "swap", weight: "400" })
const ledgerMono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-update-mono", weight: ["400", "500"], display: "swap" })

export const metadata: Metadata = {
  title: "D20 Bench: Independent Analysis of AI Game Masters",
  description: "Compare LLMs acting as RPG game masters across GM intelligence, time per task and cost per task.",
}

const TABLE = "0.0 0.02 0.05 0.085 0.123 0.165 0.209 0.255 0.304 0.354 0.406 0.46 0.515 0.571 0.629 0.688 0.748 0.81 0.872 1 1"

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${rethinkSans.variable} ${literata.variable} ${cinzel.variable} ${syne.variable} ${ledgerMono.variable}`} suppressHydrationWarning>
      <body className="min-h-screen font-serif antialiased">
        <script dangerouslySetInnerHTML={{ __html: ledgerThemeScript }} />
        {/* Deepens the die's pale edges: a curve that darkens its light tones, while its near-white ground goes to white so it still multiplies away on paper. */}
        <svg width="0" height="0" aria-hidden className="absolute">
          <filter id="b-die-ink" colorInterpolationFilters="sRGB">
            <feComponentTransfer>
              <feFuncR type="table" tableValues={TABLE} />
              <feFuncG type="table" tableValues={TABLE} />
              <feFuncB type="table" tableValues={TABLE} />
            </feComponentTransfer>
          </filter>
        </svg>
        <LedgerBar
          name={
            <>
              D20 B<span className="b-small-caps">ench</span>
            </>
          }
        />
        <main id="main">{children}</main>
        <footer className="b-foot">
          <nav>
            <a href="https://d20adventures.com">Play D20 Adventures</a>
            <a href="https://github.com/johnpolacek/d20adventures.com">The Tests Are Public</a>
          </nav>
        </footer>
      </body>
    </html>
  )
}
