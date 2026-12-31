// What the moves posed by hand share (cut.ts, dodge.ts), and a figure's own skeleton to pose one on.
import type { Animation, Document, Node } from "@gltf-transform/core"
import { MathUtils, Matrix4, Object3D, Quaternion, Vector3 } from "three"
import { type Mat, skinPoint } from "./pose"
import { reader } from "./retarget"

export const V = (v: readonly number[] = [0, 0, 0]) => new Vector3(v[0], v[1], v[2])
export const RAD = Math.PI / 180
const FPS = 60
type Side = "Left" | "Right"

// A curve through keys that never swings past one (Fritsch and Carlson).
export function curve(keys: readonly { t: number; v: number[] }[]) {
  const n = keys.length
  const size = keys[0].v.length
  const slope = keys.map(() => new Array<number>(size).fill(0))
  for (let i = 1; i < n - 1; i++)
    for (let k = 0; k < size; k++) {
      const [h0, h1] = [keys[i].t - keys[i - 1].t, keys[i + 1].t - keys[i].t]
      const [d0, d1] = [(keys[i].v[k] - keys[i - 1].v[k]) / h0, (keys[i + 1].v[k] - keys[i].v[k]) / h1]
      if (d0 * d1 > 0) slope[i][k] = (3 * (h0 + h1)) / ((2 * h1 + h0) / d0 + (h1 + 2 * h0) / d1)
    }
  return (t: number) => {
    const i = Math.max(0, Math.min(n - 2, keys.findIndex((k) => k.t > t) < 0 ? n - 2 : keys.findIndex((k) => k.t > t) - 1))
    const h = keys[i + 1].t - keys[i].t
    const s = MathUtils.clamp((t - keys[i].t) / h, 0, 1)
    return keys[i].v.map((a, k) => {
      const b = keys[i + 1].v[k]
      return a * (1 + 2 * s) * (1 - s) ** 2 + slope[i][k] * h * s * (1 - s) ** 2 + b * s * s * (3 - 2 * s) + slope[i + 1][k] * h * s * s * (s - 1)
    })
  }
}
export const line = (keys: [number, number][]) => {
  const c = curve(keys.map(([t, v]) => ({ t, v: [v] })))
  return (t: number) => c(t)[0]
}

export const basis = (y: Vector3, z: Vector3) => new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(y.clone().cross(z), y, z))
// How a bone along `dir` lies when its joint bends toward `pole`.
export const plane = (dir: Vector3, pole: Vector3) => basis(dir, pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize())

/** The figure standing as `stance` has it at its first frame, its toes on the ground. Null for a skeleton that is no person's. */
export function rig(doc: Document, stance: Animation) {
  const skin = doc.getRoot().listSkins()[0]
  if (!skin) return null
  const nodes = new Map<Object3D, Node>()
  const made = new Map<Node, Object3D>()
  const make = (node: Node): Object3D => {
    const had = made.get(node)
    if (had) return had
    const o = new Object3D()
    o.position.fromArray(node.getTranslation())
    o.quaternion.fromArray(node.getRotation())
    o.scale.fromArray(node.getScale())
    made.set(node, o)
    nodes.set(o, node)
    const up = node.getParentNode()
    if (up) make(up).add(o)
    return o
  }
  const bones = new Map(skin.listJoints().map((j) => [j.getName().replace(/^mixamorig:?|^.*:/, ""), make(j)]))
  if (["Hips", "Spine", "Head", "LeftToeBase", "RightToeBase", "LeftForeArm", "RightForeArm"].some((n) => !bones.has(n))) return null
  const bone = (n: string) => {
    const b = bones.get(n)
    if (!b) throw new Error(`no ${n} to pose`)
    return b
  }
  let root = bone("Hips")
  while (root.parent) root = root.parent
  const at = (n: string) => bone(n).getWorldPosition(V())
  const world = (n: string) => bone(n).getWorldQuaternion(new Quaternion())
  const way = (a: string, b: string) => at(b).sub(at(a)).normalize()
  const setWorld = (n: string, q: Quaternion) => {
    const b = bone(n)
    b.quaternion.copy((b.parent as Object3D).getWorldQuaternion(new Quaternion()).invert().multiply(q)).normalize()
    b.updateMatrixWorld(true)
  }
  // Turned about a line through its own joint, `axis` in the figure's frame: x to its left, y up, z ahead.
  const turn = (n: string, axis: readonly number[], degrees: number) => setWorld(n, world(n).premultiply(new Quaternion().setFromAxisAngle(V(axis).normalize(), degrees * RAD)))

  root.updateMatrixWorld(true)
  const lowest = () => Math.min(at("LeftToeBase").y, at("RightToeBase").y)
  const ground = lowest()
  // Every point of the figure, those on no foot apart, for how low its clothes hang.
  const cloth: { p: number[]; j: number[]; w: number[] }[] = []
  const shoes: typeof cloth = []
  const joints = skin.listJoints()
  const shod = joints.map((j) => /(Foot|Toe\w*|_End|_end)$/.test(j.getName()))
  for (const prim of doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives())) {
    const [pos, J, W] = [prim.getAttribute("POSITION"), prim.getAttribute("JOINTS_0"), prim.getAttribute("WEIGHTS_0")]
    if (!pos || !J || !W) continue
    for (let i = 0; i < pos.getCount(); i++) {
      const [j, w] = [J.getElement(i, [0, 0, 0, 0]), W.getElement(i, [0, 0, 0, 0])]
      const worn = j.some((n, k) => w[k] > 0.05 && shod[n]) ? shoes : cloth
      worn.push({ p: pos.getElement(i, [0, 0, 0]), j, w })
    }
  }
  const binds = joints.map((_, i) => new Matrix4().fromArray(skin.getInverseBindMatrices()?.getElement(i, new Array(16).fill(0)) ?? new Matrix4().elements))
  const lowestOf = (points: typeof cloth) => {
    const skinned = joints.map((j, i) => make(j).matrixWorld.clone().multiply(binds[i]).elements as Mat)
    return points.map(({ p, j, w }) => skinPoint(p, j, w, skinned)[1])
  }
  const least = (points: typeof cloth) => lowestOf(points).reduce((a, b) => Math.min(a, b), Infinity)
  const sole = least([...cloth, ...shoes])
  const rest = new Map([...bones].map(([n, b]) => [n, b.quaternion.clone()]))
  const read = reader(stance)
  for (const [o, node] of nodes) {
    o.position.fromArray(read(node, "translation", 0))
    o.quaternion.fromArray(read(node, "rotation", 0))
  }
  root.updateMatrixWorld(true)
  const hipsUp = bone("Hips").parent as Object3D
  const placeHips = (p: Vector3) => {
    bone("Hips").position.copy(hipsUp.worldToLocal(p.clone()))
    root.updateMatrixWorld(true)
  }
  placeHips(at("Hips").add(V([0, ground - lowest(), 0])))
  const ready = new Map([...bones].map(([n, b]) => [n, { q: b.quaternion.clone(), p: b.position.clone() }]))
  const stood = at("Hips")
  const foot = (side: Side) => {
    const [thigh, shin, straight] = [way(`${side}UpLeg`, `${side}Leg`), way(`${side}Leg`, `${side}Foot`), way(`${side}UpLeg`, `${side}Foot`)]
    const pole = thigh.clone().addScaledVector(straight, -thigh.dot(straight)).normalize()
    return {
      ankle: at(`${side}Foot`),
      turn: world(`${side}Foot`),
      toe: at(`${side}ToeBase`),
      pole,
      thigh: plane(thigh, pole).invert().multiply(world(`${side}UpLeg`)),
      shin: plane(shin, pole).invert().multiply(world(`${side}Leg`)),
    }
  }
  const feet = { Left: foot("Left"), Right: foot("Right") }

  // A long cloak's own bones (cloak.ts), two chains from the hips, each link turning on the one before.
  const chains = ["Left", "Right"].map((side) => [1, 2, 3].map((k) => `Cloak${side}${k}`)).filter((c) => c.every((n) => bones.has(n)))
  // The hem hangs about a link's length below the last of them.
  const tip = ([, b, c]: string[]) => at(c).multiplyScalar(2).sub(at(b)).y
  const hung = chains.map((c) => ({ c, turn: world(c[0]), tip: tip(c) }))

  const heights = lowestOf(cloth)
  const long = stood.y - ground
  const near = cloth.filter((_, i) => heights[i] < ground + long * 0.4)
  const hem = Math.min(sole, heights.reduce((a, b) => Math.min(a, b), Infinity))

  return {
    // How high the hips stand, which every length of a move is a share of.
    high: stood.y - ground,
    bones,
    turn,
    world,
    // Back to the ready stance, the hips moved by `by`.
    stand(by: Vector3) {
      for (const [n, r] of ready) {
        bone(n).quaternion.copy(r.q)
        bone(n).position.copy(r.p)
      }
      placeHips(stood.clone().add(by))
    },
    // A leg bent to where its foot is wanted, the knee over the toes. The foot tips about its ball by `tip` degrees.
    leg(side: Side, move: Vector3, tip = 0) {
      const f = feet[side]
      const across = f.toe.clone().sub(f.ankle).setY(0).normalize()
      across.set(across.z, 0, -across.x)
      const by = new Quaternion().setFromAxisAngle(across, tip * RAD)
      const to = f.ankle.clone().sub(f.toe).applyQuaternion(by).add(f.toe).add(move)
      const [hip, knee, ankle] = [at(`${side}UpLeg`), at(`${side}Leg`), at(`${side}Foot`)]
      const [a, b] = [hip.distanceTo(knee), knee.distanceTo(ankle)]
      const straight = to.clone().sub(hip)
      const long = straight.length()
      const far = Math.min(long, (a + b) * 0.995)
      straight.normalize()
      const pole = f.pole.clone().addScaledVector(straight, -f.pole.dot(straight)).normalize()
      const down = (a * a + far * far - b * b) / (2 * far)
      const bent = hip.clone().addScaledVector(straight, down).addScaledVector(pole, Math.sqrt(Math.max(0, a * a - down * down)))
      setWorld(`${side}UpLeg`, plane(bent.clone().sub(hip).normalize(), pole).multiply(f.thigh))
      setWorld(`${side}Leg`, plane(hip.clone().addScaledVector(straight, far).sub(bent).normalize(), pole).multiply(f.shin))
      setWorld(`${side}Foot`, f.turn.clone().premultiply(by))
      // The toes stay flat while the heel is up.
      if (tip) setWorld(`${side}ToeBase`, world(`${side}ToeBase`).premultiply(new Quaternion().setFromAxisAngle(across, -tip * RAD * (move.y > 0.02 ? 0.3 : 1))))
      // How far short of its place the foot fell, in metres.
      return long - far
    },
    // How far the clothes hang below where they do in the stance, or below the ground if they stop short of it.
    sunk() {
      return Math.max(0, hem - least(near))
    },
    // The cloak left to hang as it does in the stance, and trailed out behind as far as its hem would go into the ground.
    trail() {
      for (const { c, turn: stoodTurn, tip: wanted } of hung) {
        const swung = (each: number) => {
          setWorld(c[0], stoodTurn)
          for (const n of c.slice(1)) bone(n).quaternion.copy((ready.get(n) as { q: Quaternion }).q)
          root.updateMatrixWorld(true)
          for (const n of c) turn(n, [1, 0, 0], each)
          return tip(c)
        }
        if (swung(0) >= wanted) continue
        let [a, b] = [0, 40]
        for (let i = 0; i < 14; i++) {
          const mid = (a + b) / 2
          if (swung(mid) < wanted) a = mid
          else b = mid
        }
        swung(b)
      }
    },
    // The bones that share the shoulder's turn and the forearm's (pilot.ts).
    share() {
      for (const side of ["Left", "Right"]) {
        bones.get(`${side}ArmHalf`)?.quaternion.copy(rest.get(`${side}Arm`) as Quaternion).slerp(bone(`${side}Arm`).quaternion, 0.5)
        const roll = bones.get(`${side}ForeArmRoll`)
        if (!roll) continue
        const axis = bone(`${side}Hand`).position.clone().normalize()
        const delta = bone(`${side}Hand`).quaternion.clone().multiply((rest.get(`${side}Hand`) as Quaternion).clone().invert())
        const a = 2 * Math.atan2(V([delta.x, delta.y, delta.z]).dot(axis), delta.w)
        roll.quaternion.setFromAxisAngle(axis, MathUtils.clamp(Math.atan2(Math.sin(a), Math.cos(a)), -110 * RAD, 110 * RAD) * 0.75).multiply(rest.get(`${side}ForeArmRoll`) as Quaternion)
      }
    },
    // The clip `name`, `long` seconds of whatever `pose` puts the skeleton in.
    write(name: string, long: number, pose: (t: number) => void) {
      const count = Math.round(long * FPS) + 1
      const times = new Float32Array(count)
      const tracks = new Map([...bones.keys()].filter((n) => !/^Lid/.test(n)).map((n) => [n, new Float32Array(count * 4)]))
      const places = new Float32Array(count * 3)
      const last = new Map<string, Quaternion>()
      for (let i = 0; i < count; i++) {
        times[i] = Math.min(i / FPS, long)
        pose(times[i])
        for (const [n, out] of tracks) {
          const q = bone(n).quaternion.clone()
          const before = last.get(n)
          if (before && before.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w)
          last.set(n, q)
          q.toArray(out, i * 4)
        }
        bone("Hips").position.toArray(places, i * 3)
      }
      const buffer = doc.getRoot().listBuffers()[0]
      const clip = doc.createAnimation(name)
      const input = doc.createAccessor().setType("SCALAR").setArray(times).setBuffer(buffer)
      const add = (n: string, path: "rotation" | "translation", values: Float32Array<ArrayBuffer>) => {
        const output = doc.createAccessor().setType(path === "rotation" ? "VEC4" : "VEC3").setArray(values).setBuffer(buffer)
        const sampler = doc.createAnimationSampler().setInput(input).setOutput(output).setInterpolation("LINEAR")
        clip.addSampler(sampler).addChannel(doc.createAnimationChannel().setTargetNode(nodes.get(bone(n)) as Node).setTargetPath(path).setSampler(sampler))
      }
      for (const [n, values] of tracks) add(n, "rotation", values)
      add("Hips", "translation", places)
      return long
    },
  }
}
