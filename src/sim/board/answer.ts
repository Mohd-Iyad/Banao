// A board that answers on the two-wire bus (I2C): Wire.begin(8). avr8js only knows the side that asks, so the states of the side that answers are here.
// The program of this board does the answering, in its own time. Whoever asks has to wait, as on real wires.
import type { AVRTWI, CPU } from 'avr8js'

/** What the other board does on the bus. `bit`: how long one bit lasts, in cycles. `reply` may come much later. */
export type Ask =
  | { do: 'call'; address: number; write: boolean; reply(yes: boolean): void }
  | { do: 'byte'; value: number; reply(yes: boolean): void }
  | { do: 'give'; more: boolean; bit: number; reply(byte: number): void }
  /** `again`: nobody lets the bus go, because the same board is called once more */
  | { do: 'end'; again?: boolean }
export interface Answerer {
  /** Is the program ready to be called by this address? */
  listens(address: number): boolean
  hear(a: Ask): void
  /** The chip starts again: nobody waits for an answer any more */
  drop(): void
}

const TWSR = 0xb9, TWAR = 0xba, TWDR = 0xbb, TWCR = 0xbc, TWAMR = 0xbd
const FLAG = 0x80, YES = 0x40, ON = 0x04, IDLE = 0xf8
/** The words of the data sheet: called to listen, called to speak, got a byte, got one too many, the end, sent a byte, sent the last one, had no more to send */
const LISTEN = 0x60, SPEAK = 0xa8, GOT = 0x80, REFUSED = 0x88, END = 0xa0, SENT = 0xb8, LAST = 0xc0, OVER = 0xc8

export function answerer(cpu: CPU, twi: AVRTWI): Answerer {
  const { data } = cpu, inner = cpu.writeHooks[TWCR], asks: Ask[] = []
  let role: 'listens' | 'speaks' | null = null, sending = false, mine = false
  const flag = (twi as unknown as { TWI: Parameters<CPU['setInterruptFlag']>[0] }).TWI
  const tell = (state: number) => { data[TWSR] = data[TWSR] & 7 | state; mine = true; cpu.setInterruptFlag(flag) }
  const listens = (address: number) => (data[TWCR] & (ON | YES)) === (ON | YES) && address > 0 && ((data[TWAR] >> 1 ^ address) & ~(data[TWAMR] >> 1)) === 0
  const refuse = (a: Ask) => { if (a.do === 'give') a.reply(0xff); else if (a.do !== 'end') a.reply(false) }
  /** One step after the other: the program must have dealt with the last one. avr8js takes the flag away when the interrupt begins, so `mine` says when it is really done. */
  function next() {
    while (asks.length && !sending && !mine) {
      const a = asks.shift()!, yes = (data[TWCR] & YES) !== 0
      if (a.do === 'call') { const ok = listens(a.address); role = ok ? a.write ? 'listens' : 'speaks' : null; if (ok) tell(a.write ? LISTEN : SPEAK); a.reply(ok) }
      else if (a.do === 'byte' && role === 'listens') { data[TWDR] = a.value; tell(yes ? GOT : REFUSED); if (!yes) role = null; a.reply(yes) }
      else if (a.do === 'give' && role === 'speaks') {
        a.reply(data[TWDR]); sending = true; const last = !yes; if (!a.more || last) role = null
        cpu.addClockEvent(() => { sending = false; tell(!a.more ? LAST : last ? OVER : SENT); next() }, Math.max(1, 9 * a.bit))
      }
      else if (a.do === 'end') { const was = role; role = null; if (was) tell(was === 'listens' ? END : LAST) }
      else refuse(a)
    }
  }
  cpu.writeHooks[TWCR] = (value, old, at, mask) => {
    const done = mine && (value & FLAG) !== 0; if (done) { mine = false; data[TWSR] = data[TWSR] & 7 | IDLE }
    const r = inner(value, old, at, mask); if (done && asks.length) cpu.addClockEvent(next, 1); return r
  }
  return { listens, hear(a) { asks.push(a); next() }, drop() { for (const a of asks.splice(0)) refuse(a) } }
}
