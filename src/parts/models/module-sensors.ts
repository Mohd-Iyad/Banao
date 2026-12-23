// The turning knob with clicks, and the small boards for touch, sound, flame and rain
import type { Resistor, Source } from '../../sim/circuit/types'
import type { Branch, Kit, MakeModel } from './types'
import { powered } from './power-check'
import { clamp } from './say'
import { hash } from './uno'

const OPEN = 1e9, CLOSED = 0.05

/** Two switches to GND that close and open one after the other at each click. Which one is first says which way it turns. */
export const encoder: MakeModel = () => {
  const PHASE_US = 5000, FIRST_US = 600_000, NEXT_US = 150_000, MOST = 40
  let kit: Kit, clk: Branch<Resistor>, dt: Branch<Resistor>, sw: Branch<Resistor>, place = 0, waiting = 0, phase = 0, way = 0, hold = 0, was = 0
  const close = (b: Branch<Resistor>, on: boolean) => { b.dev.ohms = on ? CLOSED : OPEN }
  /** Turning right closes CLK first, and turning left closes DT first */
  const set = () => { const first = phase === 1 || phase === 2, second = phase === 2 || phase === 3; close(clk, way > 0 ? first : second); close(dt, way > 0 ? second : first); close(sw, !!kit.control('down')) }
  const step = () => {
    phase++; if (phase === 4) { place += way; phase = 0 }
    set(); kit.touch(); if (phase) kit.after(PHASE_US, step); else kit.after(PHASE_US, begin)
  }
  const begin = () => { if (!waiting) { way = 0; return } way = Math.sign(waiting); waiting -= way; step() }
  const click = (to: number) => { waiting = clamp(waiting + to, -MOST, MOST); if (!way) begin() }
  return {
    build(k) { kit = k; k.resistor('VCC', 'CLK', 10_000); k.resistor('VCC', 'DT', 10_000); clk = k.resistor('CLK', 'GND', OPEN); dt = k.resistor('DT', 'GND', OPEN); sw = k.resistor('SW', 'GND', OPEN); set() },
    control() {
      const to = +!!kit.control('right') - +!!kit.control('left')
      if (to !== was) { // a held arrow goes on turning
        const mine = ++hold, more = () => { if (mine !== hold) return; click(to); kit.after(NEXT_US, more) }
        was = to; if (to) { click(to); kit.after(FIRST_US, more) }
      }
      set(); kit.touch()
    },
    read: () => ({ pos: place + way * phase / 4, left: !!kit.control('left'), right: !!kit.control('right'), down: !!kit.control('down'), broken: false }),
    main: () => clk,
  }
}

/** Touch sensor: SIG is joined to VCC while a finger is there, else to GND */
export const touch: MakeModel = () => {
  const SLOW_US = 60_000; let kit: Kit, high: Branch<Resistor>, low: Branch<Resistor>, felt = false, live = false, job = 0
  const power = powered({ name: 'touch sensor', min: 2.5, max: 5.5, signals: ['SIG'] }), set = () => { high.dev.ohms = live && felt ? 200 : OPEN; low.dev.ohms = live && !felt ? 200 : OPEN }
  return {
    build(k) { kit = k; high = k.resistor('VCC', 'SIG', OPEN); low = k.resistor('SIG', 'GND', OPEN); set(); k.resistor('VCC', 'GND', 50_000) },
    control() { const mine = ++job; kit.after(SLOW_US, () => { if (mine === job) { felt = !!kit.control('touch'); set(); kit.touch() } }) },
    react() { const ok = power.ok(kit); if (ok === live) return false; live = ok; set(); return true },
    tick(dt) { power.tick(kit, dt) },
    read: () => ({ touch: !!kit.control('touch'), on: live && felt, broken: power.broken }),
    main: () => high,
    repair() { power.repair(); kit.touch() },
  }
}

/** Sound sensor: AO rests at half the voltage and swings with the sound. DO goes low when it is louder than the level. */
export const sound: MakeModel = () => {
  const WAVE = [0, .7, 1, .7, 0, -.7, -1, -.7], STEP_US = 400, CLAP_US = 120_000
  let kit: Kit, ao: Branch<Source>, out: Branch<Source>, on = false, going = false, i = 0, clapped = -Infinity, vcc = 0
  const power = powered({ name: 'sound sensor', min: 3.3, max: 5.5, signals: ['AO', 'DO'] })
  const loud = () => kit.control('clap') || kit.us - clapped < CLAP_US ? 1 : clamp(kit.control('loud'))
  // Real sound is never quite even, so each wave has its own height
  const set = () => { const v = loud(); ao.dev.volts = vcc / 2 * (1 + .92 * v * WAVE[i % 8] * (.7 + .3 * hash(i >> 3, 5))); on = power.ok(kit) && v > .03 + .94 * clamp(kit.control('level')); out.dev.on = on }
  const beat = () => { i++; if (loud() <= 0) { i = 0; going = false } set(); kit.touch(); if (going) kit.after(STEP_US, beat) }
  return {
    build(k) { kit = k; ao = k.source('AO', 'GND', vcc / 2, 1000); ao.dev.on = power.ok(k); k.resistor('VCC', 'DO', 10_000); out = k.source('DO', 'GND', 0, 60); out.dev.on = on; k.resistor('VCC', 'GND', 1500) },
    control(id) { if (id === 'clap' && kit.control('clap')) clapped = kit.us; set(); kit.touch(); if (!going && loud() > 0) { going = true; kit.after(STEP_US, beat) } },
    react() {
      const v = kit.volts('VCC') - kit.volts('GND'), ok = power.ok(kit); if (ok === ao.dev.on && Math.abs(v - vcc) < .02) return false
      vcc = v; ao.dev.on = ok; set(); if (ok && !going && loud() > 0) { going = true; kit.after(STEP_US, beat) }
      return true
    },
    tick(dt) { power.tick(kit, dt) },
    read: () => ({ loud: loud(), clap: !!kit.control('clap'), on, broken: power.broken }),
    main: () => ao,
    repair() { power.repair(); kit.touch() },
  }
}

/** Boards whose AO falls as there is more of something. DO goes low when there is more than the level. */
const falling = (name: string, what: string): MakeModel => () => {
  let kit: Kit, cell: Branch<Resistor>, out: Branch<Source>, on = false
  const power = powered({ name, min: 3.3, max: 5.5, signals: ['AO', 'DO'] }), share = (v: number) => clamp(1 - v, .02, .98), ohms = () => { const s = share(kit.control(what)); return 10_000 * s / (1 - s) }
  return {
    build(k) { kit = k; k.resistor('VCC', 'AO', 10_000); cell = k.resistor('AO', 'GND', ohms()); k.resistor('VCC', 'DO', 10_000); out = k.source('DO', 'GND', 0, 60); out.dev.on = on; k.resistor('VCC', 'GND', 1500) },
    control(id) { if (id === what) cell.dev.ohms = ohms(); kit.touch() },
    react() {
      const ao = kit.volts('AO') - kit.volts('GND'), level = (kit.volts('VCC') - kit.volts('GND')) * share(kit.control('level')), next = power.ok(kit) && ao < level + (on ? .02 : -.02)
      if (next === on) return false
      on = out.dev.on = next; return true
    },
    tick(dt) { power.tick(kit, dt) },
    read: () => ({ [what]: kit.control(what), on, broken: power.broken }),
    main: () => cell,
    repair() { power.repair(); kit.touch() },
  }
}
export const flame = falling('flame sensor', 'fire'), rain = falling('rain sensor', 'wet')
