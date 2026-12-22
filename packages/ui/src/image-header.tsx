"use client"

import { Heading } from "@d20/ui/typography/heading"
import type React from "react"
import { useState } from "react"
import Parchment from "./graphics/parchment"
import Image from "./native-image"
import { cn } from "./utils"
import { textShadow, textShadowSpread } from "./typography/styles"

interface ImageHeaderProps {
  imageUrl: string
  /** The same picture at several widths, so a phone does not fetch the widest. */
  srcSet?: string
  children?: React.ReactNode
  title?: string
  subtitle?: string
  overlayContent?: React.ReactNode
  imageAlt?: string
  variant?: "default" | "semicompact" | "compact"
  topBorder?: boolean
  /** Classes that change the header's height, given to the picture and the space it holds alike. */
  sizeClassName?: string
  /** Wait to fetch the picture until it is near, for a header partway down a page. */
  lazy?: boolean
}

export default function ImageHeader({ imageUrl, srcSet, children, title, subtitle, imageAlt, variant = "default", topBorder, sizeClassName, lazy }: ImageHeaderProps) {
  const [imageLoaded, setImageLoaded] = useState(false)

  return (
    <>
      <div className={cn("absolute left-0 right-0 w-full aspect-video min-h-[480px]", sizeClassName, variant === "semicompact" && "aspect-[2.25]", variant === "compact" && "aspect-[3]")}>
        {topBorder && (
          <>
            <div className="absolute top-0 left-0 right-0 h-2 bg-black/30 z-10" />
            <div id="top-border" className="absolute top-2 left-0 right-0 z-10 w-full h-[1px] bg-blend-lighten -mb-px overflow-hidden opacity-70 bg-[url('/images/app/art/texture-line.png')]" />
          </>
        )}
        <Image
          className={cn("object-cover transition-opacity duration-200 ease-out", imageLoaded ? "opacity-100" : "opacity-0")}
          fill
          loading={lazy ? "lazy" : undefined}
          src={imageUrl}
          srcSet={srcSet}
          // The header is never under 480px tall, so on a phone the picture is drawn wider than the screen.
          sizes={srcSet && "max(100vw, 854px)"}
          alt={imageAlt || title || ""}
          onLoad={() => setImageLoaded(true)}
          // A picture that arrived before the page woke up never fires its load event.
          ref={(img) => {
            if (img?.complete) setImageLoaded(true)
          }}
        />
        {title && (
          <div className="absolute bottom-44 sm:bottom-54 px-4 w-full flex flex-col items-center">
            {children}
            <Heading variant="h2" className="text-center mt-12" style={textShadowSpread}>
              {title}
            </Heading>
          </div>
        )}
        <div className="absolute bottom-32 sm:bottom-36 left-0 right-0 flex justify-center">
          {subtitle && (
            <Heading variant="h3" className="relative border border-white/20 rounded-sm bg-gradient-to-t from-accent-950 via-accent-950 to-accent-800 px-6 sm:px-8 py-1 sm:py-2 ring-4 sm:ring-8 ring-black z-[11] contrast-[1.2] saturate-[.4]">
              <Parchment />
              <span style={textShadow}>{subtitle}</span>
            </Heading>
          )}
        </div>
        <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black to-transparent h-1/3" />
        <div className="absolute bottom-6 sm:bottom-12 left-0 right-0 w-full h-32 bg-gradient-to-b from-black/50 to-transparent" />
        <div className="absolute bottom-36 sm:bottom-42 left-0 right-0 w-full h-[1px] bg-blend-lighten -mb-px overflow-hidden opacity-50 bg-[url('/images/app/art/texture-line.png')]" />
      </div>
      <div className={cn("w-full aspect-video -mb-12 min-h-[480px]", sizeClassName, variant === "semicompact" && "aspect-[2.25]", variant === "compact" && "aspect-[3]")} />
    </>
  )
}
