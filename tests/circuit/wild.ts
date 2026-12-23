import { expect } from 'vitest'
import { createEngine } from '../../src/sim/circuit/engine'
import { BJT, DIODE, LED, MOSFET, OPAMP } from '../../src/sim/circuit/presets'
import type { CircuitEngine } from '../../src/sim/circuit/types'
import { leftover, noParts, type Parts } from './helpers'

/** Small repeatable random numbers */
export function dice(seed: number): () => number {
  let s = (seed * 2654435761 + 12345) >>> 0
  return () => {
    s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0
    return s / 4294967296
  }
}

export interface Wild { e: CircuitEngine; nodes: number; p: Parts; r: () => number }

export function wild(seed: number): Wild {
  const r = dice(seed)
  for (let i = 0; i < 8; i++) r()
  const e = createEngine(), nodes = 3 + Math.floor(r() * 25), p = noParts()
  for (let i = 0; i < nodes; i++) e.node()
  const at = () => Math.floor(r() * (nodes + 1))
  const spread = (lo: number, hi: number) => lo * (hi / lo) ** r()
  const pick = <T,>(o: Record<string, T>) => { const all = Object.values(o); return all[Math.floor(r() * all.length)] }
  const count = nodes + Math.floor(r() * nodes)
  p.sources.push(e.source(1, 0, r() < 0.5 ? 5 : 9, 0.2))
  for (let i = 0; i < count; i++) {
    const kind = r()
    if (kind < 0.35) p.resistors.push(e.resistor(at(), at(), r() < 0.1 ? 0 : spread(1, 1e6)))
    else if (kind < 0.5) p.sources.push(e.source(at(), r() < 0.8 ? 0 : at(), r() * 24 - 6, spread(0.05, 100), r() < 0.3 ? spread(0.01, 2) : undefined))
    else if (kind < 0.62) p.diodes.push(e.diode(at(), at(), r() < 0.7 ? pick(LED) : { ...pick(DIODE), vz: r() < 0.5 ? 3 + r() * 9 : undefined }))
    else if (kind < 0.7) p.caps.push(e.capacitor(at(), at(), spread(1e-10, 1e-3), r() * 10 - 5))
    else if (kind < 0.76) p.coils.push(e.inductor(at(), at(), spread(1e-5, 0.1), spread(0.1, 100)))
    else if (kind < 0.85) p.bjts.push(e.bjt(at(), at(), at(), pick(BJT)))
    else if (kind < 0.94) p.mosfets.push(e.mosfet(at(), at(), at(), pick(MOSFET)))
    else p.opamps.push(Object.assign(e.opamp(at(), at(), at(), at(), at(), OPAMP.LM358.gain), { headroom: OPAMP.LM358.headroom }))
  }
  return { e, nodes, p, r }
}

/** Change something at random, as a sketch or a student would */
export function poke({ p, r }: Wild): void {
  const what = r()
  if (what < 0.5) { const s = p.sources[Math.floor(r() * p.sources.length)]; if (r() < 0.3) s.on = !s.on; else s.volts = r() < 0.5 ? 0 : 5 }
  else if (what < 0.7 && p.resistors.length) p.resistors[Math.floor(r() * p.resistors.length)].ohms = r() < 0.3 ? 1e9 : 10 ** (r() * 6)
  else if (what < 0.8 && p.diodes.length) { const d = p.diodes[Math.floor(r() * p.diodes.length)]; d.open = !d.open }
}

export function numbers({ e, nodes, p }: Wild): number[] {
  const all: number[] = []
  for (let n = 0; n <= nodes; n++) all.push(e.volts(n))
  for (const x of p.resistors) all.push(e.amps(x))
  for (const x of [...p.sources, ...p.diodes, ...p.opamps, ...p.coils]) all.push(x.amps)
  for (const x of p.caps) all.push(x.volts)
  for (const x of p.bjts) all.push(x.ic, x.ib)
  for (const x of p.mosfets) all.push(x.id)
  return all
}

/** What the engine published last: volts and the amps of each part */
function readings({ e, nodes, p }: Wild): number[] {
  const all: number[] = []
  for (let n = 0; n <= nodes; n++) all.push(e.volts(n))
  for (const x of [...p.sources, ...p.diodes, ...p.opamps, ...p.coils]) all.push(x.amps)
  for (const x of p.caps) all.push(x.volts)
  return all
}

/** Run one random circuit. Returns how many of its solves and steps succeeded, and the time taken. */
export function runWild(seed: number, check: boolean): { ok: number; all: number; ms: number } {
  const w = wild(seed)
  let ok = 0, all = 0, ms = 0
  const go = (f: () => boolean) => {
    const before = check ? readings(w) : null
    const from = performance.now()
    const good = f()
    ms += performance.now() - from
    all++
    if (good) ok++
    if (!check) return
    for (const x of numbers(w)) if (!Number.isFinite(x)) expect.fail(`circuit ${seed}: ${x}`)
    if (!good) expect(readings(w), `circuit ${seed}: a failed solve must keep the last good values`).toEqual(before)
    if (good) { const left = leftover(w.e, w.nodes, w.p); if (left > 1) expect.fail(`circuit ${seed}, action ${all}: currents do not add up, ${left} times the tolerance`) }
  }
  go(() => w.e.solve())
  for (let i = 0; i < 50; i++) {
    if (w.r() < 0.4) { poke(w); w.e.touch(); go(() => w.e.solve()) }
    const dt = 1e-6 * 2000 ** w.r()
    go(() => w.e.step(dt))
  }
  return { ok, all, ms }
}

/** Shared by the random-*.test.ts files, which run side by side */
export function runMany(from: number, count: number): void {
  let ok = 0, all = 0, slow = 0
  for (let seed = from + count; seed < from + count + 10; seed++) runWild(seed, false)
  for (let seed = from; seed < from + count; seed++) {
    const run = runWild(seed, true)
    ok += run.ok; all += run.all
    // Other programs share the computer, so a slow run gets four more chances
    let ms = run.ms
    for (let i = 0; i < 4 && ms > 50; i++) ms = Math.min(ms, runWild(seed, false).ms)
    if (ms > 50) slow++
    expect(ms, `circuit ${seed} must not freeze`).toBeLessThan(250)
  }
  // The few slow and unsolved ones are tangles of amplifiers and transistors that oscillate or have no steady state
  expect(slow / count).toBeLessThanOrEqual(0.08)
  expect(ok / all).toBeGreaterThan(0.93)
}
