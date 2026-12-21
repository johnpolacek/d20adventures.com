import { buttonClassName } from "@d20/ui/button"
import { DieMark } from "@d20/ui/ledger/marks"
import { Tip } from "@d20/ui/tooltip"

/** The D20 mark at the top of play that leaves the game, as the desktop app's Home button does. */
export function HomeMark({ href, label }: { href: string; label: string }) {
  return (
    <Tip label={label}>
      <a
        href={href}
        aria-label={label}
        className={buttonClassName("ghost", "icon", "h-9 w-9 text-foreground/85 drop-shadow-[0_1px_6px_#000] hover:text-white")}
      >
        <DieMark className="h-5 w-5" />
      </a>
    </Tip>
  )
}
