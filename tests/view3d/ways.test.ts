import { describe, expect, it } from 'vitest'
import { EXAMPLES } from '../../src/extras/examples'
import { LESSONS } from '../../src/lessons/data/index'
import type { Project } from '../../src/model/types'
import { build, clashes } from './clash'

const said = async (p: Project) => clashes(await build(p)).map(c => `${c.what}, ${c.deep.toFixed(2)} deep at ${c.at}`)
describe('no wire goes through a part or another wire', () => {
  it.each(EXAMPLES.map(e => [e.id, e.project] as const))('example %s', async (_, p) => { expect(await said(p)).toEqual([]) })
  const all = LESSONS.flatMap(l => [l.start, ...l.steps.flatMap(s => [(s as { broken?: { project?: Project } }).broken?.project, (s as { answer?: { project?: Project } }).answer?.project])]).filter((p): p is Project => !!p?.wires)
  it('lessons', async () => { expect(all.length).toBeGreaterThan(LESSONS.length - 1); for (const p of all) expect(await said(p)).toEqual([]) }, 60000)
  it('up to 35 wires between any holes', async () => {
    let seed = 5; const pick = (n: number) => { seed = seed * 16807 % 2147483647; return seed % n }
    const base = EXAMPLES.find(e => e.id === 'traffic-lights')!.project, id = (t: string) => base.parts.find(x => x.type === t)!.id, bb = id('breadboard'), uno = id('uno')
    for (const n of [10, 20, 35]) for (let r = 0; r < 3; r++) {
      const used = new Set<string>(base.parts.flatMap(x => Object.values(x.leads ?? {}))), end = (): string => { const h = pick(4) ? `${bb}:${'abcdefghij'[pick(10)]}${1 + pick(30)}` : `${uno}:${2 + pick(12)}`; return used.has(h) ? end() : (used.add(h), h) }
      const wires = Array.from({ length: Math.min(n, 60) }, (_, i) => ({ id: 'w' + i, from: end(), to: i % 9 ? end() : `${bb}:${'abcdefghij'[pick(10)]}${1 + pick(30)}`, color: 'green', bends: [] }))
      const free = wires.filter((w, i) => !wires.some((o, j) => j < i && [o.from, o.to].some(e => e === w.from || e === w.to)))
      expect(await said({ ...base, wires: free } as unknown as Project)).toEqual([])
    }
  }, 60000)
})
