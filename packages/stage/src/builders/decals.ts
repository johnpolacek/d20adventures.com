import * as THREE from "three"
import { z } from "zod"
import { DEG, M4 } from "../kit/geometry"
import { defineBuilder, matName, num, size } from "./types"

// A patch flush with a planar surface. Pitch 0 faces up, 90 faces +z. Yaw comes from the object.
export const decal = defineBuilder(
  z.object({ size: z.tuple([size(30), size(30)]), material: matName, pitch: num(-180, 180).default(0) }).strict(),
  (ctx, p) => {
    const material = ctx.mat(p.material)
    if (!material.userData.decal) throw new Error("A decal requires a decal material")
    const plane = new THREE.PlaneGeometry(...p.size)
    ctx.b.add(plane, material, M4(0, 0, 0, 0, 1, 1, 1, (p.pitch - 90) * DEG), { uv: "keep" })
    plane.dispose()
  }
)
