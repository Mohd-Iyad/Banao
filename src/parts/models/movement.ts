import type { Inductor, Resistor } from '../../sim/circuit/types'
import type { Branch, Kit, MakeModel } from './types'
import { powered } from './power-check'
import { amps, clamp, slow, volts } from './say'

export const buzzer: MakeModel = () => {
  /** One kind has its own circuit inside, and beeps whenever it has power */
  const OWN_HZ = 2300
  let kit: Kit, r: Branch<Resistor>, high = false, edges: number[] = [], top = 0, bottom = 0, loud = 0
  return {
    build(k) { kit = k; r = k.resistor('+', '-', k.prop('kind') === 'active' ? 250 : 1000) },
    react() {
      const v = kit.volts('+') - kit.volts('-')
      if (v > top) top = v; if (v < bottom) bottom = v
      const next = high ? v > 0.7 : v > 1.5
      if (next !== high) {
        high = next
        if (high) {
          const n = edges.length, t = kit.us
          // A new note starts a new measurement
          if (n > 1) { const was = (edges[n - 1] - edges[0]) / (n - 1); if (Math.abs(t - edges[n - 1] - was) > was * 0.02 + 8) edges = [edges[n - 1]] }
          edges.push(t); if (edges.length > 40) edges.shift()
        }
      }
      return false
    },
    read() {
      if (kit.prop('kind') === 'active') { const v = r.frameAmps * r.dev.ohms; return { hz: v > 1.5 ? OWN_HZ : 0, loud: clamp((v - 1) / 4), broken: false } }
      const n = edges.length, period = n > 1 ? (edges[n - 1] - edges[0]) / (n - 1) : Infinity, playing = period < 50_000 && kit.us - edges[n - 1] < Math.max(3 * period, 5000)
      loud = playing ? clamp((top - bottom) / 4.5) : 0; top = bottom = kit.volts('+') - kit.volts('-')
      return { hz: playing ? 1e6 / period : 0, loud, broken: false }
    },
    main: () => r,
  }
}

/** The speaker with an I2S amplifier. The board gives it numbers, not volts: what matters is that its wires reach the right pins. */
export const speaker: MakeModel = () => {
  const REST_OHMS = 2000, FULL_AMPS = .3, FADE_US = 120_000, OFF_VOLTS = .16
  let kit: Kit, coil: Branch<Resistor>, loud = 0, heardAt = -Infinity, lostAt = -Infinity, lost = ''
  const power = powered({ name: 'speaker', min: 2.5, max: 5.5, plus: 'VIN', signals: ['DIN', 'BCLK', 'LRC'] })
  const now = () => kit.us - heardAt < FADE_US ? loud : 0
  return {
    sound: { data: 'DIN', bit: 'BCLK', word: 'LRC', hear(_, samples, bit, word) {
      if (!bit || !word) { lost = bit ? 'LRC' : 'BCLK'; lostAt = kit.us; return false }
      if (!power.ok(kit) || kit.volts('SD') - kit.volts('GND') < OFF_VOLTS) return false
      let top = 0; for (const s of samples) top = Math.max(top, Math.abs(s)); loud = top / 32768; heardAt = kit.us; return true
    } },
    build(k) { kit = k; coil = k.resistor('VIN', 'GND', REST_OHMS); k.resistor('VIN', 'SD', 1e6); for (const pin of ['DIN', 'BCLK', 'LRC', 'GAIN']) k.resistor(pin, 'GND', 1e6) },
    tick(dt) {
      power.tick(kit, dt); const ohms = Math.min(REST_OHMS, 5 / (FULL_AMPS * now() ** 2 + 1e-6)); if (Math.abs(ohms - coil.dev.ohms) > coil.dev.ohms * .1) { coil.dev.ohms = ohms; kit.touch() }
      if (kit.us - lostAt < 1e6) kit.trouble({ kind: 'wrong-pin', level: 'warn', pin: lost, symptom: 'The speaker is silent.', explain: `Sound arrives on DIN, but ${lost} is not on the pin that the code uses for it. Look at the pin numbers in the code.` })
    },
    read: () => ({ loud: now(), broken: power.broken }),
    main: () => coil,
    repair() { power.repair(); kit.touch() },
  }
}

/** Pulse lengths of 544 to 2400 microseconds mean 0 to 180 degrees, like the Arduino Servo library */
const SHORT = 544, LONG = 2400
/** Degrees per second */
const SPEED = 500
const IDLE_OHMS = 700, MOVING_OHMS = 35
export const servo: MakeModel = () => {
  let kit: Kit, coil: Branch<Resistor>, high = false, since = 0, lastPulse = -1e9, from = 90, to = 90, t0 = 0, moving = false, job = 0
  const power = powered({ name: 'servo', min: 4.5, max: 6, plus: 'V+', signals: ['SIG'] })
  const angle = () => { const left = to - from, done = (kit.us - t0) / 1e6 * SPEED; return moving && Math.abs(left) > done ? from + Math.sign(left) * done : moving ? to : from }
  const halt = () => { from = to = angle(); moving = false; job++; coil.dev.ohms = IDLE_OHMS; kit.touch() }
  const go = (deg: number) => {
    const at = angle(); if (Math.abs(deg - to) < 0.3 && (moving || Math.abs(at - to) < 0.3)) return
    from = at; to = deg; t0 = kit.us
    const mine = ++job
    if (!moving) { moving = true; coil.dev.ohms = MOVING_OHMS; kit.touch() }
    kit.after(Math.abs(to - from) / SPEED * 1e6, () => { if (mine === job) halt() })
  }
  return {
    build(k) { kit = k; coil = k.resistor('V+', 'GND', moving ? MOVING_OHMS : IDLE_OHMS); k.resistor('SIG', 'GND', 100_000) },
    react() {
      const v = kit.volts('SIG') - kit.volts('GND'), next = high ? v > 0.8 : v > 2
      if (next === high) return false
      high = next
      if (high) { since = kit.us; return false }
      const pulse = kit.us - since
      // A working servo needs about 4 V while it moves
      if (pulse > 400 && pulse < 2700 && !power.broken && kit.volts('V+') - kit.volts('GND') > 3.8) { lastPulse = kit.us; go(clamp((pulse - SHORT) / (LONG - SHORT)) * 180) }
      return false
    },
    tick(dt) {
      power.tick(kit, dt)
      if (moving && (kit.us - lastPulse > 60_000 || kit.meanVolts('V+') - kit.meanVolts('GND') < 3.5)) halt()
    },
    read: () => ({ angle: angle(), broken: power.broken }),
    main: () => coil,
    repair() { power.repair(); kit.touch() },
  }
}

/** A small 6 V hobby motor with a fan on it: about 6,500 turns a minute at 6 V, 0.9 A when it cannot turn */
const OHMS = 6.5, HENRIES = 0.003, KE = 0.0058, INERTIA = 6e-7, FAN = 3.3e-9, FRICTION = 3e-4
const MOTOR_WATTS = 4
export const motor: MakeModel = () => {
  let kit: Kit, coil: Branch<Inductor>, w = 0, turned = 0, broken = false, killer = 0; const heat = slow(6)
  return {
    build(k) { kit = k; coil = k.inductor('+', '-', HENRIES, broken ? 1e9 : OHMS); coil.dev.emf = KE * w; k.resistor('+', '-', 20_000) },
    step(dt) {
      const push = KE * coil.dev.amps - FAN * w * Math.abs(w)
      let next = w
      if (w === 0 && Math.abs(push) <= FRICTION) next = 0
      else { const sign = w !== 0 ? Math.sign(w) : Math.sign(push); next = w + (push - sign * FRICTION) / INERTIA * dt; if (w !== 0 && Math.sign(next) !== Math.sign(w)) next = 0 }
      turned += (w + next) / 2 * dt; w = next
      // Changes under a millivolt wait, so a motor at a steady speed costs nothing
      if (Math.abs(KE * w - coil.dev.emf) < 1e-3 && (w !== 0 || coil.dev.emf === 0)) return false
      coil.dev.emf = KE * w; return true
    },
    tick(dt) {
      if (broken) return kit.trouble({ kind: 'burned', level: 'part', symptom: 'The motor burned out.', explain: `${amps(killer)} went through it for too long. This motor is made for about 6 V. Click Replace part.` })
      const i = coil.meanAmps
      if (heat.add(i * i * OHMS, dt) > MOTOR_WATTS * 1.5) { broken = true; killer = i; coil.dev.ohms = 1e9; kit.touch() }
      else if (heat.value > MOTOR_WATTS) kit.trouble({ kind: 'too-much-voltage', level: 'part', size: Math.abs(i), symptom: 'The motor is getting very hot.', explain: `It is getting ${volts(Math.abs(kit.meanVolts('+') - kit.meanVolts('-')))} and ${amps(i)}. This motor is made for about 6 V.` })
    },
    read: () => ({ rpm: w * 30 / Math.PI, angle: (turned * 180 / Math.PI) % 360, broken }),
    main: () => coil,
    repair() { broken = false; heat.clear(); coil.dev.ohms = OHMS; kit.touch() },
  }
}
