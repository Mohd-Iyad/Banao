// Compares Banao's circuit answers with ngspice, a circuit calculator that is well trusted. ngspice is not part of Banao:
// set NGSPICE to the path of ngspice_con.exe to run this. Without it these tests are skipped.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { createEngine } from '../../src/sim/circuit/engine'
import { BJT, DIODE, LED, MOSFET } from '../../src/sim/circuit/presets'
import type { CircuitEngine } from '../../src/sim/circuit/types'

const SPICE = process.env.NGSPICE ?? ''
type D = { is: number; n: number; rs: number; vz?: number }
/** Builds the same circuit twice: in Banao's engine, and as text for ngspice. Node 0 is ground. */
class Both {
  e: CircuitEngine = createEngine(); lines: string[] = []; private n = 0
  node = () => this.e.node()
  private add(kind: string, text: string) { this.lines.push(`${kind}${++this.n} ${text}`) }
  r(a: number, b: number, ohms: number) { this.e.resistor(a, b, ohms); this.add('R', `${a} ${b} ${ohms}`); return this }
  v(p: number, volts: number, ohms = 0.01) { const s = this.e.source(p, 0, volts, ohms), m = `s${++this.n}`; this.add('V', `${m} 0 ${volts}`); this.add('R', `${m} ${p} ${ohms}`); return s }
  d(a: number, k: number, o: D) { this.e.diode(a, k, o); const m = `md${++this.n}`; this.lines.push(`.model ${m} D(IS=${o.is} N=${o.n} RS=${o.rs})`); this.add('D', `${a} ${k} ${m}`); return this }
  q(c: number, b: number, e: number, o: (typeof BJT)[keyof typeof BJT]) { this.e.bjt(c, b, e, o); const m = `mq${++this.n}`; this.lines.push(`.model ${m} ${o.type}(IS=${o.is} BF=${o.bf} BR=${o.br})`); this.add('Q', `${c} ${b} ${e} ${m}`); return this }
  m(d: number, g: number, s: number, o: (typeof MOSFET)[keyof typeof MOSFET]) { this.e.mosfet(d, g, s, o); const m = `mm${++this.n}`; this.lines.push(`.model ${m} ${o.type}mos(LEVEL=1 VTO=${o.type === 'n' ? o.vth : -o.vth} KP=${o.k} LAMBDA=0.005 RD=${o.rds})`); this.add('M', `${d} ${g} ${s} ${s} ${m} W=1u L=1u`); return this }
  c(a: number, b: number, f: number, v = 0) { this.e.capacitor(a, b, f, v); this.add('C', `${a} ${b} ${f} IC=${v}`); return this }
  l(a: number, b: number, h: number, ohms: number) { this.e.inductor(a, b, h, ohms); const m = `l${++this.n}`; this.add('L', `${a} ${m} ${h} IC=0`); this.add('R', `${m} ${b} ${ohms}`); return this }
}
function spice(b: Both, probes: number[], at?: number): number[] {
  const file = join(mkdtempSync(join(tmpdir(), 'spice-')), 'c.cir')
  const ask = at ? `tran ${at / 2000} ${at} 0 ${at / 2000} uic\n${probes.map(p => `meas tran x${p} find v(${p}) at=${at * 0.9999}`).join('\n')}` : `op\n${probes.map(p => `print v(${p})`).join('\n')}`
  writeFileSync(file, `* Banao\n${b.lines.join('\n')}\n.options temp=26.83 tnom=26.83 reltol=1e-5\n.control\n${ask}\nquit\n.endc\n.end\n`)
  const out = execFileSync(SPICE, ['-b', file], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).toLowerCase()
  return probes.map(p => { const m = out.match(new RegExp(`(?:v\\(${p}\\)|x${p})\\s*=\\s*([-+\\d.e]+)`)); if (!m) throw new Error(out.slice(-600)); return Number(m[1]) })
}
const seen: string[] = []
function compare(b: Both, probes: number[], at?: number) {
  if (at) { for (let i = 0; i < 1000; i++) expect(b.e.step(at / 1000)).toBe(true) } else expect(b.e.solve()).toBe(true)
  const want = spice(b, probes, at); probes.forEach((p, i) => { const got = b.e.volts(p), off = Math.abs(got - want[i]); seen.push(`${expect.getState().currentTestName} | node ${p} | ${got.toFixed(4)} | ${want[i].toFixed(4)} | ${(off * 1000).toFixed(1)} mV`); expect.soft(off, `node ${p}: Banao ${got}, ngspice ${want[i]}`).toBeLessThanOrEqual(Math.max(0.01, Math.abs(want[i]) * 0.01)) })
}

describe.skipIf(!SPICE)('the same answer as ngspice, within 1% or 10 mV', () => {
  for (const c of ['red', 'yellow', 'green', 'blue', 'white'] as const) for (const ohms of [100, 220, 1000, 10_000]) it(`${c} LED with ${ohms} ohm`, () => { const b = new Both(), a = b.node(), k = b.node(); b.v(a, 5, 25); b.r(a, k, ohms).d(k, 0, LED[c]); compare(b, [a, k]) })
  it('a divider with a load', () => { const b = new Both(), a = b.node(), m = b.node(); b.v(a, 5); b.r(a, m, 10e3).r(m, 0, 4700).r(m, 0, 22e3); compare(b, [a, m]) })
  it('an unbalanced bridge', () => { const b = new Both(), a = b.node(), x = b.node(), y = b.node(); b.v(a, 9, 1); b.r(a, x, 1000).r(x, 0, 2200).r(a, y, 1500).r(y, 0, 1000).r(x, y, 330); compare(b, [a, x, y]) })
  it('two LEDs side by side on one resistor', () => { const b = new Both(), a = b.node(), k = b.node(); b.v(a, 5, 25); b.r(a, k, 220).d(k, 0, LED.red).d(k, 0, LED.green); compare(b, [a, k]) })
  it('LEDs in a row', () => { const b = new Both(), a = b.node(), x = b.node(), y = b.node(); b.v(a, 9, 1); b.r(a, x, 330).d(x, y, LED.blue).d(y, 0, LED.red); compare(b, [a, x, y]) })
  for (const [n, d] of Object.entries(DIODE)) it(`${n} forwards and backwards`, () => { const b = new Both(), a = b.node(), x = b.node(), y = b.node(); b.v(a, 5, 1); b.r(a, x, 100).d(x, 0, d).r(a, y, 100).d(0, y, d); compare(b, [a, x, y]) })
  for (const base of [1000, 10_000, 100_000, 1_000_000]) it(`2N2222 with ${base} ohm at the base`, () => { const b = new Both(), a = b.node(), c = b.node(), g = b.node(); b.v(a, 5); b.r(a, c, 470).r(a, g, base).q(c, g, 0, BJT['2N2222']); compare(b, [c, g]) })
  it('2N2222 as a follower', () => { const b = new Both(), a = b.node(), g = b.node(), e = b.node(); b.v(a, 9); b.r(a, g, 10e3).r(g, 0, 10e3).q(a, g, e, BJT['2N2222']).r(e, 0, 1000); compare(b, [g, e]) })
  it('2N2907 on the high side', () => { const b = new Both(), a = b.node(), g = b.node(), c = b.node(); b.v(a, 5); b.r(g, 0, 4700).q(c, g, a, BJT['2N2907']).r(c, 0, 220); compare(b, [g, c]) })
  for (const [n, vg, load] of [['IRLZ44N', 5, 10], ['IRLZ44N', 1.6, 100], ['IRLZ44N', 1, 100], ['IRF520', 5, 10], ['IRF520', 10, 10], ['IRF520', 3.4, 1000]] as const) it(`${n} with ${vg} V at the gate and ${load} ohm`, () => { const b = new Both(), a = b.node(), g = b.node(), d = b.node(); b.v(a, 9, 0.5); b.v(g, vg, 25); b.r(a, d, load).m(d, g, 0, MOSFET[n]); compare(b, [d, g]) })
  it('IRF9540 on the high side', () => { const b = new Both(), a = b.node(), d = b.node(); b.v(a, 12, 0.5); b.m(d, 0, a, MOSFET.IRF9540).r(d, 0, 20); compare(b, [a, d]) })
  for (const part of [0.5, 1, 3]) it(`a capacitor after ${part} time constants`, () => { const b = new Both(), a = b.node(), c = b.node(); b.v(a, 5); b.r(a, c, 10e3).c(c, 0, 100e-6); compare(b, [c], part) })
  for (const part of [0.5, 2]) it(`a coil after ${part} time constants`, () => { const b = new Both(), a = b.node(), c = b.node(); b.v(a, 5, 1); b.r(a, c, 99).l(c, 0, 0.1, 10); compare(b, [c], part * 0.1 / 110) })
  it('a coil and a capacitor that ring', () => { const b = new Both(), a = b.node(), c = b.node(), m = b.node(); b.v(a, 5, 1); b.r(a, m, 10).l(m, c, 0.01, 1).c(c, 0, 1e-6); compare(b, [c], 5e-4) })
  it('an LED that a capacitor keeps on', () => { const b = new Both(), c = b.node(), k = b.node(); b.c(c, 0, 470e-6, 5).r(c, k, 1000).d(k, 0, LED.red); compare(b, [c, k], 0.5) })
  it('writes the table', () => { if (process.env.SPICE_OUT) writeFileSync(process.env.SPICE_OUT, seen.join('\n')) })
})
