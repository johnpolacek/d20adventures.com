import type { Metadata } from "next"
import { MarkdownPage } from "@/components/layout/markdown-page"
import { readPage } from "@/lib/updates"
import { share } from "@/lib/share"

// How hosting a game works, for people: the words are in content/hosting.md. The steps an agent follows are public/host.md.
const page = () => readPage("hosting.md")

export async function generateMetadata(): Promise<Metadata> {
  const { title, description } = await page()
  return share({ title, cardTitle: `${title} in D20 Adventures`, path: "/hosting", description })
}

export default async function HostingPage() {
  return <MarkdownPage page={await page()} />
}
