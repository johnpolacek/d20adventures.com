import type { MetadataRoute } from "next"
import { siteConfig } from "@/lib/config"

// Lets a player install the site as an app: Add to Dock in Safari, Install in Chrome, Add to Home Screen on a phone.
// public/sw.js keeps the stage's art on disk, so a guest's second game loads its sets and figures from there.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: siteConfig.title,
    short_name: "D20",
    description: siteConfig.description,
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#000000",
    theme_color: "#000000",
    icons: [
      { src: "/images/favicon.png", sizes: "192x192", type: "image/png" },
      { src: "/images/app-icon.png", sizes: "512x512", type: "image/png" },
    ],
  }
}
