import type { Metadata } from "next"
import { RoadPage } from "./road-page"

export const metadata: Metadata = { title: "Realm of Myr: The Road" }

export default async function WildRealm(props: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = await props.searchParams
  return <RoadPage slug="" reading={"read" in query} finding={"find" in query} />
}
