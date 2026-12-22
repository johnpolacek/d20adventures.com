// Two clean-up steps for clips, as asset-library/pipeline/pilot.ts has them. That file runs its build when it is
// imported, so they are copied here, for a figure built in metres from several parts.
import type { Document, Node } from "@gltf-transform/core"
import { type Quat, qall, qbetween, qinv, qmix, qmul, qturn } from "../../../pipeline/quat"
import { reader } from "../../../pipeline/retarget"

// A bow shot drawn to the jaw. A shot copied from another skeleton can end with the string hand out at the chest and
// well to the side, the arrow lying across the body: here the hand that draws is brought in under the jaw and the
// hand that holds the bow up level with it, so the arrow runs from the face to the mark. Each hand is moved by one
// fixed step, none of it before the hands begin to part and all of it at the full draw (`until`, in seconds) and
// after, so the shot keeps its shape and its loose. Each arm is then bent to reach: its elbow stays on the side it
// was, and the drawing arm's is set a little under the arrow and behind it. Measures are in centimetres of the
// figure's height.
//
// The drawing arm is set from its elbow. The elbow goes straight back from the shoulder, away from the mark, and so
// far under the arrow that the arm is raised no more than the skin bears (armcheck.ts: 105 degrees). The hand is then
// where the forearm reaches the arrow's line beside the face: on a figure with short arms that is under the ear and
// not at the chin, with the elbow bent as far as it goes.
//
// What is set beside the face is the knuckle the string and the arrow's nock are drawn from (hold.ts), not the wrist:
// the knuckle lies some 7 cm inside the wrist of a hand drawn up like this, and an arrow set by the wrist ran
// through the cheek.
//
// The drawing elbow bends 130 degrees at the most (`elbowMost`). At 150 the forearm lay flat on the upper arm and the
// sleeve between was crushed to a lump (the owner, 2026-11-27: "the elbow bend still looks bad"). At 130 the elbow
// shows its angle and the hand is drawn to the cheek by the ear, not the jaw.
const DRAW = { bowUnder: 3, side: 9.5, under: 0, elbowUnder: 12, elbowOut: 2, elbowMost: 130 }
export function draw(doc: Document, name: string, until: number, bow: "Left" | "Right" = "Left") {
  const clip = doc
    .getRoot()
    .listAnimations()
    .find((a) => a.getName() === name)
  const joints = doc.getRoot().listSkins()[0]?.listJoints() ?? []
  const find = (bone: string) => joints.find((j) => new RegExp(`(^|:)${bone}$`).test(j.getName()))
  const head = find("Head")
  if (!clip || !head) return null
  const cm = 0.01 // this figure is built in metres
  const read = reader(clip)
  type V = number[]
  const add = (a: V, b: V, by = 1) => a.map((v, k) => v + b[k] * by)
  const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  const unit = (a: V) => a.map((v) => v / (Math.hypot(...a) || 1))
  const posed = (node: Node | null, time: number): { q: Quat; p: V } => {
    if (!node) return { q: [0, 0, 0, 1], p: [0, 0, 0] }
    const up = posed(node.getParentNode(), time)
    const wide = node.getParentNode()?.getWorldScale() ?? [1, 1, 1]
    const moved = qturn(
      up.q,
      (read(node, "translation", time) as V).map((v, k) => v * wide[k])
    )
    return { q: qmul(up.q, read(node, "rotation", time) as Quat), p: add(up.p, moved) }
  }
  const sides = [bow, bow === "Left" ? "Right" : "Left"].map((side) => {
    const [arm, fore, hand] = [find(`${side}Arm`), find(`${side}ForeArm`), find(`${side}Hand`)]
    const keys = (node?: Node) =>
      clip
        .listChannels()
        .find((c) => c.getTargetNode() === node && c.getTargetPath() === "rotation")
        ?.getSampler()
    return { arm, fore, hand, armKeys: keys(arm), foreKeys: keys(fore) }
  })
  const input = sides[0].armKeys?.getInput()
  if (!input || sides.some((s) => !s.arm || !s.fore || !s.hand || !s.armKeys?.getOutput() || !s.foreKeys?.getOutput())) return null
  // Every frame as the clip has it, read before any of it is changed.
  const frames = Array.from({ length: input.getCount() }, (_, i) => {
    const time = input.getScalar(i)
    return {
      time,
      head: posed(head, time).p,
      arms: sides.map((s) => ({ above: posed(s.arm?.getParentNode() ?? null, time).q, at: [s.arm, s.fore, s.hand].map((n) => posed(n as Node, time).p) })),
    }
  })
  const apart = frames.map((f) => Math.hypot(...add(f.arms[0].at[2], f.arms[1].at[2], -1)))
  const full = frames.reduce((last, f, i) => (f.time <= until ? i : last), 0)
  const least = apart.slice(0, full + 1).indexOf(Math.min(...apart.slice(0, full + 1)))
  const share = frames.map((_, i) => {
    if (i <= least) return 0
    if (i >= full) return 1
    const t = Math.max(0, Math.min(1, (apart[i] - apart[least]) / (apart[full] - apart[least] || 1)))
    return t * t * (3 - 2 * t)
  })
  // Where the hands should be at the full draw: the mark is where the bow hand is from the head, flat on the ground.
  const at = frames[full]
  const aim = unit([at.arms[0].at[2][0] - at.head[0], 0, at.arms[0].at[2][2] - at.head[2]])
  const side = [aim[2], 0, -aim[0]].map((v) => v * (bow === "Left" ? -1 : 1))
  const bowTo = [at.arms[0].at[2][0], at.head[1] - DRAW.bowUnder * cm, at.arms[0].at[2][2]]
  const [from, elbowWas, wristWas] = at.arms[1].at
  const [upper, lower] = [Math.hypot(...add(elbowWas, from, -1)), Math.hypot(...add(wristWas, elbowWas, -1)) * 0.995]
  const level = at.head[1] - DRAW.under * cm
  const [rise, out] = [level - DRAW.elbowUnder * cm - from[1], DRAW.elbowOut * cm]
  const elbowTo = add(add(add(from, side, out), [0, 1, 0], rise), aim, -Math.sqrt(Math.max(0, upper * upper - rise * rise - out * out)))
  const beside = add(at.head, side, DRAW.side * cm)
  beside[1] = level
  // The wrist, for the knuckle to lie on the arrow's line beside the face: `knuckle` is how far the knuckle is from
  // the wrist, found by bending the arm and looking, a few times over.
  let knuckle: V = [0, 0, 0]
  const wristTo = () => {
    const line = add(beside, knuckle, -1)
    const gap = add(line, elbowTo, -1)
    return add(line, aim, -dot(gap, aim) + Math.sqrt(Math.max(0, dot(gap, aim) ** 2 - (dot(gap, gap) - lower * lower))))
  }
  const steps = [add(bowTo, at.arms[0].at[2], -1), add(wristTo(), wristWas, -1)]
  // Each arm bent to reach at the full draw, and the turn that takes it there kept: a share of that turn is given to
  // every frame. Bending each frame to reach on its own swings the elbow over the shoulder as the hand passes it.
  const bend = (n: number): [Quat, Quat] => {
    const [root, elbow, wrist] = at.arms[n].at
    const [l1, l2] = [Math.hypot(...add(elbow, root, -1)), Math.hypot(...add(wrist, elbow, -1))]
    const want = add(wrist, steps[n])
    const reach = Math.max(Math.abs(l1 - l2) + 1e-4, Math.min((l1 + l2) * 0.985, Math.hypot(...add(want, root, -1))))
    const toward = unit(add(want, root, -1))
    const to = add(root, toward, reach)
    // The elbow: on the circle both bones allow, to the side its hint lies.
    const reachOut = add(n === 1 ? elbowTo : elbow, root, -1)
    const off = unit(add(reachOut, toward, -dot(reachOut, toward)))
    const along = (l1 * l1 - l2 * l2 + reach * reach) / (2 * reach)
    const bent = add(add(root, toward, along), off, Math.sqrt(Math.max(0, l1 * l1 - along * along)))
    // The upper arm's turn as the world has it, and the forearm's as the upper arm has it: the elbow then bends
    // steadily further, and never back through itself.
    const [armOut, foreOut] = [sides[n].armKeys?.getOutput(), sides[n].foreKeys?.getOutput()]
    const armTurn = qbetween(unit(add(elbow, root, -1)), unit(add(bent, root, -1)))
    if (!armOut || !foreOut) return [armTurn, [0, 0, 0, 1] as Quat]
    const armWas = qmul(at.arms[n].above, armOut.getElement(full, [0, 0, 0, 1]) as Quat)
    const foreOwn = foreOut.getElement(full, [0, 0, 0, 1]) as Quat
    const foreNow = qmul(qbetween(unit(add(wrist, elbow, -1)), unit(add(to, bent, -1))), qmul(armWas, foreOwn))
    return [armTurn, qmul(qmul(qinv(qmul(armTurn, armWas)), foreNow), qinv(foreOwn))]
  }
  const [hand, first] = [sides[1].hand, find(`${bow === "Left" ? "Right" : "Left"}HandMiddle1`)]
  const [armKeys, foreKeys] = [sides[1].armKeys?.getOutput(), sides[1].foreKeys?.getOutput()]
  if (hand && first && armKeys && foreKeys) {
    const wide = hand.getWorldScale()
    const reach = first.getTranslation().map((v, k) => v * wide[k])
    const own = [armKeys, foreKeys].map((keys) => keys.getElement(full, [0, 0, 0, 1]) as Quat)
    for (let pass = 0; pass < 6; pass++) {
      const [armTurn, foreTurn] = bend(1)
      const arm = qmul(armTurn, qmul(at.arms[1].above, own[0]))
      knuckle = qturn(qall(arm, foreTurn, own[1], read(hand, "rotation", at.time) as Quat), reach)
      steps[1] = add(wristTo(), wristWas, -1)
    }
  }
  const turns = sides.map((_, n) => bend(n))
  const still: Quat = [0, 0, 0, 1]
  for (const [i, frame] of frames.entries()) {
    if (!share[i]) continue
    for (const [n, s] of sides.entries()) {
      const [armOut, foreOut] = [s.armKeys?.getOutput(), s.foreKeys?.getOutput()]
      if (!armOut || !foreOut) continue
      const armWas = qmul(frame.arms[n].above, armOut.getElement(i, [0, 0, 0, 1]) as Quat)
      const armNow = qmul(qmix(still, turns[n][0], share[i]), armWas)
      armOut.setElement(i, qmul(qinv(frame.arms[n].above), armNow))
      // The elbow bent no further than the skin bears: the clip's own bend and the draw's together can fold it shut.
      const [upperLine, foreLine] = [unit(s.fore?.getTranslation() ?? [0, 1, 0]), unit(s.hand?.getTranslation() ?? [0, 1, 0])]
      const own = qmul(qmix(still, turns[n][1], share[i]), foreOut.getElement(i, [0, 0, 0, 1]) as Quat)
      const line = qturn(own, foreLine)
      const most = (DRAW.elbowMost * Math.PI) / 180
      const bend = Math.acos(Math.max(-1, Math.min(1, dot(upperLine, line))))
      const across = unit(add(line, upperLine, -dot(line, upperLine)))
      const kept =
        bend > most
          ? qmul(
              qbetween(
                line,
                add(
                  upperLine.map((v) => v * Math.cos(most)),
                  across,
                  Math.sin(most)
                )
              ),
              own
            )
          : own
      foreOut.setElement(i, kept)
    }
  }
  return steps.map((step) => Math.hypot(...step) / cm)
}

// An arm kept from being raised past a limit in a clip, in degrees up from hanging as the chest has it. The limit is
// come to gently: from twenty degrees under it the arm gives up more and more of its lift and never passes it, so a
// cut still rises and falls and has no flat top. The forearm and hand keep their own turns and come down with it.
// The skin of a shoulder made in one piece with its plates is at its worst with the arm out level or higher.
export function ease(doc: Document, name: string, limit: number) {
  const clip = doc
    .getRoot()
    .listAnimations()
    .find((a) => a.getName() === name)
  const joints = doc.getRoot().listSkins()[0]?.listJoints() ?? []
  const find = (bone: string) => joints.find((j) => new RegExp(`(^|:)${bone}$`).test(j.getName()))
  const chest = find("Spine2")
  if (!clip || !chest) return null
  const read = reader(clip)
  // A bone's turn in the world at a moment: its own on its parent's, to the top.
  const turned = (node: Node | null, time: number): Quat => {
    if (!node) return [0, 0, 0, 1]
    const up = node.getParentNode()
    const own = read(node, "rotation", time) as Quat
    return up ? qmul(turned(up, time), own) : own
  }
  const chestRest = chest.getWorldRotation() as Quat
  const knee = limit - 20
  let most = 0
  for (const side of ["Left", "Right"]) {
    const [arm, fore] = [find(`${side}Arm`), find(`${side}ForeArm`)]
    const sampler = clip
      .listChannels()
      .find((c) => c.getTargetNode() === arm && c.getTargetPath() === "rotation")
      ?.getSampler()
    const [input, output] = [sampler?.getInput(), sampler?.getOutput()]
    if (!arm || !fore || !input || !output) continue
    for (let i = 0; i < output.getCount(); i++) {
      const time = input.getScalar(i)
      const above = turned(arm.getParentNode(), time)
      const own = output.getElement(i, [0, 0, 0, 1]) as Quat
      const along = qturn(qmul(above, own), fore.getTranslation())
      const long = Math.hypot(...along) || 1
      const u = along.map((v) => v / long)
      const down = qturn(qmul(turned(chest, time), qinv(chestRest)), [0, -1, 0])
      const cos = Math.max(-1, Math.min(1, u[0] * down[0] + u[1] * down[1] + u[2] * down[2]))
      const raised = (Math.acos(cos) * 180) / Math.PI
      most = Math.max(most, raised)
      if (raised <= knee) continue
      const to = knee + (limit - knee) * (1 - Math.exp(-(raised - knee) / (limit - knee)))
      // The arm's line turned toward the chest's down by what it gives up.
      const across = [0, 1, 2].map((k) => down[k] - cos * u[k])
      const wide = Math.hypot(...across) || 1
      const by = ((raised - to) * Math.PI) / 180
      const lowered = [0, 1, 2].map((k) => u[k] * Math.cos(by) + (across[k] / wide) * Math.sin(by))
      output.setElement(i, qall(qinv(above), qbetween(u, lowered), above, own))
    }
  }
  return most
}

// The soles kept on the ground. A clip copied from another skeleton sinks or floats a boot by the difference between
// the two feet. Each ankle is lifted by what its boot goes under, the knee bending to allow it and the foot keeping
// its own turn. A figure that stands through a clip (`stands`) is brought down to the ground as well.
export function plant(doc: Document, name: string, stands: boolean, loops: boolean) {
  const clip = doc
    .getRoot()
    .listAnimations()
    .find((a) => a.getName() === name)
  const joints = doc.getRoot().listSkins()[0]?.listJoints() ?? []
  if (!clip) return null
  const read = reader(clip)
  type V = number[]
  const add = (a: V, b: V, by = 1) => a.map((v, k) => v + b[k] * by)
  const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  const unit = (a: V) => a.map((v) => v / (Math.hypot(...a) || 1))
  const posed = (node: Node | null, time: number): { q: Quat; p: V } => {
    if (!node) return { q: [0, 0, 0, 1], p: [0, 0, 0] }
    const up = posed(node.getParentNode(), time)
    return { q: qmul(up.q, read(node, "rotation", time) as Quat), p: add(up.p, qturn(up.q, read(node, "translation", time) as V)) }
  }
  const moved: number[] = []
  const legs = [] as { keys: ReturnType<typeof samplers>; frames: { above: Quat; at: { q: Quat; p: V }[]; low: number }[] }[]
  const samplers = (nodes: Node[]) =>
    nodes.map((node) =>
      clip
        .listChannels()
        .find((c) => c.getTargetNode() === node && c.getTargetPath() === "rotation")
        ?.getSampler()
    )
  for (const side of ["Left", "Right"]) {
    const leg = ["UpLeg", "Leg", "Foot", "ToeBase"].map((b) => joints.find((j) => j.getName() === side + b) as Node)
    const [foot, toe] = [joints.indexOf(leg[2]), joints.indexOf(leg[3])]
    const rest = [leg[2], leg[3]].map((j) => j.getWorldTranslation() as V)
    // The points of the boot near the ground, each with its share between the foot and its toes.
    const sole: { p: V; toe: number }[] = []
    for (const prim of doc
      .getRoot()
      .listMeshes()
      .flatMap((m) => m.listPrimitives())) {
      const [P, J, W] = ["POSITION", "JOINTS_0", "WEIGHTS_0"].map((a) => prim.getAttribute(a))
      if (!P || !J || !W) continue
      for (let i = 0; i < P.getCount(); i++) {
        const p = P.getElement(i, [0, 0, 0])
        if (p[1] > 0.05) continue
        const [j, w] = [J.getElement(i, [0, 0, 0, 0]), W.getElement(i, [0, 0, 0, 0])]
        const of = (b: number) => j.reduce((sum, v, k) => sum + (v === b ? w[k] : 0), 0)
        if (of(foot) + of(toe) > 0.9) sole.push({ p, toe: of(toe) / (of(foot) + of(toe)) })
      }
    }
    const keys = samplers(leg.slice(0, 3))
    const input = keys[0]?.getInput()
    if (!input || !sole.length || keys.some((k) => !k?.getOutput())) return null
    const frames = Array.from({ length: input.getCount() }, (_, i) => {
      const time = input.getScalar(i)
      const at = leg.map((node) => posed(node, time))
      const low = Math.min(...sole.map(({ p, toe: t }) => [2, 3].reduce((y, n) => y + (n === 3 ? t : 1 - t) * (at[n].p[1] + qturn(at[n].q, add(p, rest[n - 2], -1))[1]), 0)))
      return { above: posed(leg[0].getParentNode(), time).q, at, low }
    })
    legs.push({ keys, frames })
  }
  // What both boots go under all through, the hips are raised by, so the knees stay as straight as the clip has them.
  const hips = joints.find((j) => j.getName() === "Hips")
  const height = clip
    .listChannels()
    .find((c) => c.getTargetNode() === hips && c.getTargetPath() === "translation")
    ?.getSampler()
    ?.getOutput()
  const under = legs[0].frames.map((f, i) => -Math.max(f.low, legs[1].frames[Math.min(i, legs[1].frames.length - 1)].low))
  const raise = height ? Math.max(0, under.reduce((a, b) => a + b, 0) / under.length) : 0
  if (height && raise) for (let i = 0; i < height.getCount(); i++) height.setElement(i, add(height.getElement(i, [0, 0, 0]), [0, raise, 0]))
  for (const { keys, frames } of legs) {
    for (const f of frames) {
      f.low += raise
      for (const a of f.at) a.p = add(a.p, [0, raise, 0])
    }
    // What each frame wants, the most of its neighbours' and then their mean, so no lift comes in a jerk.
    const want = frames.map((f) => (stands ? -f.low : Math.max(0, -f.low)))
    // A clip that loops has its first frame again as its last, so its neighbours are counted round the join.
    const round = (list: number[], i: number) => (loops ? list[(i + list.length - 1) % (list.length - 1)] : list[Math.max(0, Math.min(list.length - 1, i))])
    const near = (list: number[], i: number, n: number) => Array.from({ length: 2 * n + 1 }, (_, k) => round(list, i + k - n))
    const most = stands ? want : want.map((_, i) => Math.max(...near(want, i, 2)))
    const lift = most.map((_, i) => near(most, i, 2).reduce((a, b) => a + b, 0) / near(most, i, 2).length)
    for (const [i, { above, at }] of frames.entries()) {
      const [root, knee, ankle] = at.map((a) => a.p)
      const [l1, l2] = [Math.hypot(...add(knee, root, -1)), Math.hypot(...add(ankle, knee, -1))]
      const line = add(add(ankle, [0, lift[i], 0]), root, -1)
      const reach = Math.min((l1 + l2) * 0.9995, Math.hypot(...line))
      const toward = unit(line)
      const to = add(root, toward, reach)
      const out = add(knee, root, -1)
      const off = unit(add(out, toward, -dot(out, toward)))
      const along = (l1 * l1 - l2 * l2 + reach * reach) / (2 * reach)
      const bent = add(add(root, toward, along), off, Math.sqrt(Math.max(0, l1 * l1 - along * along)))
      const thigh = qmul(qbetween(unit(out), unit(add(bent, root, -1))), at[0].q)
      const shin = qmul(qbetween(unit(add(ankle, knee, -1)), unit(add(to, bent, -1))), at[1].q)
      keys[0]?.getOutput()?.setElement(i, qmul(qinv(above), thigh))
      keys[1]?.getOutput()?.setElement(i, qmul(qinv(thigh), shin))
      keys[2]?.getOutput()?.setElement(i, qmul(qinv(shin), at[2].q))
    }
    moved.push(Math.max(...lift.map(Math.abs)))
  }
  return moved
}
