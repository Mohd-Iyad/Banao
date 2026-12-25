import type { Resistor } from '../../sim/circuit/types'
import type { Branch, Kit, MakeModel } from './types'
import { clamp, slow, watts } from './say'

const OPEN = 1e9, CLOSED = 0.05

/** Eight little switches in one case */
export const dip: MakeModel = () => {
  let kit: Kit, all: Branch<Resistor>[] = []; const PINS = [1, 2, 3, 4, 5, 6, 7, 8], set = () => all.forEach((r, i) => { r.dev.ohms = kit.control(`s${i + 1}`) ? CLOSED : OPEN })
  return {
    build(k) { kit = k; all = PINS.map(n => k.resistor(`${n}a`, `${n}b`, OPEN)); set() },
    control() { set(); kit.touch() },
    read: () => ({ ...Object.fromEntries(PINS.map(n => [`s${n}`, !!kit.control(`s${n}`)])), broken: false }),
    main: () => all.reduce((a, b) => Math.abs(b.frameAmps) > Math.abs(a.frameAmps) ? b : a),
  }
}

export const button: MakeModel = () => {
  let kit: Kit, r: Branch<Resistor>
  const set = () => { r.dev.ohms = kit.control('down') ? CLOSED : OPEN }
  return {
    build(k) { kit = k; r = k.resistor('1a', '2a', OPEN); set() },
    control() { set(); kit.touch() },
    read: () => ({ down: !!kit.control('down'), broken: false }),
    main: () => r,
  }
}

/** Slide switch: the middle leg is joined to one of the outside legs */
export const slideSwitch: MakeModel = () => {
  let kit: Kit, left: Branch<Resistor>, right: Branch<Resistor>
  const set = () => { const r = !!kit.control('right'); left.dev.ohms = r ? OPEN : CLOSED; right.dev.ohms = r ? CLOSED : OPEN }
  return {
    build(k) { kit = k; left = k.resistor('1', '2', OPEN); right = k.resistor('2', '3', OPEN); set() },
    control() { set(); kit.touch() },
    read: () => ({ right: !!kit.control('right'), broken: false }),
    main: () => kit.control('right') ? right : left,
  }
}

/** The slider never quite reaches the ends of its track */
const END = 2, WIPER = 5, POT_WATTS = 0.25, POT_BURN = 0.5

export const potentiometer: MakeModel = () => {
  let kit: Kit, low: Branch<Resistor>, high: Branch<Resistor>, broken = false, killer = 0; const heat = [slow(1), slow(1)]
  const set = () => {
    const total = Math.max(10, +kit.prop('ohms')), t = clamp(kit.control('turn'))
    low.dev.ohms = broken ? OPEN : END + total * t; high.dev.ohms = broken ? OPEN : END + total * (1 - t)
  }
  return {
    build(k) { kit = k; const slider = k.node(); low = k.resistor(slider, 'GND', OPEN); high = k.resistor('VCC', slider, OPEN); k.resistor(slider, 'SIG', WIPER); set() },
    control() { set(); kit.touch() },
    tick(dt) {
      if (broken) return kit.trouble({ kind: 'burned', level: 'part', symptom: 'The knob burned out.', explain: `It got ${watts(killer)} of heat in one small spot. Put 5V and GND on its outside legs, and the board pin on its middle leg. Click Replace part.` })
      const w = [low, high].map((r, i) => (heat[i].add(r.meanWatts, dt), r.meanWatts)), most = Math.max(...heat.map(h => h.value))
      if (most > POT_BURN) { broken = true; killer = Math.max(...w); set(); kit.touch() }
      else if (most > POT_WATTS) kit.trouble({ kind: 'too-much-current', level: 'part', size: most, symptom: 'The knob is getting hot.', explain: `Put 5V and GND on its outside legs, and the board pin on its middle leg.` })
    },
    read: () => ({ turn: kit.control('turn'), broken }),
    main: () => Math.abs(low.frameAmps) > Math.abs(high.frameAmps) ? low : high,
    repair() { broken = false; heat.forEach(h => h.clear()); set(); kit.touch() },
  }
}
