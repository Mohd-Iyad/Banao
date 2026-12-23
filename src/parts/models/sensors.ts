import type { Resistor, Source } from '../../sim/circuit/types'
import type { Branch, Kit, MakeModel } from './types'
import { powered } from './power-check'
import { clamp } from './say'

/** Module inputs switch between these */
const LOW = 0.8, HIGH = 2
/** Current the module itself uses, as a resistance from VCC to GND */
const load = (kit: Kit, milliamps: number) => kit.resistor('VCC', 'GND', 5000 / milliamps)

/** Light sensor module: a 10 k resistor from VCC and the sensor to GND, so AO falls in bright light. DO goes low when it is brighter than the level. */
export const ldr: MakeModel = () => {
  let kit: Kit, cell: Branch<Resistor>, out: Branch<Source>, on = false
  const power = powered({ name: 'light sensor', min: 3.3, max: 5.5, signals: ['AO', 'DO'] })
  // The slider moves AO in a straight line: a number from about 1000 in the dark to 20 in bright light
  const share = (light: number) => clamp(1 - light, 0.02, 0.98), cellOhms = (light: number) => 10_000 * share(light) / (1 - share(light))
  return {
    build(k) {
      kit = k; k.resistor('VCC', 'AO', 10_000); cell = k.resistor('AO', 'GND', cellOhms(k.control('light')))
      k.resistor('VCC', 'DO', 10_000); out = k.source('DO', 'GND', 0, 60); out.dev.on = on; load(k, 3)
    },
    control(id) { if (id === 'light') cell.dev.ohms = cellOhms(kit.control('light')); kit.touch() },
    react() {
      const bright = kit.volts('AO') - kit.volts('GND'), vcc = kit.volts('VCC') - kit.volts('GND'), level = vcc * share(kit.control('level'))
      const next = power.ok(kit) && (on ? bright < level + 0.02 : bright < level - 0.02)
      if (next === on) return false
      on = out.dev.on = next; return true
    },
    tick(dt) { power.tick(kit, dt) },
    read: () => ({ light: kit.control('light'), on, broken: power.broken }),
    main: () => cell,
    repair() { power.repair(); kit.touch() },
  }
}

/** Infrared obstacle module: OUT goes low when something is near */
export const ir: MakeModel = () => {
  let kit: Kit, out: Branch<Source>, on = false
  const power = powered({ name: 'infrared sensor', min: 3.3, max: 5.5, signals: ['OUT'] })
  return {
    build(k) { kit = k; k.resistor('VCC', 'OUT', 10_000); out = k.source('OUT', 'GND', 0, 60); out.dev.on = on; load(k, 20) },
    control() { kit.touch() },
    react() { const next = power.ok(kit) && !!kit.control('near'); if (next === on) return false; on = out.dev.on = next; return true },
    tick(dt) { power.tick(kit, dt) },
    read: () => ({ near: !!kit.control('near'), on, broken: power.broken }),
    main: () => out,
    repair() { power.repair(); kit.touch() },
  }
}

/** Sound goes there and back. pulseIn() counts about 0.5% short, because the chip's clock interrupts it, so 1 cm in the code is 1 cm here. */
const US_PER_CM = 58.6
/** From the end of the trigger pulse to the start of the echo pulse, and the echo pulse when nothing is there */
const SEND_US = 460, NOTHING_US = 38_000
export const hcsr04: MakeModel = () => {
  let kit: Kit, echo: Branch<Source>, high = false, since = 0, busy = false, job = 0
  const power = powered({ name: 'distance sensor', min: 4.5, max: 5.5, signals: ['TRIG', 'ECHO'] })
  const set = (v: number) => { echo.dev.volts = v; kit.touch() }
  const ping = () => {
    const mine = ++job, cm = kit.control('cm'); busy = true
    kit.after(SEND_US, () => { if (mine !== job) return; set(kit.volts('VCC') - kit.volts('GND')); kit.after(cm > 0 ? Math.max(2, Math.min(400, cm)) * US_PER_CM : NOTHING_US, () => { if (mine === job) { set(0); busy = false } }) })
  }
  return {
    build(k) { kit = k; k.resistor('TRIG', 'GND', 47_000); echo = k.source('ECHO', 'GND', 0, 150); echo.dev.on = false; load(k, 5) },
    react() {
      const ok = power.ok(kit); let changed = false
      if (echo.dev.on !== ok) { echo.dev.on = ok; changed = true; if (!ok) { job++; busy = false; echo.dev.volts = 0 } }
      const v = kit.volts('TRIG') - kit.volts('GND'), next = high ? v > LOW : v > HIGH
      if (next !== high) { high = next; if (high) since = kit.us; else if (ok && !busy && kit.us - since >= 8) ping() }
      return changed
    },
    tick(dt) { power.tick(kit, dt) },
    read: () => ({ cm: kit.control('cm'), broken: power.broken }),
    main: () => echo,
    repair() { power.repair(); kit.touch() },
  }
}

/** DHT11 and DHT22 modules: the board pulls DATA low for a while, then the sensor answers with 40 bits on the same wire */
const dht = (fine: boolean): MakeModel => () => {
  let kit: Kit, pull: Branch<Source>, low = false, since = 0, busy = false, job = 0
  const power = powered({ name: 'temperature sensor', min: 3.3, max: 5.5, signals: ['DATA'] })
  const answer = () => {
    const mine = ++job; busy = true
    const hum = kit.control('hum'), tenths = Math.round((fine ? clamp(kit.control('temp'), -40, 80) : clamp(kit.control('temp'), 0, 60)) * 10), part = Math.round(clamp(hum, 0, 100) * 10), size = Math.abs(tenths)
    // The fine one sends tenths in two bytes, and the highest bit says that it is below zero
    const bytes = fine ? [part >> 8, part & 255, size >> 8 | (tenths < 0 ? 128 : 0), size & 255] : [Math.round(clamp(hum, 0, 99)), 0, Math.floor(tenths / 10), tenths % 10]; bytes.push(bytes.reduce((a, b) => a + b) & 255)
    // Times of each change: down, up, down, up...
    const steps = [30, 80, 80]; for (const b of bytes) for (let i = 7; i >= 0; i--) steps.push(50, b >> i & 1 ? 70 : 26)
    steps.push(50)
    const go = (i: number) => {
      if (mine !== job) return
      if (i === steps.length) { busy = false; return }
      kit.after(steps[i], () => { if (mine !== job) return; pull.dev.on = i % 2 === 0; kit.touch(); go(i + 1) })
    }
    go(0)
  }
  return {
    build(k) { kit = k; k.resistor('VCC', 'DATA', 10_000); pull = k.source('DATA', 'GND', 0, 40); pull.dev.on = false; load(k, 1) },
    react() {
      const ok = power.ok(kit)
      if (!ok && busy) { job++; busy = false; pull.dev.on = false; return true }
      const v = kit.volts('DATA') - kit.volts('GND'), next = low ? v < HIGH : v < LOW
      if (next !== low) { low = next; if (low) since = kit.us; else if (ok && !busy && kit.us - since >= (fine ? 800 : 10_000)) answer() }
      return false
    },
    tick(dt) { power.tick(kit, dt) },
    read: () => ({ temp: kit.control('temp'), hum: kit.control('hum'), broken: power.broken }),
    main: () => pull,
    repair() { power.repair(); kit.touch() },
  }
}
export const dht11 = dht(false), dht22 = dht(true)
