import type { Metadata } from "next"
import { MarkdownPage } from "@/components/layout/markdown-page"
import { TitlePage } from "@/components/updates/title-page"
import { readPage } from "@/lib/updates"
import { share } from "@/lib/share"

// How hosting a game works, for people: the words are in content/hosting.md. The steps an agent follows are public/host.md.
const page = () => readPage("hosting.md")

export async function generateMetadata(): Promise<Metadata> {
  const { title, description, image } = await page()
  const picture = image ? { url: image, width: 1600, height: 820, alt: "How a hosted turn works between friends' browsers, d20adventures.com and the host's desktop app" } : undefined
  return share({ title, cardTitle: `${title} in D20 Adventures`, path: "/hosting", description, image: picture })
}

export default async function HostingPage() {
  const p = await page()
  return (
    <MarkdownPage
      page={p}
      head={
        <TitlePage art="/images/updates/hosting.webp">
          <p className="up-label">Run a Table</p>
          <h1>{p.title}</h1>
          {p.description && <p className="vn-head-as">{p.description}</p>}
        </TitlePage>
      }
    />
  )
}
