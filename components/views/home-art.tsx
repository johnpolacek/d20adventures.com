"use client"

import { useEffect, useRef, useState } from "react"
import Image from "@d20/ui/native-image"

/** The hero painting, faded up from the dark ground once its bytes are in. */
export default function HomeArt({ src }: { src: string }) {
  const ref = useRef<HTMLImageElement>(null)
  const [loaded, setLoaded] = useState(false)

  // A painting that loaded before the page woke up sends no load event we can hear.
  useEffect(() => {
    if (ref.current?.complete && ref.current.naturalWidth > 0) setLoaded(true)
  }, [])

  return <Image ref={ref} className="object-cover" fill={true} priority src={src} alt="" data-loaded={loaded} onLoad={() => setLoaded(true)} onError={() => setLoaded(true)} />
}
