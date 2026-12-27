// The board as an electrical part: its supplies, and what each pin does to the circuit. The chip itself is in sim/board.
import type { AvrBoard } from '../../compiler/boards'
import { SPECS } from '../../sim/board/specs'
import { onlyMeasures } from '../boards'
import type { PinDrive } from '../../sim/board/types'
import type { Diode, Resistor, Source } from '../../sim/circuit/types'
import type { Branch, Kit, Model, Trouble } from './types'
import { amps, slow, volts } from './say'

const PIN_OHMS = 25, PULLUP_OHMS = 35_000
/** Limits of the chip: 40 mA for one pin, 200 mA for all of them */
const PIN_AMPS = 0.04, ALL_AMPS = 0.2
const USB_AMPS = 0.5, V3_AMPS = 0.05
const SENSORS = ['ldr', 'ir', 'hcsr04', 'dht11', 'pir', 'soil', 'gas', 'lm35', 'keypad', 'remote', 'joystick', 'rtc', 'tilt', 'encoder', 'dht22', 'touch', 'sound', 'flame', 'rain', 'ds18b20', 'bme280', 'lightmeter', 'currentmeter', 'thermistor', 'magnet', 'pulse', 'water', 'vibration', 'gps', 'loadcell', 'hc165', 'ads1115', 'pcf8574'], LOADS = ['led', 'rgbled', 'buzzer', 'speaker', 'servo', 'relay', 'sevenseg', 'l298n', 'lcd16', 'neopixel', 'matrix', 'stepper', 'bluetooth', 'fourdigit', 'rfid', 'hc595', 'sdcard', 'lcd2004', 'neoring', 'l293d', 'a4988', 'pca9685', 'nokia']
const INPUT: PinDrive = { mode: 'input', high: false }

export interface BoardPin { id: string; drive: PinDrive; out: Branch<Source> | null; level: boolean; worst: number; worstVolts: number; toRail?: Branch<Diode>; toGround?: Branch<Diode> }
/** What the simulation asks of every board */
export interface BoardModel extends Model {
  drive(pin: string, d: PinDrive): void
  pin(id: string): BoardPin
  /** Pins with something connected to them, that read their level from the circuit */
  readonly wired: BoardPin[]
  /** Volts on a pin that nothing holds: wanders about, but the same for the same seed */
  noise(pin: string, us: number): number
  /** What the voltage of a pin that is HIGH really is */
  readonly rail: number
  readonly powered: boolean
  readonly resetHeld: boolean
  readonly broken: boolean
  /** Set by the world: is a program running? */
  running: boolean
  seed: number
  lights: { TX: number; RX: number; L: number; /** A light with colours, as "rrggbb" */ rgb?: string }
}

/** A repeatable random number from 0 to 1 */
export const hash = (a: number, b: number, c = 0) => { let h = (a * 374761393 + b * 668265263 + c * 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; h = Math.imul(h, 2246822519); return ((h ^ (h >>> 13)) >>> 0) / 4294967296 }

/** Volts from 0 to 5 that wander about, as on a pin that nothing holds */
export function wander(n: number, us: number): number {
  const t = us / 1e6, at = t / 0.12, i = Math.floor(at), f = at - i, drift = hash(n, i) * (1 - f) + hash(n, i + 1) * f
  const v = 2.3 + 3.4 * (drift - 0.5) + 1.5 * Math.sin(2 * Math.PI * (50 * t + hash(n, 7))) + 0.5 * (hash(n, Math.floor(us / 100), 3) - 0.5)
  return v < 0 ? 0 : v > 5 ? 5 : v
}
/** Words for an input pin that nothing holds. `near`: the kinds of part on it. */
export function floatingHelp(pin: string, near: string[], output: boolean): Trouble | null {
  if (near.some(t => SENSORS.includes(t))) return null
  const base = { kind: 'floating', level: 'warn', pin } as const
  if (near.includes('button') || near.includes('switch')) return { ...base, symptom: `Pin ${pin} reads random values.`, explain: `Nothing holds it at 0 V while the ${near.includes('button') ? 'button is up' : 'switch is off'}. Add a 10 kΩ resistor from pin ${pin} to GND.` }
  if (!near.some(t => LOADS.includes(t))) return { ...base, symptom: `Pin ${pin} reads random values.`, explain: 'Nothing holds it at a steady voltage. Check that every wire of this part is connected.' }
  return { ...base, symptom: `Pin ${pin} is not switching anything.`, explain: output ? `The code has not made it an output. In setup(), write pinMode(${pin}, OUTPUT);` : `This pin can only listen. Use another pin to switch things.` }
}

/** The Uno-compatible board, and the two others that work like it */
export const avrBoard = (type: AvrBoard) => (): Model => {
  const PINS = SPECS[type].pins
  let kit: Kit, usb: Branch<Source>, v3: Branch<Source> | null = null, vin: Branch<Resistor> | null = null
  let broken = false, why = '', held = false, total = 0, sagging = false
  const pins = new Map<string, BoardPin>(PINS.map(id => [id, { id, drive: INPUT, out: null, level: false, worst: 0, worstVolts: 0 }])), all = [...pins.values()]
  const over = slow(0.1), hurt = slow(0.2)
  let wired: BoardPin[] = []
  const set = (p: BoardPin) => {
    const s = p.out; if (!s) return
    if (broken) { s.dev.on = false; return }
    // The computer's end of the USB link holds pin 0 high
    const rest = p.id === '0' && p.drive.mode !== 'output'
    s.dev.on = rest || p.drive.mode !== 'input'
    s.dev.volts = rest || p.drive.high ? model.rail : 0
    s.dev.ohms = rest ? 1000 : p.drive.mode === 'pullup' ? PULLUP_OHMS : PIN_OHMS
  }
  const die = (text: string) => { broken = true; why = text; usb.dev.on = false; if (v3) v3.dev.on = false; all.forEach(set); kit.touch() }
  const model: BoardModel = {
    running: false, seed: 1, lights: { TX: 0, RX: 0, L: 0 }, rail: 5, powered: true,
    get resetHeld() { return held }, get broken() { return broken }, get wired() { return wired },
    pin: id => pins.get(id)!,
    build(k) {
      kit = k
      const risky = k.present('battery9v', 'supply', 'siggen', 'motor', 'inductor')
      usb = k.source('5V', 'GND.1', 5, 0.15, USB_AMPS); usb.dev.on = !broken
      v3 = k.used('3V3') ? k.source('3V3', 'GND.1', 3.3, 0.3, 0.15) : null; if (v3) v3.dev.on = !broken
      vin = k.used('VIN') ? k.resistor('VIN', 'GND.1', 1e6) : null
      if (k.used('RESET')) k.resistor('RESET', '5V', 10_000)
      if (k.used('AREF')) k.resistor('AREF', '5V', 32_000)
      wired = []
      for (const p of all) {
        p.out = k.used(p.id) ? k.source(p.id, 'GND.1', 0, PIN_OHMS) : null
        if (!p.out) continue
        wired.push(p); set(p)
        if (risky) { p.toRail = k.diode(p.id, '5V', { is: 1e-12, n: 1, rs: 5 }); p.toGround = k.diode('GND.1', p.id, { is: 1e-12, n: 1, rs: 5 }) }
      }
    },
    drive(id, d) { const p = pins.get(id)!; p.drive = d; if (p.out) { set(p); kit.touch() } },
    react() {
      const m = model as { rail: number; powered: boolean }, v = broken ? 0 : kit.volts('5V')
      held = kit.used('RESET') && kit.volts('RESET') < 1
      m.powered = v > 2.7
      // Small sags do not matter for the pins. Big ones do.
      if (Math.abs(v - m.rail) < 0.05) {
        // Looked at only when the pins have followed their supply. Before that they seem to give far too much.
        for (const p of wired) if (p.drive.mode === 'output') { const i = Math.abs(p.out!.amps); if (i > p.worst) { p.worst = i; p.worstVolts = kit.volts(p.id) } }
        return false
      }
      m.rail = v; sagging = true; let changed = false
      for (const p of wired) if (p.drive.high) { set(p); changed = true }
      return changed
    },
    tick(dt) {
      if (broken) return kit.trouble({ kind: 'burned', level: 'part', symptom: 'The board is damaged.', explain: `${why} Click Replace part, and check the wires before you run again.` })
      total = 0; const sagged = sagging; sagging = false
      for (const p of wired) {
        const i = Math.abs(p.out!.meanAmps); if (p.drive.mode === 'output') total += i
        const worst = p.worst, v = p.worstVolts; p.worst = p.drive.mode === 'output' && !sagged ? Math.abs(p.out!.amps) : 0; p.worstVolts = kit.volts(p.id)
        const name = `Pin ${p.id}`
        if (worst > 0.1 && (p.drive.high ? v < 0.35 * 5 : v > 0.65 * 5) && !kit.neighbours(p.id).some(t => LOADS.includes(t) || t === 'motor'))
          kit.trouble({ kind: 'short', level: 'part', pin: p.id, size: worst, symptom: `${name} is short-circuited.`, explain: `${amps(worst)} is flowing through it. It is joined straight to ${p.drive.high ? 'GND' : 'power'}. A pin can only take 40 mA, so a real board could be damaged.` })
        else if (worst > PIN_AMPS) kit.trouble({ kind: 'too-much-current', level: 'part', pin: p.id, size: worst, symptom: `${name} is giving too much electricity.`, explain: `${amps(worst)} is going through it, and it can only take 40 mA. ${kit.neighbours(p.id).includes('motor') ? 'A motor needs a transistor or MOSFET and its own power.' : 'Add a resistor, like 220 Ω.'}` })
        // What the pin itself sends into a sagging supply does not come from outside
        const own = Math.max(0, -p.out!.meanAmps), up = p.toRail ? Math.max(0, p.toRail.meanAmps - own) : 0, down = p.toGround?.meanAmps ?? 0
        // A signal can go too far both ways: the worse side counts
        const extra = up >= down ? up : -down
        // While the supply jumps up and down, the pins are a moment behind it
        if (Math.abs(extra) > (sagged ? 5e-3 : 1e-4)) {
          kit.trouble({ kind: 'too-much-voltage', level: 'part', pin: p.id, symptom: `${name} is getting a voltage it cannot take.`, explain: extra > 0 ? 'More than 5 V is going into it. A pin can only take 0 to 5 V.' : 'Less than 0 V is going into it. A pin can only take 0 to 5 V.' })
          if (hurt.add(Math.abs(extra) > 0.03 ? 1 : 0, dt) > 0.8) return die(`${extra > 0 ? 'More than 5 V' : 'Less than 0 V'} went into pin ${p.id}.`)
        }
        if (model.running && !held && p.drive.mode === 'input' && p.id !== '0' && kit.floating(p.id)) {
          const t = floatingHelp(p.id, kit.neighbours(p.id), !onlyMeasures(type, p.id)); if (t) kit.trouble(t)
        }
      }
      if (total > ALL_AMPS) kit.trouble({ kind: 'too-much-current', level: 'part', size: total, symptom: 'The board pins are giving too much electricity.', explain: `All pins together are giving ${amps(total)}, and the board can only take 200 mA. Use fewer parts, or give them their own power.` })
      const v5 = kit.meanVolts('5V'), out = -usb.meanAmps
      if (over.add(v5 > 5.8 || v5 < -1 ? 1 : 0, dt) > 0.6) return die(`${volts(v5)} went into the 5V pin.`)
      if (v5 > 5.4) kit.trouble({ kind: 'too-much-voltage', level: 'part', pin: '5V', size: v5, symptom: 'The board is getting too much voltage.', explain: `${volts(v5)} is on its 5V pin. Connect a 7 to 12 V battery to VIN instead.` })
      else if (usb.dev.limiting && out > 0) kit.trouble(v5 < 2.5
        ? { kind: 'short', level: 'part', pin: '5V', symptom: 'The board has switched off.', explain: '5V is joined to GND with almost nothing in between. That is a short circuit. Find the wire that joins them and take it out.' }
        : { kind: 'too-much-current', level: 'part', pin: '5V', symptom: 'The board does not have enough power.', explain: `The parts want more than the ${amps(USB_AMPS)} that a USB cable can give, so 5V dropped to ${volts(v5)}. Give big parts their own power.` })
      if (v3) {
        const i = -v3.meanAmps, v = kit.meanVolts('3V3')
        if (v > 3.9) kit.trouble({ kind: 'too-much-voltage', level: 'part', pin: '3V3', size: v, symptom: 'The 3.3V pin is getting too much voltage.', explain: `${volts(v)} is going into it. Do not join 3.3V to 5V or to a battery.` })
        else if (v < 1 && v3.dev.limiting) kit.trouble({ kind: 'short', level: 'part', pin: '3V3', symptom: 'The 3.3V pin is short-circuited.', explain: 'It is joined to GND with almost nothing in between. Take out the wire that joins them.' })
        else if (i > V3_AMPS) kit.trouble({ kind: 'too-much-current', level: 'part', pin: '3V3', size: i, symptom: 'The 3.3V pin is giving too much electricity.', explain: `${amps(i)} is coming out of it, and it can only give 50 mA.` })
      }
      if (vin) {
        const v = kit.meanVolts('VIN'), on = v > 6.6, want = on ? Math.min(5, v - 2) : 5, load = on ? v / (0.045 + Math.max(0, out) + total) : 1e6
        if (v > 20) return die(`${volts(v)} went into VIN. It can only take 12 V.`)
        if (v > 13) kit.trouble({ kind: 'too-much-voltage', level: 'part', pin: 'VIN', size: v, symptom: 'The board is getting very hot.', explain: `${volts(v)} is going into VIN. Use 7 to 12 V.` })
        if (Math.abs(want - usb.dev.volts) > 0.02 || Math.abs(load / vin.dev.ohms - 1) > 0.03) { usb.dev.volts = want; vin.dev.ohms = load; kit.touch() }
      }
    },
    noise: (id, us) => wander(PINS.indexOf(id) + model.seed * 31, us),
    read: () => ({ on: !broken && model.rail > 2.5, L: broken ? 0 : model.lights.L, TX: model.lights.TX, RX: model.lights.RX, broken }),
    main: () => usb,
    repair() { broken = false; over.clear(); hurt.clear(); usb.dev.on = true; if (v3) v3.dev.on = true; (model as { rail: number }).rail = 5; all.forEach(set); kit.touch() },
  }
  return model
}
