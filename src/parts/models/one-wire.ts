// The one-wire thermometer (DS18B20). The board pulls the wire down for a short or a long time, and the sensor holds it down to answer.
import type { Resistor } from '../../sim/circuit/types'
import type { Branch, Kit, MakeModel } from './types'
import { powered } from './power-check'
import { clamp } from './say'

const OPEN = 1e9, RESET_US = 400, ONE_US = 20, HOLD_US = 32, /** After a reset, all sensors say that they are there */ QUIET_US = 200
/** Check byte of the maker, over all bytes */
export const crc8 = (bytes: number[]) => { let c = 0; for (let b of bytes) for (let i = 0; i < 8; i++) { const mix = (c ^ b) & 1; c >>= 1; if (mix) c ^= 0x8c; b >>= 1 } return c }
/** Every sensor has a number of its own: here it is made from its name in the project */
export function numberOf(id: string) { let h = 2166136261; for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619); const own = [0x28, h & 255, h >> 8 & 255, h >> 16 & 255, h >>> 24, 0x16, 3]; return [...own, crc8(own)] }

type Step = { say: number[]; bits: number; then(): void } | { hear: number; got: number[]; then(got: number[]): void } | { always: () => number } | null
export const ds18b20: MakeModel = () => {
  let kit: Kit, pull: Branch<Resistor>, low = false, fell = 0, mine = 0, step: Step = null, n = 0, done = 0, rom: number[] = [], pad = [0x50, 5, 0x4b, 0x46, 0x7f], kept = [0x4b, 0x46, 0x7f]
  const power = powered({ name: 'thermometer', min: 3, max: 5.5, signals: ['DQ'] })
  const hold = (us: number) => { const me = ++mine; pull.dev.ohms = 25; kit.touch(); kit.after(us, () => { if (me === mine) { pull.dev.ohms = OPEN; kit.touch() } }) }
  const say = (bytes: number[], then: () => void = () => { step = null }, bits = bytes.length * 8) => { step = { say: bytes, bits, then }; n = 0 }
  const hear = (count: number, then: (got: number[]) => void) => { step = { hear: count * 8, got: Array(count).fill(0), then }; n = 0 }
  const nine = () => { const all = [...pad, 0xff, 0x0c, 0x10]; return [...all, crc8(all)] }
  /** The search: each sensor says a bit and its opposite, and goes on only when the board chooses its bit */
  function search(i = 0) { if (i === 64) return order(); const bit = rom[i >> 3] >> (i & 7) & 1; say([bit | (1 - bit) << 1], () => { step = { hear: 1, got: [0], then: ([b]) => { if (b === bit) search(i + 1); else step = null } }; n = 0 }, 2) }
  const choose = () => hear(1, ([c]) => { if (c === 0xcc) order(); else if (c === 0x33) say(rom, order); else if (c === 0x55) hear(8, got => { if (got.every((b, i) => b === rom[i])) order(); else step = null }); else if (c === 0xf0) search(); else step = null })
  const order = () => hear(1, ([c]) => {
    if (c === 0x44) { const bits = pad[4] >> 5 & 3, us = 93_750 * 2 ** bits, raw = Math.round(clamp(kit.control('temp'), -55, 125) * 16) >> 3 - bits << 3 - bits; done = kit.us + us; kit.after(us, () => { if (power.ok(kit)) { pad[0] = raw & 255; pad[1] = raw >> 8 & 255 } }); step = { always: () => +(kit.us >= done) } }
    else if (c === 0xbe) say(nine()); else if (c === 0x4e) hear(3, got => { pad.splice(2, 3, got[0], got[1], got[2] & 0x60 | 0x1f); step = null })
    else if (c === 0x48) { kept = pad.slice(2); step = { always: () => 1 } } else if (c === 0xb8) { pad.splice(2, 3, ...kept); step = { always: () => 1 } } else if (c === 0xb4) step = { always: () => 1 }; else step = null
  })
  function rise(us: number) {
    if (us >= RESET_US) { choose(); from = kit.us + QUIET_US; kit.after(30, () => hold(120)); return }
    if (spoke || kit.us < from || !step || !('hear' in step)) return
    if (us < ONE_US) step.got[n >> 3] |= 1 << (n & 7)
    if (++n === step.hear) step.then(step.got)
  }
  function fall() {
    spoke = !!step && !('hear' in step); if (!step || 'hear' in step) return
    const bit = 'always' in step ? step.always() : step.say[n >> 3] >> (n & 7) & 1; if (!bit) hold(HOLD_US)
    if ('say' in step && ++n === step.bits) { const { then } = step; then() }
  }
  /** The last time the wire went down it was for an answer of this sensor, not for a word of the board */
  let quiet = false, spoke = false, from = 0
  return {
    build(k) { kit = k; rom = numberOf(k.id); k.resistor('VCC', 'DQ', 4700); pull = k.resistor('DQ', 'GND', pull?.dev.ohms ?? OPEN); k.resistor('VCC', 'GND', 10_000) },
    react() {
      if (!power.ok(kit)) { if (kit.volts('VCC') - kit.volts('GND') < 2) { step = null; pad = [0x50, 5, ...kept] } const held = pull.dev.ohms !== OPEN; mine++; pull.dev.ohms = OPEN; low = false; return held }
      const held = pull.dev.ohms, v = kit.volts('DQ') - kit.volts('GND'), next = low ? v < 2 : v < 1; if (next === low) return false; low = next
      // Its own answer must not be heard as a word of the board
      if (low) { quiet = pull.dev.ohms !== OPEN; fell = kit.us; if (!quiet) fall() } else if (!quiet) rise(kit.us - fell)
      return pull.dev.ohms !== held
    },
    tick(dt) { power.tick(kit, dt) },
    read: () => ({ temp: kit.control('temp'), broken: power.broken }),
    main: () => pull,
    repair() { power.repair(); step = null; kit.touch() },
  }
}
