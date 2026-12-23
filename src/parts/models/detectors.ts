import type { Resistor, Source } from '../../sim/circuit/types'
import type { Branch, Kit, MakeModel } from './types'
import { powered } from './power-check'
import { clamp } from './say'

/** Motion sensor: OUT goes to 3.3 V when something warm moves, and stays there for a while */
const STAYS_US = 3_000_000
export const pir: MakeModel = () => {
  let kit: Kit, out: Branch<Source>, on = false, job = 0
  const power = powered({ name: 'motion sensor', min: 4.5, max: 12, signals: ['OUT'] })
  const set = (v: boolean) => { on = v; out.dev.volts = v ? 3.3 : 0; kit.touch() }
  const look = () => {
    job++
    if (kit.control('move')) { if (power.ok(kit)) set(true) }
    else if (on) { const mine = job; kit.after(STAYS_US, () => { if (mine === job) set(false) }) }
  }
  return {
    build(k) { kit = k; out = k.source('OUT', 'GND', on ? 3.3 : 0, 1000); k.resistor('VCC', 'GND', 50_000) },
    control: look,
    react() {
      const ok = power.ok(kit); if (out.dev.on === ok) return false
      out.dev.on = ok; on = ok && !!kit.control('move'); out.dev.volts = on ? 3.3 : 0; return true
    },
    tick(dt) { power.tick(kit, dt) },
    read: () => ({ move: !!kit.control('move'), on: on && power.ok(kit), broken: power.broken }),
    main: () => out,
    repair() { power.repair(); kit.touch() },
  }
}

/** Soil sensor: about 2.8 V in dry earth and 1.2 V in water, whether it gets 3.3 V or 5 V */
export const soil: MakeModel = () => {
  let kit: Kit, out: Branch<Source>
  const power = powered({ name: 'soil sensor', min: 3.3, max: 5.5, signals: ['AO'] }), set = () => { out.dev.volts = 2.8 - 1.6 * clamp(kit.control('wet')) }
  return {
    build(k) { kit = k; out = k.source('AO', 'GND', 0, 1000); set(); k.resistor('VCC', 'GND', 1000) },
    control() { set(); kit.touch() },
    react() { const ok = power.ok(kit); if (out.dev.on === ok) return false; out.dev.on = ok; return true },
    tick(dt) { power.tick(kit, dt) },
    read: () => ({ wet: kit.control('wet'), broken: power.broken }),
    main: () => out,
    repair() { power.repair(); kit.touch() },
  }
}

/** Gas sensor module: its heater needs 5 V. AO rises with more gas, and DO goes low above the level. */
export const gas: MakeModel = () => {
  let kit: Kit, cell: Branch<Resistor>, out: Branch<Source>, on = false
  const power = powered({ name: 'gas sensor', min: 4.5, max: 5.5, signals: ['AO', 'DO'] })
  // AO moves in a straight line: a number from about 100 in clean air to 900 in a lot of gas
  const share = (v: number) => 0.1 + 0.8 * clamp(v), ohms = () => 10_000 * (1 / share(kit.control('gas')) - 1)
  return {
    build(k) { kit = k; cell = k.resistor('VCC', 'AO', ohms()); k.resistor('AO', 'GND', 10_000); k.resistor('VCC', 'DO', 10_000); out = k.source('DO', 'GND', 0, 60); out.dev.on = on; k.resistor('VCC', 'GND', 33) },
    control(id) { if (id === 'gas') cell.dev.ohms = ohms(); kit.touch() },
    react() {
      const ao = kit.volts('AO') - kit.volts('GND'), level = (kit.volts('VCC') - kit.volts('GND')) * share(kit.control('level')), next = power.ok(kit) && ao > level + (on ? -0.02 : 0.02)
      if (next === on) return false
      on = out.dev.on = next; return true
    },
    tick(dt) { power.tick(kit, dt) },
    read: () => ({ gas: kit.control('gas'), on, broken: power.broken }),
    main: () => cell,
    repair() { power.repair(); kit.touch() },
  }
}

/** 10 mV for each degree */
export const lm35: MakeModel = () => {
  let kit: Kit, out: Branch<Source>
  const power = powered({ name: 'temperature sensor', min: 4, max: 30, signals: ['OUT'] }), set = () => { out.dev.volts = clamp(kit.control('temp'), 0, 150) / 100 }
  return {
    build(k) { kit = k; out = k.source('OUT', 'GND', 0, 10); set(); k.resistor('VCC', 'GND', 80_000) },
    control() { set(); kit.touch() },
    react() { const ok = power.ok(kit); if (out.dev.on === ok) return false; out.dev.on = ok; return true },
    tick(dt) { power.tick(kit, dt) },
    read: () => ({ temp: kit.control('temp'), broken: power.broken }),
    main: () => out,
    repair() { power.repair(); kit.touch() },
  }
}
