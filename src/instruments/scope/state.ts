// The oscilloscope's own settings, and how it talks to the simulation.
import { computed, effect, signal } from '@preact/signals'
import { frame, instrumentsOpen, project, run, scope } from '../../app/store'
import type { Ref } from '../../model/types'
import { PARTS } from '../../parts'
import { sim } from '../../sim/client'
import type { ScopeSettings, ScopeTrace } from '../../sim/protocol'
import { groundPoint } from '../circuit'
import { whyNoVolts } from '../meter'
import { tab } from '../tabs'
import { DIVS, fitVolts, measure, nextTime, ROWS } from './wave'

/** Volts per square and how many squares above the middle 0 V is, for each channel */
export const view = signal<{ volts: [number, number]; pos: [number, number] }>({ volts: [1, 1], pos: [-2, -2] })
export const cursors = signal<{ kind: 'off' | 'time' | 'volts'; time: [number, number]; level: [number, number] }>({ kind: 'off', time: [3, 7], level: [2, -2] })
/** The picture is held still. New waves are not shown until Run is clicked. */
export const still = signal<ScopeTrace | null>(null)
export const ground = computed<Ref | null>(() => scope.value.ground ?? groundPoint(project.value, PARTS))
export const points = computed<[Ref | null, Ref | null]>(() => [scope.value.a, scope.value.b])
/** Why a channel shows nothing, or null when it is fine */
export const silent = computed(() => points.value.map((r, i) => r && ground.value ? whyNoVolts(r, ground.value, t => t === 'red' ? `Channel ${'AB'[i]}` : 'The ground clip') : null))
export const trace = computed(() => still.value ?? frame.value?.scope ?? null)
export const change = (s: Partial<ScopeSettings>) => { scope.value = { ...scope.value, ...s } }
export const setTrigger = (t: Partial<ScopeSettings['trigger']>) => change({ trigger: { ...scope.value.trigger, ...t } })
export const setView = (ch: 0 | 1, v: { volts?: number; pos?: number }) => { const { volts, pos } = view.value, put = (a: [number, number], x?: number): [number, number] => x === undefined ? a : ch ? [a[0], x] : [x, a[1]]; view.value = { volts: put(volts, v.volts), pos: put(pos, v.pos) } }

/** 0 at the top of the screen, 1 at the bottom */
export const toY = (volts: number, ch: number, v = view.value) => 0.5 - (volts / v.volts[ch] + v.pos[ch]) / ROWS
export const toVolts = (y: number, ch: number, v = view.value) => ((0.5 - y) * ROWS - v.pos[ch]) * v.volts[ch]

/** The simulation only watches while the oscilloscope can be seen */
export function startScope() {
  const stops = [
    effect(() => { const on = instrumentsOpen.value && tab.value === 'scope' && !!(scope.value.a || scope.value.b); if (run.value === 'running') sim.scope({ ...scope.value, ground: ground.value, on }) }),
    effect(() => { if (run.value === 'compiling') still.value = null }),
  ]
  return () => { stops.forEach(f => f()); auto.value = null; sim.scope({ ...scope.peek(), on: false }) }
}
/** Draw another picture in Single mode */
export const again = () => { still.value = null; if (run.value === 'running') sim.scope({ ...scope.value, ground: ground.value, on: true }) }

/** What Auto set is doing: a sentence while it looks or when it failed, null otherwise */
export const auto = signal<string | null>(null)
let ticket = 0
export async function autoSet() {
  const mine = ++ticket, ch = scope.value.a && !silent.value[0] ? 0 : 1, tried: number[] = [], old = scope.value.trigger.mode
  if (run.value !== 'running' || !scope.value[ch ? 'b' : 'a'] || silent.value[ch]) { auto.value = run.value === 'running' ? 'Pick a connected point first.' : 'Run the circuit first.'; return }
  auto.value = 'Looking for the wave...'; still.value = null; setTrigger({ mode: 'auto', channel: ch })
  /** A whole screen of new wave, or false if it does not come */
  const fresh = () => new Promise<boolean>(done => {
    const from = frame.peek()?.t ?? 0, need = scope.peek().secPerDiv * DIVS * 1.3 + 0.03, late = setTimeout(() => end(false), 9000)
    let stop = () => {}, over = false; const end = (ok: boolean) => { if (over) return; over = true; clearTimeout(late); queueMicrotask(() => stop()); done(ok) }
    stop = effect(() => { const f = frame.value; if (run.value !== 'running' || !f || f.t < from) end(false); else if (f.t > from + need && f.scope) end(true) })
  })
  let last = null as ReturnType<typeof measure>, ok = true
  for (let i = 0; i < 12 && ok; i++) {
    ok = await fresh(); if (mine !== ticket || auto.value === null) return
    const now = scope.value.secPerDiv; last = frame.peek()?.scope ? measure(frame.peek()!.scope!, ch, now) : null; if (!ok) break
    if (last) setTrigger({ level: +((last.high + last.low) / 2).toPrecision(3) })
    const n = nextTime(last, now, tried); tried.push(now); if (n.secPerDiv !== now) change({ secPerDiv: n.secPerDiv }); if (n.done) { if (n.secPerDiv !== now) await fresh(); break }
  }
  if (mine !== ticket || auto.value === null) return
  const t = frame.peek()?.scope; if (t) for (const c of [0, 1] as const) { const w = measure(t, c, scope.value.secPerDiv); if (w && points.value[c] && !silent.value[c]) { const f = fitVolts(w); setView(c, f); if (c === ch) setTrigger({ level: +((w.high + w.low) / 2).toPrecision(3) }) } }
  if (old === 'normal') setTrigger({ mode: 'normal' })
  auto.value = !ok ? 'The circuit runs too slowly to find it. Try speed 1x.' : last?.why === 'flat' ? 'The line is flat: this voltage does not change.' : null
}
