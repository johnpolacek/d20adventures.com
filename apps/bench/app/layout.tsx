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

const title = "D20 Bench · Independent Analysis of AI Game Masters"
const description = "Compare LLMs running the real D20 Adventures 5E engine and adventures across storytelling, combat, spellcasting, 5E rules, and knowing when to say no."
// The share card is the home page's title on its paper, drawn once to a still picture.
const card = { url: "/images/share.jpg", width: 1200, height: 630, alt: "D20 Bench · Independent Analysis of AI Game Masters" }

export const metadata: Metadata = {
  metadataBase: new URL("https://d20bench.com"),
  title: { default: title, template: "D20 Bench · %s" },
  description,
  icons: {
    // The game's die washed to sepia, like the one in the lockup. Apple's keeps the paper behind it, since iOS fills
    // transparency with black.
    icon: [
      { url: "/images/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/images/favicon.png", sizes: "192x192", type: "image/png" },
    ],
    apple: "/images/apple-touch-icon.png",
  },
  openGraph: { title, description, siteName: "D20 Bench", type: "website", images: [card] },
  twitter: { card: "summary_large_image", title, description, images: [card.url] },
}

const TABLE = "0.0 0.02 0.05 0.085 0.123 0.165 0.209 0.255 0.304 0.354 0.406 0.46 0.515 0.571 0.629 0.688 0.748 0.81 0.872 1 1"

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-scroll-behavior="smooth" className={`${rethinkSans.variable} ${literata.variable} ${cinzel.variable} ${syne.variable} ${ledgerMono.variable}`} suppressHydrationWarning>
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
        <main id="main">{children}</main>
      </body>
    </html>
  )
}
