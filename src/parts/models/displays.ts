import type { Diode } from '../../sim/circuit/types'
import { LED } from '../../sim/circuit/presets'
import type { Branch, Kit, MakeModel } from './types'
import { junction, light } from './lights'
import { powered } from './power-check'

/** The back of the screen: a chip on the two-wire bus that holds 8 wires. They work the screen like this. */
const TEXT = 1, CLOCK = 4, LAMP = 8
const ROW = 0x40, WIDTH = 40
/** Letters that the screen has in other places than a computer does */
const OTHER: Record<number, string> = { 0x5c: '¥', 0x7e: '→', 0x7f: '←', 0xdf: '°', 0xff: '█', 0xa5: '·', 0xe4: 'µ', 0xf4: 'Ω' }

/** Screen with 2 lines of 16 letters, and its little board for the two-wire bus */
export const lcd1602: MakeModel = () => {
  let kit: Kit
  const power = powered({ name: 'screen', min: 4.5, max: 5.5, signals: ['SDA', 'SCL'] })
  const ram = new Uint8Array(ROW + WIDTH), shapes = new Uint8Array(64)
  let wires = 0, wide = true, half = -1, at = 0, drawing = false, shown = false, step = 1, moves = false, left = 0
  const clear = () => { ram.fill(0x20); at = left = 0; step = 1 }
  const off = () => { clear(); shapes.fill(0); wires = 0; wide = true; half = -1; drawing = shown = moves = false }
  const next = (by: number) => { if (at === WIDTH - 1 && by > 0) at = ROW; else if (at === ROW + WIDTH - 1 && by > 0) at = 0; else if (at === 0 && by < 0) at = ROW + WIDTH - 1; else if (at === ROW && by < 0) at = WIDTH - 1; else at += by }
  const slide = (by: number) => { left = (left + by + WIDTH) % WIDTH }
  function take(byte: number, text: boolean) {
    if (text) {
      if (drawing) { shapes[at & 63] = byte & 31; at = (at + 1) & 63 } else { if (at < ram.length) ram[at] = byte; next(step); if (moves) slide(step) }
    } else if (byte & 0x80) { const a = byte & 0x7f; at = a < WIDTH || (a >= ROW && a < ROW + WIDTH) ? a : 0; drawing = false }
    else if (byte & 0x40) { at = byte & 63; drawing = true }
    else if (byte & 0x20) wide = !!(byte & 0x10)
    else if (byte & 0x10) { const by = byte & 4 ? 1 : -1; if (byte & 8) slide(-by); else next(by) }
    else if (byte & 8) shown = !!(byte & 4)
    else if (byte & 4) { step = byte & 2 ? 1 : -1; moves = !!(byte & 1) }
    else if (byte & 2) { at = left = 0; drawing = false }
    else if (byte & 1) { clear(); drawing = false }
  }
  const letter = (c: number) => c < 16 ? String.fromCharCode(0xe000 + (c & 7)) : OTHER[c] ?? (c >= 0x20 && c < 0x7e ? String.fromCharCode(c) : ' ')
  const row = (from: number) => Array.from({ length: 16 }, (_, i) => letter(ram[from + (left + i) % WIDTH])).join('')
  off()
  return {
    build(k) { kit = k; k.resistor('VCC', 'SDA', 4700); k.resistor('VCC', 'SCL', 4700); k.resistor('VCC', 'GND', 200) },
    bus: {
      sda: 'SDA', scl: 'SCL', address: () => 0x27, ready: () => power.ok(kit),
      write(b) {
        // The screen reads when its clock wire falls
        if (wires & CLOCK && !(b & CLOCK)) {
          const v = wires >> 4, text = !!(wires & TEXT)
          if (wide) take(v << 4, text); else if (half < 0) half = v; else { take(half << 4 | v, text); half = -1 }
        }
        wires = b
      },
      read: () => wires,
    },
    react() { if (kit.volts('VCC') - kit.volts('GND') < 2) off(); return false },
    tick(dt) { power.tick(kit, dt) },
    read: () => ({ text: shown && power.ok(kit) ? row(0) + row(ROW) : '', glyphs: [...shapes].map(v => v.toString(32)).join(''), light: !!(wires & LAMP) && power.ok(kit), broken: power.broken }),
    repair() { power.repair(); off(); kit.touch() },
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
