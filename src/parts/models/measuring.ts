// The weather sensor, the light meter and the current meter on the two-wire bus, the scale, and the small boards with one voltage
import type { Resistor, Source } from '../../sim/circuit/types'
import type { Branch, Kit, MakeModel } from './types'
import { input } from './more-lights'
import { powered } from './power-check'
import { clamp } from './say'
import { hash } from './uno'

const OPEN = 1e9
const bits16 = (v: number) => [v >> 8 & 255, v & 255], swap = (v: number) => [v & 255, v >> 8 & 255]

/** The numbers that the factory puts into each chip. These are the ones of the example in the papers of the maker. */
const T = [27504, 26435, -1000], P = [36477, -10685, 3024, 2855, 140, -7, 15500, -14600, 6000], H = [75, 362, 0, 313, 50, 30]
/** What the papers say to do with a raw number. The sensor here goes the other way: it looks for the raw number that gives this answer. */
const fine = (raw: number) => (raw / 16384 - T[0] / 1024) * T[1] + (raw / 131072 - T[0] / 8192) ** 2 * T[2]
const pascal = (raw: number, t: number) => {
  let a = t / 2 - 64000, b = a * a * P[5] / 32768; b = (b + a * P[4] * 2) / 4 + P[3] * 65536; a = (P[2] * a * a / 524288 + P[1] * a) / 524288; a = (1 + a / 32768) * P[0]
  let p = (1048576 - raw - b / 4096) * 6250 / a; a = P[8] * p * p / 2147483648; b = p * P[7] / 32768; return p + (a + b + P[6]) / 16
}
const damp = (raw: number, t: number) => { const h = t - 76800, v = (raw - (H[3] * 64 + H[4] / 16384 * h)) * (H[1] / 65536 * (1 + H[5] / 67108864 * h * (1 + H[2] / 67108864 * h))); return v * (1 - H[0] * v / 524288) }
/** The raw number for which f gives `want`. f goes one way only. */
function find(f: (raw: number) => number, want: number, top: number) { let lo = 0, hi = top; const up = f(top) > f(0); while (lo < hi) { const m = lo + hi >> 1; if (f(m) < want === up) lo = m + 1; else hi = m } return lo }

const CTRL_HUM = 0xf2, STATUS = 0xf3, CTRL = 0xf4, SKIPPED = 0x80000
export const bme280: MakeModel = () => {
  let kit: Kit, at = 0, first = true; const reg = new Uint8Array(256), power = powered({ name: 'weather sensor', min: 3, max: 5.5, signals: ['SDA', 'SCL'] })
  const plain = () => kit.prop('chip') === 'bmp280'
  const off = () => {
    reg.fill(0); reg[0xd0] = plain() ? 0x58 : 0x60; reg.set([...T, ...P].flatMap(swap), 0x88); reg.set([0x80, 0, 0], 0xf7); reg[0xfa] = 0x80; reg[0xfd] = 0x80
    if (!plain()) { reg[0xa1] = H[0]; reg.set([...swap(H[1]), H[2], H[3] >> 4, H[3] & 15 | (H[4] & 15) << 4, H[4] >> 4, H[5]], 0xe1) }
  }
  function measure() {
    const c = reg[CTRL], t = find(raw => fine(raw) / 5120, kit.control('temp'), 0xfffff), warm = fine(t), three = (v: number) => [v >> 12 & 255, v >> 4 & 255, (v & 15) << 4]
    reg.set(three(c >> 5 ? t : SKIPPED), 0xfa); reg.set(three(c >> 2 & 7 ? find(raw => pascal(raw, warm), kit.control('hpa') * 100, 0xfffff) : SKIPPED), 0xf7)
    if (!plain()) reg.set(bits16(reg[CTRL_HUM] & 7 ? find(raw => damp(raw, warm), clamp(kit.control('hum'), 0, 100), 0xffff) : 0x8000), 0xfd)
  }
  return {
    build(k) { kit = k; if (!reg[0xd0]) off(); k.resistor('VCC', 'SDA', 10_000); k.resistor('VCC', 'SCL', 10_000); k.resistor('VCC', 'GND', 50_000) },
    bus: {
      sda: 'SDA', scl: 'SCL', address: () => 0x76, ready: () => power.ok(kit),
      open() { first = true; if ((reg[CTRL] & 3) === 3) measure() },
      // After the first byte come a place and a byte in turn, so the place does not go on by itself when the board writes
      write(b) { if (first) { at = b; first = false; return } first = true; if (at === 0xe0 && b === 0xb6) off(); else if (at === CTRL || at === CTRL_HUM || at === 0xf5) { reg[at] = b; if (at === CTRL && b & 3) { measure(); if ((b & 3) !== 3) reg[at] &= 0xfc } } },
      read() { const v = at === STATUS ? 0 : reg[at]; at = at + 1 & 255; return v },
    },
    react() { if (kit.volts('VCC') - kit.volts('GND') < 2) off(); return false },
    tick(dt) { power.tick(kit, dt) },
    read: () => ({ temp: kit.control('temp'), broken: power.broken }),
    repair() { power.repair(); off(); kit.touch() },
  }
}

export const lightmeter: MakeModel = () => {
  let kit: Kit, on = false, mode = 0, time = 69, since = 0, last = 0, half = false; const power = powered({ name: 'light meter', min: 3, max: 5.5, signals: ['SDA', 'SCL'] })
  const off = () => { on = false; mode = 0; time = 69; last = 0 }, took = () => (mode & 15) === 3 ? 16_000 : 120_000
  /** A new number comes after each measurement. Before the first one it says 0. */
  const look = () => { if (mode && kit.us - since >= took() * time / 69) last = Math.min(65535, Math.round(kit.control('lux') * 1.2 * time / 69 * ((mode & 15) === 1 ? 2 : 1))) }
  return {
    build(k) { kit = k; k.resistor('VCC', 'SDA', 4700); k.resistor('VCC', 'SCL', 4700); k.resistor('ADDR', 'GND', 10_000); k.resistor('VCC', 'GND', 25_000) },
    bus: {
      sda: 'SDA', scl: 'SCL', address: () => kit.volts('ADDR') - kit.volts('GND') > .7 * (kit.volts('VCC') - kit.volts('GND')) ? 0x5c : 0x23, ready: () => power.ok(kit), open() { half = false },
      write(b) { if (b === 0) off(); else if (b === 1) on = true; else if (b === 7) last = 0; else if (b >> 3 === 8) time = time & 31 | (b & 7) << 5; else if (b >> 5 === 3) time = time & 0xe0 | b & 31; else if ([0x10, 0x11, 0x13, 0x20, 0x21, 0x23].includes(b)) { on = true; mode = b; since = kit.us } },
      read() { if (!half && on) look(); half = !half; const v = half ? last >> 8 : last & 255; if (!half && mode >> 4 === 2 && kit.us - since >= took()) { on = false; mode = 0 } return v },
    },
    react() { if (kit.volts('VCC') - kit.volts('GND') < 2) off(); return false },
    tick(dt) { power.tick(kit, dt) },
    read: () => ({ lux: kit.control('lux'), broken: power.broken }),
    repair() { power.repair(); off(); kit.touch() },
  }
}

const SHUNT = 0.1
export const currentmeter: MakeModel = () => {
  let kit: Kit, shunt: Branch<Resistor>, at = 0, got: number[] = [], low = false, value = 0; const power = powered({ name: 'current meter', min: 3, max: 5.5, signals: ['SDA', 'SCL'] })
  let config = 0x399f, scale = 0; const off = () => { config = 0x399f; scale = at = 0 }
  const signed = (v: number) => clamp(Math.round(v), -32768, 32767)
  function look(): number {
    const most = 4000 << (config >> 11 & 3), drop = signed(clamp(shunt.meanAmps * SHUNT * 1e5, -most, most)), volts = Math.round(clamp(kit.meanVolts('VIN-') - kit.meanVolts('GND'), 0, 32) * 250), amps = signed(Math.trunc(drop * scale / 4096)), awake = (config & 7) !== 0 && (config & 7) !== 4
    return at === 0 ? config : at === 5 ? scale : !awake ? 0 : at === 1 ? drop : at === 2 ? volts << 3 | 2 : at === 3 ? Math.trunc(Math.abs(amps) * volts / 5000) : at === 4 ? amps : 0
  }
  return {
    build(k) { kit = k; shunt = k.resistor('VIN+', 'VIN-', SHUNT); k.resistor('VCC', 'SDA', 10_000); k.resistor('VCC', 'SCL', 10_000); k.resistor('VCC', 'GND', 5000); k.resistor('VIN-', 'GND', 320_000) },
    bus: {
      sda: 'SDA', scl: 'SCL', address: () => 0x40, ready: () => power.ok(kit), open() { got = []; low = false },
      write(b) { got.push(b); if (got.length === 1) at = b; else if (got.length === 3) { const v = got[1] << 8 | got[2]; if (at === 0) { if (v & 0x8000) off(); else config = v } else if (at === 5) scale = v & 0xfffe } },
      read() { if (!low) value = look(); low = !low; return low ? value >> 8 & 255 : value & 255 },
    },
    react() { if (kit.volts('VCC') - kit.volts('GND') < 2) off(); return false },
    tick(dt) { power.tick(kit, dt) },
    read: () => ({ broken: power.broken }),
    main: () => shunt,
    repair() { power.repair(); off(); kit.touch() },
  }
}

/** Each gram counts as this much, and an empty scale does not say 0, as a real one */
export const PER_GRAM = 430, EMPTY = 84_210
/** The chip has a new number ten times a second. It says so by pulling DT down, and hands out a bit for each tick of SCK. */
export const loadcell: MakeModel = () => {
  const EACH_US = 100_000, SLEEP_US = 60
  let kit: Kit, dt: Branch<Source>, word = 0, ticks = 0, ready = false, level = 1, job = 0, rose = 0, asleep = false, gain = 1; const power = powered({ name: 'scale', min: 2.6, max: 5.5, signals: ['DT', 'SCK'] }), sck = input('SCK', 'VCC')
  const set = (v: number) => { if (v === level) return; level = v; dt.dev.volts = v ? Math.max(0, kit.volts('VCC') - kit.volts('GND')) : 0; kit.touch() }
  const later = (us = EACH_US) => { const mine = ++job; ready = false; ticks = 0; kit.after(us, () => { if (mine !== job || !power.ok(kit) || asleep) return; word = Math.round((EMPTY + clamp(kit.control('grams'), 0, 5000) * PER_GRAM) * gain) & 0xffffff; ready = true; set(0) }) }
  return {
    build(k) { kit = k; dt = k.source('DT', 'GND', dt?.dev.volts ?? 0, 100); dt.dev.on = power.ok(k); k.resistor('SCK', 'GND', 100_000); k.resistor('VCC', 'GND', 3000) },
    react() {
      const ok = power.ok(kit), edge = sck.look(kit), was = level; let changed = false
      if (ok !== dt.dev.on) { dt.dev.on = ok; changed = true; if (ok) { level = 0; set(1); later(4 * EACH_US) } else { job++; asleep = ready = false } }
      if (!ok) return changed
      if (edge > 0) {
        rose = kit.us; const mine = rose; kit.after(SLEEP_US + 1, () => { if (sck.high && rose === mine) { asleep = true; job++; ready = false; set(1) } })
        if (ready) { ticks++; if (ticks <= 24) set(word >> 24 - ticks & 1); else { set(1); gain = ticks === 25 ? 1 : ticks === 26 ? 0 : .5; if (ticks === 25) kit.after(200, () => later()) } }
      } else if (edge < 0 && asleep) { asleep = false; gain = 1; later(4 * EACH_US) }
      return changed || level !== was
    },
    tick(t) { power.tick(kit, t) },
    read: () => ({ grams: kit.control('grams'), broken: power.broken }),
    main: () => dt,
    repair() { power.repair(); kit.touch() },
  }
}

/** 10 kΩ at 25 °C, with the number (B) that most of them have */
export const thermistor: MakeModel = () => {
  let kit: Kit, cell: Branch<Resistor>; const power = powered({ name: 'heat sensor', min: 1, max: 5.5, signals: ['AO'] }), ohms = () => 10_000 * Math.exp(3950 * (1 / (kit.control('temp') + 273.15) - 1 / 298.15))
  return {
    build(k) { kit = k; k.resistor('VCC', 'AO', 10_000); cell = k.resistor('AO', 'GND', ohms()) }, control() { cell.dev.ohms = ohms(); kit.touch() },
    tick(dt) { power.tick(kit, dt) }, read: () => ({ temp: kit.control('temp'), broken: power.broken }), main: () => cell, repair() { power.repair(); kit.touch() },
  }
}
export const force: MakeModel = () => {
  let kit: Kit, pad: Branch<Resistor>; const ohms = () => { const g = kit.control('grams'); return g > 0 ? Math.min(1e7, 600_000 / g) : 1e7 }
  return { build(k) { kit = k; pad = k.resistor('1', '2', ohms()) }, control() { pad.dev.ohms = ohms(); kit.touch() }, read: () => ({ grams: kit.control('grams'), broken: false }), main: () => pad }
}

/** The chip pulls OUT down when a magnet is there */
export const magnet: MakeModel = () => {
  let kit: Kit, pull: Branch<Resistor>, live = false; const power = powered({ name: 'magnet sensor', min: 3, max: 5.5, signals: ['OUT'] }), set = () => { pull.dev.ohms = live && kit.control('near') ? 40 : OPEN }
  return {
    build(k) { kit = k; k.resistor('VCC', 'OUT', 10_000); pull = k.resistor('OUT', 'GND', OPEN); k.resistor('VCC', 'GND', 1200); set() }, control() { set(); kit.touch() },
    react() { const ok = power.ok(kit); if (ok === live) return false; live = ok; set(); return true },
    tick(dt) { power.tick(kit, dt) }, read: () => ({ near: !!kit.control('near'), on: live && !!kit.control('near'), broken: power.broken }), main: () => pull, repair() { power.repair(); kit.touch() },
  }
}
/** Still: the spring holds DO down. While it shakes, the contact jumps. */
export const vibration: MakeModel = () => {
  let kit: Kit, pull: Branch<Resistor>, live = false, open = false, going = false, n = 0; const power = powered({ name: 'shake sensor', min: 3, max: 5.5, signals: ['DO'] }), set = () => { pull.dev.ohms = live && !open ? 40 : OPEN }
  const jump = () => { open = going = live && !!kit.control('shake'); if (open) { open = hash(++n, 11) > .35; kit.after(2000 + 6000 * hash(n, 13), jump) } set(); kit.touch() }
  return {
    build(k) { kit = k; k.resistor('VCC', 'DO', 10_000); pull = k.resistor('DO', 'GND', OPEN); k.resistor('VCC', 'GND', 2000); set() }, control() { if (!going) jump() },
    react() { const ok = power.ok(kit); if (ok === live) return false; live = ok; set(); return true },
    tick(dt) { power.tick(kit, dt) }, read: () => ({ shake: !!kit.control('shake'), on: live && !!kit.control('shake'), broken: power.broken }), main: () => pull, repair() { power.repair(); kit.touch() },
  }
}

/** A board that gives one voltage, as a share of its power. `every`: how often it changes by itself. */
const level = (name: string, pin: string, share: () => number, begin: (k: Kit) => void, read: () => Record<string, number | boolean>, every = 0): MakeModel => () => {
  let kit: Kit, out: Branch<Source>, vcc = 0; const power = powered({ name, min: 3, max: 5.5, signals: [pin] }), set = () => { out.dev.volts = vcc * share() }
  const beat = () => kit.after(every, () => { set(); kit.touch(); beat() })
  return {
    build(k) { const fresh = !kit; kit = k; begin(k); out = k.source(pin, 'GND', 0, 1000); out.dev.on = power.ok(k); set(); k.resistor('VCC', 'GND', 1500); if (fresh && every && k.used(pin)) beat() },
    control() { set(); kit.touch() },
    react() { const v = kit.volts('VCC') - kit.volts('GND'), ok = power.ok(kit); if (ok === out.dev.on && Math.abs(v - vcc) < .02) return false; vcc = v; out.dev.on = ok; set(); return true },
    tick(dt) { power.tick(kit, dt) }, read: () => ({ ...read(), broken: power.broken }), main: () => out, repair() { power.repair(); kit.touch() },
  }
}
export const water: MakeModel = () => { let k: Kit; return level('water sensor', 'SIG', () => .68 * clamp(k.control('level')) ** .6, x => { k = x }, () => ({ level: k.control('level') }))() }
/** A tall wave when the heart beats, and a small one after it */
export const pulse: MakeModel = () => {
  let k: Kit, at = 0, was = 0; const hill = (p: number, middle: number, wide: number) => Math.exp(-(((p - middle) / wide) ** 2)), strong = () => hill(at, .15, .05)
  return level('heartbeat sensor', 'SIG', () => { at = (at + (k.us - was) / 6e7 * k.control('bpm')) % 1; was = k.us; return k.control('finger') ? .48 + .34 * strong() + .09 * hill(at, .42, .07) : .5 }, x => { k = x }, () => ({ beat: strong(), finger: !!k.control('finger') }), 10_000)()
}
