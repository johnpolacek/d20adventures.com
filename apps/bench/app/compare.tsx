"use client"

import { useState } from "react"
import Link from "next/link"

type Model = { name: string; id: string }
type Case = { title: string; url: string; counts: number[] }

export function Compare({ models, cases, runs }: { models: Model[]; cases: Case[]; runs: number }) {
  const [left, selectLeft] = useState(0)
  const [right, selectRight] = useState(1)
  const [all, showAll] = useState(false)
  if (models.length < 2) return null
  const gap = (c: Case) => Math.abs(c.counts[left] - c.counts[right])
  const differences = cases.filter(gap)
  const sorted = [...(all ? cases : differences)].sort((a, b) => gap(b) - gap(a))
  return (
    <details className="b-compare">
      <summary>Compare two models</summary>
      <div className="b-selectors">
        {[left, right].map((index, i) => (
          <label key={i}>Model {i + 1}
            <select value={index} onChange={e => (i ? selectRight : selectLeft)(Number(e.target.value))}>
              {models.map((m, j) => <option key={m.id} value={j} disabled={j === (i ? left : right)}>{m.name}</option>)}
            </select>
          </label>
        ))}
      </div>
      <p aria-live="polite">{differences.length} of {cases.length} tests differ in pass count. Largest differences first.</p>
      <label><input type="checkbox" checked={all} onChange={e => showAll(e.target.checked)} /> Include ties</label>
      {sorted.length > 0 && <div className="b-scroll" tabIndex={0} role="region" aria-label="Cases by difference in passes">
        <table>
          <thead><tr><th>Test</th><th>{models[left].name}</th><th>{models[right].name}</th></tr></thead>
          <tbody>{sorted.map(c => <tr key={c.url}>
            <th scope="row">{c.title}</th>
            {[left, right].map(i => <td key={i}>
              <Link prefetch={false} className="b-link" href={`${c.url}#${models[i].id}`}
                aria-label={`${models[i].name}, ${c.title}, ${c.counts[i]} of ${runs} passed`}>{c.counts[i]}/{runs}</Link>
            </td>)}
          </tr>)}</tbody>
        </table>
      </div>}
    </details>
  )
}
