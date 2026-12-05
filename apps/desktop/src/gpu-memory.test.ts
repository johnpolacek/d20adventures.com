import assert from "node:assert/strict"
import test from "node:test"
import { fittingModel, LOCAL_GM_TIERS, memoryOf } from "./gpu-memory"

test("memoryOf detects Apple Silicon unified memory and scales by 0.7", () => {
  assert.deepEqual(memoryOf("ANGLE (Apple, ANGLE Metal Renderer: Apple M3 Pro, Unspecified Version)"), {
    gb: 11.2,
    gpu: "Apple M3 Pro",
    shared: true,
  })
  assert.deepEqual(memoryOf("Apple M4", 24), {
    gb: 16.8,
    gpu: "Apple M4",
    shared: true,
  })
})

test("memoryOf detects discrete desktop and laptop GPUs from ANGLE strings", () => {
  assert.deepEqual(memoryOf("ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 (0x00002786) Direct3D11 vs_5_0 ps_5_0, D3D11)"), {
    gb: 12,
    gpu: "NVIDIA GeForce RTX 4070",
    shared: false,
  })
  assert.deepEqual(memoryOf("ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 Laptop GPU Direct3D11)"), {
    gb: 8,
    gpu: "NVIDIA GeForce RTX 4070 Laptop GPU",
    shared: false,
  })
})

test("memoryOf handles integrated GPUs and unknown strings", () => {
  assert.deepEqual(memoryOf("Intel(R) Iris(R) Xe Graphics", 16), {
    gb: 8,
    gpu: "Intel(R) Iris(R) Xe Graphics",
    shared: true,
  })
  assert.equal(memoryOf("Apple GPU"), null)
  assert.equal(memoryOf(undefined), null)
})

test("fittingModel picks the biggest tier that leaves spare VRAM for the stage", () => {
  assert.equal(fittingModel(LOCAL_GM_TIERS, { gb: 8, gpu: "RTX 4060", shared: false }, 1.5)?.id, "small")
  assert.equal(fittingModel(LOCAL_GM_TIERS, { gb: 12, gpu: "RTX 4070", shared: false }, 1.5)?.id, "medium")
  assert.equal(fittingModel(LOCAL_GM_TIERS, { gb: 24, gpu: "RTX 4090", shared: false }, 1.5)?.id, "large")
  assert.equal(fittingModel(LOCAL_GM_TIERS, { gb: 4, gpu: "GTX 1650", shared: false }, 1.5), undefined)
  assert.equal(fittingModel(LOCAL_GM_TIERS, null), undefined)
})
