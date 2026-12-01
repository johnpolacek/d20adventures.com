// A hero's magic items, one line each: the name and how many, what the rules add for it, charges left, and whether it
// is attuned. Shared by the stage's character card and the site's character sheet.

import type { ItemView } from "@d20/gm-core/sheet/items"
import { cn, staggered } from "../utils"
import { eyebrow, Pill } from "./hud"

export function MagicItems({
  items,
  attunement,
  canManage = false,
  inCombat = false,
  onAttune,
  onUnattune,
  onDepositItem,
  className,
}: {
  items: readonly ItemView[]
  attunement?: { used: number; limit: number }
  canManage?: boolean
  inCombat?: boolean
  onAttune?: (index: number) => void
  onUnattune?: (index: number) => void
  onDepositItem?: (index: number) => void
  className?: string
}) {
  if (!items.length) return null
  const hasAttunable = items.some((item) => item.attuned !== undefined)
  return (
    <div className={className}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className={eyebrow}>Magic Items</h3>
        {attunement && hasAttunable && (
          <span className="font-sans text-4xs font-medium tracking-label uppercase text-accent tabular-nums">
            {attunement.used} / {attunement.limit} Attuned
          </span>
        )}
      </div>
      <ul className="space-y-1.5">
        {items.map((item, index) => (
          <li key={`${index}:${item.name}`} className="enter-rise flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs leading-relaxed" style={staggered(index)}>
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span className="font-serif text-xs text-foreground">
                {item.name}
                {item.count && <span className="text-muted-foreground"> ×{item.count}</span>}
              </span>
              <span className="text-muted-foreground">{item.gives ?? item.kind}</span>
              {item.charges && (
                <span className="text-4xs uppercase tracking-label text-muted-foreground">
                  {item.charges.left} of {item.charges.max} Charges
                </span>
              )}
              {item.attuned !== undefined && (
                <span className={cn("text-4xs uppercase tracking-label", item.attuned ? "text-accent" : "text-muted-foreground")}>{item.attuned ? "Attuned" : "Not Attuned"}</span>
              )}
              {item.unworn && <span className="text-4xs uppercase tracking-label text-muted-foreground">Not In Use</span>}
            </div>
            {canManage && (
              <div className="flex items-center gap-1">
                {item.attuned === false && onAttune && (
                  <Pill disabled={inCombat || Boolean(attunement && attunement.used >= attunement.limit)} onClick={() => onAttune(index)}>
                    Attune
                  </Pill>
                )}
                {item.attuned === true && onUnattune && (
                  <Pill onClick={() => onUnattune(index)}>Unattune</Pill>
                )}
                {onDepositItem && (
                  <Pill onClick={() => onDepositItem(index)}>To Pack</Pill>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}
