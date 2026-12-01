/** A sponsor's name, linked when they gave a link. A sponsor's link is theirs, so it passes no ranking and no referrer. */
export function SponsorName({ name, url, className }: { name: string; url?: string; className?: string }) {
  if (!url) return <span className={className}>{name}</span>
  return (
    <a href={url} target="_blank" rel="noopener noreferrer nofollow ugc" className={className}>
      {name}
    </a>
  )
}
