// Frames come 30 times a second. Numbers people read change at most 5 times a second, and are the average since the last change.
import { effect, signal } from '@preact/signals'
import { frame } from '../app/store'
import type { Frame } from '../sim/protocol'

export const EVERY = 200
export const slow = signal<Frame | null>(null)
let sum: { n: number; volts: number[]; amps: Record<string, number> } | null = null, shown = -Infinity, timer: ReturnType<typeof setTimeout> | undefined

function publish() {
  timer = undefined; const f = frame.peek(); shown = performance.now()
  const s = sum; sum = null
  slow.value = f && s ? { ...f, volts: s.volts.map(v => v / s.n), amps: Object.fromEntries(Object.entries(s.amps).map(([k, v]) => [k, v / s.n])) } : f
}
/** Returns how to stop */
export function startSteady() {
  const stop = effect(() => {
    const f = frame.value
    if (!f) { clearTimeout(timer); timer = undefined; sum = null; shown = -Infinity; slow.value = null; return }
    // Another circuit, or the meter went in or out: the old average means nothing
    const other = (x: { volts: number[]; amps: Record<string, number> }) => x.volts.length !== f.volts.length || 'meter' in x.amps !== 'meter' in f.amps
    if (!sum || other(sum)) sum = { n: 0, volts: f.volts.map(() => 0), amps: {} }
    if (slow.peek() && other(slow.peek()!)) shown = -Infinity
    sum.n++; f.volts.forEach((v, i) => { sum!.volts[i] += v }); for (const k in f.amps) sum.amps[k] = (sum.amps[k] ?? 0) + f.amps[k]
    const wait = shown + EVERY - performance.now(); if (wait <= 0) { clearTimeout(timer); publish() } else timer ??= setTimeout(publish, wait)
  })
  return () => { stop(); clearTimeout(timer); timer = undefined }
}
