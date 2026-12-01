import type { NextConfig } from "next"

// A static export: plain files on Cloudflare Pages, so visitors never reach a server, a model or a database.
const nextConfig: NextConfig = {
  output: "export",
  transpilePackages: ["@d20/bench", "@d20/ui", "@d20/stage", "@d20/gm-core"],
  poweredByHeader: false,
  images: { unoptimized: true },
}

export default nextConfig
