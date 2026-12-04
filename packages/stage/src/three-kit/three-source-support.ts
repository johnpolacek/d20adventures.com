/*
 * Adapted from The Lost Storm (https://github.com/marginsystems/the-lost-storm)
 * MIT License — Copyright (c) 2026 The Lost Storm contributors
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

import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
import { dirname, join } from "node:path"

const THREE_SOURCE: string = join(dirname(createRequire(import.meta.url).resolve("three")), "..", "src")

export function threeSource(...path: readonly string[]): string {
  return readFileSync(join(THREE_SOURCE, ...path), "utf8")
}

export function threeFunction(source: string, opening: string): string {
  const start: number = source.indexOf(opening)
  if (start < 0) throw new Error(`three.js no longer has ${opening}`)
  const next: number = source.indexOf("\n\t\tfunction ", start + opening.length)
  const sibling: number = source.indexOf("\n\tfunction ", start + opening.length)
  const ends: readonly number[] = [next, sibling].filter((at: number): boolean => at > start)
  return source.slice(start, ends.length === 0 ? source.length : Math.min(...ends))
}

export function missingLines(source: string, lines: readonly string[]): readonly string[] {
  return lines.filter((line: string): boolean => !source.includes(line))
}
