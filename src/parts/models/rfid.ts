// The card reader (MFRC522) on its four SPI wires, and the two cards that people hold on it.
import type { Resistor, Source } from '../../sim/circuit/types'
import type { Branch, Kit, MakeModel } from './types'
import { input } from './more-lights'
import { powered } from './power-check'

/** The check sum that cards and reader add to what they say */
export function crc(bytes: number[]): [number, number] { let c = 0x6363; for (let b of bytes) { b ^= c & 255; b = (b ^ b << 4) & 255; c = c >> 8 ^ b << 8 ^ b << 3 ^ b >> 4 } return [c & 255, c >> 8 & 255] }
const CARDS = { card: [0xb3, 0x4f, 0x21, 0x9a], tag: [0x5a, 0xc7, 0x08, 0x36] } as const
type CardId = keyof typeof CARDS
/** A card of 1 KB: 64 blocks of 16 bytes. The last block of every four holds the two keys. */
const blank = (id: readonly number[]) => Array.from({ length: 64 }, (_, b) => b === 0 ? [...id, id.reduce((a, x) => a ^ x, 0), 8, 4, 0, 0x62, 0x63, 0x64, 0x65, 0x66, 0x67, 0x68, 0x69] : b % 4 === 3 ? [...Array<number>(6).fill(255), 255, 7, 0x80, 0x69, ...Array<number>(6).fill(255)] : Array<number>(16).fill(0))

const CMD = 1, IRQ = 4, COM_ON = 2, DIV_ON = 3, DIV_IRQ = 5, STATUS = 8, FIFO = 9, LEVEL = 10, CONTROL = 12, FRAMING = 13, ANTENNA = 0x14, SUM = 0x21, VERSION = 0x37
/** Longest wait for a card that does not answer, and how long an answer takes, in millionths of a second */
const SILENT_US = 25_000, ANSWER_US = 400
export const rfid: MakeModel = () => {
  let irq: Branch<Source> | null = null, kit: Kit, out: Branch<Source>, load: Branch<Resistor>, bits = 0, got = 0, give = 0, at = -1, reading = false, fifo: number[] = [], job = 0
  const power = powered({ name: 'card reader', min: 3, max: 3.6, plus: '3V3', from: '3V3', signals: ['SDA', 'SCK', 'MOSI', 'MISO', 'RST'] }), pin = (p: string) => input(p, '3V3'), cs = pin('SDA'), sck = pin('SCK'), mosi = pin('MOSI'), rst = pin('RST')
  const reg = new Uint8Array(64), memory = { card: blank(CARDS.card), tag: blank(CARDS.tag) }
  let near: CardId | null = null, state: 'idle' | 'ready' | 'active' | 'halt' = 'idle', open = -1, writing = -1
  const leave = () => { state = 'idle'; open = writing = -1 }, reset = () => { reg.fill(0); reg[VERSION] = 0x92; reg[CMD] = 0x20; reg[COM_ON] = 0x80; fifo = []; job++; leave() }
  const live = () => power.ok(kit) && rst.high

  const news = () => (reg[IRQ] & reg[COM_ON] & 0x7f | reg[DIV_IRQ] & reg[DIV_ON] & 0x14) !== 0
  /** Set IRQ: LOW for news, unless the program turned that round. It only pulls down, unless the program asked for more. True if it changed. */
  function drive(): boolean {
    if (!irq) return false
    const high = news() !== !!(reg[COM_ON] & 0x80), on = live() && (!high || !!(reg[DIV_ON] & 0x80)), volts = high ? 3.3 : 0
    if (on === irq.dev.on && volts === irq.dev.volts) return false
    irq.dev.on = on; irq.dev.volts = volts; return true
  }

  /** What the card on the reader says back. Null: nothing. A number: 4 bits. */
  function ask(m: number[], short: boolean): number[] | number | null {
    if (!near || !(reg[ANTENNA] & 3)) return null
    const id = [...CARDS[near]], whole = [...id, id.reduce((a, x) => a ^ x, 0)], mem = memory[near]
    if (short) { const wake = m[0] === 0x52 || m[0] === 0x26 && state !== 'halt'; if (!wake) return null; if (state === 'active' || state === 'ready') { leave(); return null } state = 'ready'; return [4, 0] }
    if (writing >= 0) { const b = writing; writing = -1; if (m.length !== 18) return 0; mem[b] = m.slice(0, 16); return 0x0a }
    if (m[0] === 0x93 && state === 'ready') { if (m[1] === 0x20) return whole; if (m[1] === 0x70 && whole.every((v, i) => m[2 + i] === v)) { state = 'active'; return [8, ...crc([8])] } return null }
    if (state !== 'active') return null
    if (m[0] === 0x50) { leave(); state = 'halt'; return null }
    if (m[0] !== 0x30 && m[0] !== 0xa0) return null
    if (m[1] > 63 || m[1] >> 2 !== open) return 4
    if (m[0] === 0xa0) { if (!m[1]) return 4; writing = m[1]; return 0x0a }
    // Nobody can read the first key
    const data = mem[m[1]].map((v, i) => m[1] % 4 === 3 && i < 6 ? 0 : v); return [...data, ...crc(data)]
  }
  /** Runs `then` after a while, unless the board has asked for something else */
  const later = (us: number, then: () => void) => { const mine = ++job; kit.after(us, () => { if (mine === job && live()) { then(); if (drive()) kit.touch() } }) }
  function start() {
    const m = fifo, answer = ask(m, (reg[FRAMING] & 7) === 7); fifo = []; reg[IRQ] |= 0x40
    if (answer === null) return later(SILENT_US, () => { reg[IRQ] |= 1 })
    later(ANSWER_US, () => { fifo = typeof answer === 'number' ? [answer] : answer; reg[CONTROL] = typeof answer === 'number' ? 4 : 0; reg[IRQ] |= 0x30 })
  }
  function unlock() {
    const [kind, block, ...rest] = fifo; fifo = []
    const key = near && memory[near][block | 3]?.slice(kind === 0x61 ? 10 : 0, kind === 0x61 ? 16 : 6), right = near && state === 'active' && key?.every((v, i) => rest[i] === v) && CARDS[near].every((v, i) => rest[6 + i] === v)
    if (right) later(ANSWER_US, () => { open = block >> 2; reg[STATUS] |= 8; reg[IRQ] |= 0x10 }); else { if (state === 'active') leave(); later(SILENT_US, () => { reg[IRQ] |= 1 }) }
  }
  function write(a: number, v: number) {
    if (a === FIFO) { if (fifo.length < 64) fifo.push(v) } else if (a === LEVEL) { if (v & 128) fifo = [] }
    else if (a === IRQ || a === DIV_IRQ) reg[a] = v & 128 ? reg[a] | v & 127 : reg[a] & ~v
    else if (a === FRAMING) { reg[a] = v & 127; if (v & 128 && (reg[CMD] & 15) === 12) start() }
    else if (a === STATUS) { if (!(v & 8)) { reg[a] &= ~8; open = -1 } }
    else if (a === CMD) {
      const c = v & 15; if (c === 15) return reset()
      reg[a] = v; job++; if (c === 3) { [reg[SUM + 1], reg[SUM]] = crc(fifo); fifo = []; reg[DIV_IRQ] |= 4 } if (c === 14) unlock()
    } else if (a !== VERSION) reg[a] = v
  }
  const read = (a: number) => a === FIFO ? fifo.shift() ?? 0 : a === LEVEL ? fifo.length : a === 7 ? reg[a] & ~16 | +news() << 4 : reg[a]
  /** Each byte goes both ways: the first one says which place is meant */
  function byte() {
    if (at < 0) { reading = !!(got & 128); at = got >> 1 & 63; give = reading ? read(at) : 0 }
    else if (!reading) write(at, got); else { at = got >> 1 & 63; give = got & 128 ? read(at) : 0 }
  }
  reset()
  return {
    build(k) {
      kit = k; load = k.resistor('3V3', 'GND', 165); k.resistor('3V3', 'SDA', 100_000); k.resistor('3V3', 'RST', 10_000); for (const p of ['SCK', 'MOSI']) k.resistor(p, 'GND', 100_000)
      out = k.source('MISO', 'GND', 0, 100); out.dev.on = false
      // The reader lets go of MISO between two messages. A weak pull keeps the pin of the board from looking loose.
      k.resistor('MISO', 'GND', 100_000)
      if (k.used('IRQ')) { const was = irq?.dev; irq = k.source('IRQ', 'GND', was?.volts ?? 0, 100); irq.dev.on = was?.on ?? false }
    },
    control() { const next = kit.control('card') ? 'card' : kit.control('tag') ? 'tag' : null; if (next !== near) { near = next; leave() } },
    react() {
      const chosen = cs.look(kit), tick = sck.look(kit); mosi.look(kit); if (rst.look(kit) < 0 || kit.volts('3V3') - kit.volts('GND') < 2) reset()
      const on = live() && !cs.high; let volts = out.dev.volts
      if (chosen) { bits = got = give = 0; at = -1; volts = 0 }
      if (on && tick > 0) { got = (got << 1 | +mosi.high) & 255; if (++bits === 8) { byte(); bits = got = 0 } }
      else if (on && tick < 0) volts = give >> (7 - bits) & 1 ? 3.3 : 0
      const told = drive(); if (on === out.dev.on && volts === out.dev.volts) return told
      out.dev.on = on; out.dev.volts = volts; return true
    },
    tick(dt) { power.tick(kit, dt) },
    read: () => ({ card: !!kit.control('card'), tag: !!kit.control('tag'), on: power.ok(kit), broken: power.broken }),
    main: () => load,
    repair() { power.repair(); reset(); kit.touch() },
  }
}
