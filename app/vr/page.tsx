import type { Metadata } from "next"
import Link from "next/link"
import { MarkdownPage } from "@/components/layout/markdown-page"
import { TitlePage } from "@/components/updates/title-page"
import { readPage } from "@/lib/updates"
import { share } from "@/lib/share"

const page = () => readPage("vr.md")

export async function generateMetadata(): Promise<Metadata> {
  const { title, description } = await page()
  return share({
    title,
    cardTitle: `${title} — D20 Adventures`,
    path: "/vr",
    description,
    image: {
      url: "/images/vr/vr-forest-board.webp",
      width: 1304,
      height: 720,
      alt: "Floating tabbed VR gameplay panel inside D20 Adventures on Meta Quest",
    },
  })
}

export default async function VRPage() {
  const p = await page()
  return (
    <MarkdownPage
      page={p}
      head={
        <TitlePage art="/images/vr/vr-forest-board.webp">
          <p className="up-label">Meta Quest 2 &amp; 3 · WebXR</p>
          <h1>{p.title}</h1>
          {p.description && <p className="vn-head-as">{p.description}</p>}
          <div className="mt-5 flex flex-wrap gap-3">
            <Link
              href="/vr/demo"
              className="inline-flex h-10 items-center rounded-md border border-[#b5873a] bg-[#2a1d0f] px-4 text-sm font-medium text-[#f5e7cb] no-underline transition-colors hover:bg-[#3a2814]"
            >
              Try the VR Demo
            </Link>
            <Link
              href="/hosting"
              className="inline-flex h-10 items-center rounded-md border border-current/25 px-4 text-sm font-medium no-underline transition-colors hover:border-current/50"
            >
              Host a VR Table
            </Link>
          </div>
        </TitlePage>
      }
    />
  )
}
