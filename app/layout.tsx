import type { Metadata, Viewport } from "next"
import { JetBrains_Mono, Literata, Rethink_Sans, Syne_Mono } from "next/font/google"
import localFont from "next/font/local"
import { Toaster } from "@d20/ui/toast"
import SiteFooter from "@/components/layout/footer"
import Header from "@/components/layout/header"
import { PageTransition } from "@/components/layout/page-transition"
import { ServiceWorker } from "@/components/layout/service-worker"
import { SITE_URL, siteConfig } from "@/lib/config"
import { textures } from "@/lib/served"
import { ledgerThemeScript } from "@d20/ui/ledger/theme"
import { cn } from "@/lib/utils"
import "./globals.css"
import { Providers } from "./providers"

const rethinkSans = Rethink_Sans({
  subsets: ["latin"],
  variable: "--font-rethink-sans",
})

// The body and narration face. Its optical sizes keep small text sturdy on black.
const literata = Literata({
  subsets: ["latin"],
  variable: "--font-literata",
  style: ["normal", "italic"],
  axes: ["opsz"],
})

// The display face is Cinzel Decorative, re-kerned by scripts/display-font.py. The desktop app loads the same file.
const cinzel = localFont({
  src: "../packages/ui/fonts/d20-display.woff2",
  variable: "--font-cinzel",
  display: "swap",
  weight: "400",
})

const syne = Syne_Mono({
  subsets: ["latin"],
  variable: "--font-syne-mono",
  display: "swap",
  weight: "400",
})

// Ledger sets prompts and figures in a plain mono, not the display mono. Only pages in Ledger use it, so it is not preloaded.
const ledgerMono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-update-mono", weight: ["400", "500"], display: "swap", preload: false })

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  // Each page names itself as the one true address, without its query string.
  alternates: { canonical: "./" },
  title: siteConfig.title,
  description: siteConfig.description,
  icons: {
    // The desktop app's die, cut from its tile (lab/favicon-designs). Apple's icon keeps a tile, since iOS fills
    // transparency with black.
    icon: [
      { url: "/images/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/images/favicon.png", sizes: "192x192", type: "image/png" },
    ],
    apple: "/images/apple-touch-icon.png",
  },
  // Installed from Safari (Add to Dock, Add to Home Screen), the site opens in its own window. app/manifest.ts does
  // the same for Chrome.
  appleWebApp: { capable: true, title: "D20", statusBarStyle: "black" },
  openGraph: {
    title: siteConfig.title,
    description: siteConfig.description,
    images: [
      {
        url: siteConfig.shareImage,
        width: 1200,
        height: 630,
        alt: `${siteConfig.title}: a free, open source 5E RPG with an AI Game Master`,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: siteConfig.title,
    description: siteConfig.description,
    images: [siteConfig.shareImage],
  },
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: "#000000",
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const currentYear = new Date().getFullYear()

  return (
    // The script below sets the Updates pages' light or dark look on <html> before React takes over, hence the suppression.
    <html lang="en" data-scroll-behavior="smooth" className={`${rethinkSans.variable} ${literata.variable} ${cinzel.variable} ${syne.variable} ${ledgerMono.variable}`} style={textures} suppressHydrationWarning>
      <body className={cn("min-h-dvh bg-black text-white font-serif antialiased")}>
        <script dangerouslySetInnerHTML={{ __html: ledgerThemeScript }} />
        <Providers>
          <div className="relative flex min-h-dvh flex-col">
            <a
              href="#main"
              className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[9999] focus:rounded-md focus:bg-black focus:px-4 focus:py-2 focus:font-sans focus:text-sm focus:text-white focus:outline-none focus:ring-2 focus:ring-primary-400"
            >
              Skip to Content
            </a>
            <Header />
            <main id="main" tabIndex={-1} className="flex-1 focus:outline-none">
              <PageTransition>{children}</PageTransition>
            </main>
            <SiteFooter currentYear={currentYear} />
          </div>
          <Toaster />
          <ServiceWorker />
        </Providers>
      </body>
    </html>
  )
}
