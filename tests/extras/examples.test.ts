import { describe, expect, it } from 'vitest'
import { record, script } from '../../src/extras/behaviour'
import { EXAMPLES, EXAMPLE_SKETCHES } from '../../src/extras/examples'
import { boxOf, overlap } from '../../src/editor/shape'
import { refPos } from '../../src/model/geometry'
import { onlyOne } from '../../src/editor/ops'
import { PARTS } from '../../src/parts'
import { fromFile, toFile } from '../../src/save/file'
import { boardOf, boardType } from '../../src/parts/boards'
import { HZ, World } from '../../src/sim/world'
import { nodeCompile } from '../../tools/precompile'

it('every example has its own name, and only programs for the Uno are made ready', () => { expect(EXAMPLES.length).toBe(22); expect(new Set(EXAMPLES.map(e => e.id)).size).toBe(22); expect(EXAMPLE_SKETCHES.length).toBe(18) })
for (const e of EXAMPLES) describe(e.id, () => {
  const p = e.project
  it('compiles, does something and has no faults', async () => {
    const built = await nodeCompile(p.code[0].text, boardType(p)), program = built.ok ? built.program : null; expect(program).not.toBeNull()
    const r = record(p, boardOf(p) ? program : null, script(p)); expect(r.troubles).toEqual([]); expect(r.danger).toBe(false); expect(r.alive).toBe(true)
  })
  it('is drawn properly: every end exists, one thing per hole, nothing on top of each other', () => {
    const ends = [...p.wires.flatMap(w => [w.from, w.to]), ...p.parts.flatMap(x => Object.values(x.leads ?? {}))]
    for (const r of ends) expect(refPos(p, PARTS, r), r).not.toBeNull()
    const single = ends.filter(r => onlyOne(p, PARTS, r)); expect(new Set(single).size).toBe(single.length)
    const bases = p.parts.filter(x => PARTS[x.type].mount === 'base').map(x => boxOf(p, PARTS, x)); bases.forEach((a, i) => bases.slice(i + 1).forEach(b => expect(overlap(a, b)).toBe(false)))
  })
  it('survives being saved', () => { const r = fromFile(toFile(p)); expect(r.ok && r.project.wires).toEqual(p.wires) })
})

describe('the new parts do what the example says', () => {
  const start = async (id: string) => { const p = EXAMPLES.find(e => e.id === id)!.project, r = await nodeCompile(p.code[0].text, boardType(p)); if (!r.ok) throw Error(r.problems[0].title); const w = new World(p, r.program, { seed: 1 }); return { w, after: (s: number) => { w.run(w.cycle + Math.round(s * HZ)); return w.frame() } } }
  const bars = (s: Record<string, unknown>) => [...'abcdefg'].filter(k => Number(s[k]) > 0.05).join('')
  it('hello-screen', async () => { const { after } = await start('hello-screen'); expect(after(2.5).parts.lcd1.text).toBe('Hello!'.padEnd(16) + 'Seconds: 2'.padEnd(16)) })
  it('esp32-weather', async () => { const { w, after } = await start('esp32-weather'); w.control('dht1', 'temp', 31); w.control('dht1', 'hum', 60); expect(after(4.5).parts.lcd1.text).toBe('Heat: 31.0 C'.padEnd(16) + 'Damp: 60 %'.padEnd(16)) })
  it('digit-counter', async () => { const { after } = await start('digit-counter'), seen: string[] = []; for (let i = 0; i < 10; i++) { after(0.5); seen.push(bars(after(0.1).parts.num1)); after(0.4) } expect(seen).toEqual(['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg']) })
  it('motion-alarm', async () => { const { w, after } = await start('motion-alarm'); expect(after(1).parts.buz1.hz).toBe(0); w.control('pir1', 'move', true); expect(after(0.1).parts.buz1.hz).toBeGreaterThan(20) })
  it('plant-watcher', async () => { const { w, after } = await start('plant-watcher'), lit = (f: ReturnType<typeof after>) => ['led1', 'led2'].map(k => Number(f.parts[k].bright) > 0.05); w.control('soil1', 'wet', 0); expect(lit(after(1))).toEqual([true, false]); w.control('soil1', 'wet', 1); expect(lit(after(1))).toEqual([false, true]) })
  it('two-way-motor', async () => { const { after } = await start('two-way-motor'), rpm = [after(1.9), after(1), after(2)].map(f => Number(f.parts.motor1.rpm)); expect(rpm[0]).toBeGreaterThan(300); expect(Math.abs(rpm[1])).toBeLessThan(300); expect(rpm[2]).toBeLessThan(-300) })
  it('wifi-light', async () => { const { after } = await start('wifi-light'); const f = after(1), g = after(2); expect(f.serial).not.toContain('Joined'); expect(g.serial).toContain('Joined! My address is 192.168.1.50'); expect(Number(after(0.5).parts.led1.bright)).toBeGreaterThan(0.05) })
})
