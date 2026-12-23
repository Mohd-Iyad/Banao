import type { Resistor, Source } from '../../sim/circuit/types'
import type { Branch, Kit, MakeModel, OnBus } from './types'
import { input } from './more-lights'
import { powered } from './power-check'
import { clamp } from './say'

const OPEN = 1e9, CLOSED = 0.05
/** Two knobs in one, and a button under them */
export const joystick: MakeModel = () => {
  const AXES = ['x', 'y'] as const, TRACK = 10_000, END = 2; let kit: Kit, sw: Branch<Resistor>, tracks: [low: Branch<Resistor>, high: Branch<Resistor>][] = []
  const set = () => { AXES.forEach((a, i) => { const t = clamp(kit.control(a)), [low, high] = tracks[i]; low.dev.ohms = END + TRACK * t; high.dev.ohms = END + TRACK * (1 - t) }); sw.dev.ohms = kit.control('down') ? CLOSED : OPEN }
  return {
    build(k) { kit = k; tracks = AXES.map(a => [k.resistor(`VR${a}`, 'GND', OPEN), k.resistor('5V', `VR${a}`, OPEN)]); sw = k.resistor('SW', 'GND', OPEN); set() },
    control() { set(); kit.touch() },
    read: () => ({ x: kit.control('x'), y: kit.control('y'), down: !!kit.control('down'), broken: false }),
    main: () => tracks[0][0],
  }
}

/** Brightness 0 to 7, as the share of time that the bars are lit */
const DUTY = [1, 2, 4, 10, 11, 12, 13, 14].map(n => n / 16)
/** Four digits that a chip (TM1637) looks after. Its two wires look like I2C, but the lowest bit comes first and there is no address. */
export const fourdigit: MakeModel = () => {
  let kit: Kit, load: Branch<Resistor>, answer: Branch<Resistor>, count = -1, byte = 0, first = true, place = 0, fixed = false, lit = false, level = 0
  const power = powered({ name: 'number display', min: 3, max: 5.5, signals: ['CLK', 'DIO'] }), clk = input('CLK', 'VCC'), dio = input('DIO', 'VCC'), ram = new Uint8Array(6)
  const shown = () => lit && power.ok(kit) ? ram.subarray(0, 4) : new Uint8Array(4)
  const want = () => { let n = 0; for (const v of shown()) for (let b = v; b; b &= b - 1) n++; return Math.round(5 / (0.002 + n * 0.006 * DUTY[level])) }
  const off = () => { ram.fill(0); lit = fixed = false; level = 0; count = -1 }
  function take(b: number) {
    if (!first) { if (place < 6) ram[place] = b; if (!fixed) place++; return }
    first = false; if (b >> 6 === 1) fixed = !!(b & 4); else if (b >> 6 === 3) place = b & 7; else if (b >> 6 === 2) { lit = !!(b & 8); level = b & 7 }
  }
  return {
    build(k) { kit = k; load = k.resistor('VCC', 'GND', 2500); k.resistor('VCC', 'CLK', 10_000); k.resistor('VCC', 'DIO', 10_000); answer = k.resistor('DIO', 'GND', OPEN) },
    react() {
      const c = clk.look(kit), d = dio.look(kit); let pull = answer.dev.ohms < OPEN
      if (kit.volts('VCC') - kit.volts('GND') < 2) { off(); pull = false }
      else if (d && !c && clk.high) { count = d < 0 ? 0 : -1; byte = 0; first = true }
      else if (c > 0 && count >= 0) { if (count < 8) byte |= +dio.high << count; count++ }
      // After 8 bits it pulls the wire down for one tick, to say that it heard them
      else if (c < 0 && count === 8) { pull = true; take(byte) }
      else if (c < 0 && count === 9) { pull = false; count = 0; byte = 0 }
      const a = pull ? 50 : OPEN, w = c < 0 || d > 0 ? want() : load.dev.ohms, changed = a !== answer.dev.ohms || w !== load.dev.ohms
      answer.dev.ohms = a; load.dev.ohms = w; return changed
    },
    tick(dt) { power.tick(kit, dt) },
    read: () => ({ segs: [...shown()].map(v => v.toString(16).padStart(2, '0')).join(''), bright: DUTY[level], broken: power.broken }),
    main: () => load,
    repair() { power.repair(); off(); kit.touch() },
  }
}

/** A chip with numbered places. The first byte that comes says which place is meant, and after each byte it goes one further. */
function places(size: number, on: { read(at: number): number; write(at: number, v: number): void; open?(): void }): Pick<OnBus, 'open' | 'write' | 'read'> {
  let at = 0, first = true
  return { open() { first = true; on.open?.() }, write(b) { if (first) { at = b % size; first = false } else { on.write(at, b); at = (at + 1) % size } }, read() { const v = on.read(at); at = (at + 1) % size; return v } }
}
const pack = (n: number) => Math.floor(n / 10) << 4 | n % 10, unpack = (b: number) => (b >> 4) * 10 + (b & 15)

/** Between two changes of the wave on SQW, in millionths of a second: 1, 1024, 4096 and 8192 waves in a second */
const HALF_WAVE = [500_000, 1e6 / 2048, 1e6 / 8192, 1e6 / 16384]
/** Between two changes on 32K */
const FAST = 1e6 / 65536
const CONTROL = 0x0e, STATUS = 0x0f, PULLED = 50
/** Clock with its own battery (DS3231). The places 0 to 6 are the same in the older DS1307. */
export const rtc: MakeModel = () => {
  let fast: Branch<Resistor> | null = null, ticks = 0
  let sqw: Branch<Resistor> | null = null, beats = 0, waves = 0, low = false
  let kit: Kit, base: number | null = null, half = false, dayShift = 0, fresh: Map<number, number> | null = null
  const power = powered({ name: 'clock', min: 3, max: 5.5, signals: ['SDA', 'SCL'] }), other = new Uint8Array(0x13); other[CONTROL] = 0x1c; other[STATUS] = 8
  const time = () => new Date((base ??= kit.clock) + kit.us / 1000), weekday = (d: Date) => (d.getUTCDay() + 6) % 7
  const hour = (h: number) => half ? 0x40 | +(h > 11) << 5 | pack(h % 12 || 12) : pack(h)
  const fields = (d: Date) => [pack(d.getUTCSeconds()), pack(d.getUTCMinutes()), hour(d.getUTCHours()), (weekday(d) + dayShift) % 7 + 1, pack(d.getUTCDate()), pack(d.getUTCMonth() + 1), pack(d.getUTCFullYear() % 100)]
  /** Put the places that were written into the clock, all at once */
  function commit() {
    if (!fresh) return
    const now = time(), old = fields(now), f = old.map((v, i) => fresh!.get(i) ?? v), h = f[2]; half = !!(h & 0x40)
    const hours = half ? unpack(h & 0x1f) % 12 + (h & 0x20 ? 12 : 0) : unpack(h & 0x3f), set = Date.UTC(2000 + unpack(f[6]), unpack(f[5] & 0x1f) - 1, unpack(f[4] & 0x3f), hours, unpack(f[1] & 0x7f), unpack(f[0] & 0x7f))
    base = set + (fresh.has(0) ? 0 : now.getTime() % 1000) - kit.us / 1000; if (fresh.has(3)) dayShift = ((f[3] & 7) - 1 - weekday(new Date(set)) + 7) % 7
    fresh = null; beat(); if (!(other[CONTROL] & 0x1c)) wave()
  }
  /** SQW can only pull its wire down. It does so for an alarm, or for half of each wave. */
  function drive() {
    if (!sqw) return
    const c = other[CONTROL], ohms = power.ok(kit) && (c & 4 ? c & other[STATUS] & 3 : low) ? PULLED : OPEN
    if (ohms !== sqw.dev.ohms) { sqw.dev.ohms = ohms; kit.touch() }
  }
  const exact = () => base! + kit.us / 1000, following = () => (Math.floor(exact() / 1000) + 1) * 1000
  /** Look at the alarms at the start of each second */
  function beat(at = following()) {
    const mine = ++beats
    kit.after((at - exact()) * 1000, () => {
      if (mine !== beats) return
      const f = fields(new Date(at)), day = (v: number) => v & 0x40 ? (v & 15) === f[3] : (v & 0x3f) === f[4]
      /** The top bit of a place says that it does not matter */
      const fits = (from: number, place: number) => { for (let i = from; place < 4; i++, place++) { const v = other[i]; if (!(v & 128) && !(place === 3 ? day(v) : v === f[place])) return false } return true }
      if (fits(7, 0)) other[STATUS] |= 1
      if (!f[0] && fits(0x0b, 1)) other[STATUS] |= 2
      drive(); beat(at + 1000)
    })
  }
  /** Start the wave again. Without a wire on SQW there is none, so that it costs no time. */
  function wave() {
    const mine = ++waves, c = other[CONTROL], half = HALF_WAVE[c >> 3 & 3], when = (n: number) => Math.round(n * half * 16) / 16; low = false
    if (!sqw || c & 4) return
    const flip = (n: number) => { if (mine !== waves) return; low = n % 2 === 0; drive(); kit.after(when(n + 1) - when(n), () => flip(n + 1)) }
    // The slow one goes down when a second starts
    kit.after(c & 0x18 ? 1 : (following() - exact()) * 1000, () => flip(0))
  }
  /** 32K: 32768 waves in a second. Only with a wire on it and while the program wants it, because each change is worked out. */
  function hurry() {
    const mine = ++ticks, when = (n: number) => Math.round(n * FAST * 16) / 16, set = (ohms: number) => { if (fast && fast.dev.ohms !== ohms) { fast.dev.ohms = ohms; kit.touch() } }
    set(OPEN); if (!fast || !(other[STATUS] & 8)) return
    const flip = (n: number) => { if (mine !== ticks) return; set(n % 2 === 0 && power.ok(kit) ? PULLED : OPEN); kit.after(when(n + 1) - when(n), () => flip(n + 1)) }
    kit.after(1, () => flip(0))
  }
  function write(at: number, v: number) {
    const was = other[at]
    // A program can only put the marks of the alarms out, not on
    if (at === STATUS) other[at] = v & 8 | was & v & 0x83; else other[at] = at === CONTROL ? v & 0xdf : v
    if (at === CONTROL && (was ^ v) & 0x1c) wave()
    if (at === STATUS && (was ^ v) & 8) hurry()
    if (at >= CONTROL) kit.after(1, drive)
  }
  let shot: number[] = []
  return {
    build(k) {
      kit = k; time(); k.resistor('VCC', 'SDA', 4700); k.resistor('VCC', 'SCL', 4700); k.resistor('VCC', 'GND', 1500); if (!beats) beat()
      if (k.used('32K')) { const first = !fast; k.resistor('VCC', '32K', 4700); fast = k.resistor('32K', 'GND', fast?.dev.ohms ?? OPEN); if (first) hurry() }
      if (k.used('SQW')) { k.resistor('VCC', 'SQW', 4700); sqw = k.resistor('SQW', 'GND', sqw?.dev.ohms ?? OPEN) }
    },
    bus: {
      sda: 'SDA', scl: 'SCL', address: () => 0x68, ready: () => power.ok(kit),
      ...places(0x13, {
        open() { commit(); shot = fields(time()) },
        read: at => at < 7 ? shot[at] : at === 0x11 ? 25 : other[at],
        write(at, v) { if (at < 7) (fresh ??= new Map()).set(at, v); else if (at !== 0x11 && at !== 0x12) write(at, v) },
      }),
    },
    tick(dt) { commit(); power.tick(kit, dt); drive() },
    read: () => ({ on: power.ok(kit), broken: power.broken }),
    repair() { power.repair(); kit.touch() },
  }
}

/** The angle follows the hand this quickly, in seconds */
const FOLLOW = 0.08
const RATE = 0x19, FILTER = 0x1a, SCALE = 0x1c, THRESHOLD = 0x1f, LASTS = 0x20, INT_SET = 0x37, INT_ON = 0x38, INT_NEWS = 0x3a, SLEEP = 0x6b
/** What INT tells: new numbers are ready, or the sensor moves */
const READY = 1, MOVED = 0x40
/** Changes slower than this, in waves in a second, are not motion, but only another way to lie */
const SLOWEST = [0, 5, 2.5, 1.25, 0.63], HOLD = 7
/** Without a latch, INT tells its news with a pulse this long */
const PULSE_US = 50
/** Six-way sensor (MPU-6050): which way is down in thousands of g, and how fast it turns */
export const tilt: MakeModel = () => {
  let kit: Kit; const power = powered({ name: 'tilt sensor', min: 3, max: 5.5, signals: ['SDA', 'SCL'] }), reg = new Uint8Array(128), now = [0, 0], speed = [0, 0]
  let int: Branch<Source> | null = null, runs = 0, pulses = 0, pulse = false, asked = 0, moving = 0, rest = [0, 0, 1]
  const off = () => { reg.fill(0); reg[SLEEP] = 0x40; reg[0x75] = 0x68; runs++; pulses++; pulse = false; moving = 0 }, goal = () => [kit.control('side'), kit.control('front')]
  /** Which way is up, in g */
  const lies = () => { const [s, f] = now.map(d => d * Math.PI / 180); return [-Math.sin(s), Math.cos(s) * Math.sin(f), Math.cos(s) * Math.cos(f)] }, awake = () => !(reg[SLEEP] & 0x40)
  /** Set INT as the program asked for it. True if it changed. */
  function drive(): boolean {
    if (!int) return false
    const c = reg[INT_SET], tells = c & 0x20 ? (reg[INT_NEWS] & reg[INT_ON]) !== 0 : pulse, high = tells !== !!(c & 0x80), on = power.ok(kit) && !(high && c & 0x40), volts = high ? Math.min(3.3, kit.volts('VCC') - kit.volts('GND')) : 0
    if (on === int.dev.on && Math.abs(volts - int.dev.volts) < 0.1) return false
    int.dev.on = on; int.dev.volts = volts; return true
  }
  const renew = () => { if (drive()) kit.touch() }
  function tell(news: number) {
    reg[INT_NEWS] |= news; if (!int || !(reg[INT_ON] & news)) return
    if (!(reg[INT_SET] & 0x20)) { const mine = ++pulses; pulse = true; kit.after(PULSE_US, () => { if (mine === pulses) { pulse = false; renew() } }) }
    renew()
  }
  /** From one measurement to the next, in millionths of a second */
  const between = () => (reg[FILTER] % 8 % 7 ? 1000 : 125) * (1 + reg[RATE])
  /** Tell of each measurement, but only while INT has a wire and the program wants to know */
  function count() {
    const mine = ++runs; if (!int || !awake() || !(reg[INT_ON] & READY)) return
    const us = between(), next = () => { if (mine !== runs) return; tell(READY); kit.after(us, next) }; kit.after(us, next)
  }
  function look(at: number) {
    if (at === INT_NEWS && awake() && kit.us - asked >= between()) reg[at] |= READY
    const v = reg[at]; if (at === INT_NEWS || reg[INT_SET] & 0x10) { asked = kit.us; if (reg[INT_NEWS]) { reg[INT_NEWS] = 0; kit.after(1, renew) } }
    return v
  }
  function write(at: number, v: number) {
    if (at === SLEEP && v & 0x80) off(); else if (at !== 0x75 && at !== INT_NEWS && (at < 0x3b || at > 0x60)) reg[at] = v
    if (at === SCALE) rest = lies()
    if (at === RATE || at === FILTER || at === INT_ON || at === SLEEP) count()
    if (at === INT_SET || at === INT_ON || at === SLEEP) kit.after(1, renew)
  }
  /** Motion is a change of the pull that is big enough for long enough */
  function feel(dt: number) {
    const mode = reg[SCALE] & 7; if (!awake() || !(mode < SLOWEST.length && mode || mode === HOLD)) { moving = 0; return }
    const is = lies(), big = is.some((v, i) => Math.abs(v - rest[i]) > reg[THRESHOLD] * 0.002 + 0.0005)
    if (mode !== HOLD) rest = rest.map((v, i) => v + (is[i] - v) * (1 - Math.exp(-2 * Math.PI * SLOWEST[mode] * dt)))
    moving = big ? moving + dt * 1000 : 0; if (moving >= Math.max(1, reg[LASTS])) tell(MOVED)
  }
  function measure() {
    if (!awake()) return void reg.fill(0, 0x3b, 0x49)
    const [x, y, z] = lies(), g = 16384 >> (reg[0x1c] >> 3 & 3), t = 131 / (1 << (reg[0x1b] >> 3 & 3))
    const all = [x * g, y * g, z * g, (25 - 36.53) * 340, speed[1] * t, speed[0] * t, 0]
    all.forEach((v, i) => { const n = Math.round(clamp(v, -32768, 32767)); reg[0x3b + i * 2] = n >> 8; reg[0x3c + i * 2] = n })
  }
  off()
  return {
    build(k) { kit = k; if (!kit.us) goal().forEach((v, i) => { now[i] = v }); k.resistor('VCC', 'SDA', 4700); k.resistor('VCC', 'SCL', 4700); k.resistor('AD0', 'GND', 4700); k.resistor('VCC', 'GND', 1200); if (k.used('INT')) { const was = int?.dev; int = k.source('INT', 'GND', was?.volts ?? 0, 100); int.dev.on = was?.on ?? false } },
    bus: {
      sda: 'SDA', scl: 'SCL', address: () => kit.volts('AD0') - kit.volts('GND') > 1.5 ? 0x69 : 0x68, ready: () => power.ok(kit),
      ...places(128, { open: measure, read: look, write }),
    },
    react() { if (kit.volts('VCC') - kit.volts('GND') < 2) off(); return drive() },
    tick(dt) { power.tick(kit, dt); goal().forEach((v, i) => { const next = Math.abs(v - now[i]) < 0.01 ? v : now[i] + (v - now[i]) * (1 - Math.exp(-dt / FOLLOW)); speed[i] = (next - now[i]) / dt; now[i] = next }); if (reg[INT_ON] & MOVED) feel(dt) },
    read: () => ({ side: kit.control('side'), front: kit.control('front'), broken: power.broken }),
    repair() { power.repair(); off(); kit.touch() },
  }
}
