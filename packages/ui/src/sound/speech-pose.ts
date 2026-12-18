// Estimate jaw opening and rounding from the decoded voice. No microphone,
// extra inference, or timing assumptions about the synthesizer or stream.
export function speechTrack(samples: Float32Array, rate: number) {
  const hop = Math.max(1, Math.round(rate / 60))
  const poses: { open: number; round: number }[] = []
  const alpha = 1 - Math.exp(-2 * Math.PI * 650 / rate)
  let low = 0
  for (let i = 0; i < samples.length; i += hop) {
    let power = 0, bass = 0
    for (let j = i; j < Math.min(i + hop, samples.length); j++) {
      const x = samples[j]
      low += alpha * (x - low)
      power += x * x
      bass += low * low
    }
    const open = Math.min(1, Math.max(0, (Math.sqrt(power / hop) - 0.009) * 6))
    const round = open * Math.min(1, Math.max(0, (bass / (power + 1e-8) - 0.36) * 1.6))
    poses.push({ open, round })
  }
  // Smooth short spikes without adding lag to a consonant or pause.
  const frames = poses.map((p, i) => {
    const a = poses[i - 1] ?? p, b = poses[i + 1] ?? p
    return { open: (a.open + 2 * p.open + b.open) / 4, round: (a.round + 2 * p.round + b.round) / 4 }
  })
  return (seconds: number) => frames[Math.floor(seconds * rate / hop)]
}
