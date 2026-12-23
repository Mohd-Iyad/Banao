// Lets the buzzers on the table be heard. The simulation says which note each one makes; this plays it.
import { computed, effect, signal } from '@preact/signals'
import type { PartState } from '../parts/def'
import { frame, project, run } from './store'

const KEY = 'banao-sound', LOUD = 0.07, MOST = 4
const kept = () => { try { return localStorage.getItem(KEY) !== 'off' } catch { return true } }
export const soundOn = signal(kept())
export const setSound = (on: boolean) => { soundOn.value = on; try { localStorage.setItem(KEY, on ? 'on' : 'off') } catch { /* it still works until the page closes */ } }
export const hasBuzzer = computed(() => project.value.parts.some(p => p.type === 'buzzer'))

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
effect(() => {
  const f = frame.value
  play(run.value === 'running' && soundOn.value && f ? notes(project.value.parts.filter(p => p.type === 'buzzer').map(p => p.id), f.parts) : [])
})
