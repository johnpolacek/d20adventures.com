import { gltfIO, readUnpacked } from "../../../pipeline/gltf.ts"
import sharp from "sharp"
// Keep the distribution files packed. Blender gets a temporary lossless
// decoded copy, including all the animation channels.
const io = await gltfIO()
const doc = await readUnpacked(io, "lod0.glb")
const root = doc.getRoot()
for (const ext of root.listExtensionsUsed()) {
  if (["EXT_meshopt_compression", "EXT_texture_webp", "KHR_mesh_quantization"].includes(ext.extensionName))
    ext.dispose()
}
for (const image of root.listTextures()) {
  const png = await sharp(image.getImage()).png({ compressionLevel: 3 }).toBuffer()
  image.setImage(png).setMimeType("image/png").setURI("")
}
await io.write("work/edit.glb", doc)
