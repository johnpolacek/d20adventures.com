import { Switch as BaseSwitch, SwitchThumb } from "@ui-sdk/react/switch"
import type { ComponentProps } from "react"
import { cn } from "./utils"

type SwitchProps = Omit<ComponentProps<typeof BaseSwitch>, "className" | "children"> & { className?: string }

function Switch({ className, ...props }: SwitchProps) {
  return (
    <BaseSwitch
      className={cn(
        "group peer data-checked:bg-primary-400 data-unchecked:bg-zinc-800/80 focus-visible:border-primary-400 focus-visible:ring-primary-400/50 inline-flex h-[1.15rem] w-8 shrink-0 items-center rounded-full border border-transparent shadow-xs transition-[background-color,box-shadow,scale] duration-150 ease-snap outline-none active:scale-95 focus-visible:ring-[3px] data-disabled:cursor-not-allowed data-disabled:opacity-50",
        className
      )}
      {...props}
    >
      <SwitchThumb className="bg-white pointer-events-none block size-4 rounded-full ring-0 transition-transform duration-150 ease-snap group-active:scale-x-110 data-checked:translate-x-[calc(100%-2px)] data-unchecked:translate-x-0 motion-reduce:transition-none" />
    </BaseSwitch>
  )
}

export { Switch }
