import assert from "node:assert/strict"
import test from "node:test"
import { Document } from "@gltf-transform/core"
import type { PaintedEyes } from "../../packages/stage/src/figures/eye-whites"
import { closeEyes } from "./eye-holes"

// A flat face, 20 points by 20, painted straight on: u by x and v down by y. An eye either side of the middle.
const N = 20
const eye = (cx: number, ax: number) => [cx, 0.5, ax, 0, 0, 0, 0, 0, 0, 0, 0.4] as PaintedEyes["eyes"][0]
const eyes: PaintedEyes = { aspect: 1, tone: 0.2, eyes: [eye(0.3, 0.12), eye(0.7, -0.12)] }

function face(open: (u: number, v: number) => boolean) {
  const doc = new Document()
  const buffer = doc.createBuffer()
  const [place, second, card, body]: number[][] = [[], [], [], []]
  const at = (i: number) => [((i % N) + 0.5) / N, (Math.floor(i / N) + 0.5) / N]
  for (let i = 0; i < N * N; i++) {
    const [u, v] = at(i)
    place.push(u, 1 - v, 0)
    second.push(...(open(u, v) ? [0, 0] : [u, v]))
  }
  // One triangle far behind the face, in line with an eye: the back of the head.
  place.push(0.28, 0.5, -1, 0.32, 0.5, -1, 0.3, 0.54, -1)
  second.push(0, 0, 0, 0, 0, 0)
  for (let y = 0; y + 1 < N; y++)
    for (let x = 0; x + 1 < N; x++) {
      const a = y * N + x
      for (const three of [[a, a + N, a + 1], [a + 1, a + N, a + N + 1]]) (three.some((i) => second[i * 2] === 0) ? body : card).push(...three)
    }
  body.push(N * N, N * N + 1, N * N + 2)
  const vec = (type: "VEC2" | "VEC3", from: number[]) => doc.createAccessor().setType(type).setArray(new Float32Array(from)).setBuffer(buffer)
  const [p, s] = [vec("VEC3", place), vec("VEC2", second)]
  const mesh = doc.createMesh()
  const part = (name: string, index: number[]) =>
    mesh.addPrimitive(
      doc
        .createPrimitive()
        .setMaterial(doc.createMaterial(name))
        .setAttribute("POSITION", p)
        .setAttribute("TEXCOORD_1", s)
        .setIndices(doc.createAccessor().setType("SCALAR").setArray(new Uint32Array(index)).setBuffer(buffer))
    )
  part("body", body)
  part("face-card", card)
  return { doc, open: body.length / 3 - 1 }
}

test("a hole in a painted eye goes to the face, each point where the painting has it, and the back of the head does not", () => {
  const { doc, open } = face((u, v) => Math.hypot(u - 0.3, v - 0.5) < 0.06)
  assert.ok(open > 4)
  assert.equal(closeEyes(doc, eyes), open)
  const prims = doc.getRoot().listMeshes()[0].listPrimitives()
  const card = prims.find((p) => p.getMaterial()?.getName() === "face-card")!
  const body = prims.find((p) => p.getMaterial()?.getName() === "body")!
  assert.equal(body.getIndices()!.getCount(), 3)
  assert.equal(card.getIndices()!.getCount() / 3, 2 * (N - 1) ** 2)
  const [place, second] = [card.getAttribute("POSITION")!, card.getAttribute("TEXCOORD_1")!]
  for (let i = 0; i < place.getCount(); i++) {
    const [x, y] = place.getElement(i, [0, 0, 0])
    const [u, v] = second.getElement(i, [0, 0])
    assert.ok(Math.hypot(u - x, v - (1 - y)) < 1e-5)
  }
  assert.equal(closeEyes(doc, eyes), 0)
})

test("a hole away from the eyes is left as it is", () => {
  const { doc } = face((u, v) => Math.hypot(u - 0.5, v - 0.85) < 0.06)
  assert.equal(closeEyes(doc, eyes), 0)
})
