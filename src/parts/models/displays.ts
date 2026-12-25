import type { Diode, Resistor } from '../../sim/circuit/types'
import { LED } from '../../sim/circuit/presets'
import type { Branch, Kit, MakeModel } from './types'
import { letterChip } from './letter-chip'
import { junction, light } from './lights'
import { input } from './more-lights'
import { powered } from './power-check'
import { clamp } from './say'

/** The back of the screen: a chip on the two-wire bus that holds 8 wires. They work the screen like this. */
const TEXT = 1, CLOCK = 4, LAMP = 8

/** Screen with lines of letters, and its little board for the two-wire bus */
const lcd = (wide: number, lines: number): MakeModel => () => {
  let kit: Kit, wires = 0
  const power = powered({ name: 'screen', min: 4.5, max: 5.5, signals: ['SDA', 'SCL'] }), chip = letterChip()
  const off = () => { chip.off(); wires = 0 }
  return {
    build(k) { kit = k; k.resistor('VCC', 'SDA', 4700); k.resistor('VCC', 'SCL', 4700); k.resistor('VCC', 'GND', 200) },
    bus: {
      sda: 'SDA', scl: 'SCL', address: () => 0x27, ready: () => power.ok(kit),
      // The screen reads when its clock wire falls
      write(b) { if (wires & CLOCK && !(b & CLOCK)) chip.take(wires & 0xf0, !!(wires & TEXT)); wires = b },
      read: () => wires,
    },
    react() { if (kit.volts('VCC') - kit.volts('GND') < 2) off(); return false },
    tick(dt) { power.tick(kit, dt) },
    read: () => ({ text: power.ok(kit) ? chip.text(wide, lines) : '', glyphs: chip.glyphs(), light: !!(wires & LAMP) && power.ok(kit), broken: power.broken }),
    repair() { power.repair(); off(); kit.touch() },
  }
}

export const lcd1602 = lcd(16, 2), lcd2004 = lcd(20, 4)

const DATA = ['D0', 'D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7']
/** The same screen with its own 16 pins. Each wire is read when E falls. */
export const lcd16: MakeModel = () => {
  let kit: Kit, lamp: Branch<Diode>, high = false
  const power = powered({ name: 'screen', min: 4.5, max: 5.5, plus: 'VDD', minus: 'VSS', signals: ['RS', 'E', 'D4', 'V0'] }), chip = letterChip()
  const up = (pin: string) => kit.volts(pin) - kit.volts('VSS') > 2.2
  /** 0 is nothing to see, 1 is clear letters. It depends on how far V0 is below the supply. */
  const ink = () => clamp((kit.volts('VDD') - kit.volts('V0') - 2.8) / 1.2)
  return {
    build(k) {
      kit = k; k.resistor('VDD', 'VSS', 4000); k.resistor('VDD', 'V0', 10_000)
      // The screen holds wires that go nowhere HIGH. That is why RW must go to GND.
      for (const p of ['RS', 'RW', ...DATA]) k.resistor('VDD', p, 60_000)
      k.resistor('E', 'VSS', 100_000)
      const inside = k.node(); lamp = k.diode('A', inside, LED.white); k.resistor(inside, 'K', 100)
    },
    react() {
      if (kit.volts('VDD') - kit.volts('VSS') < 2) chip.off()
      const e = up('E'); if (e === high) return false; high = e
      if (!e && power.ok(kit) && !up('RW')) chip.take(DATA.reduce((v, p, i) => v | +up(p) << i, 0), up('RS'))
      return false
    },
    tick(dt) {
      power.tick(kit, dt); if (!power.ok(kit) || !kit.used('E')) return
      if (up('RW')) kit.trouble({ kind: 'floating', level: 'warn', pin: 'RW', symptom: 'The screen does not listen.', explain: 'Its pin RW is HIGH, so it waits to be read. Connect RW to GND.' })
      else if (ink() < 0.05) kit.trouble({ kind: 'floating', level: 'warn', pin: 'V0', symptom: 'The letters on the screen are too pale to see.', explain: 'V0 sets the contrast. Connect it to the middle leg of a knob between 5V and GND, and turn the knob. Or connect it to GND.' })
    },
    // A screen that never heard from its board shows a row of boxes
    read: () => ({ text: !power.ok(kit) ? '' : chip.started ? chip.text() : '█'.repeat(16), glyphs: chip.glyphs(), ink: ink(), light: light(lamp), broken: power.broken }),
    main: () => lamp,
    repair() { power.repair(); chip.off(); kit.touch() },
  }
}

/** How many bytes follow a command of the OLED chip (SSD1306) */
const MORE: Record<number, number> = { 0x20: 1, 0x21: 2, 0x22: 2, 0x26: 6, 0x27: 6, 0x29: 5, 0x2a: 5, 0x81: 1, 0x8d: 1, 0xa3: 2, 0xa8: 1, 0xd3: 1, 0xd5: 1, 0xd9: 1, 0xda: 1, 0xdb: 1 }
/** Screen of 128 by 64 dots. Its memory has 8 rows of 128 bytes, and each byte is 8 dots under each other. */
export const oled: MakeModel = () => {
  let kit: Kit
  const power = powered({ name: 'screen', min: 3, max: 5.5, signals: ['SDA', 'SCL'] }), ram = new Uint8Array(1024), front = new Uint8Array(1024)
  /** When the last dots came. A picture takes about 25 ms to send, and people do not see it half done. */
  let sent = -1
  let shown = false, pump = false, flip = false, all = false, mirror = false, upside = false, bright = 0x7f, way = 2
  let cols = [0, 127], pages = [0, 7], col = 0, page = 0, control = -1, once = false, order: number[] = [], picture = '', old = true
  const off = () => { ram.fill(0); front.fill(0); sent = -1; shown = pump = flip = all = mirror = upside = false; bright = 0x7f; way = 2; cols = [0, 127]; pages = [0, 7]; col = page = 0; order = []; old = true }
  const finish = () => { front.set(ram); sent = -1; old = true }
  function paint(b: number) {
    ram[page * 128 + col] = b; sent = kit.us
    if (way === 1) { if (page++ === pages[1]) { page = pages[0]; col = col === cols[1] ? cols[0] : (col + 1) & 127 } page &= 7 }
    else if (way === 2) col = (col + 1) & 127
    else { if (col++ === cols[1]) { col = cols[0]; if (page === pages[1]) { page = pages[0]; finish() } else page = (page + 1) & 7 } col &= 127 }
  }
  function obey(b: number) {
    order.push(b); const [c, x, y] = order; if (order.length <= (MORE[c] ?? 0)) return
    order = []
    if (c < 0x10) col = (col & 0x70) | c
    else if (c < 0x20) col = (col & 15) | (c & 7) << 4
    else if (c === 0x20) way = x & 3
    else if (c === 0x21) { cols = [x & 127, y & 127]; col = cols[0] }
    else if (c === 0x22) { pages = [x & 7, y & 7]; page = pages[0] }
    else if (c === 0x81) bright = x
    else if (c === 0x8d) pump = !!(x & 4)
    else if (c === 0xa0 || c === 0xa1) mirror = c === 0xa0
    else if (c === 0xa4 || c === 0xa5) all = c === 0xa5
    else if (c === 0xa6 || c === 0xa7) flip = c === 0xa7
    else if (c === 0xae || c === 0xaf) shown = c === 0xaf
    else if (c >= 0xb0 && c < 0xb8) page = c & 7
    else if (c === 0xc0 || c === 0xc8) upside = c === 0xc0
  }
  const turn = (b: number) => { let r = 0; for (let i = 0; i < 8; i++) if (b >> i & 1) r |= 128 >> i; return r }
  const look = () => {
    if (sent >= 0 && kit.us - sent > 5000) finish()
    if (!old) return picture; old = false
    let s = ''; for (let p = 0; p < 8; p++) for (let c = 0; c < 128; c++) { const v = front[(upside ? 7 - p : p) * 128 + (mirror ? 127 - c : c)], b = all ? 255 : (upside ? turn(v) : v) ^ (flip ? 255 : 0); s += String.fromCharCode(256 + b) }
    return picture = s
  }
  return {
    build(k) { kit = k; k.resistor('VCC', 'SDA', 4700); k.resistor('VCC', 'SCL', 4700); k.resistor('VCC', 'GND', 250) },
    bus: {
      sda: 'SDA', scl: 'SCL', address: () => 0x3c, ready: () => power.ok(kit),
      open() { control = -1 },
      // The first byte says what comes next: orders, or dots
      write(b) { if (control < 0) { control = b & 0x40; once = !!(b & 0x80); return } if (control) paint(b); else { old = true; obey(b) } if (once) control = -1 },
    },
    react() { if (kit.volts('VCC') - kit.volts('GND') < 2) off(); return false },
    tick(dt) { power.tick(kit, dt) },
    read: () => ({ dots: shown && pump && power.ok(kit) ? look() : '', dim: bright < 64, broken: power.broken }),
    repair() { power.repair(); off(); kit.touch() },
  }
}

const BARS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'DP']
export const sevenseg: MakeModel = () => {
  let kit: Kit, d: Branch<Diode>[] = []; const j = BARS.map(junction)
  return {
    build(k) {
      kit = k; const anode = k.prop('common') === 'anode'
      d = BARS.map((pin, i) => { const x = anode ? k.diode('COM.1', pin, LED.red) : k.diode(pin, 'COM.1', LED.red); x.dev.open = j[i].broken; return x })
    },
    tick(dt) { BARS.forEach((pin, i) => j[i].tick(kit, d[i], dt, pin === 'DP' ? 'The dot of the number display' : `Bar ${pin} of the number display`, [pin, pin])) },
    read: () => ({ ...Object.fromEntries(BARS.map((pin, i) => [pin.toLowerCase(), j[i].broken ? 0 : light(d[i])])), broken: j.some(x => x.broken) }),
    main: () => d.reduce((a, b) => Math.abs(b.frameAmps) > Math.abs(a.frameAmps) ? b : a),
    repair() { j.forEach((x, i) => { x.repair(); d[i].dev.open = false }); kit.touch() },
  }
}

const NOKIA = [84, 6]
/** The screen of an old Nokia phone, 84 by 48 dots. DC says if a byte is an order or eight dots. */
export const nokia: MakeModel = () => {
  let kit: Kit, lamp: Branch<Resistor>, word = 0, count = 0, col = 0, row = 0, more = false, down = false, asleep = true, mode = 0, ink = 0
  const ram = new Uint8Array(NOKIA[0] * NOKIA[1]), power = powered({ name: 'small screen', min: 2.7, max: 3.6, over: 2, signals: ['CE', 'DC', 'DIN', 'CLK'] }), clk = input('CLK', 'VCC'), ce = input('CE', 'VCC'), dc = input('DC', 'VCC'), din = input('DIN', 'VCC'), rst = input('RST', 'VCC')
  const off = () => { ram.fill(0); word = count = col = row = mode = ink = 0; more = down = false; asleep = true }
  function take(b: number) {
    if (dc.high) { ram[row * NOKIA[0] + col] = b; if (down) { if (++row === NOKIA[1]) { row = 0; col = (col + 1) % NOKIA[0] } } else if (++col === NOKIA[0]) { col = 0; row = (row + 1) % NOKIA[1] } return }
    if (b >> 3 === 4) { asleep = !!(b & 4); down = !!(b & 2); more = !!(b & 1) }
    else if (more) { if (b & 128) ink = b & 127 }
    else if (b & 128) col = Math.min(NOKIA[0] - 1, b & 127); else if (b & 64) row = Math.min(NOKIA[1] - 1, b & 7); else if (b >> 3 === 1) mode = (b >> 1 & 2) | b & 1
  }
  /** Too little contrast shows nothing, and too much makes every dot dark */
  const look = () => asleep || !power.ok(kit) || ink < 30 || !mode ? '' : Array.from(ram, b => String.fromCharCode(256 + (ink > 95 || mode === 1 ? 255 : mode === 3 ? b ^ 255 : b))).join('')
  return {
    build(k) { kit = k; k.resistor('VCC', 'GND', 10_000); lamp = k.resistor('BL', 'GND', 330); k.resistor('RST', 'VCC', 100_000); for (const p of ['CE', 'DC', 'DIN', 'CLK']) k.resistor(p, 'GND', 1e6) },
    react() {
      const tick = clk.look(kit); for (const q of [ce, dc, din, rst]) q.look(kit)
      if (kit.volts('VCC') - kit.volts('GND') < 2 || !rst.high) off(); else if (ce.high) count = 0; else if (tick > 0) { word = word << 1 | +din.high; if (++count === 8) { take(word & 255); count = 0 } }
      return false
    },
    tick(dt) { power.tick(kit, dt) },
    read: () => ({ dots: look(), light: Math.min(1, Math.max(0, (lamp.frameAmps * 330 - 1.5) / 1.5)), broken: power.broken }),
    repair() { power.repair(); off(); kit.touch() },
  }
}
