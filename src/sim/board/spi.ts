// The SPI hardware of an Uno, Nano or Mega, bit by bit on its four pins. It sends, and it answers another board.
// While it answers, the other board gives the clock: bits move at the moment of that clock, also when this board is a little behind in time.
import { AVRSPI, type CPU, type spiConfig } from 'avr8js'

export interface SpiPins { ss: string; mosi: string; miso: string; sck: string }
/** Null: the program has the pins to itself */
export type SpiRole = 'sends' | 'answers' | null
export interface Spi {
  readonly role: SpiRole
  /** Another board has chosen this one */
  readonly chosen: boolean
  /** What the hardware puts on its pins: the clock, the bit it sends, the bit it answers */
  readonly clock: boolean; readonly sent: boolean; readonly answer: boolean
  /** A pin changes. After the last bit of a byte: what the chip has to do about it. */
  shift(pin: string, high: boolean): (() => void) | null
}

const ENABLE = 0x40, LSB = 0x20, MASTER = 0x10, CPOL = 0x08, CPHA = 0x04, CLASH = 0x40, DONE = 0x80
export function createSpi(cpu: CPU, config: typeof spiConfig, hz: number, pins: SpiPins, level: (pin: string) => boolean, moved: () => void): Spi {
  const { data, writeHooks, readHooks } = cpu, { SPCR, SPSR, SPDR } = config, spi = new AVRSPI(cpu, config, hz), own = spi as unknown as { transmissionActive: boolean; SPI: Parameters<CPU['clearInterrupt']>[0] }
  const near = { ss: level(pins.ss), mosi: level(pins.mosi), sck: level(pins.sck) }
  let out = 0, inn = 0, count = 0, answer = false, clock = false, sent = false, seen = false, turn = 0
  const is = (bit: number) => (data[SPCR] & bit) !== 0, bitOf = (byte: number, i: number) => (byte >> (is(LSB) ? i : 7 - i) & 1) === 1
  const role = (): SpiRole => is(ENABLE) ? is(MASTER) ? 'sends' : 'answers' : null, chosen = () => role() === 'answers' && !near.ss
  const take = (high: boolean) => { if (high) inn |= 1 << (is(LSB) ? count : 7 - count); count++ }
  const anew = () => { count = inn = 0; if (!is(CPHA)) answer = bitOf(out, 0) }

  spi.onByte = value => {
    if (role() === 'answers') {
      own.transmissionActive = false
      if (count) data[SPSR] |= CLASH; else { out = value; if (!is(CPHA)) answer = bitOf(out, 0); moved() }
      return
    }
    const half = spi.clockDivider / 2, late = is(CPHA), rest = is(CPOL), mine = ++turn; inn = count = 0
    const put = (i: number) => { sent = bitOf(value, i) }, step = (n: number) => {
      if (mine !== turn) return
      const leading = n % 2 === 0; clock = leading !== rest
      if (leading === late) { if (late) put(n / 2); else if (n < 15) put((n + 1) / 2); moved() } else { moved(); take(level(pins.miso)) }
      if (n === 15) spi.completeTransfer(inn)
    }
    clock = rest; if (!late) put(0); moved()
    for (let n = 0; n < 16; n++) cpu.addClockEvent(() => step(n), (n + 1) * half)
  }
  const control = writeHooks[SPCR]
  writeHooks[SPCR] = (value, old, at, mask) => {
    const was = role(); data[SPCR] = value; control(value, old, at, mask); const now = role()
    if (now !== was) { turn++; own.transmissionActive = false; anew() }
    if (now === 'sends' && !own.transmissionActive) clock = is(CPOL)
    if (now || was) moved()
    return true
  }
  // The flag goes away when the program has looked at it and then at the byte
  readHooks[SPSR] = at => { seen = (data[at] & DONE) !== 0; return data[at] }
  readHooks[SPDR] = at => { if (seen) { seen = false; data[SPSR] &= ~CLASH; cpu.clearInterrupt(own.SPI) } return data[at] }

  return {
    get role() { return role() }, get chosen() { return chosen() }, get clock() { return clock }, get sent() { return sent }, get answer() { return answer },
    shift(pin, high) {
      const which = pin === pins.sck ? 'sck' : pin === pins.mosi ? 'mosi' : pin === pins.ss ? 'ss' : null
      if (!which || near[which] === high) return null
      near[which] = high; if (role() !== 'answers') return null
      if (which === 'ss') { anew(); moved(); return null }
      if (which === 'mosi' || near.ss) return null
      const leading = high !== is(CPOL)
      if (leading === is(CPHA)) { answer = bitOf(out, count); moved(); return null }
      take(near.mosi); if (count < 8) return null
      // One register goes round: a program that writes nothing sends back what it got
      const got = out = inn; count = inn = 0; return () => spi.completeTransfer(got)
    },
  }
}
