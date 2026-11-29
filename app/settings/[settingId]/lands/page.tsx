import { redirect } from "next/navigation"

// The lands hang on the setting's own page. This address only exists so that a land's address, cut short, leads there.
export default async function SettingLands(props: { params: Promise<{ settingId: string }> }) {
  redirect(`/settings/${(await props.params).settingId}#lands`)
}
