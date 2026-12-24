// The pin expander PCF8574. Each of its 8 pins is held HIGH by a very weak current, or pulled LOW by a strong switch.
import type { Resistor } from '../../sim/circuit/types'
import type { Branch, Kit, MakeModel } from './types'
import { between, loose } from './levels'
import { input } from './more-lights'
import { outputs } from './outputs'
import { powered } from './power-check'

const PINS = ['P0', 'P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7'], ADDRESS = ['A0', 'A1', 'A2']
/** HIGH gives about 0.1 mA, LOW takes 25 mA at 1 V. INT takes a few mA. */
const WEAK = 50_000, STRONG = 40, INT_OHMS = 100, OPEN = 1e9
/** After a byte the pins need this long, in millionths of a second */
const SETTLE = 4
export const pcf8574: MakeModel = () => {
  let kit: Kit, latch = 255, seen = 255, fresh = true, int: Branch<Resistor> | null = null
  const name = 'pin expander', power = powered({ name, min: 2.5, max: 6, signals: ['SDA', 'SCL', ...PINS] }), outs = outputs(name, PINS, 0.025, 0.1, [WEAK, STRONG]), level = between(name)
  const pins = PINS.map(p => input(p, 'VCC')), place = ADDRESS.map(p => input(p, 'VCC')), live = () => !outs.burned && power.ok(kit)
  const drive = () => { const on = live(); return PINS.reduce((c, p, i) => outs.set(p, on ? !!(latch >> i & 1) : null) || c, false) }
  /** A pin without a wire has nothing that could pull it: it is as the program left it */
  const look = () => PINS.reduce((n, p, i) => { pins[i].look(kit); return n | +(kit.used(p) ? pins[i].high : !!(latch >> i & 1)) << i }, 0)
  const tell = () => { const ohms = int && live() && !fresh && look() !== seen ? INT_OHMS : OPEN; if (!int || int.dev.ohms === ohms) return false; int.dev.ohms = ohms; return true }
  /** What the program has seen or set is no news any more */
  const known = () => { seen = look(); fresh = false; if (tell()) kit.touch() }
  const off = () => { latch = seen = 255; fresh = true }
  return {
    build(k) {
      kit = k; outs.build(k); k.resistor('VCC', 'GND', 100_000); for (const p of ADDRESS) k.resistor(p, 'GND', 1e7)
      int = k.used('INT') ? k.resistor('INT', 'GND', int?.dev.ohms ?? OPEN) : null; drive()
    },
    bus: {
      sda: 'SDA', scl: 'SCL', ready: live, address: () => place.reduce((n, p, i) => { p.look(kit); return n | +p.high << i }, 0x20),
      write(b) { latch = b; fresh = true; kit.after(1, () => { if (drive()) kit.touch() }); kit.after(SETTLE, known) },
      read() { const v = look(); known(); return v },
    },
    react() {
      if (!live()) { off(); const a = tell(); return drive() || a }
      if (fresh && latch === 255 && seen === 255) kit.after(SETTLE, known)
      const a = drive(), b = tell(); return a || b
    },
    tick(dt) {
      if (!outs.burned) power.tick(kit, dt); if (outs.burned || live()) outs.tick(dt); if (!live()) return
      for (const p of ADDRESS) loose(kit, p, name); level(kit, ADDRESS, dt)
    },
    read: () => ({ broken: outs.burned || power.broken }),
    repair() { outs.repair(); power.repair(); off(); kit.touch() },
  }
}
