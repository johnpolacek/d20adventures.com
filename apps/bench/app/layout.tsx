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
  title: "D20 Bench",
  description: "How well each AI runs D20 Adventures as its game master, scored by the game’s own tests.",
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${rethinkSans.variable} ${literata.variable} ${cinzel.variable} ${syne.variable} ${ledgerMono.variable}`} suppressHydrationWarning>
      <body className="min-h-screen font-serif antialiased">
        <script dangerouslySetInnerHTML={{ __html: ledgerThemeScript }} />
        <LedgerBar name="D20 Bench" />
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
