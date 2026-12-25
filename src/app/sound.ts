// Lets the buzzers and speakers on the table be heard. The simulation says which note a buzzer makes, and gives the sound of a speaker; this plays it.
import { computed, effect, signal } from '@preact/signals'
import type { PartState } from '../parts/def'
import type { Frame } from '../sim/protocol'
import { frame, project, run } from './store'

const KEY = 'banao-sound', LOUD = 0.07, MOST = 4
const kept = () => { try { return localStorage.getItem(KEY) !== 'off' } catch { return true } }
export const soundOn = signal(kept())
export const setSound = (on: boolean) => { soundOn.value = on; try { localStorage.setItem(KEY, on ? 'on' : 'off') } catch { /* it still works until the page closes */ } }
export const hasBuzzer = computed(() => project.value.parts.some(p => p.type === 'buzzer' || p.type === 'speaker'))

export interface Note { id: string; hz: number; loud: number }
/** What can be heard now: people do not hear below 20 or above 16,000 waves a second */
export function notes(ids: string[], parts: Record<string, PartState>): Note[] {
  return ids.map(id => ({ id, hz: Number(parts[id]?.hz) || 0, loud: Math.min(1, Number(parts[id]?.loud) || 0) })).filter(n => n.hz >= 20 && n.hz <= 16000 && n.loud > 0.01).slice(0, MOST)
}

let ctx: AudioContext | null = null, quiet: ReturnType<typeof setTimeout> | undefined
const voices = new Map<string, { o: OscillatorNode; g: GainNode }>()
function play(list: Note[]) {
  clearTimeout(quiet); if (!list.length && !voices.size) return
  try {
    ctx ??= new AudioContext(); if (ctx.state === 'suspended') void ctx.resume()
    const t = ctx.currentTime
    for (const { id, hz, loud } of list) {
      let v = voices.get(id)
      if (!v) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'square'; o.frequency.value = hz; g.gain.value = 0; o.connect(g).connect(ctx.destination); o.start(); v = { o, g }; voices.set(id, v) }
      v.o.frequency.setValueAtTime(hz, t); v.g.gain.setTargetAtTime(LOUD * loud, t, 0.004)
    }
    // A short fade, so that the end does not click
    for (const [id, v] of voices) if (!list.some(n => n.id === id)) { v.g.gain.setTargetAtTime(0, t, 0.004); v.o.stop(t + 0.05); voices.delete(id) }
  } catch { /* no sound on this computer: the waves beside the buzzer still show it */ }
  // Line by line, or in a tab that sleeps, no new picture comes: then a note must not go on for ever
  if (voices.size) quiet = setTimeout(() => play([]), 300)
}
/** The pieces of sound of each speaker as one piece, from -1 to 1. Another rate begins a new piece. */
export function joined(list: NonNullable<Frame['sounds']>) {
  const all: { id: string; rate: number; samples: Float32Array<ArrayBuffer> }[] = []
  for (const id of new Set(list.map(s => s.id))) for (let mine = list.filter(s => s.id === id && s.samples.length); mine.length;) {
    const { rate } = mine[0], n = mine.findIndex(s => s.rate !== rate), now = n < 0 ? mine : mine.slice(0, n); mine = n < 0 ? [] : mine.slice(n)
    const samples = new Float32Array(now.reduce((a, s) => a + s.samples.length, 0)); let at = 0; for (const s of now) for (const v of s.samples) samples[at++] = v / 32768
    all.push({ id, rate, samples })
  }
  return all
}
/** Sound waits this long before it is heard, so that a slow moment of the simulation makes no gap. More than LATEST is thrown away. */
const LEAD = 0.12, LATEST = 0.8, SPEAKER = 0.5, RATES = [3000, 192_000]
const next = new Map<string, number>()
function speak(list: NonNullable<Frame['sounds']>) {
  try {
    ctx ??= new AudioContext(); if (ctx.state === 'suspended') void ctx.resume()
    for (const { id, rate, samples } of joined(list)) {
      if (rate < RATES[0] || rate > RATES[1]) continue
      let at = next.get(id) ?? 0; if (at < ctx.currentTime) at = ctx.currentTime + LEAD; else if (at > ctx.currentTime + LATEST) continue
      const b = ctx.createBuffer(1, samples.length, rate), s = ctx.createBufferSource(), g = ctx.createGain(); b.copyToChannel(samples, 0); s.buffer = b; g.gain.value = SPEAKER; s.connect(g).connect(ctx.destination); s.start(at); next.set(id, at + b.duration)
    }
  } catch { /* no sound on this computer */ }
}
effect(() => {
  const f = frame.value
  play(run.value === 'running' && soundOn.value && f ? notes(project.value.parts.filter(p => p.type === 'buzzer').map(p => p.id), f.parts) : [])
  if (f?.sounds && run.value === 'running' && soundOn.value) speak(f.sounds)
})
