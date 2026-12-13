// Compare the actual exports. A valid GLB can still lose an eye material,
// the UV set it samples, or the animation that drives a corrective shape.
import type { Document } from "@gltf-transform/core"
import type { Specular } from "@gltf-transform/extensions"

export function inspectDetail(doc: Document) {
  const root = doc.getRoot()
  const eyes: Record<string, { strength: number | null; textured: boolean }> = {}
  for (const mesh of root.listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const material = prim.getMaterial()
      if (!material) continue
      const name = material.getName()
      for (const map of [material.getBaseColorTextureInfo(), material.getNormalTextureInfo(), material.getMetallicRoughnessTextureInfo()]) {
        if (map && !prim.getAttribute("TEXCOORD_" + map.getTexCoord())) throw new Error(`${name} lost UV set ${map.getTexCoord()}`)
      }
      if (/^(eye[s]?|iris|lid[s]?|eyelid[s]?)(?:[._ -]|$)/i.test(name)) {
        const specular = material.getExtension<Specular>("KHR_materials_specular")
        eyes[name] = { strength: specular?.getSpecularFactor() ?? null, textured: !!material.getBaseColorTexture() }
      }
    }
  }
  const shapes: string[] = []
  for (const clip of root.listAnimations()) {
    for (const channel of clip.listChannels()) {
      if (channel.getTargetPath() !== "weights") continue
      const mesh = channel.getTargetNode()?.getMesh()
      const prims = mesh?.listPrimitives() ?? []
      const size = prims[0]?.listTargets().length
      const sampler = channel.getSampler()
      const keys = sampler?.getInput()?.getCount()
      const width = sampler?.getInterpolation() === "CUBICSPLINE" ? 3 : 1
      if (!keys || !size || prims.some((p) => p.listTargets().length !== size) || sampler?.getOutput()?.getCount() !== keys * size * width) {
        throw new Error(`${clip.getName()} has inconsistent shape targets and weights`)
      }
      shapes.push(JSON.stringify([clip.getName(), size, mesh?.getExtras().targetNames ?? []]))
    }
  }
  return {
    eyes,
    shapes: shapes.sort(),
    clips: root
      .listAnimations()
      .map((a) => a.getName())
      .sort(),
  }
}

type Detail = ReturnType<typeof inspectDetail>

export function checkDetail(level: Detail, full: Detail, clips: string[]) {
  for (const clip of new Set([...clips, ...full.clips])) if (!level.clips.includes(clip)) throw new Error(`Missing clip ${clip}`)
  for (const [name, source] of Object.entries(full.eyes)) {
    const eye = level.eyes[name]
    if (!eye || (source.textured && !eye.textured)) throw new Error(`Lost ${name} material or texture`)
    if (source.strength != null && (eye.strength == null || eye.strength > source.strength + 0.001)) throw new Error(`Lost or increased ${name} specular strength`)
  }
  if (JSON.stringify(level.shapes) !== JSON.stringify(full.shapes)) throw new Error("Animated shape targets differ from the full model")
}
