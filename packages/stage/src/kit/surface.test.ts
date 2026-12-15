import assert from "node:assert/strict"
import { test } from "node:test"
import { type Field, surfaceGeometry, surfaceOf } from "./surface"

const smin = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.min(a, b) - h * h * k * 0.25
}

test("sphere SDF produces a closed mesh with outward-facing normals and expected bounds", () => {
  const radius = 0.75
  const sphere: Field = (x, y, z) => Math.hypot(x, y, z) - radius
  const surface = surfaceOf(sphere, [-1.2, -1.2, -1.2], [1.2, 1.2, 1.2], 0.15)

  assert.ok(surface.index.length > 0, "expected non-zero triangle indices")
  assert.equal(surface.index.length % 3, 0, "index count must be a multiple of 3")
  const vertCount = surface.positions.length / 3
  assert.ok(vertCount > 20, "expected a well-sampled sphere mesh")
  assert.equal(surface.normals.length, surface.positions.length)

  // Every vertex lies near the sphere radius with a unit outward-facing normal.
  let minX = Infinity, maxX = -Infinity
  let minY = Infinity, maxY = -Infinity
  let minZ = Infinity, maxZ = -Infinity
  for (let i = 0; i < vertCount; i++) {
    const x = surface.positions[i * 3]
    const y = surface.positions[i * 3 + 1]
    const z = surface.positions[i * 3 + 2]
    const nx = surface.normals[i * 3]
    const ny = surface.normals[i * 3 + 1]
    const nz = surface.normals[i * 3 + 2]
    const r = Math.hypot(x, y, z)
    const nl = Math.hypot(nx, ny, nz)
    assert.ok(Math.abs(r - radius) < 0.02, `vertex radius ${r} drifted from ${radius}`)
    assert.ok(Math.abs(nl - 1) < 1e-4, `normal length ${nl} is not unit`)
    const dot = (x * nx + y * ny + z * nz) / r
    assert.ok(dot > 0.95, `vertex normal not outward-facing (dot=${dot})`)
    minX = Math.min(minX, x); maxX = Math.max(maxX, x)
    minY = Math.min(minY, y); maxY = Math.max(maxY, y)
    minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z)
  }
  for (const bound of [minX, minY, minZ]) assert.ok(Math.abs(bound + radius) < 0.05, `min bound ${bound}`)
  for (const bound of [maxX, maxY, maxZ]) assert.ok(Math.abs(bound - radius) < 0.05, `max bound ${bound}`)

  // Every triangle is wound outward, and every directed edge has an opposite twin (closed / watertight).
  const edges = new Map<string, number>()
  for (let t = 0; t < surface.index.length; t += 3) {
    const a = surface.index[t]
    const b = surface.index[t + 1]
    const c = surface.index[t + 2]
    const ax = surface.positions[a * 3], ay = surface.positions[a * 3 + 1], az = surface.positions[a * 3 + 2]
    const bx = surface.positions[b * 3], by = surface.positions[b * 3 + 1], bz = surface.positions[b * 3 + 2]
    const cx = surface.positions[c * 3], cy = surface.positions[c * 3 + 1], cz = surface.positions[c * 3 + 2]
    const ux = bx - ax, uy = by - ay, uz = bz - az
    const vx = cx - ax, vy = cy - ay, vz = cz - az
    const fnx = uy * vz - uz * vy
    const fny = uz * vx - ux * vz
    const fnz = ux * vy - uy * vx
    const mx = (ax + bx + cx) / 3, my = (ay + by + cz) / 3, mz = (az + bz + cz) / 3
    assert.ok(fnx * mx + fny * my + fnz * mz > 0, "triangle is wound inward")
    for (const [u, v] of [[a, b], [b, c], [c, a]] as const) {
      const k = `${u}:${v}`
      edges.set(k, (edges.get(k) ?? 0) + 1)
    }
  }
  for (const [key, count] of edges) {
    assert.equal(count, 1, `non-manifold directed edge ${key} appeared ${count} times`)
    const [u, v] = key.split(":")
    assert.equal(edges.get(`${v}:${u}`), 1, `open boundary edge ${key} has no opposite twin`)
  }

  // surfaceGeometry wraps into a Three.js BufferGeometry with valid bounds.
  const geo = surfaceGeometry(sphere, [-1.2, -1.2, -1.2], [1.2, 1.2, 1.2], 0.15)
  assert.equal(geo.attributes.position.count, vertCount)
  assert.equal(geo.attributes.normal.count, vertCount)
  assert.equal(geo.index?.count, surface.index.length)
  assert.ok(geo.boundingBox && Math.abs(geo.boundingBox.max.x - radius) < 0.05)
  assert.ok(geo.boundingSphere && Math.abs(geo.boundingSphere.radius - radius) < 0.05)
  geo.dispose()
})

test("mirror: true matches unmirrored output on a symmetric blended-sphere SDF while evaluating fewer cells", () => {
  const baseField: Field = (x, y, z) =>
    smin(Math.hypot(x - 0.35, y, z) - 0.45, Math.hypot(x + 0.35, y, z) - 0.45, 0.25)

  let fullCalls = 0
  let mirrorCalls = 0
  // Symmetric range with an odd node count along X so mirrored and unmirrored grids align on the exact same nodes.
  const min: [number, number, number] = [-1.2, -0.9, -0.9]
  const max: [number, number, number] = [1.2, 0.9, 0.9]
  const cell = 0.15

  const full = surfaceOf((x, y, z) => {
    fullCalls++
    return baseField(x, y, z)
  }, min, max, cell, false)

  const mirrored = surfaceOf((x, y, z) => {
    mirrorCalls++
    return baseField(x, y, z)
  }, min, max, cell, true)

  assert.ok(mirrorCalls < fullCalls, `expected mirror calls (${mirrorCalls}) < full calls (${fullCalls})`)
  assert.equal(mirrored.positions.length, full.positions.length)
  assert.equal(mirrored.index.length, full.index.length)
  for (let i = 0; i < full.positions.length; i++) {
    assert.ok(Math.abs(mirrored.positions[i] - full.positions[i]) < 1e-4, `position mismatch at ${i}`)
    assert.ok(Math.abs(mirrored.normals[i] - full.normals[i]) < 1e-3, `normal mismatch at ${i}`)
  }
})

test("always-positive and always-negative fields return an empty mesh safely without NaNs", () => {
  for (const field of [() => 1, () => 0.05, () => -1] as Field[]) {
    const s = surfaceOf(field, [-1, -1, -1], [1, 1, 1], 0.25)
    assert.equal(s.positions.length, 0)
    assert.equal(s.normals.length, 0)
    assert.equal(s.index.length, 0)

    const geo = surfaceGeometry(field, [-1, -1, -1], [1, 1, 1], 0.25)
    assert.equal(geo.attributes.position.count, 0)
    assert.equal(geo.index?.count, 0)
    assert.ok(geo.boundingSphere && !Number.isNaN(geo.boundingSphere.radius))
    assert.equal(geo.boundingSphere.radius, 0)
    geo.dispose()
  }
})
