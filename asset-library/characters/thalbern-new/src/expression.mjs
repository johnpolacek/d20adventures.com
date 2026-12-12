// Time in seconds, then closure, left and right brow lift and mouth corner
// pull. The lid translation weights are relative to 20 mm of travel.
const poses = {
  Idle: [
    [0, 0, 0, 0, 0],
    [0.54, 0, 0.03, -0.03, 0.06],
    [1.27, 0, 0.72, 0.22, 0.32],
    [1.62, 0, 0.42, 0.16, 0.24],
    [1.7, 1, 0.24, 0.06, 0.19],
    [1.74, 1, 0.19, 0, 0.16],
    [1.8, 0.42, 0.06, -0.05, 0.12],
    [1.9, 0, 0.01, -0.13, 0.1],
    [2.5, 0, 0, 0, 0],
  ],
  Hit: [
    [0, 0, 0, 0, 0],
    [0.09, 1, -0.93, -1, -0.86],
    [0.18, 1, -0.8, -0.9, -1],
    [0.32, 0, 0.35, 0.26, -0.2],
    [0.3667, 0, 0, 0, 0],
  ],
  Fall: [
    [0, 0, 0, 0, 0],
    [0.12, 0.66, -0.7, -0.9, -0.5],
    [0.3, 0, 0.7, 0.8, -0.7],
    [0.73, 0, 0.61, 0.71, -0.57],
    [0.9, 1, -0.3, -0.29, -0.22],
    [1.3, 1, 0, 0, 0],
  ],
  Shoot: [
    [0, 0, 0, 0, 0],
    [0.56, 0.06, -0.26, -0.5, -0.25],
    [1.36, 0.09, -0.22, -0.67, -0.38],
    [1.82, 0.02, 0.27, -0.23, 0.1],
    [2.26, 0, 0, 0, 0],
  ],
  Swing: [
    [0, 0, 0, 0, 0],
    [0.34, 0.1, -0.78, -0.83, -0.63],
    [0.8, 0.04, -0.37, -0.28, -0.32],
    [1.53, 0, 0, 0, 0],
  ],
  Dodge: [
    [0, 0, 0, 0, 0],
    [0.29, 0.08, -0.7, -0.89, -0.42],
    [0.77, 0, 0.21, 0.18, -0.14],
    [1, 0, 0, 0, 0],
  ],
}
export function facial(doc, clip) {
  const root = doc.getRoot()
  const keys = poses[clip.getName()] || [[0, 0, 0, 0, 0]]
  const nodes = root.listNodes()
  const joint = (n) => nodes.find((j) => j.getName() === n)
  const m = joint("Head").getWorldMatrix()
  const move = ([x, y, z]) => [0, 4, 8].map((k) => 0.001 * (x * m[k] + y * m[k + 1] + z * m[k + 2]))
  const input = clip.listChannels()[0].getSampler().getInput()
  function pose(t) {
    const j = keys.findIndex((k) => t < k[0])
    if (j === -1) return keys.at(-1)
    const a = keys[j - 1],
      b = keys[j],
      w = (t - a[0]) / (b[0] - a[0])
    return b.map((v, i) => a[i] + (v - a[i]) * w)
  }
  const paths = {
    LidTravel: ([, f]) => [0, -20 * f, 6.8 * Math.sin(f * Math.PI)],
    LidOuter: ([, f]) => [0, 0, 20 * f],
    LidInner: ([, f]) => [0, 0, -20 * f],
    LeftBrow: ([, , l]) => [0.55 * l, 2.9 * l, -0.38 * l],
    RightBrow: ([, , , r]) => [-0.6 * r, 2.7 * r, -0.36 * r],
    MouthCorner: ([, , , , p]) => [1.45 * p, 2.09 * p, -0.3 * p],
  }
  for (const [name, path] of Object.entries(paths)) {
    const node = joint(name)
    const rest = node.getTranslation()
    const values = new Float32Array(input.getCount() * 3)
    for (let i = 0; i < input.getCount(); i++) {
      const delta = move(path(pose(input.getScalar(i))))
      values.set(
        delta.map((d, j) => rest[j] + d),
        3 * i,
      )
    }
    const output = doc.createAccessor().setBuffer(root.listBuffers()[0]).setType("VEC3").setArray(values)
    const sampler = doc.createAnimationSampler().setInput(input).setOutput(output)
    clip.addSampler(sampler).addChannel(doc.createAnimationChannel().setSampler(sampler).setTargetNode(node).setTargetPath("translation"))
  }
}
