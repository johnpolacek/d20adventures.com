// Apart from adventure-summary.ts, which reads the rules data: a client component that only names things would ship it.
const SMALL_WORDS = new Set(["a", "an", "and", "of", "the", "to", "in", "on", "at", "by", "for"])

export function formatSlugTitle(slug: string): string {
  return slug
    .split(/[-_]+/)
    .filter(Boolean)
    .map((word, index) => (index > 0 && SMALL_WORDS.has(word) ? word : word[0].toUpperCase() + word.slice(1)))
    .join(" ")
}
