// Chips that remember, count, add and show digits. Each is a rule: what its inputs do to the numbers that it keeps, and what its outputs show.
import type { Kit, MakeModel, Model } from './types'
import { cmos } from './cmos'
import { between, loose } from './levels'
import { input } from './more-lights'
import { outputs } from './outputs'
import { powered } from './power-check'

type Bits = Record<string, boolean>
interface Rule {
  name: string
  /** Groups that work on their own, such as the two flip-flops. One without any wire is left out. */
  units: { ins: string[]; outs: string[] }[]
  /** A CD4000 chip: 3 to 18 V and weaker outputs. "strong" can light LEDs. */
  cd?: 'weak' | 'strong'
  /** What it keeps when the power comes on */
  fresh: number[]
  /** `up` and `down`: the inputs that have just changed */
  step(keep: number[], is: Bits, up: Bits, down: Bits): void
  show(keep: number[], is: Bits): Bits
}
const rule = (o: Rule): MakeModel => (): Model => {
  let kit: Kit, keep = [...o.fresh], since = -1
  const { name } = o, ins = o.units.flatMap(u => u.ins), outs = o.units.flatMap(u => u.outs), look = ins.map(p => input(p, 'VCC')), level = between(name)
  const power = powered({ name, min: o.cd ? 3 : 2, max: o.cd ? 18 : 6, signals: [...ins, ...outs] }), weak = o.cd ? cmos(name, outs, o.cd === 'strong') : null
  // Limits of a real 74HC one: 25 mA for one output, 50 mA for the whole chip
  const legs = weak ?? outputs(name, outs, 0.025, 0.05), live = () => !legs.burned && power.ok(kit)
  return {
    build(k) {
      kit = k; legs.build(k); k.resistor('VCC', 'GND', 100_000)
      // A leg with nothing on it rests LOW here, and the list of faults says what is missing
      for (const p of ins) k.resistor(p, 'GND', 1e7)
    },
    react() {
      // All chips look at the same moment, before any of them has answered. So chips on one clock all see the old values.
      const is: Bits = {}, up: Bits = {}, down: Bits = {}
      ins.forEach((p, i) => { const e = look[i].look(kit); is[p] = look[i].high; up[p] = e > 0; down[p] = e < 0 })
      if (!live()) { keep = [...o.fresh]; since = -1; return outs.reduce((c, p) => legs.set(p, null) || c, false) }
      // While the power comes on, the wires rise to their first levels. That is not a clock pulse.
      if (since < 0) since = kit.us
      if (kit.us === since) for (const p of ins) up[p] = down[p] = false
      o.step(keep, is, up, down)
      const s = o.show(keep, is), tuned = weak?.tune() ?? false; return outs.reduce((c, p) => legs.set(p, s[p]) || c, tuned)
    },
    tick(dt) {
      if (!legs.burned) power.tick(kit, dt)
      if (legs.burned || live()) legs.tick(dt)
      if (!live()) return
      for (const u of o.units) if ([...u.ins, ...u.outs].some(p => kit.used(p))) { for (const p of u.ins) loose(kit, p, name); level(kit, u.ins, dt) }
    },
    read: () => ({ broken: legs.burned || power.broken }),
    repair() { legs.repair(); power.repair(); keep = [...o.fresh]; since = -1; kit.touch() },
  }
}
const both = (make: (n: number) => { ins: string[]; outs: string[] }) => [make(1), make(2)]
const bits = (ids: string[], n: number): Bits => Object.fromEntries(ids.map((p, i) => [p, !!(n >> i & 1)]))
const number = (ids: string[], is: Bits) => ids.reduce((n, p, i) => n | +is[p] << i, 0)

export const hc74 = rule({
  name: 'D flip-flop chip', units: both(n => ({ ins: [`${n}CLR`, `${n}D`, `${n}CLK`, `${n}PRE`], outs: [`${n}Q`, `${n}NQ`] })), fresh: [0, 0],
  step(keep, is, up) { for (const n of [1, 2]) if (!is[`${n}CLR`]) keep[n - 1] = 0; else if (!is[`${n}PRE`]) keep[n - 1] = 1; else if (up[`${n}CLK`]) keep[n - 1] = +is[`${n}D`] },
  // With PRE and CLR both LOW, both outputs are HIGH
  show: (keep, is) => Object.fromEntries([1, 2].flatMap(n => [[`${n}Q`, !is[`${n}PRE`] || !!keep[n - 1]], [`${n}NQ`, !is[`${n}CLR`] || !keep[n - 1]]])),
})
export const hc73 = rule({
  name: 'JK flip-flop chip', units: both(n => ({ ins: [`${n}CLK`, `${n}CLR`, `${n}J`, `${n}K`], outs: [`${n}Q`, `${n}NQ`] })), fresh: [0, 0],
  step(keep, is, _up, down) { for (const n of [1, 2]) { const i = n - 1, j = is[`${n}J`], k = is[`${n}K`]; if (!is[`${n}CLR`]) keep[i] = 0; else if (down[`${n}CLK`]) keep[i] = j && k ? 1 - keep[i] : j ? 1 : k ? 0 : keep[i] } },
  show: keep => Object.fromEntries([1, 2].flatMap(n => [[`${n}Q`, !!keep[n - 1]], [`${n}NQ`, !keep[n - 1]]])),
})
export const hc161 = rule({
  name: 'counter chip', units: [{ ins: ['CLR', 'CLK', 'A', 'B', 'C', 'D', 'ENP', 'LOAD', 'ENT'], outs: ['QA', 'QB', 'QC', 'QD', 'RCO'] }], fresh: [0],
  step(keep, is, up) { if (!is.CLR) keep[0] = 0; else if (up.CLK) { if (!is.LOAD) keep[0] = number(['A', 'B', 'C', 'D'], is); else if (is.ENP && is.ENT) keep[0] = keep[0] + 1 & 15 } },
  show: (keep, is) => ({ ...bits(['QA', 'QB', 'QC', 'QD'], keep[0]), RCO: is.ENT && keep[0] === 15 }),
})
const TEN = Array.from({ length: 10 }, (_, i) => `Q${i}`)
export const cd4017 = rule({
  name: 'ten-step counter chip', cd: 'weak', units: [{ ins: ['CLK', 'INH', 'RST'], outs: [...TEN, 'CO'] }], fresh: [0],
  // Inside, the clock and the opposite of INH go through one gate. So INH that goes LOW while CLK is HIGH is a step too.
  step(keep, is, up, down) { if (is.RST) keep[0] = 0; else if (is.CLK && !is.INH && (up.CLK || down.INH)) keep[0] = (keep[0] + 1) % 10 },
  show: keep => ({ ...Object.fromEntries(TEN.map((p, i) => [p, i === keep[0]])), CO: keep[0] < 5 }),
})
const BARS = ['QA', 'QB', 'QC', 'QD', 'QE', 'QF', 'QG']
/** Bars a to g of the digits 0 to 9, a in the lowest bit. On this chip 6 has no bar on top, and 9 none at the bottom. */
const DIGITS = [0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7c, 0x07, 0x7f, 0x67]
export const cd4511 = rule({
  name: 'display driver chip', cd: 'strong', units: [{ ins: ['A', 'B', 'C', 'D', 'LT', 'BL', 'LE'], outs: BARS }], fresh: [0],
  step(keep, is) { if (!is.LE) keep[0] = number(['A', 'B', 'C', 'D'], is) },
  show: (keep, is) => bits(BARS, !is.LT ? 0x7f : !is.BL ? 0 : DIGITS[keep[0]] ?? 0),
})
export const hc283 = rule({
  name: 'adder chip', units: [{ ins: ['A0', 'A1', 'A2', 'A3', 'B0', 'B1', 'B2', 'B3', 'CIN'], outs: ['S0', 'S1', 'S2', 'S3', 'COUT'] }], fresh: [],
  step() {},
  show: (_keep, is) => bits(['S0', 'S1', 'S2', 'S3', 'COUT'], number(['A0', 'A1', 'A2', 'A3'], is) + number(['B0', 'B1', 'B2', 'B3'], is) + +is.CIN),
})
