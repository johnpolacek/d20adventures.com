import type { Stage } from "@d20/stage"
import * as THREE from "three"

// The box faces aft. Its skids, sides and the seat are built with the room.
// The front pivots out on the skids. The loose chain drops clear of the lid first.
export function dressShipment(stage: Stage, opened: boolean, tally: boolean, settled = false) {
  const root = new THREE.Group()
  root.position.set(5.2, 0, -1.3)
  const box = new THREE.BoxGeometry()
  const oak = new THREE.MeshStandardMaterial({ color: 0x4f301f, roughness: 0.88 })
  const iron = new THREE.MeshStandardMaterial({ color: 0x433c35, metalness: 0.65, roughness: 0.54 })
  function board(parent: THREE.Group, mat: THREE.Material, at: number[], size: number[]) {
    const m = new THREE.Mesh(box, mat)
    m.position.fromArray(at)
    m.scale.fromArray(size)
    m.castShadow = m.receiveShadow = true
    parent.add(m)
    return m
  }
  if (tally) {
    // Folded paper on the exposed left rail, never visible before the seal is searched.
    const note = new THREE.Group()
    note.position.set(-0.62, opened ? 0.704 : 0.999, 0.02)
    note.rotation.y = 0.14
    root.add(note)
    const paper = new THREE.MeshStandardMaterial({ color: 0xffe6af })
    board(note, paper, [0, 0, 0], [0.19, 0.01, 0.29])
    for (let i = 0; i < 6; i++) board(note, iron, [0, 0.006, i * 0.023 - 0.036], [i % 2 ? 0.1 : 0.14, 0.002, 0.005])
    const wax = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.012, 12), new THREE.MeshStandardMaterial({ color: 0x8e2718 }))
    wax.position.set(-0.035, 0.01, -0.095)
    note.add(wax)
  }
  if (!opened) return root
  const lid = new THREE.Group()
  const front = new THREE.Group()
  lid.position.set(0, 0.96, 0.46)
  front.position.set(0, 0.09, -0.46)
  root.add(lid, front)
  for (let i = 0; i < 5; i++) {
    board(lid, oak, [0, 0, -(i + 0.5) * 0.19], [1.36, 0.065, 0.186])
    board(front, oak, [0, (i + 0.5) * 0.17, 0], [1.23, 0.166, 0.05])
  }
  for (const x of [-0.34, 0.34]) {
    board(lid, iron, [x, 0, -0.475], [0.055, 0.079, 0.96])
    board(front, iron, [x, 0.425, 0], [0.055, 0.85, 0.062])
  }
  const ring = new THREE.TorusGeometry(0.026, 0.007, 6, 12)
  const links = Array.from({ length: 16 }, (_, i) => {
    const link = new THREE.Mesh(ring, iron)
    link.rotation.y = (i % 2) * 1.35
    link.scale.y = 1.34
    root.add(link)
    return link
  })
  // Follow Stage time so pausing also stops the lift. A still frame shows the settled result.
  let start: number | undefined
  const update = () => {
    const now = stage.shared.time.value
    start ??= now
    const t = stage.motion && !settled ? now - start : 3
    const ease = THREE.MathUtils.smootherstep
    lid.rotation.x = 1.85 * ease(t, 0.42, 1.85)
    front.rotation.x = -1.6 * ease(t, 0.64, 1.42)
    links.forEach((link, i) => {
      const drop = Math.max(0, t - 0.16 - i * 0.004)
      const rest = Math.min(1, drop * drop * 4.9 / (0.8 - 0.046 * i))
      link.position.set((i - 7.5) * 0.049 * rest, Math.max(0.032, 0.83 - i * 0.046 - 4.9 * drop * drop), -0.52 - rest * 0.08)
      link.rotation.z = rest * Math.PI / 2
    })
  }
  update()
  if (stage.motion && !settled) lid.children[0].onBeforeRender = update
  return root
}
