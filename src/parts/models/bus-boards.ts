// Boards on the two-wire bus (I2C) that give a project more pins: 16 servos, 8 plain pins, and 4 pins that measure
import type { Resistor, Source } from '../../sim/circuit/types'
import type { Branch, Kit, MakeModel } from './types'
import { input } from './more-lights'
import { outputs } from './outputs'
import { powered } from './power-check'
import { clamp } from './say'

const COUNT = 16, STEPS = 4096, FIRST = 6, ALL = 0xfa, SPEED = 0xfe
export const pca9685: MakeModel = () => {
  let kit: Kit, at = 0, first = true, job = 0, running = false, live = false, load: Branch<Resistor>, outs: (Branch<Source> | undefined)[] = []
  const reg = new Uint8Array(256), high = new Uint8Array(COUNT), power = powered({ name: 'servo board', min: 3, max: 5.5, signals: ['SDA', 'SCL'] }), stop = input('OE', 'VCC')
  const off = () => { reg.fill(0); reg[0] = 0x11; reg[1] = 4; for (let i = 0; i < COUNT; i++) reg[FIRST + 3 + 4 * i] = 0x10; reg[SPEED] = 0x1e; high.fill(0); job++; running = false }
  const show = () => { let changed = false; const v = kit.volts('VCC') - kit.volts('GND'); outs.forEach((o, i) => { if (!o) return; const want = high[i] && !stop.high ? v : 0; if (o.dev.on !== live || Math.abs(o.dev.volts - want) > .02) { o.dev.on = live; o.dev.volts = want; changed = true } }); return changed }
  /** Every output counts to 4096 together. Each has a number where it goes HIGH and one where it goes LOW. */
  function round() {
    const mine = job, unit = (reg[SPEED] + 1) / 25, turns = new Map<number, [number, number][]>()
    if (reg[0] & 16 || !live) { running = false; high.fill(0); if (show()) kit.touch(); return }
    running = true
    outs.forEach((o, i) => {
      if (!o) return; const r = FIRST + 4 * i, on = reg[r] | (reg[r + 1] & 15) << 8, low = reg[r + 2] | (reg[r + 3] & 15) << 8
      if (reg[r + 3] & 16 || !(reg[r + 1] & 16) && on === low) { high[i] = 0; return } if (reg[r + 1] & 16) { high[i] = 1; return }
      high[i] = +(on < low ? on === 0 : low > 0); for (const [n, to] of [[on, 1], [low, 0]]) if (n) turns.set(n, [...turns.get(n) ?? [], [i, to]])
    })
    if (show()) kit.touch()
    for (const [n, list] of turns) kit.after(n * unit, () => { if (mine !== job) return; for (const [i, to] of list) high[i] = to; if (show()) kit.touch() })
    kit.after(STEPS * unit, () => { if (mine === job) round() })
  }
  return {
    build(k) { kit = k; if (!reg[SPEED]) off(); k.resistor('VCC', 'SDA', 10_000); k.resistor('VCC', 'SCL', 10_000); load = k.resistor('VCC', 'GND', 1000); k.resistor('OE', 'GND', 10_000); outs = Array.from(high, (h, i) => { if (!k.used(`S${i}`)) return; const o = k.source(`S${i}`, 'GND', 0, 220); o.dev.on = live; o.dev.volts = h ? 5 : 0; return o }) },
    bus: {
      sda: 'SDA', scl: 'SCL', address: () => 0x40, ready: () => power.ok(kit), open() { first = true },
      write(b) {
        if (first) { at = b; first = false; return }
        if (at === SPEED) { if (reg[0] & 16) reg[SPEED] = Math.max(3, b) }
        else if (at >= ALL && at < SPEED) { for (let i = 0; i < COUNT; i++) reg[FIRST + 4 * i + at - ALL] = b }
        else reg[at] = at === 0 ? b & 0x7f : b
        if (reg[0] & 0x20) at = at + 1 & 255
        if (!running && !(reg[0] & 16)) round()
      },
      read() { const v = reg[at]; if (reg[0] & 0x20) at = at + 1 & 255; return v },
    },
    react() { const ok = power.ok(kit); if (!ok && live) off(); live = ok; stop.look(kit); return show() },
    tick(dt) { power.tick(kit, dt) },
    read: () => ({ on: live, broken: power.broken }),
    main: () => outs.find(o => o) ?? load,
    repair() { power.repair(); off(); kit.touch() },
  }
}


/** Volts for the biggest number, and measurements in a second, as the program can choose them */
const FULL = [6.144, 4.096, 2.048, 1.024, .512, .256, .256, .256], RATE = [8, 16, 32, 64, 128, 250, 475, 860], PAIRS = [[0, 1], [0, 3], [1, 3], [2, 3]]
export const ads1115: MakeModel = () => {
  let kit: Kit, at = 0, got: number[] = [], low = false, value = 0, config = 0x8583, result = 0, busy = false, job = 0; const limits = [0x8000, 0x7fff], power = powered({ name: 'measuring board', min: 2, max: 5.5, signals: ['SDA', 'SCL'] })
  const off = () => { config = 0x8583; result = 0; busy = false; job++ }, v = (n: number) => clamp(kit.volts(`A${n}`) - kit.volts('GND'), -.3, kit.volts('VCC') - kit.volts('GND') + .3)
  function measure() {
    const mine = ++job; busy = true
    kit.after(1e6 / RATE[config >> 5 & 7], () => {
      if (mine !== job || !power.ok(kit)) return; const m = config >> 12 & 7, u = m > 3 ? v(m - 4) : v(PAIRS[m][0]) - v(PAIRS[m][1])
      result = clamp(Math.round(u / FULL[config >> 9 & 7] * 32768), -32768, 32767); busy = false; if (!(config & 256)) measure()
    })
  }
  return {
    build(k) { kit = k; k.resistor('VCC', 'SDA', 10_000); k.resistor('VCC', 'SCL', 10_000); k.resistor('VCC', 'GND', 30_000); k.resistor('ADDR', 'GND', 10_000); k.resistor('ALRT', 'VCC', 10_000); for (const n of [0, 1, 2, 3]) k.resistor(`A${n}`, 'GND', 1e7) },
    bus: {
      sda: 'SDA', scl: 'SCL', address: () => kit.joined('ADDR', 'SDA') ? 0x4a : kit.joined('ADDR', 'SCL') ? 0x4b : kit.volts('ADDR') - kit.volts('GND') > .7 * (kit.volts('VCC') - kit.volts('GND')) ? 0x49 : 0x48, ready: () => power.ok(kit), open() { got = []; low = false },
      write(b) { got.push(b); if (got.length === 1) at = b & 3; else if (got.length === 3) { const w = got[1] << 8 | got[2]; if (at > 1) limits[at - 2] = w; else if (at) { config = w & 0x7fff; if (w & 0x8000 || !(w & 256)) measure() } } },
      read() { if (!low) value = at === 0 ? result : at === 1 ? config | (busy && config & 256 ? 0 : 0x8000) : limits[at - 2]; low = !low; return low ? value >> 8 & 255 : value & 255 },
    },
    react() { if (kit.volts('VCC') - kit.volts('GND') < 1.5) off(); return false },
    tick(dt) {
      power.tick(kit, dt); if (!power.ok(kit)) return; const top = kit.meanVolts('VCC')
      for (const n of [0, 1, 2, 3]) if (kit.used(`A${n}`) && kit.meanVolts(`A${n}`) > top + .4) kit.trouble({ kind: 'too-much-voltage', level: 'part', pin: `A${n}`, symptom: `A${n} of the measuring board is getting too much voltage.`, explain: 'It can only measure up to the voltage on its own VCC. Use two resistors to make the voltage smaller.' })
    },
    read: () => ({ broken: power.broken }),
    repair() { power.repair(); off(); kit.touch() },
  }
}
