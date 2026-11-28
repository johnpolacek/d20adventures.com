// Whose a figure or an adventure is: `owner/name`, as `d20adventures/thalbern-hi3d` (plans/adventure-packages.md,
// phase 6). A bare name is ours, so every id written before owners keeps working unchanged.
//
// Ours stay on the shelf where they have always been, `/asset-library/characters/<name>`. Another owner's are under
// `/shelf/<owner>/figures/<name>`, so two owners can each have a `goblin`.

export const HOUSE = "d20adventures"

export interface Ref {
  owner: string
  name: string
}

const PART = /^[a-z0-9][a-z0-9-]{0,63}$/

export function parseRef(id: string): Ref {
  const parts = id.split("/")
  const [owner, name] = parts.length === 1 ? [HOUSE, parts[0]] : parts
  if (parts.length > 2 || !PART.test(owner) || !PART.test(name)) throw new Error(`not an owner/name id: ${id}`)
  return { owner, name }
}

// The full id, owner first, whether it was written bare or not.
export const refOf = (id: string) => {
  const { owner, name } = parseRef(id)
  return `${owner}/${name}`
}

// Where a figure's files are served, with no trailing slash: lod0.glb, figure.json and the rest sit inside.
export const figureFolder = (id: string) => {
  const { owner, name } = parseRef(id)
  return owner === HOUSE ? `/asset-library/characters/${name}` : `/shelf/${owner}/figures/${name}`
}
