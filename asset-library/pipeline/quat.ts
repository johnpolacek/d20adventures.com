// Turns as quaternions, [x, y, z, w] as glTF keeps them, for the scripts that move a skeleton's clips about.

export type Quat = [number, number, number, number]
export type Vec = [number, number, number]

export const qmul = (a: Quat, b: Quat): Quat => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
]
export const qinv = (q: Quat): Quat => [-q[0], -q[1], -q[2], q[3]]
export const qall = (...q: Quat[]) => q.reduce(qmul)
// Where a turn takes a point.
export const qturn = ([x, y, z, w]: Quat, v: number[]): Vec => {
  const t = [2 * (y * v[2] - z * v[1]), 2 * (z * v[0] - x * v[2]), 2 * (x * v[1] - y * v[0])]
  return [v[0] + w * t[0] + y * t[2] - z * t[1], v[1] + w * t[1] + z * t[0] - x * t[2], v[2] + w * t[2] + x * t[1] - y * t[0]]
}
// Where a turn takes straight up.
export const qup = (q: Quat) => qturn(q, [0, 1, 0])
export const qunit = (q: ArrayLike<number>): Quat => {
  const long = Math.hypot(q[0], q[1], q[2], q[3]) || 1
  return [q[0] / long, q[1] / long, q[2] / long, q[3] / long]
}
// The turn between two, a share of the way, by the short way round.
export const qmix = (a: ArrayLike<number>, b: ArrayLike<number>, share: number): Quat => {
  const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -share : share
  return qunit([a[0] * (1 - share) + b[0] * s, a[1] * (1 - share) + b[1] * s, a[2] * (1 - share) + b[2] * s, a[3] * (1 - share) + b[3] * s])
}
// The least turn that takes one direction to another.
export const qbetween = (from: number[], to: number[]): Quat => {
  const [a, b] = [from, to].map((v) => {
    const long = Math.hypot(v[0], v[1], v[2]) || 1
    return [v[0] / long, v[1] / long, v[2] / long]
  })
  const dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  if (dot < -0.999999) return Math.abs(a[0]) < 0.9 ? qunit([0, -a[2], a[1], 0]) : qunit([-a[2], 0, a[0], 0])
  return qunit([a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0], 1 + dot])
}
// A world-space delta quaternion mirrored across the YZ plane (left <-> right, flipping X).
export const qmirrorX = ([x, y, z, w]: Quat): Quat => qunit([x, -y, -z, w])
// A turn about the world up (+Y) axis by `angle` radians.
export const qy = (angle: number): Quat => [0, Math.sin(angle / 2), 0, Math.cos(angle / 2)]
// Exact angle scaling of a delta quaternion toward identity (share = 0 -> identity, 1 -> unchanged).
export const qscale = (q: Quat, share: number): Quat => {
  const u = qunit(q)
  const w = u[3] < 0 ? -u[3] : u[3]
  const sign = u[3] < 0 ? -1 : 1
  const sinHalf = Math.hypot(u[0], u[1], u[2])
  if (sinHalf < 1e-6) return [0, 0, 0, 1]
  const half = Math.atan2(sinHalf, w) * share
  const k = (Math.sin(half) / sinHalf) * sign
  return qunit([u[0] * k, u[1] * k, u[2] * k, Math.cos(half)])
}
// The Y-axis twist angle of a world-space delta quaternion, in [-pi, pi].
export const qyaw = (q: Quat): number => {
  const angle = 2 * Math.atan2(q[1], q[3])
  return Math.atan2(Math.sin(angle), Math.cos(angle))
}
// Damps and clamps the world-Y yaw component of a delta quaternion via swing-twist decomposition.
export const qdampYaw = (q: Quat, factor: number, maxRad: number): Quat => {
  const twistY = qunit([0, q[1], 0, q[3]])
  const swing = qmul(qinv(twistY), q)
  const clamped = Math.max(-maxRad, Math.min(maxRad, qyaw(twistY) * factor))
  return qunit(qmul(qy(clamped), swing))
}
// The turn that stands a hand's own frame in the world: along its fingers, across its knuckles, and out of its palm.
export const qframe = (along: number[], across: number[]): Quat => {
  const unit = (v: number[]) => {
    const long = Math.hypot(v[0], v[1], v[2]) || 1
    return [v[0] / long, v[1] / long, v[2] / long]
  }
  const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
  const x = unit(along)
  const z = unit(cross(x, across))
  const y = cross(z, x)
  // The three as the columns of a turn, and that turn as a quaternion.
  const trace = x[0] + y[1] + z[2]
  if (trace > 0) {
    const s = Math.sqrt(trace + 1) * 2
    return qunit([(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4])
  }
  if (x[0] > y[1] && x[0] > z[2]) {
    const s = Math.sqrt(1 + x[0] - y[1] - z[2]) * 2
    return qunit([s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s])
  }
  if (y[1] > z[2]) {
    const s = Math.sqrt(1 + y[1] - x[0] - z[2]) * 2
    return qunit([(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s])
  }
  const s = Math.sqrt(1 + z[2] - x[0] - y[1]) * 2
  return qunit([(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s])
}
