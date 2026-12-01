import { redirect } from "next/navigation"

// Games play on the stage at /play, which keeps the story told so far in its journal. The old turn-by-turn pages point
// there.
export default async function TurnPage(props: { params: Promise<{ adventureId: string }> }) {
  const { adventureId } = await props.params
  redirect(`/play/${adventureId}`)
}
