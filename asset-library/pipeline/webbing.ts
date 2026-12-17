// Save this choice with a first rig. Rebuilding a legacy rig should never
// silently replace the original web between its fingers.
export function newHandRepair(brief: {
  maker?: string
  rig?: string
  creature?: boolean
  stance?: string
  body?: string
  variantOf?: string
  trialOf?: string
  low?: unknown
  handRepair?: "webbing" | false
}) {
  return brief.maker === "hi3d" && (!brief.rig || brief.rig === "human") &&
    !brief.creature && !brief.stance && !brief.body && !brief.variantOf && !brief.trialOf && !brief.low && brief.handRepair !== false
}

// After an extra digit is removed, its rim can fold over itself in projection.
// As in thalbern-hi3d-polish/src/webbing.py, minimize squared chord length
// directly in 3D. Do not reuse an edge occupied by the remaining skin.
export function closeWeb(
  kept: number[], rim: [number, number][], place: (i: number) => string, point: (i: number) => number[],
) {
  const index = new Map<string, number>()
  const id = (i: number) => {
    const key = place(i)
    if (!index.has(key)) index.set(key, i)
    return index.get(key)!
  }
  // Reverse the boundary winding. Reject ambiguous cuts before changing the mesh.
  const next = new Map<number, number>()
  for (const [a, b] of rim) {
    if (next.has(id(b))) throw new Error("Branched finger web")
    next.set(id(b), id(a))
  }
  if (!next.size || new Set(next.values()).size !== next.size) throw new Error("Invalid finger rim")
  const links = new Map<number, Set<number>>()
  const welded = kept.map(id)
  for (let t = 0; t < welded.length; t += 3) {
    for (let i = 0; i < 3; i++) {
      const a = welded[t+i], b = welded[t+(i+1)%3]
      if (!links.has(a)) links.set(a, new Set())
      if (!links.has(b)) links.set(b, new Set())
      links.get(a)!.add(b)
      links.get(b)!.add(a)
    }
  }
  const loose = new Set<number>()
  const patch: number[] = []
  while (next.size) {
    const start = next.keys().next().value!
    const loop: number[] = []
    let v = start
    do {
      const after = next.get(v)
      if (after === undefined) throw new Error("Open finger web")
      next.delete(v)
      loop.push(v)
      v = after
    } while (v !== start)
    // Only discard small components exposed by this cut. Unrelated
    // floating pieces such as buttons elsewhere on the model are untouched.
    const island = new Set(loop)
    for (const i of island) {
      if (island.size >= 32) break
      for (const j of links.get(i) ?? []) island.add(j)
    }
    if (island.size < 32) {
      for (const i of island) loose.add(i)
      continue
    }
    const n = loop.length
    if (n < 3 || n > 256) throw new Error(`Unexpected finger rim of ${n} points`)
    const p = loop.map(point)
    const cost = Array.from(loop, () => new Float64Array(n))
    const split = Array.from(loop, () => new Int32Array(n))
    for (let span = 2; span < n; span++) {
      for (let a = 0, b = span; b < n; a++, b++) {
        cost[a][b] = Infinity
        if (span < n-1 && links.get(loop[a])?.has(loop[b])) continue
        const chord = p[a].reduce((s, x, i) => s + (x - p[b][i]) ** 2, 0)
        for (let k = a+1; k < b; k++) {
          const trial = cost[a][k] + cost[k][b] + chord
          if (trial < cost[a][b]) {
            split[a][b] = k
            cost[a][b] = trial
          }
        }
      }
    }
    if (!Number.isFinite(cost[0][n-1])) throw new Error("Cannot close finger web without reusing an edge")
    function emit(a: number, b: number) {
      if (b <= a+1) return
      const k = split[a][b]
      patch.push(loop[a], loop[k], loop[b])
      emit(a, k)
      emit(k, b)
    }
    emit(0, n-1)
  }
  if (!patch.length) throw new Error("No attached web to close")
  return { patch, skin: kept.filter((_, i) => !loose.has(welded[i])), fragments: loose.size }
}
