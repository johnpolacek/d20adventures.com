import { RoadPage } from "../road-page"

export default async function WildRealmStop(props: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { slug } = await props.params
  return <RoadPage slug={slug} reading={"read" in (await props.searchParams)} />
}
