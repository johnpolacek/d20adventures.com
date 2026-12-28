import assert from "node:assert/strict"
import test from "node:test"
import * as THREE from "three"
import { grained, hewnPole, turned, woodMaps } from "./figures/staff-wood"

test("a hewn pole fits the hand that holds it, closes at its seam and keeps its full width under the brass", () => {
  const [radius, length] = [0.0155, 1.57]
  const { position, uv } = hewnPole(radius, length).attributes
  const rows = new Map<string, THREE.Vector3[]>()
  for (let i = 0; i < position.count; i++) {
    const at = new THREE.Vector3().fromBufferAttribute(position, i)
    const wide = Math.hypot(at.x, at.z)
    assert.ok(wide <= radius + 1e-6 && wide > radius * 0.88)
    if (at.y < 0.03 || at.y > length - 0.14) assert.ok(Math.abs(wide - radius) < 1e-6)
    const u = uv.getX(i)
    if (u === 0 || u === 1) rows.set(at.y.toFixed(5), [...(rows.get(at.y.toFixed(5)) ?? []), at])
  }
  for (const [a, b] of rows.values()) assert.ok(a.distanceTo(b) < 1e-6)
})

test("the grain repeats without a join, and each staff has textures of its own to dispose of", () => {
  const [a, b] = [woodMaps(), woodMaps()]
  assert.notEqual(a.map, b.map)
  const { data, width, height } = a.map.image as { data: Uint8Array; width: number; height: number }
  const step = (from: (i: number) => number, to: (i: number) => number, n: number) => {
    let sum = 0
    for (let i = 0; i < n; i++) sum += Math.abs(data[from(i) * 4] - data[to(i) * 4])
    return sum / n
  }
  const inside = step((y) => y * width + 200, (y) => y * width + 201, height)
  assert.ok(step((y) => y * width, (y) => y * width + width - 1, height) < inside * 2.5)
  assert.ok(step((x) => x, (x) => (height - 1) * width + x, width) < 12)
})

test("a turned profile keeps its ends and never reaches past the one it was given", () => {
  const profile = [[0.9, 0], [1.3, 0.003], [1.3, 0.01], [1, 0.014]].map(([x, y]) => new THREE.Vector2(x * 0.0155, y))
  const eased = turned(profile)
  assert.ok(eased.length > profile.length)
  assert.ok(eased[0].equals(profile[0]) && eased.at(-1)?.equals(profile[3]))
  assert.ok(Math.max(...eased.map((p) => p.x)) <= 1.3 * 0.0155 + 1e-9)
})

test("the grain runs along a bent stem, at one scale whatever its length, and two stems do not match", () => {
  const stem = (length: number, offset = 0) => {
    const line = new THREE.LineCurve3(new THREE.Vector3(), new THREE.Vector3(0, length, 0))
    return grained(new THREE.TubeGeometry(line, 8, 0.01, 6), length, offset).attributes.uv
  }
  const along = (uv: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) => uv.getY(uv.count - 1) - uv.getY(0)
  const [short, long, other] = [stem(0.5), stem(1), stem(1, 1)]
  assert.ok(Math.abs(along(long) - along(short) * 2) < 1e-5)
  assert.ok(Math.abs(long.getX(6) - long.getX(0)) > 0.99)
  assert.notEqual(long.getY(0), other.getY(0))
})
