// What a figure holds in its hand: a prop built here, and the arm that holds it.
//
// A generator fuses anything held into the arm, and a model is made from the front alone, so a staff can be neither
// held nor stowed on the sheet (asset-library/README.md, Characters). It is left off the sheet and given back here: its own mesh, stood
// on the ground beside the figure, with that arm bent to it and the hand closed about it. The staff stays planted and
// turns on its foot as the hand sways, so it follows every clip without one written for it.
//
// A brief says what is held: "holds": { "what": "staff", "hand": "R", "length": 2.1 } in character.json. rig.py leaves
// it on the skeleton, as it leaves how far the arms hang.

import * as THREE from "three"
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js"
import { type Palm, relaxHands } from "./clips"

const Y = new THREE.Vector3(0, 1, 0)
const RADIUS = 0.019
// How wide the staff is where a closed hand holds it, from its middle: a hand closes on about three centimetres.
const GRIP = 0.0155

// Lyra's little brass armillary. The two circles cross at an angle so the
// ornament still has a silhouette when the camera sees it from the side.
function scholarStaff(group: THREE.Group, wood: THREE.MeshStandardMaterial, length: number, radius: number) {
  const orbit = 0.059
  const center = length - orbit - 0.006
  const neck = center - orbit
  staffFocus(group, center)
  const pole = new THREE.CylinderGeometry(radius, radius, neck, 16, 1, true).translate(0, neck / 2, 0)
  const uv = pole.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i))
  wood.color.setRGB(2.2, 1.65, 1.2)
  wood.bumpScale = 0.3
  group.add(new THREE.Mesh(pole, wood))

  const brass: THREE.BufferGeometry[] = [
    new THREE.TorusGeometry(orbit, 0.0055, 8, 40).translate(0, center, 0),
    new THREE.TorusGeometry(0.055, 0.003, 6, 36).rotateX(1.24).rotateZ(0.45).translate(0, center, 0),
    new THREE.CylinderGeometry(0.002, 0.002, orbit * 2, 6).translate(0, center, 0),
    new THREE.CylinderGeometry(0.005, 0.015, 0.011, 10).translate(0, center + 0.028, 0),
    new THREE.CylinderGeometry(0.015, 0.005, 0.011, 10).translate(0, center - 0.028, 0),
  ]
  // Turned collars, with a narrow lip to catch light at either edge.
  function collar(y: number, profile: [number, number][]) {
    brass.push(new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(radius * r, y + h)), 16))
  }
  collar(neck, [[0.98, -0.06], [1.34, -0.057], [1.34, -0.05], [1.12, -0.046],
    [1.12, -0.03], [1.57, -0.014], [1.65, -0.006], [1.58, 0], [0, 0.007]])
  collar(0, [[0, 0], [1.08, 0], [1.18, 0.006], [1.18, 0.038], [0.98, 0.044]])
  for (const y of [0.055, neck - 0.14, neck - 0.126, neck - 0.074]) {
    collar(y, [[0.98, -0.005], [1.16, -0.003], [1.16, 0.003], [0.98, 0.005]])
  }
  const metal = new THREE.MeshStandardMaterial({ color: "#dca85c", metalness: 0.68, roughness: 0.34 })
  // The rings and the jewel's caps come first in `brass`. They take the jewel's light, which no lamp is spent on.
  const near = metal.clone()
  near.emissive.set("#16406e")
  near.emissiveIntensity = 0.16
  group.add(new THREE.Mesh(mergeGeometries(brass.slice(0, 5)), near), new THREE.Mesh(mergeGeometries(brass.slice(5)), metal))
  for (const part of brass) part.dispose()

  // Each facet glows a little differently, so the stone reads as cut and lit from within. A figure's materials are all
  // standard ones (models.ts), so the shades are texels of a small emissive map, one texel to a facet.
  const jewel = new THREE.IcosahedronGeometry(0.024).scale(1, 1.36, 1).translate(0, center, 0)
  const shades = [0.42, 1, 0.6, 0.78]
  const facets = new THREE.DataTexture(new Uint8Array(shades.flatMap((k) => [255 * k * k, 255 * k, 255 * k, 255])), shades.length, 1)
  facets.needsUpdate = true
  const face = jewel.attributes.uv
  for (let i = 0; i < face.count; i++) face.setXY(i, ((Math.floor(i / 3) % shades.length) + 0.5) / shades.length, 0.5)
  const stone = new THREE.MeshStandardMaterial({ color: "#19488c", emissive: "#3c96ff", emissiveIntensity: 1.35, emissiveMap: facets, roughness: 0.16, metalness: 0.36 })
  group.add(new THREE.Mesh(jewel, stone))
}

// Socket shared by the scholar's jewel and the eye between the druid's branches.
function staffFocus(group: THREE.Group, y: number) {
  const focus = new THREE.Object3D()
  focus.name = "staff-focus"
  focus.position.y = y
  group.add(focus)
}

// A druid's staff: two old stems wound about each other, parting at the head into an eye and closing over it, with a
// vine up the lower half. It stands on its foot at the origin, `length` tall.
// `held` is the height a closed hand takes it at, where it is drawn in to the hand's width. `wide` is for a hand made
// round a rod (rig.py): the staff is that wide from foot to eye, and nothing of it is drawn in.
export function staff(length: number, held = -1, wide = 0, what: "staff" | "quarterstaff" = "staff") {
  const TUBE = wide ? wide * 0.6 : RADIUS
  const group = new THREE.Group()
  group.name = "prop:staff"
  const eye = 0.26
  const shaft = length - eye
  const TURNS = 3.5
  const stem = (phase: number, side: number) => {
    const points: THREE.Vector3[] = []
    for (let i = 0; i <= 80; i++) {
      const t = i / 80
      const a = t * TURNS * 2 * Math.PI + phase
      // The two stems lie closer at the foot, and closest where a fist holds them: a staff as wide as the hand that
      // grips it shows through the knuckles. The whole staff is a little crooked.
      const out = wide ? wide * 0.4 : RADIUS * (0.6 + 0.45 * t) * (held < 0 ? 1 : 1 - 0.72 * Math.exp(-(((t * shaft - held) / 0.09) ** 2)))
      points.push(new THREE.Vector3(0.012 * Math.sin(t * 5.2) + out * Math.cos(a), t * shaft, 0.01 * Math.sin(t * 3.4 + 1) + out * Math.sin(a)))
    }
    const top = points[points.length - 1]
    for (const [x, y, z] of [
      [0.05, 0.06, 0.012],
      [0.062, 0.13, 0],
      [0.04, 0.2, -0.01],
      [0.004, 0.25, 0],
    ])
      points.push(new THREE.Vector3(top.x * 0.3 + side * x, shaft + y, z))
    return slim(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, false, "centripetal"), 300, TUBE, 8, false))
  }
  // Worn thin where the hand has held it: drawn in toward its middle line there, to the width a hand closes on.
  const slim = <T extends THREE.BufferGeometry>(made: T) => {
    if (held < 0 || wide) return made
    const at = made.attributes.position
    for (let i = 0; i < at.count; i++) {
      const y = at.getY(i)
      const t = y / shaft
      const [cx, cz] = [0.012 * Math.sin(t * 5.2), 0.01 * Math.sin(t * 3.4 + 1)]
      const most = Math.hypot(at.getX(i) - cx, at.getZ(i) - cz)
      const want = most + (Math.min(most, GRIP * 0.94) - most) * Math.exp(-(((y - held) / 0.085) ** 2))
      if (most > 1e-6) at.setXYZ(i, cx + ((at.getX(i) - cx) * want) / most, y, cz + ((at.getZ(i) - cz) * want) / most)
    }
    return made
  }
  // Bark: long streaks down the length, as light and as dents.
  const bark = (light: boolean) => {
    const cv = document.createElement("canvas")
    cv.width = 512
    cv.height = 64
    const g = cv.getContext("2d") as CanvasRenderingContext2D
    g.fillStyle = light ? "#3b3028" : "#808080"
    g.fillRect(0, 0, 512, 64)
    let seed = 7
    const rand = () => {
      seed = (seed * 16807) % 2147483647
      return seed / 2147483647
    }
    for (let i = 0; i < 260; i++) {
      const tone = 24 + rand() * 58
      const shade = light ? [tone, tone * 0.84, tone * 0.72] : Array(3).fill(60 + rand() * 140)
      g.strokeStyle = `rgba(${shade.map(Math.round).join(",")},${0.35 + rand() * 0.4})`
      g.lineWidth = 0.6 + rand() * 2.2
      const y = rand() * 64
      const x = rand() * 512
      g.beginPath()
      g.moveTo(x, y)
      g.bezierCurveTo(x + 30, y + rand() * 5 - 2.5, x + 70, y + rand() * 5 - 2.5, x + 60 + rand() * 120, y + rand() * 4 - 2)
      g.stroke()
    }
    const map = new THREE.CanvasTexture(cv)
    map.wrapS = map.wrapT = THREE.RepeatWrapping
    map.repeat.set(7, 1)
    if (light) map.colorSpace = THREE.SRGBColorSpace
    return map
  }
  const wood = new THREE.MeshStandardMaterial({ map: bark(true), bumpMap: bark(false), bumpScale: 1.6, roughness: 0.9, metalness: 0 })
  if (what === "quarterstaff") {
    scholarStaff(group, wood, length, wide || GRIP)
    return group
  }
  group.add(new THREE.Mesh(stem(0, 1), wood), new THREE.Mesh(stem(Math.PI, -1), wood))
  staffFocus(group, shaft + 0.13)
  const knot = new THREE.Mesh(new THREE.SphereGeometry(TUBE * 1.35, 12, 8), wood)
  knot.position.set(0, shaft + 0.25, 0)
  knot.scale.set(1, 0.8, 1)
  group.add(knot)
  const vine: THREE.Vector3[] = []
  for (let i = 0; i <= 70; i++) {
    const t = 0.1 + (i / 70) * 0.62
    const a = -t * 4.3 * 2 * Math.PI
    vine.push(
      new THREE.Vector3(0.012 * Math.sin(t * 5.2) + (wide ? wide * 1.06 : RADIUS * 1.75) * Math.cos(a), t * shaft, 0.01 * Math.sin(t * 3.4 + 1) + (wide ? wide * 1.06 : RADIUS * 1.75) * Math.sin(a))
    )
  }
  group.add(new THREE.Mesh(slim(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(vine), 220, 0.0036, 5, false)), new THREE.MeshStandardMaterial({ color: "#2f3a22", roughness: 0.9 })))
  return group
}

// A closed hand is made a hand that holds: its skin is moved off the line the staff takes through it, out to the
// staff's own width, so the fingers and the thumb lie round the staff and nothing of the staff shows through them. A
// fist with a pole pushed through it reads as a fist (the owner, 2026-11-15: "it needs to be holding the staff").
// Done once, in the mesh as it was modelled.
function wrap(root: THREE.Object3D, side: "L" | "R", palm: Palm, [along, out]: [number, number]) {
  if (root.userData.wrapped) return
  root.userData.wrapped = true
  const WIDE = GRIP * 1.06
  const axis = palm.along.clone().cross(palm.normal).normalize()
  root.traverse((o) => {
    if (!(o instanceof THREE.SkinnedMesh)) return
    const { position: pos, skinIndex: si, skinWeight: sw } = o.geometry.attributes
    const bone = o.skeleton.bones.findIndex((b) => b.name === `hand${side}`)
    if (!pos || !si || !sw || bone < 0) return
    const wrist = new THREE.Vector3().setFromMatrixPosition(o.skeleton.boneInverses[bone].clone().invert())
    const through = wrist.clone().addScaledVector(palm.along, along).addScaledVector(palm.normal, out)
    const before = (pos.array as Float32Array).slice()
    const moved = new Uint8Array(pos.count)
    const p = new THREE.Vector3()
    const off = new THREE.Vector3()
    for (let v = 0; v < pos.count; v++) {
      let w = 0
      for (let k = 0; k < 4; k++) if (si.getComponent(v, k) === bone) w += sw.getComponent(v, k)
      if (w < 0.3) continue
      p.fromBufferAttribute(pos, v).applyMatrix4(o.bindMatrix)
      off.copy(p).sub(through)
      const up = off.dot(axis)
      off.addScaledVector(axis, -up)
      const from = off.length()
      if (from >= WIDE || from < 1e-5) continue
      moved[v] = 1
      p.copy(through)
        .addScaledVector(axis, up)
        .addScaledVector(off, WIDE / from)
        .applyMatrix4(o.bindMatrixInverse)
      pos.setXYZ(v, p.x, p.y, p.z)
    }
    // The normals are left as they were: made again, they would crease the whole body along its texture's seams.
    pos.needsUpdate = true
    // Where the staff comes into the hand and goes out of it, the skin that lay across its way is taken out: the
    // hollow at the top of a closed hand, between the thumb and the first finger, and the one under the little
    // finger. Left in, the staff runs through skin. Only skin that faced along the staff: the hand's sides stay whole.
    const index = o.geometry.index
    if (!index) return
    const line = axis.clone().transformDirection(o.bindMatrixInverse)
    const corner = (i: number) => new THREE.Vector3(before[i * 3], before[i * 3 + 1], before[i * 3 + 2])
    const kept: number[] = []
    for (let f = 0; f < index.count; f += 3) {
      const [a, b, c] = [index.getX(f), index.getX(f + 1), index.getX(f + 2)]
      if (moved[a] && moved[b] && moved[c]) {
        const [pa, pb, pc] = [corner(a), corner(b), corner(c)]
        const faces = pb.sub(pa).cross(pc.sub(pa)).normalize()
        if (Math.abs(faces.dot(line)) > 0.45) continue
      }
      kept.push(a, b, c)
    }
    if (kept.length < index.count) o.geometry.setIndex(kept)
  })
}

// The way through a hand made round a rod, as rig.py left it on the skeleton: a point in the middle of the grip, the
// way the rod ran, upward, and how wide it was from its middle. In the figure's own space, as it was modelled.
export function wayThrough(root: THREE.Object3D) {
  let found: number[] | null = null
  root.traverse((o) => {
    if (Array.isArray(o.userData.tunnel) && o.userData.tunnel.length >= 7) found = o.userData.tunnel as number[]
  })
  const t = found as number[] | null
  return t ? { at: new THREE.Vector3(t[0], t[1], t[2]), runs: new THREE.Vector3(t[3], t[4], t[5]).normalize(), wide: t[6] } : null
}

// What the skeleton says the figure holds: "staff:R:2.1".
export function heldBy(root: THREE.Object3D): { what: "staff" | "quarterstaff"; hand: "L" | "R"; length: number } | null {
  let text = ""
  root.traverse((o) => {
    if (typeof o.userData.holds === "string") text = o.userData.holds
  })
  const [what, hand, length] = text.split(":")
  return (what === "staff" || what === "quarterstaff") && (hand === "L" || hand === "R") ? { what, hand, length: Number(length) || 2 } : null
}

// The prop a figure holds, added to it, and `update` to call each frame after its clip has moved it. `ground` is
// where its feet are, in its own space. Nothing, for a figure that holds nothing.
export function holdProps(root: THREE.Object3D, ground = 0) {
  const held = heldBy(root)
  const bone = (name: string) => root.getObjectByName(name)
  if (!held) return null
  const [chest, upper, fore, hand] = [bone("chest"), bone(`upperarm${held.hand}`), bone(`forearm${held.hand}`), bone(`hand${held.hand}`)]
  const palm = relaxHands(root).palm[held.hand]
  if (!chest || !upper || !fore || !hand || !palm) return null
  // The figure's left is +x, so its right hand is at -x and turns its palm toward +x.
  const side = held.hand === "L" ? 1 : -1
  // Everything below is in the figure's own space: its root may be turned, moved and scaled by whoever stands it.
  const own = new THREE.Quaternion()
  const local = (o: THREE.Object3D) => root.worldToLocal(o.getWorldPosition(new THREE.Vector3()))
  const turned = (o: THREE.Object3D) => own.clone().invert().multiply(o.getWorldQuaternion(new THREE.Quaternion()))
  root.updateWorldMatrix(true, true)
  root.getWorldQuaternion(own)
  const tall = local(bone("head") ?? chest).y - ground
  const way = wayThrough(root)
  // Where that hand's bone lay when the figure was modelled, to carry the way through it along with the hand.
  const rest = local(hand)
  // Where the wrist goes: out from the shoulder and forward of it, at the height of the chest, as her card holds it.
  // The elbow hangs under it at her side, so the forearm rises to the hand. Level, it is an arm stuck out sideways.
  // A hand made round a rod holds it as the sheet had it: the arm let down and a little out, the hand at the hip and
  // the staff planted beside her. The hand and the forearm keep nearly the angle they were modelled at, so the wrist
  // is hardly bent. Held high, that wrist would be bent back on itself.
  const reach = local(upper).add(new THREE.Vector3(...(way ? [side * 0.15, -0.3, 0.13] : [side * 0.1, -0.085, 0.15])).multiplyScalar(tall))
  // A fist's staff is drawn in where the fist comes, at the height the wrist is sent to.
  const prop = staff(held.length, palm.fist && !way ? reach.y - ground : -1, way ? way.wide * 0.97 : 0, held.what)
  prop.traverse((m) => {
    if (m instanceof THREE.Mesh) m.castShadow = m.receiveShadow = true
  })
  root.add(prop)
  const [alongUpper, alongFore] = [fore.position.clone().normalize(), hand.position.clone().normalize()]
  // Where in the hand it is held, along the hand from the wrist and out of the palm. An open hand takes it against
  // the palm, under the knuckles. A closed one has it inside the curl of its fingers: well along the hand and a little
  // to the palm's side. The middle of a closed hand is nearer the wrist than that, and a staff set there stands
  // against the heel of the hand with the fingers closed on nothing.
  const seat: [number, number] = palm.fist ? [palm.length * 0.6, Math.max(palm.middle[1], 0) + 0.012] : [palm.length * 0.47, RADIUS * 1.9]
  if (palm.fist && !way) wrap(root, held.hand, palm, seat)
  const pole = new THREE.Vector3(side * 0.12, -1, -0.3).normalize()
  let foot: THREE.Vector3 | null = null
  // The way the staff stands, foot to hand: the fist is turned to it, and it is found again from the fist.
  const stand = new THREE.Vector3(0, 1, 0)
  // A fist as it was modelled: the way it points, the way its palm faces, and across them, toward its thumb.
  const modelled = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(palm.along, palm.normal, palm.along.clone().cross(palm.normal)))

  const update = () => {
    root.updateWorldMatrix(true, false)
    root.getWorldQuaternion(own)
    chest.updateWorldMatrix(true, true)
    const [s, a, b] = [local(upper), local(upper).distanceTo(local(fore)), local(fore).distanceTo(local(hand))]
    // The elbow, by the two lengths of the arm: on the side of the line from shoulder to wrist that the pole is.
    const to = reach.clone().sub(s)
    const d = THREE.MathUtils.clamp(to.length(), Math.abs(a - b) + 1e-3, a + b - 1e-3)
    to.normalize()
    const along = (a * a + d * d - b * b) / (2 * a * d)
    const off = pole.clone().addScaledVector(to, -pole.dot(to)).normalize()
    const elbow = s
      .clone()
      .addScaledVector(to, a * along)
      .addScaledVector(off, a * Math.sqrt(Math.max(0, 1 - along * along)))
    const wrist = s.clone().addScaledVector(to, d)
    const within = turned(chest)
    upper.quaternion.setFromUnitVectors(alongUpper, elbow.clone().sub(s).normalize().applyQuaternion(within.clone().invert()))
    const upperTurn = within.clone().multiply(upper.quaternion)
    const level = wrist.clone().sub(elbow).normalize()
    fore.quaternion.setFromUnitVectors(alongFore, level.clone().applyQuaternion(upperTurn.clone().invert()))
    let turnHand: THREE.Quaternion | null = null
    if (way) {
      // The hand was modelled round a rod, so the rod's line through it is the staff's. The hand is turned the least
      // that brings that line to the way the staff stands.
      const foreTurn = upperTurn.clone().multiply(fore.quaternion)
      const swing = new THREE.Quaternion().setFromUnitVectors(way.runs.clone().applyQuaternion(foreTurn), stand)
      turnHand = foreTurn.clone().invert().multiply(swing).multiply(foreTurn)
    } else if (palm.fist) {
      // A fist grips along its knuckles, thumb uppermost. The forearm comes to a staff at whatever slope the elbow
      // gives it, so the fist is turned until the staff runs through it, pointing as near the forearm's way as that
      // allows. `modelled` has its third axis toward the thumb of a right hand, and away from a left's.
      const thumb = stand.clone().multiplyScalar(-side)
      const points = level.clone().addScaledVector(stand, -level.dot(stand)).normalize()
      const gripped = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(points, thumb.clone().cross(points), thumb))
      turnHand = upperTurn.clone().multiply(fore.quaternion).invert().multiply(gripped).multiply(modelled.clone().invert())
    }
    if (turnHand) {
      // What of that turn is a roll about the forearm is mostly the forearm's to make, as an arm's two bones make it,
      // and the rest is the wrist's. Read off the turn itself, it is steady from frame to frame: a roll found by
      // comparing two directions spins when they come near the forearm's own. One bone carries a whole forearm, so
      // all of the roll at the elbow would wring the sleeve there: it is shared, most above and some at the wrist.
      const about = turnHand.x * alongFore.x + turnHand.y * alongFore.y + turnHand.z * alongFore.z
      const roll = new THREE.Quaternion(alongFore.x * about, alongFore.y * about, alongFore.z * about, turnHand.w)
      if (roll.lengthSq() > 1e-8) {
        roll.normalize()
        if (roll.w < 0) roll.set(-roll.x, -roll.y, -roll.z, -roll.w)
        const above = new THREE.Quaternion().slerp(roll, 0.6)
        fore.quaternion.multiply(above)
        turnHand.premultiply(above.clone().invert())
      }
      hand.quaternion.copy(turnHand)
    } else {
      // The forearm is rolled about itself until the palm faces across the body, so the staff stands in the hand.
      const facing = palm.normal.clone().applyQuaternion(upperTurn.clone().multiply(fore.quaternion).multiply(hand.quaternion))
      const flat = (v: THREE.Vector3) => v.addScaledVector(level, -v.dot(level))
      const [now, want] = [flat(facing), flat(new THREE.Vector3(-side, 0, 0))]
      if (now.lengthSq() > 1e-6 && want.lengthSq() > 1e-6) fore.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(alongFore, Math.atan2(level.dot(now.clone().cross(want)), now.dot(want))))
    }
    fore.updateWorldMatrix(false, true)
    follow()
  }
  const follow = () => {
    root.getWorldQuaternion(own)
    const handTurn = turned(hand)
    const [alongHand, outOfPalm] = seat
    const grip = way
      ? local(hand).add(way.at.clone().sub(rest).applyQuaternion(handTurn))
      : local(hand).addScaledVector(palm.along.clone().applyQuaternion(handTurn), alongHand).addScaledVector(palm.normal.clone().applyQuaternion(handTurn), outOfPalm)
    // Planted where it first stood, a hand's width farther from the feet than the hand is: it leans in a little.
    foot ??= new THREE.Vector3(grip.x + side * 0.03, ground, grip.z + 0.05)
    stand.copy(grip).sub(foot).normalize()
    prop.position.copy(foot)
    prop.quaternion.setFromUnitVectors(Y, stand)
  }
  // Twice, so the fist has turned to the staff it stands on.
  update()
  update()
  return {
    prop,
    update,
    follow,
    dispose: () => {
      prop.removeFromParent()
      prop.traverse((m) => {
        if (!(m instanceof THREE.Mesh)) return
        const made = m.material as THREE.MeshStandardMaterial
        m.geometry.dispose()
        for (const x of [made.map, made.bumpMap]) x?.dispose()
        made.dispose()
      })
    },
  }
}
