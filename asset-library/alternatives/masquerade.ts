import { contactTexture } from "@d20/stage/figures/standees"
import type { Stage } from "@d20/stage"
import * as THREE from "three"
import type { Look } from "../looks"
import { disposeObject } from "../hero-props"
import { escapeRope } from "./blackthorn-drain"

// Draw from the centre seam. The hem lags behind the runners on the bar.
function drop(root: THREE.Group, side: number) {
  const cloth = new THREE.MeshStandardMaterial({ color: 0x64142b, vertexColors: true, roughness: 0.9, side: THREE.DoubleSide })
  const braid = new THREE.MeshStandardMaterial({ color: 0xe2aa54, metalness: 0.64, roughness: 0.39, side: THREE.DoubleSide })
  const geo = new THREE.PlaneGeometry(1, 1, 112, 44)
  const uv = geo.attributes.uv
  const pos = geo.attributes.position
  // Velvet goes dark at the head, between pleats and under the binding.
  const colors = new THREE.BufferAttribute(new Float32Array(3 * pos.count), 3)
  for (let i = 0; i < pos.count; i++) {
    const u = uv.getX(i), v = uv.getY(i)
    const high = Math.sin(17 * Math.PI * u + Math.sin(11 * u + v * 2) * 0.45)
    const pile = 0.83 + 0.11 * Math.cos(33 * u + v) + 0.06 * Math.sin(19 * v + 9 * u)
    const light = pile * (0.66 + high * 0.33) * (0.47 + 0.53 * Math.sin(Math.PI * v))
    colors.setXYZ(i, light, light, light)
  }
  geo.setAttribute("color", colors)
  const mesh = new THREE.Mesh(geo, [cloth, braid])
  mesh.frustumCulled = false
  mesh.receiveShadow = true
  mesh.position.set(-3.4 + side * 2.42, 0, -21.41)
  geo.clearGroups()
  // A narrow woven border runs around the hem.
  geo.addGroup(0, 112 * 3 * 6, 0)
  geo.addGroup(112 * 3 * 6, 112 * 6, 1)
  geo.addGroup(112 * 4 * 6, 112 * 38 * 6, 0)
  geo.addGroup(112 * 42 * 6, 112 * 6, 1)
  geo.addGroup(112 * 43 * 6, 112 * 6, 0)
  root.add(mesh)
  return (t: number) => {
    for (let i = 0; i < pos.count; i++) {
      const u = uv.getX(i), v = uv.getY(i)
      const phase = 17 * Math.PI * u + Math.sin(11 * u + v * 2) * 0.45
      const pull = THREE.MathUtils.smoothstep(t, 0.18 * (1 - v), 1) * (0.8 + 0.11 * Math.sin(v * Math.PI))
      pos.setXYZ(i, -side * 2.446 * u * (1 - pull), 0.84 + 5.28 * v - 0.04 * Math.sin(phase) * (1 - v) - 0.33 * Math.sin(u * Math.PI) ** 2 * Math.sin(Math.PI * v) ** 0.5,
        (0.119 + 0.025 * Math.cos(6 * u + v)) * Math.sin(phase) + 0.024 * Math.sin(phase * 2))
    }
    pos.needsUpdate = true
    geo.computeVertexNormals()
  }
}

export async function dressBall(stage: Stage, encounter: string | undefined, look: NonNullable<Look["mansion"]>) {
  const speech = encounter === "welcome-to-kordavos/the-speech"
  const murder = encounter === "welcome-to-kordavos/death-to-the-murderer"
  const masks = encounter === "welcome-to-kordavos/the-lady-and-the-bishop"
    ? await Promise.all(Object.entries(look.faces ?? {}).map(([id, file]) => stage.standees.alternateFront(id, file))) : []
  const guests = murder ? stage.crowd.people.map(p => ({ p, x: p.x, z: p.z, ry: p.ry })) : []
  let scatter = 0, scatterTo = 0
  const moveGuests = (t: number) => {
    scatter = t
    for (const { p, x, z, ry } of guests) {
      // Leave the path through the east doors clear. Stay inside each aisle.
      const side = x < 0 ? -1 : 1
      const end = Math.abs(x) < 5.7 ? 4.9 : 7.65
      const k = THREE.MathUtils.smoothstep(t, Math.abs(z % 0.25), 1)
      stage.crowd.setPose(p, x + (side * end - x) * k * 0.82, z + Math.min(1.8, -7 - z) * k,
        k ? Math.atan2(side * end - x, 1.8) : ry, t > 0 && t < 1 ? 1 : 0)
    }
  }
  const root = new THREE.Group()
  // Background cards cast no shadow in the cached chandelier maps. One
  // instanced layer follows their feet, including the break for the doors.
  const shade = new THREE.InstancedMesh(
    new THREE.PlaneGeometry().rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x26140d, alphaMap: contactTexture(), opacity: 0.84, transparent: true, depthWrite: false }),
    stage.cast.length + stage.crowd.people.length,
  )
  shade.frustumCulled = false
  shade.raycast = () => {}
  root.add(shade)
  const matrix = new THREE.Matrix4()
  const contacts = () => {
    let n = 0
    for (const c of stage.crowd.people) shade.setMatrixAt(n++, matrix.makeScale(1.95, 1, 1.47).setPosition(c.x, c.y + 0.035, c.z))
    for (const c of stage.cast) if (stage.isOnStage(c.id)) {
      const width = c.id === "forest-drake" ? 2.9 : 1.34
      shade.setMatrixAt(n++, matrix.makeScale(width, 1, 0.97).setPosition(c.x, (c.y ?? 0) + 0.024, c.z))
    }
    shade.count = n
    shade.instanceMatrix.needsUpdate = true
  }
  const drapes = [drop(root, -1), drop(root, 1)]
  const rope = murder ? await escapeRope(look.hemp) : null
  if (rope) {
    rope.group.position.set(12.4, 1.03, -8)
    rope.group.rotation.y = Math.PI / 2
    root.add(rope.group)
  }
  stage.world.add(root)
  let drawn = murder ? 1 : 0, goal = drawn, last = -1
  const drake = speech && stage.cast.some(c => c.id === "forest-drake")
  const update = (dt: number) => {
    if (scatter !== scatterTo) moveGuests(dt ? Math.min(scatterTo, scatter + dt * 0.58) : scatterTo)
    drawn += THREE.MathUtils.clamp(goal - drawn, -dt * 0.65, dt * 0.65)
    contacts()
    if (drawn === last) return
    last = drawn
    for (const draw of drapes) draw(drawn)
    if (drake) stage.setOnStage("forest-drake", drawn > 0.06)
  }
  stage.scenery = {
    beats: {
      ...(masks.length ? { "both lower their masks": (past: boolean) => masks.forEach(mask => mask?.select(past)) } : {}),
      ...(murder ? { "Guests scream and scatter": (past: boolean, animate: boolean) => {
        scatterTo = past ? 1 : 0
        if (!animate || !stage.motion || !past) moveGuests(scatterTo)
      } } : {}),
    },
    cue: speech ? "a curtain is drawn back" : murder ? "vaults the bannister" : undefined,
    setReached(past, animate) {
      if (rope) rope.group.visible = past
      if (!speech) return
      goal = past ? 1 : 0
      if (!animate || !stage.motion || !past) drawn = goal
      update(0)
    },
    update,
  }
  if (rope) rope.group.visible = false
  update(0)
  return () => {
    for (const mask of masks) mask?.dispose()
    stage.scenery = undefined
    root.removeFromParent()
    shade.removeFromParent()
    shade.geometry.dispose()
    shade.material.dispose()
    shade.dispose()
    disposeObject(root)
  }
}
