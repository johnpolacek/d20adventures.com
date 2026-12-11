"use client"
import type React from "react"
import { useEffect, useRef } from "react"
import Image from "./native-image"
import { cn } from "./utils"
import AnimateIn from "./animate-in"

const spin = `@keyframes d20-load-spin {
  0% {
    transform: rotate(0deg);
  }
  80%,
  100% {
    transform: rotate(360deg);
  }
}
.d20-load-spin {
  animation: d20-load-spin 1.15s cubic-bezier(0.77, 0, 0.175, 1) infinite;
}
@media (prefers-reduced-motion: reduce) {
  .d20-load-spin {
    animation: none;
  }
}`

// In a turn it scrolls itself into view, so the reader sees the next part is coming. `scroll={false}` keeps it still.
const LoadingAnimation = ({ className, children, containerClassName, scroll = true }: { className?: string; containerClassName?: string; children?: React.ReactNode; scroll?: boolean }) => {
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (scroll) containerRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })
  }, [scroll])

  return (
    <div ref={containerRef} className={cn("flex flex-col items-center justify-center gap-2", containerClassName)}>
      <AnimateIn from="opacity-0 scale-[0.9]" to="opacity-60 scale-100" duration={220} className={cn("w-full flex justify-center", className)}>
        <style>{spin}</style>
        <Image
          className="d20-load-spin inline-block size-12 rounded-full border-2 border-primary-300 bg-black/90 p-2 overflow-hidden"
          src="/images/d20-white.svg"
          width={48}
          height={48}
          alt="Loading"
        />
      </AnimateIn>
      {children && (
        <AnimateIn className="font-mono" style={{ textShadow: "0 2px 4px #000, 0 2px 16px #000" }} from="opacity-0" to="opacity-80" delay={120}>
          {children}
        </AnimateIn>
      )}
    </div>
  )
}

export default LoadingAnimation
