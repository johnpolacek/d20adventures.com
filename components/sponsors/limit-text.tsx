import Link from "next/link"
import { DEMO_LIMIT_MESSAGE } from "@/lib/demo-limit"

/** An error shown to a player. When it is the demo's daily limit, it adds the way to reopen play. */
export function LimitText({ text }: { text: string | null | undefined }) {
  if (text !== DEMO_LIMIT_MESSAGE) return <>{text}</>
  return (
    <>
      {text}{" "}
      <Link href="/sponsors" className="underline underline-offset-2">
        Sponsor the demo to reopen play.
      </Link>
    </>
  )
}
