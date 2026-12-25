import type { Resistor, Source } from '../../sim/circuit/types'
import type { Branch, Kit, MakeModel } from './types'
import { powered } from './power-check'

/** A pin of a chip that sees HIGH above half of its supply, and LOW again a little lower */
export function input(pin: string, plus: string) {
  let high = false
  return {
    get high() { return high },
    /** 1: just went HIGH. -1: just went LOW. */
    look(kit: Kit): number { const v = (kit.volts(pin) - kit.volts('GND')) / Math.max(2, kit.volts(plus) - kit.volts('GND')), now = high ? v > 0.4 : v > 0.55; if (now === high) return 0; high = now; return now ? 1 : -1 },
  }
}

/** A pulse longer than this is a 1. After a pause of this long, the lights show what they got. */
const ONE_US = 0.55, PAUSE_US = 280
/** HIGH for longer than this is no message: a pin that was not in use yet, or that its board gets ready */
const REST_US = 2
/** Each of the three colours of a light at full, and the chip in every light */
const COLOUR_AMPS = 0.016, CHIP_AMPS = 0.001
const lights = (LIGHTS: number, name: string): MakeModel => () => {
  const BITS = LIGHTS * 24
  let kit: Kit, load: Branch<Resistor>, out: Branch<Source>, count = 0, rose = 0, last = -1, waiting = false
  const power = powered({ name, min: 3.5, max: 5.5, plus: '5V', signals: ['DIN'] }), din = input('DIN', '5V'), got = new Uint8Array(LIGHTS * 3), now = new Uint8Array(LIGHTS * 3)
  const want = () => 5 / (LIGHTS * CHIP_AMPS + now.reduce((a, b) => a + b, 0) / 255 * COLOUR_AMPS)
  const show = () => { now.set(got.subarray(0, Math.floor(count / 24) * 3)); count = 0; load.dev.ohms = want(); kit.touch() }
  const wait = (us: number) => { waiting = true; kit.after(us, () => { const quiet = kit.us - last; if (quiet < PAUSE_US - 1) return wait(PAUSE_US - quiet); waiting = false; show() }) }
  return {
    build(k) { kit = k; load = k.resistor('5V', 'GND', want()); k.resistor('DIN', 'GND', 1e6); out = k.source('DOUT', 'GND', 0, 100); out.dev.on = k.used('DOUT') },
    react() {
      const ok = power.ok(kit); let changed = false
      if (!ok && now.some(v => v)) { now.fill(0); count = 0; load.dev.ohms = want(); changed = true }
      const edge = din.look(kit)
      if (edge && ok) {
        last = kit.us; if (!waiting) wait(PAUSE_US)
        if (edge > 0) rose = kit.us || -REST_US // HIGH since before the start
        else if (count < BITS && kit.us - rose < REST_US) { const i = count >> 3, bit = 128 >> (count & 7); if (kit.us - rose > ONE_US) got[i] |= bit; else got[i] &= ~bit; count++ }
      }
      // What is left over goes on to the next stick
      const pass = ok && count >= BITS && din.high ? kit.volts('5V') - kit.volts('GND') : 0
      if (Math.abs(pass - out.dev.volts) > 0.5) { out.dev.volts = pass; changed = true }
      return changed
    },
    tick(dt) { power.tick(kit, dt) },
    // Green comes first on the wire
    read: () => ({ rgb: Array.from({ length: LIGHTS }, (_, i) => [1, 0, 2].map(c => now[i * 3 + c].toString(16).padStart(2, '0')).join('')).join(''), broken: power.broken }),
    main: () => load,
    repair() { power.repair(); now.fill(0); kit.touch() },
  }
}

export const neopixel = lights(8, 'light stick'), neoring = lights(16, 'light ring')

const SHUTDOWN = 12, TEST = 15, LIMIT = 11, LEVEL = 10
/** 64 lights that a chip (MAX7219) switches row by row, too fast to see */
export const matrix: MakeModel = () => {
  let kit: Kit, load: Branch<Resistor>, word = 0
  const power = powered({ name: 'dot display', min: 4, max: 5.5, signals: ['DIN', 'CS', 'CLK'] }), clk = input('CLK', 'VCC'), cs = input('CS', 'VCC'), din = input('DIN', 'VCC'), reg = new Uint8Array(16)
  const rows = () => Array.from({ length: 8 }, (_, r) => !power.ok(kit) ? 0 : reg[TEST] & 1 ? 255 : reg[SHUTDOWN] & 1 && r <= (reg[LIMIT] & 7) ? reg[r + 1] : 0)
  const level = () => reg[TEST] & 1 ? 1 : (2 * (reg[LEVEL] & 15) + 1) / 32
  const want = () => { let lit = 0; for (const r of rows()) for (let b = r; b; b &= b - 1) lit++; return Math.round(5 / (0.004 + lit * 0.005 * level())) }
  return {
    build(k) { kit = k; load = k.resistor('VCC', 'GND', 1250); for (const p of ['DIN', 'CS', 'CLK']) k.resistor(p, 'GND', 100_000) },
    react() {
      din.look(kit); const tick = clk.look(kit), chosen = cs.look(kit)
      if (kit.volts('VCC') - kit.volts('GND') < 2) reg.fill(0)
      else if (tick > 0) word = (word << 1 | +din.high) & 0xffff
      else if (chosen > 0) reg[word >> 8 & 15] = word & 255
      if (!chosen) return false
      const ohms = want(); if (ohms === load.dev.ohms) return false; load.dev.ohms = ohms; return true
    },
    tick(dt) { power.tick(kit, dt) },
    read: () => ({ rows: rows().map(r => r.toString(16).padStart(2, '0')).join(''), bright: level(), broken: power.broken }),
    main: () => load,
    repair() { power.repair(); reg.fill(0); kit.touch() },
  }
}
