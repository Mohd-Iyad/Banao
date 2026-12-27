import { describe, expect, it } from 'vitest'
import { record, script } from '../../src/extras/behaviour'
import { EXAMPLES, EXAMPLE_SKETCHES } from '../../src/extras/examples'
import { boxOf, overlap } from '../../src/editor/shape'
import { refPos } from '../../src/model/geometry'
import { onlyOne } from '../../src/editor/ops'
import { PARTS } from '../../src/parts'
import { fromFile, toFile } from '../../src/save/file'
import { anyPython } from '../../src/python/files'
import { boardIds } from '../../src/model/code'
import { boardOf, boardType } from '../../src/parts/boards'
import { HZ, World } from '../../src/sim/world'
import { nodeCompile } from '../../tools/precompile'

it('every example has its own name, and only programs for the Uno are made ready', () => { expect(EXAMPLES.length).toBe(63); expect(new Set(EXAMPLES.map(e => e.id)).size).toBe(63); expect(EXAMPLE_SKETCHES.length).toBe(48) })
// Circuits with two boards have their own tests: below, and in tests/compiler/chip.test.ts. Those in Python: tests/python/parts.test.ts
for (const e of EXAMPLES) describe(e.id, () => {
  const p = e.project
  if (boardIds(p).length < 2 && !anyPython(p)) it('compiles, does something and has no faults', async () => {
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
  it('two-boards: the knob on one board dims the light on the other', async () => {
    const p = EXAMPLES.find(e => e.id === 'two-boards')!.project, [a, b] = await Promise.all(p.code.map(f => nodeCompile(f.text, 'uno'))); if (!a.ok || !b.ok) throw Error('no program')
    const w = new World(p, a.program, { others: { uno2: { program: b.program } } }), light = (turn: number) => { w.control('knob1', 'turn', turn); w.run(w.cycle + HZ / 5); w.frame(); w.run(w.cycle + HZ / 5); const f = w.frame(); expect(f.faults).toEqual([]); return Number(f.parts.led1.bright) }
    const [dark, half, full] = [0, .5, 1].map(light); expect(dark).toBeLessThan(.02); expect(half).toBeGreaterThan(.1); expect(full).toBeGreaterThan(half * 1.5)
  })
  const start = async (id: string) => { const p = EXAMPLES.find(e => e.id === id)!.project, r = await nodeCompile(p.code[0].text, boardType(p)); if (!r.ok) throw Error(r.problems[0].title); const w = new World(p, r.program, { seed: 1 }); return { w, after: (s: number) => { w.run(w.cycle + Math.round(s * HZ)); return w.frame() } } }
  const bars = (s: Record<string, unknown>) => [...'abcdefg'].filter(k => Number(s[k]) > 0.05).join('')
  it('hello-screen', async () => { const { after } = await start('hello-screen'); expect(after(2.5).parts.lcd1.text).toBe('Hello!'.padEnd(16) + 'Seconds: 2'.padEnd(16)) })
  it('esp32-weather', async () => { const { w, after } = await start('esp32-weather'); w.control('dht1', 'temp', 31); w.control('dht1', 'hum', 60); expect(after(4.5).parts.lcd1.text).toBe('Heat: 31.0 C'.padEnd(16) + 'Damp: 60 %'.padEnd(16)) })
  it('s3-colour-wheel and c3-warm-light', async () => {
    const wheel = await start('s3-colour-wheel'), at = (turn: number) => { wheel.w.control('pot1', 'turn', turn); return String(wheel.after(.2).parts.esp.rgb) }; expect([0, 1 / 3, 2 / 3].map(at).map(c => 'rgb'[[0, 2, 4].map(i => parseInt(c.slice(i, i + 2), 16)).reduce((m, v, i, a) => v > a[m] ? i : m, 0)])).toEqual(['r', 'g', 'b'])
    const warm = await start('c3-warm-light'), heat = (t: number) => { warm.w.control('dht1', 'temp', t); return warm.after(2.2).parts.esp.rgb }; expect([10, 22, 35].map(heat)).toEqual(['000050', '005000', '500000'])
  })
  it('digit-counter', async () => { const { after } = await start('digit-counter'), seen: string[] = []; for (let i = 0; i < 10; i++) { after(0.5); seen.push(bars(after(0.1).parts.num1)); after(0.4) } expect(seen).toEqual(['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg']) })
  it('motion-alarm', async () => { const { w, after } = await start('motion-alarm'); expect(after(1).parts.buz1.hz).toBe(0); w.control('pir1', 'move', true); expect(after(0.1).parts.buz1.hz).toBeGreaterThan(20) })
  it('plant-watcher', async () => { const { w, after } = await start('plant-watcher'), lit = (f: ReturnType<typeof after>) => ['led1', 'led2'].map(k => Number(f.parts[k].bright) > 0.05); w.control('soil1', 'wet', 0); expect(lit(after(1))).toEqual([true, false]); w.control('soil1', 'wet', 1); expect(lit(after(1))).toEqual([false, true]) })
  it('two-way-motor', async () => { const { after } = await start('two-way-motor'), rpm = [after(1.9), after(1), after(2)].map(f => Number(f.parts.motor1.rpm)); expect(rpm[0]).toBeGreaterThan(300); expect(Math.abs(rpm[1])).toBeLessThan(300); expect(rpm[2]).toBeLessThan(-300) })
  it('wifi-light', async () => { const { after } = await start('wifi-light'); const f = after(1), g = after(2); expect(f.serial).not.toContain('Joined'); expect(g.serial).toContain('Joined! My address is 192.168.1.50'); expect(Number(after(0.5).parts.led1.bright)).toBeGreaterThan(0.05) })
  it('turntable', async () => { const { after } = await start('turntable'); expect(Number(after(.9).parts.motor1.angle)).toBeCloseTo(90, 0); expect(Number(after(1.2).parts.motor1.angle)).toBeCloseTo(180, 0) })
  it('joy-light', async () => { const { w, after } = await start('joy-light'), at = () => { const v = String(after(1).parts.strip1.rgb).match(/.{6}/g)!.map(c => Math.max(...c.match(/../g)!.map(x => parseInt(x, 16)))); return v.indexOf(Math.max(...v)) }; expect(at()).toBe(3); w.control('joy1', 'x', 1); expect(at()).toBe(7); w.control('joy1', 'x', 0); expect(at()).toBe(0); w.control('joy1', 'down', true); expect(after(0.2).parts.strip1.rgb).toBe('505050'.repeat(8)) })
  it('real-clock', async () => { const p = EXAMPLES.find(e => e.id === 'real-clock')!.project, r = await nodeCompile(p.code[0].text, 'uno'); if (!r.ok) throw Error('no program'); const w = new World(p, r.program, { clock: Date.UTC(2026, 0, 15, 9, 59, 58) }), segs = () => { w.run(w.cycle + HZ); return w.frame().parts.num1.segs }; expect([segs(), segs(), segs()].at(-1)).toMatch(/^06[3b]f3f3f$/) })
  it('stopwatch', async () => { const { w, after } = await start('stopwatch'); expect(after(0.5).parts.num1.segs).toBe('3fbf3f3f'); w.control('btn1', 'down', true); after(0.1); w.control('btn1', 'down', false); after(2); w.control('btn1', 'down', true); const a = after(0.2).parts.num1.segs; w.control('btn1', 'down', false); expect(a).toMatch(/^3fdb/); expect(after(1).parts.num1.segs).toBe(a) })
  it('card-door', async () => { const { w, after } = await start('card-door'); after(0.5); w.control('reader1', 'tag', true); const no = after(1); expect(no.serial).toContain('5A C7 08 36'); expect(Number(no.parts.servo1.angle)).toBeLessThan(5); w.control('reader1', 'tag', false); w.control('reader1', 'card', true); const yes = after(1); expect(yes.serial).toContain('Welcome'); expect(Number(yes.parts.servo1.angle)).toBeCloseTo(90, -1); expect(Number(after(3).parts.servo1.angle)).toBeLessThan(5) })
  it('steady-hand', async () => { const { w, after } = await start('steady-hand'), arm = () => Number(after(1).parts.servo1.angle); const flat = arm(); expect(flat).toBeCloseTo(90, -1); w.control('tilt1', 'side', 40); expect(arm() - flat).toBeCloseTo(-40, -1); w.control('tilt1', 'side', -40); expect(arm() - flat).toBeCloseTo(40, -1) })
  it('eight-lights', async () => { const { after } = await start('eight-lights'), on = () => { const f = after(0.02); return [1, 2, 3, 4, 5, 6, 7, 8].filter(n => Number(f.parts[`led${n}`].bright) > 0.05).join('') }, seen: string[] = []; after(0.03); for (let i = 0; i < 15; i++) { seen.push(on()); after(0.06) } expect(seen.join('')).toBe('123456787654321') })
  it('heat-diary', async () => { const { w, after } = await start('heat-diary'); w.control('heat1', 'temp', 31); const f = after(3.5); expect(String(f.parts.card1.list)).toMatch(/HEAT.TXT.*3 s: 3[01]\.\d C/); expect(f.faults).toEqual([]) })
  it('soft-swing', async () => { const { after } = await start('soft-swing'), a = [0.3, 0.3, 1, 4].map(s => Number(after(s).parts.motor1.angle)); expect(a[1] - a[0]).toBeGreaterThan(a[0]); expect(a[2]).toBeGreaterThan(50); expect(a[3]).toBeLessThan(180) })
  it('timer-blink', () => { const w = new World(EXAMPLES.find(e => e.id === 'timer-blink')!.project, null), lit: boolean[] = []; for (let i = 0; i < 400; i++) { w.run(w.cycle + HZ / 100); lit.push(Number(w.frame().parts.led1.bright) > 0.05) } expect(lit.filter((x, i) => x && !lit[i - 1]).length).toBe(6) })
  it('timer-lamp', () => { const w = new World(EXAMPLES.find(e => e.id === 'timer-lamp')!.project, null), lit = (s: number) => { w.run(w.cycle + Math.round(s * HZ)); w.frame(); w.run(w.cycle + HZ / 100); return Number(w.frame().parts.led1.bright) > 0.05 }; expect(lit(0.5)).toBe(false); w.control('btn1', 'down', true); expect(lit(0.1)).toBe(true); w.control('btn1', 'down', false); expect([lit(0.8), lit(0.4), lit(2)]).toEqual([true, false, false]) })
  it('two-buttons', async () => { const { w, after } = await start('two-buttons'), lit = (a: boolean, b: boolean) => { w.control('btn1', 'down', a); w.control('btn2', 'down', b); after(0.1); return Number(after(0.1).parts.led1.bright) > 0.05 }; expect([lit(false, false), lit(true, false), lit(false, true), lit(true, true)]).toEqual([false, false, false, true]) })
  it('nine-to-five', () => { const p = EXAMPLES.find(e => e.id === 'nine-to-five')!.project, w = new World(p, null); w.run(HZ / 2); w.frame(); w.run(HZ); const f = w.frame(); expect(f.volts[w.nets.of('reg1:OUT')]).toBeCloseTo(5, 1); expect(f.volts[w.nets.of('reg1:IN')]).toBeGreaterThan(8.5) })
})
