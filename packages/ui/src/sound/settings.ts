// The player's sound setting, kept in the browser so the site and the app read it the same way. On unless turned off.

const KEY = "d20.sound"
const listeners = new Set<(on: boolean) => void>()

export function soundOn() {
  try {
    return localStorage.getItem(KEY) !== "off"
  } catch {
    return true
  }
}
export function setSoundOn(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? "on" : "off")
  } catch {}
  for (const l of listeners) l(on)
}
export function onSoundSetting(listener: (on: boolean) => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

// The player's own level for each kind of sound, 0 to 100, kept beside the switch. 70 is the game's mix as made, and
// 100 is about twice as loud. Each starts where John set them by ear in Covert Cargo's forest. Voice is the narrator and the cast; Effects are blows, spells, steps and dice; Background
// is the place's beds.
export type VolumeKind = "voice" | "effects" | "background"
export const VOLUME_KINDS: readonly VolumeKind[] = ["voice", "effects", "background"]
export const VOLUME_DEFAULT = 70
const STARTS: Record<VolumeKind, number> = { voice: 50, effects: 85, background: 75 }
const volumeListeners = new Set<(kind: VolumeKind, value: number) => void>()
const volumeKey = (kind: VolumeKind) => `d20.volume.${kind}`

export function volume(kind: VolumeKind): number {
  try {
    const n = Number(localStorage.getItem(volumeKey(kind)))
    return localStorage.getItem(volumeKey(kind)) !== null && Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : STARTS[kind]
  } catch {
    return STARTS[kind]
  }
}
export function setVolume(kind: VolumeKind, value: number) {
  const v = Math.min(100, Math.max(0, Math.round(value)))
  try {
    localStorage.setItem(volumeKey(kind), String(v))
  } catch {}
  for (const l of volumeListeners) l(kind, v)
}
export function onVolume(listener: (kind: VolumeKind, value: number) => void) {
  volumeListeners.add(listener)
  return () => void volumeListeners.delete(listener)
}
// A level as a gain: squared, so the slider's middle sounds like the middle, and 1 at the default.
export const volumeGain = (value: number) => (value / VOLUME_DEFAULT) ** 2
