/*
 * Adapted from ArcDirector (https://github.com/danielsig/ArcDirector)
 * MIT License — Copyright (c) Daniel Sigurdsson
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

/**
 * Estimates how much GPU memory this machine has available for local models alongside the 3D stage.
 * Uses WebGL's unmasked renderer string plus `navigator.deviceMemory`: discrete VRAM tables,
 * half system RAM for integrated GPUs, and 70% of unified memory on Apple Silicon.
 */
export interface GpuMemory {
  /** Estimated gigabytes shared by a local model and 3D rendering. */
  gb: number
  /** Human-readable GPU name from the WebGL renderer string. */
  gpu: string
  /** True when GPU memory is shared with system RAM (Apple Silicon or integrated GPU). */
  shared: boolean
}

export interface LocalModelTier {
  id: string
  label: string
  memoryGB: number
  examples: string
}

/** Suggested local GM model tiers by quantized VRAM footprint (Q4_K_M + KV cache). */
export const LOCAL_GM_TIERS: readonly LocalModelTier[] = [
  { id: "small", label: "8B–12B (Q4)", memoryGB: 6, examples: "Gemma 4 E4B/12B, Qwen 3 8B" },
  { id: "medium", label: "14B–27B (Q4)", memoryGB: 10, examples: "Qwen 3 14B, Gemma 4 27B" },
  { id: "large", label: "32B+ (Q4)", memoryGB: 20, examples: "Qwen 3 32B, Llama 3.3 70B (IQ2)" },
]

const CARDS: [RegExp, number, number?][] = [
  [/RTX 5090/, 32, 24],
  [/RTX 5080/, 16],
  [/RTX 5070 Ti/, 16, 12],
  [/RTX 5070/, 12, 8],
  [/RTX 50[56]0/, 8],
  [/RTX 4090/, 24, 16],
  [/RTX 4080/, 16, 12],
  [/RTX 4070 Ti/, 12],
  [/RTX 4070/, 12, 8],
  [/RTX 4060/, 8],
  [/RTX 4050/, 6],
  [/RTX 3090/, 24],
  [/RTX 3080 Ti/, 12, 16],
  [/RTX 3080/, 10, 8],
  [/RTX 3070/, 8],
  [/RTX 3060 Ti/, 8],
  [/RTX 3060/, 12, 6],
  [/RTX 3050/, 8, 4],
  [/RTX 2080 Ti/, 11],
  [/RTX 20[78]0/, 8],
  [/RTX 2060/, 6],
  [/GTX 1660/, 6],
  [/GTX 1650/, 4],
  [/GTX 1080 Ti/, 11],
  [/GTX 10[78]0/, 8],
  [/GTX 1060/, 3],
  [/RTX (A6000|6000 Ada)/, 48],
  [/RTX A5000/, 24],
  [/RTX 4000 Ada/, 20],
  [/RTX A4000/, 16],
  [/RX 9070/, 16],
  [/RX 9060/, 8],
  [/RX 7900 XTX/, 24],
  [/RX 7900 XT\b/, 20],
  [/RX 7900/, 16],
  [/RX 7800/, 16],
  [/RX 7700/, 12],
  [/RX 7600 XT/, 16],
  [/RX 7600/, 8],
  [/RX 6[89]\d0/, 16],
  [/RX 67\d0 XT/, 12],
  [/RX 67\d0/, 10],
  [/RX 66\d0/, 8],
  [/RX 65\d0/, 4],
  [/RX 5700/, 8],
  [/RX 5600/, 6],
  [/RX 5[789]0\b/, 4],
  [/Arc\S* B580/, 12],
  [/Arc\S* B570/, 10],
  [/Arc\S* A[57]\d0/, 8],
  [/Arc\S* A3\d0/, 6],
]

const INTEGRATED = /Radeon\S*\s+(\d{3}M\s+)?Graphics|Radeon Vega|Intel.*(UHD|Iris|HD Graphics|Arc\S* Graphics)|Adreno|Mali|PowerVR/

const APPLE_RAM: Record<string, number> = { Pro: 16, Max: 32, Ultra: 64 }
const APPLE_GPU_SHARE = 0.7

function appleRam(chip: string, tier: string | undefined): number {
  return tier ? (APPLE_RAM[tier] ?? 16) : Number(chip.slice(1)) >= 4 ? 16 : 8
}

function gpuName(renderer: string): string {
  const inner = /^ANGLE \([^,]*, (.*?)(?: \(0x[\da-f]+\))?(?: Direct3D.*| OpenGL.*| Vulkan.*)?(?:, [^,]*\))?$/i.exec(renderer)
  return (inner?.[1] ?? renderer).trim()
}

function rendererName(): string | undefined {
  if (typeof document === "undefined") return undefined
  const canvas = document.createElement("canvas")
  const gl = canvas.getContext("webgl")
  if (!gl) return undefined
  const ext = gl.getExtension("WEBGL_debug_renderer_info")
  const name = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : undefined
  return typeof name === "string" ? name : undefined
}

/** Estimates GPU memory from a WebGL renderer string and optional system RAM in GB. */
export function memoryOf(name: string | undefined, ramGB?: number): GpuMemory | null {
  if (!name) return null
  const apple = /Apple (M\d+)(?: (Pro|Max|Ultra))?/.exec(name)
  if (apple) {
    return {
      gb: Math.round(Math.max(ramGB ?? 0, appleRam(apple[1], apple[2])) * APPLE_GPU_SHARE * 10) / 10,
      gpu: apple[0],
      shared: true,
    }
  }
  const card = CARDS.find(([match]) => match.test(name))
  if (card) {
    const laptop = /Laptop|Mobile|Max-Q|\d{4}M\b|\d{4}S\b/.test(name)
    return { gb: laptop ? (card[2] ?? card[1]) : card[1], gpu: gpuName(name), shared: false }
  }
  if (INTEGRATED.test(name) && ramGB) {
    return { gb: ramGB / 2, gpu: gpuName(name), shared: true }
  }
  return null
}

/** Estimates GPU memory for the current browser/webview, or null if the browser masks it. */
export function gpuMemory(): GpuMemory | null {
  const nav = globalThis.navigator as { deviceMemory?: number } | undefined
  return memoryOf(rendererName(), nav?.deviceMemory)
}

/**
 * Returns the largest model tier that fits in `memory` while leaving `spareGB` for the 3D stage.
 */
export function fittingModel<T extends { memoryGB: number }>(models: readonly T[], memory: GpuMemory | null, spareGB = 1.5): T | undefined {
  if (!memory) return undefined
  return models
    .filter((m) => m.memoryGB + spareGB <= memory.gb)
    .sort((a, b) => b.memoryGB - a.memoryGB)[0]
}
