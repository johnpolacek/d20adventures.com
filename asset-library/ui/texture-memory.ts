import type { Mesh, Object3D, Texture } from "three"

// Scene texture estimate only. Render targets, driver padding and shader
// uniforms are outside this count. ORM can serve three slots on one material.
export function textureMiB(scene: Object3D) {
  const seen = new Set<Texture>()
  let bytes = 0
  scene.traverse(o => {
    const material = (o as Mesh).material
    if (!material) return
    for (const m of Array.isArray(material) ? material : [material]) {
      for (const v of Object.values(m)) {
        const t = v as Texture<{ width: number; height: number }>
        if (!t?.isTexture || seen.has(t) || t.isRenderTargetTexture) continue
        seen.add(t)
        if (t.mipmaps?.length) {
          for (const mip of t.mipmaps) if ("data" in mip) bytes += mip.data.byteLength
        } else if (t.image?.width) {
          bytes += t.image.width * t.image.height * 4 * (t.generateMipmaps ? 4 / 3 : 1)
        }
      }
    }
  })
  return bytes / 1048576
}
