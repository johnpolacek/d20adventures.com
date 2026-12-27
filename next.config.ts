import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  transpilePackages: ["@d20/gm-core", "@d20/srd", "@d20/ui"],
  // A phone on the same Wi-Fi opens the dev site at the laptop's address, such as http://192.168.1.20:3000.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*"],
  // Wiki adventures are read from dynamic filesystem paths at runtime, which
  // Next.js cannot discover through static output-file tracing on its own.
  outputFileTracingIncludes: {
    "/*": ["./content/settings/realm-of-myr/**/*"],
    "/api/desktop/install": ["./public/install.sh", "./public/install.ps1"],
  },
  // Studio and dev helpers call fs on process.cwd(), which otherwise pulls repo-wide
  // art, desktop, bench, lab, and static public folders into Vercel Serverless Functions.
  outputFileTracingExcludes: {
    "/*": [
      "./asset-library/characters/**/*",
      "./asset-library/comparisons/**/*",
      "./asset-library/moves/**/*",
      "./asset-library/pipeline/**/*",
      "./asset-library/props/**/*",
      "./asset-library/scorecards/**/*",
      "./apps/bench/**/*",
      "./apps/desktop/**/*",
      // A blanket build exclusion also drops next/dist/build/adapter and breaks Vercel startup.
      "./build/adventures/**/*",
      "./build/*.mp3",
      "./content/queue/**/*",
      "./design/**/*",
      "./lab/**/*",
      "./plans/**/*",
      "./public/**/*",
      "./scripts/**/*",
      "./.agents/**/*",
    ],
  },
  poweredByHeader: false,
  // Extend Next.js's built-in HTML-limited bots list with Bluesky Cardyb, Telegram, Mastodon, and Meta's newer
  // crawler so async generateMetadata always lands in <head> rather than streaming into <body>.
  htmlLimitedBots:
    /[\w-]+-Google|Google-[\w-]+|Chrome-Lighthouse|Slurp|DuckDuckBot|baiduspider|yandex|sogou|bitlybot|tumblr|vkShare|quora link preview|redditbot|ia_archiver|Bingbot|BingPreview|applebot|facebookexternalhit|facebookcatalog|meta-externalagent|Twitterbot|LinkedInBot|Slackbot|Discordbot|WhatsApp|SkypeUriPreview|Yeti|googleweblight|Bluesky|Cardyb|TelegramBot|Mastodon|Signal|Embedly|Iframely/i,
  // Security headers on every response. No other site may frame these pages, a browser keeps to the type a file
  // is sent as, other sites see only the origin in Referer, and the site asks for no camera
  // or location. The microphone is for speaking a move, on our own pages only.
  // Vercel sends Strict-Transport-Security itself. A full Content-Security-Policy would also need Clerk's, Convex's and the bucket's origins kept current.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: "frame-ancestors 'self'; base-uri 'self'; object-src 'none'" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=()" },
        ],
      },
      // The service worker is always fetched fresh, so a new one reaches players on their next visit.
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }] },
    ]
  },
  async redirects() {
    return [
      { source: "/playtesters", destination: "/playtest", permanent: true },
      // Keep the guide at /assets. Shared scene and effect links open the live library.
      { source: "/assets", has: [{ type: "query", key: "env" }], destination: "/settings/realm-of-myr/assets", permanent: false },
      { source: "/assets", has: [{ type: "query", key: "tab", value: "effects" }], destination: "/settings/realm-of-myr/assets", permanent: false },
      { source: "/pipeline", destination: "/assets", permanent: true },
      { source: "/updates/2d-art-to-3d-rigged-animated-3d-figures", destination: "/updates/turn-your-character-art-into-animated-3d-figures-with-hi3d-and-blender", permanent: true },
    ]
  },
  // Deploys leave out stage art (.vercelignore), so it is served from the bucket. `pnpm stage:sync` uploads it.
  // Local files win when present, so dev serves public/ as before.
  async rewrites() {
    const cdn = process.env.CLOUDFRONT_DOMAIN
    // Route /install.sh and /install.ps1 before static public/ files so anonymous daily install counts work
    // while keeping public/install.sh and public/install.ps1 as the canonical GitHub-readable scripts.
    const beforeFiles = [
      { source: "/install.sh", destination: "/api/desktop/install?platform=unix" },
      { source: "/install.ps1", destination: "/api/desktop/install?platform=windows" },
    ]
    // In development a figure or prop is the workspace's own copy (asset-library/, not in git), so the one just
    // built is the one that plays. One that is not here is sent for from the bucket (app/dev/assets/file).
    const own =
      process.env.NODE_ENV === "development"
        ? [
            { source: "/asset-library/characters/:path*", destination: "/dev/assets/file/characters/:path*" },
            { source: "/asset-library/props/:path*", destination: "/dev/assets/file/props/:path*" },
          ]
        : []
    // Public host landing pages: d20adventures.com/@<handle> -> /host/<handle>.
    const hostRoutes = [{ source: "/@:handle", destination: "/host/:handle" }]
    const afterFiles = !cdn
      ? [...hostRoutes, ...own]
      : [
          ...hostRoutes,
          ...own,
          { source: "/stage/:path*", destination: `${cdn}/stage/:path*` },
          { source: "/stage-lab/:path*", destination: `${cdn}/stage-lab/:path*` },
          // The asset library's figures (`pnpm assets:sync`), which /settings/<setting>/assets loads.
          { source: "/asset-library/:path*", destination: `${cdn}/asset-library/:path*` },
          // Any image the deploy does not carry: the backgrounds, and old images kept only in the bucket.
          { source: "/images/:path*", destination: `${cdn}/images/:path*` },
          // Guests' heroes painted by a host's image CLI. Same origin, so the stage can read them as textures.
          { source: "/hero-art/:path*", destination: `${cdn}/hero-art/:path*` },
          // Heroes' 3D figures supplied or built by a game host (GLBs, figure.json, thumb.webp).
          { source: "/hero-figures/:path*", destination: `${cdn}/hero-figures/:path*` },
        ]
    return { beforeFiles, afterFiles, fallback: [] }
  },
}

export default nextConfig
