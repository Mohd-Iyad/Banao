// Short ways to build circuits for tests
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { type ReadyFile, unpack } from '../../src/compiler/ready'
import type { Program } from '../../src/compiler/types'
import { type Part, type Project, type PropValue, type Ref, emptyProject } from '../../src/model/types'
import { type World, HZ, createWorld } from '../../src/sim/world'

/** parts: id -> type or [type, props]. wires: 'led1:A - uno:9' */
export function circuit(parts: Record<string, string | [string, Record<string, PropValue>]>, wires: string[]): Project {
  const p = emptyProject('test')
  p.parts = Object.entries(parts).map(([id, t], i): Part => ({ id, type: typeof t === 'string' ? t : t[0], at: [i * 40, 0], ...(typeof t === 'string' ? {} : { props: t[1] }) }))
  p.wires = wires.map((w, i) => { const [from, to] = w.split(' - ') as [Ref, Ref]; return { id: `w${i + 1}`, from, to, color: 'red', bends: [] } })
  return p
}

const packed = JSON.parse(readFileSync(fileURLToPath(new URL('./fixtures/programs.json', import.meta.url)), 'utf8')) as Record<string, ReadyFile>
/** One of the programs in sketches.ts, compiled by the real compiler */
export const program = (name: string): Program => unpack(packed[name])

export const run = (w: World, seconds: number) => { w.run(w.cycle + Math.round(seconds * HZ)); return w }
/** Run, then read the averages of the last `last` seconds */
export const after = (w: World, seconds: number, last = 0.1) => { run(w, Math.max(0, seconds - last)); w.frame(); run(w, last); return w.frame() }
export const volts = (w: World, f: { volts: number[] }, r: Ref) => f.volts[w.nets.of(r)]
export { createWorld }
export const kinds = (f: { faults: { kind: string }[] }) => f.faults.map(x => x.kind)
