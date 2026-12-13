import { posed, mul } from "../../../pipeline/pose.ts"
import fs from "node:fs"
import { execFileSync } from "node:child_process"
export function fit(m, l) {
  const { root, pos, p, index, values } = m
  const skin = root.listSkins()[0],
    train = []
  const samples = {
    "Idle Heavy": [0.07, 0.63],
    "Walk Heavy": [0.1, 0.7],
    Claw: [0.23, 0.45, 0.6, 0.67, 1.07, 1.7],
    "Claw Hook": [0.1, 0.2, 0.3, 0.4],
    Roar: [1.2, 1.63, 1.87, 2.3],
    Hit: [0.16],
    Fall: [0.87, 1.13, 1.5],
    Walk: [0.83],
  }
  for (const clip of root.listAnimations()) {
    const at = posed(clip)
    for (const t of samples[clip.getName()] ?? []) {
      const pose = at(t)
      skin.listJoints().forEach((b, i) => train.push(...mul(pose(b), skin.getInverseBindMatrices().getElement(i, []))))
    }
  }
  const save = (file, a) => fs.writeFileSync("work/" + file, new Uint8Array(a.buffer))
  save("training.f32", new Float32Array(train))
  save("tri.u32", Uint32Array.from(index))
  const attrs = ["POSITION", "NORMAL", "JOINTS_0", "WEIGHTS_0"]
  const data = attrs.map(values)
  save("skin.f32", new Float32Array(pos.flatMap((_, i) => data.flatMap((a) => a[i]))))
  execFileSync(process.env.PYTHON ?? "python3", ["src/fit.py", String(l)], { stdio: "inherit" })
  const b = fs.readFileSync("work/fit.f32"),
    v = new Float32Array(b.buffer, b.byteOffset, b.length / 4)
  for (let i = 0; i < pos.length; i++) {
    let start = i * 14
    for (const [k, n] of attrs.entries()) {
      const end = start + (k < 2 ? 3 : 4)
      p.getAttribute(n).setElement(i, Array.from(v.subarray(start, end)))
      start = end
    }
  }
}
