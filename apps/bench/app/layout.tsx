import type { Metadata } from "next"
import { Literata } from "next/font/google"
import type { ReactNode } from "react"
import "./globals.css"

const literata = Literata({ subsets: ["latin"], variable: "--font-literata", display: "swap" })

export const metadata: Metadata = {
  title: "D20 Bench",
  description: "How well each AI runs D20 Adventures as its game master, scored by the game's own tests.",
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={literata.variable}>
      <body>{children}</body>
    </html>
  )
}
