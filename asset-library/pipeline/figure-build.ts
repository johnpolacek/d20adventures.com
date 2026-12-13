import type { Figure } from "../types"

// A bespoke exporter owns all levels, even when the figure was made from a
// standard variant. This is a pointer for the artist, never a command to run.
export interface BuildNotes {
  customBuild?: string
  previous?: string
  compareLabel?: string
}

export function checkBuilder(id: string, brief: BuildNotes) {
  if (brief.customBuild) {
    throw new Error(`${id} has a custom build. See asset-library/characters/${id}/${brief.customBuild}. To inspect the existing files run pnpm assets:review ${id}`)
  }
}

// Some older figures have these fields only on the shelf. A refresh of
// geometry or animation must keep the version pair the artist chose.
export function versionFields(brief: BuildNotes, saved: Pick<Figure, "compareLabel" | "previous"> | null) {
  return { previous: brief.previous ?? saved?.previous, compareLabel: brief.compareLabel ?? saved?.compareLabel }
}
