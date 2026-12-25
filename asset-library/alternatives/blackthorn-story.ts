// What the story moves in the Blackthorn ballroom as Opus 5.6 builds it: the curtain drawn back from the drake's cage, the
// guests who scatter from the murder (blackthorn-company.ts), and the rope the assassin leaves by. Each waits for its own
// words in the encounter's intro, and stands as it should for someone who comes to them late.
import type { Stage } from "@d20/stage"
import type { MaterialLibrary } from "@d20/stage/materials/library"
import { served } from "@d20/stage/served"
import { buildSetGeometry, parseSet } from "@d20/stage/spec/build"
import * as THREE from "three"
import type { LookSet } from "../play"

type Scenery = NonNullable<Stage["scenery"]>
// The words each thing waits for, as the encounters have them.
export const WORDS = { curtain: "a curtain is drawn back", rout: "Guests scream and scatter", rope: "vaults the east balcony rail" }
const ease = THREE.MathUtils.smoothstep

// The cloth is cut twice from one pattern, once hanging shut and once tied back, so every stitch of it knows both its places.
export function drawnCurtain(set: LookSet, materials: MaterialLibrary) {
  const part = (set.objects as unknown as Record<string, unknown>[]).find((o) => o.type === "bkCurtain" && o.only === "rail")
  if (!part) return null
  const hang = (only: "cloth" | "ties", gather: number) => {
    const group = new THREE.Group()
    const { as: _, ...rest } = part
    buildSetGeometry(parseSet({ ...set, objects: [{ ...rest, only, gather }] }), materials).batch.flush(group)
    return [...group.children] as THREE.Mesh[]
  }
  const [shut, open] = [hang("cloth", 0), hang("cloth", part.gather as number)]
  const ties = hang("ties", part.gather as number)
  const root = new THREE.Group()
  root.name = "blackthorn-curtain"
  const high = (part.at as number[])[1] + (part.height as number)
  const cloths = shut.map((mesh) => {
    const twin = open.find((m) => m.material === mesh.material)!
    // Copies, since a set's own arrays are let go once the card has them.
    const [a, b] = [mesh, twin].map((m) => (["position", "normal"] as const).map((k) => Float32Array.from(m.geometry.attributes[k].array)))
    const geometry = new THREE.BufferGeometry()
    for (const [name, had] of Object.entries(mesh.geometry.attributes)) geometry.setAttribute(name, new THREE.BufferAttribute(Float32Array.from((had as THREE.BufferAttribute).array), had.itemSize))
    const cloth = new THREE.Mesh(geometry, mesh.material)
    cloth.receiveShadow = true
    cloth.frustumCulled = false
    cloth.raycast = () => {}
    root.add(cloth)
    twin.geometry.dispose()
    mesh.geometry.dispose()
    return { geometry, a, b }
  })
  for (const tie of ties) { tie.castShadow = false; root.add(tie) }
  const n = new THREE.Vector3()
  // The rings run first, and the hem swings after them.
  const draw = (t: number) => {
    for (const { geometry, a, b } of cloths) {
      const [at, to] = [geometry.attributes.position as THREE.BufferAttribute, geometry.attributes.normal as THREE.BufferAttribute]
      for (let i = 0; i < at.count; i++) {
        const [x, y, z] = [i * 3, i * 3 + 1, i * 3 + 2]
        const low = THREE.MathUtils.clamp(1 - a[0][y] / high, 0, 1)
        const k = ease(t, low * 0.26, 0.74 + low * 0.26)
        const swing = Math.sin(k * Math.PI) * low * 0.16
        at.setXYZ(i, a[0][x] + (b[0][x] - a[0][x]) * k, a[0][y] + (b[0][y] - a[0][y]) * k + swing * 0.12, a[0][z] + (b[0][z] - a[0][z]) * k + swing)
        n.set(a[1][x] + (b[1][x] - a[1][x]) * k, a[1][y] + (b[1][y] - a[1][y]) * k, a[1][z] + (b[1][z] - a[1][z]) * k).normalize()
        to.setXYZ(i, n.x, n.y, n.z)
      }
      at.needsUpdate = to.needsUpdate = true
    }
    for (const tie of ties) tie.visible = t > 0.97
  }
  draw(0)
  return { root, draw, leave: () => { root.removeFromParent(); for (const { geometry } of cloths) geometry.dispose(); for (const tie of ties) tie.geometry.dispose() } }
}

// Four turns of hemp round the balcony's stone rail, and the rest of it down to the grass, still swinging.
async function escapeLine() {
  const hemp = await new THREE.TextureLoader().loadAsync(served("/stage/textures/rope-hemp.jpg"))
  hemp.colorSpace = THREE.SRGBColorSpace
  hemp.wrapS = hemp.wrapT = THREE.RepeatWrapping
  hemp.anisotropy = 4
  const cord = new THREE.MeshStandardMaterial({ color: "#ffe9c0", map: hemp, bumpMap: hemp, bumpScale: 1.5, roughness: 0.95, emissive: "#b9a27c", emissiveMap: hemp, emissiveIntensity: 0.42 })
  const root = new THREE.Group()
  root.name = "blackthorn-rope"
  root.position.set(12.4, 1.02, -8.8)
  const laid = (points: [number, number, number][], thick: number, turns: number) => {
    const line = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)))
    const geometry = new THREE.TubeGeometry(line, points.length * 5, thick, 8)
    const uv = geometry.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * turns)
    const mesh = new THREE.Mesh(geometry, cord)
    mesh.receiveShadow = true
    return mesh
  }
  root.add(laid(Array.from({ length: 41 }, (_, i) => { const a = (i / 40) * Math.PI * 8; return [Math.cos(a) * 0.17, Math.sin(a) * 0.1 - 0.02, i * 0.0052 - 0.1] }), 0.021, 9))
  root.add(laid([[0.17, -0.02, 0.1], [0.19, 0.06, 0.06], [0.2, 0.05, -0.05], [0.21, -0.05, -0.02], [0.21, -0.2, 0]], 0.021, 2))
  const fall = laid(Array.from({ length: 15 }, (_, i) => [Math.sin(i * 0.9) * 0.02 * (i / 14), -i * 0.52, Math.cos(i * 0.7) * 0.03 * (i / 14)]), 0.021, 16)
  fall.position.set(0.24, -0.1, 0)
  root.add(fall)
  return {
    root,
    // Hard at first, with the weight just gone from it, and then for the wind.
    swing: (since: number) => { const far = 0.012 + 0.085 * Math.exp(-since * 0.32); fall.rotation.set(Math.sin(since * 1.25) * far, 0, Math.abs(Math.cos(since * 1.1)) * far * 0.6) },
    leave: () => { root.removeFromParent(); root.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); cord.dispose(); hemp.dispose() },
  }
}

export async function ballroomStory(stage: Stage, set: LookSet, scene: string, scatter: (past: boolean, animate: boolean) => void): Promise<{ told: Omit<Scenery, "update">; update: (dt: number) => void; leave: () => void }> {
  if (scene === "the-speech") {
    const curtain = drawnCurtain(set, (stage as unknown as { materials: MaterialLibrary }).materials)
    if (curtain) {
      stage.world.add(curtain.root)
      let [t, goal, drawn] = [0, 0, 0]
      const beast = stage.cast.some((c) => c.id === "forest-drake")
      // Nothing of the drake is seen, heard or pointed at until there is a gap to see it through.
      const show = () => { if (t !== drawn) curtain.draw((drawn = t)); if (beast && stage.isOnStage("forest-drake") !== t > 0.05) stage.setOnStage("forest-drake", t > 0.05) }
      show()
      return {
        told: { cue: WORDS.curtain, setReached: (past, animate) => { goal = past ? 1 : 0; if (!past || !animate || !stage.motion) t = goal; show() } },
        update: (dt) => { t = THREE.MathUtils.clamp(t + Math.sign(goal - t) * dt * 0.5, Math.min(t, goal), Math.max(t, goal)); show() },
        leave: curtain.leave,
      }
    }
  }
  if (scene === "death-to-the-murderer") {
    const line = await escapeLine()
    line.root.visible = false
    stage.world.add(line.root)
    let since = 0
    return {
      told: { beats: { [WORDS.rout]: scatter, [WORDS.rope]: (past, animate) => { if (past && !line.root.visible) since = animate ? 0 : 20; line.root.visible = past } } },
      update: (dt) => { if (line.root.visible) line.swing((since += dt)) },
      leave: line.leave,
    }
  }
  return { told: {}, update: () => {}, leave: () => {} }
}
