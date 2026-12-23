// The two-wire bus (I2C): the chip's own hardware talks, and the parts on SDA and SCL answer. Each byte takes as long as it does in real life.
// The parts get whole bytes. The levels on the two wires are only made while an instrument looks at them.
import type { AVRTWI, CPU } from 'avr8js'
import type { BoardHost } from './types'

/** Where the levels go. `on`: somebody is looking. */
export interface BusWires { readonly on: boolean; set(sda: boolean, scl: boolean): void }
type Step = [at: number, sda: boolean, scl: boolean]

export function joinBus(cpu: CPU, twi: AVRTWI, host: BoardHost, wires?: BusWires): void {
  const { bus } = host; if (!bus) return
  let open = false, held = false, drawn = false
  /** One bit on the wire, in cycles */
  const bit = () => cpu.data[0xb8] * 2 + 16
  const later = (after: number, what: () => void) => cpu.addClockEvent(what, Math.round(after))
  const draw = (...steps: Step[]) => { for (const [at, d, c] of steps) { if (at > 0) later(at, () => wires!.set(d, c)); else wires!.set(d, c) } }
  /** Data moves just after the clock went down, and is read when it goes up */
  const pulse = (from: number, high: boolean) => { const t = bit(); draw([from + t / 8, high, false], [from + t / 2, high, true], [from + t, high, false]) }
  const send = (byte: number) => { if (drawn) for (let i = 0; i < 8; i++) pulse(i * bit(), (byte >> (7 - i) & 1) === 1) }
  /** The ninth bit is the answer: low for yes */
  const answer = (yes: () => boolean, done: (yes: boolean) => void) => later(8 * bit(), () => { const y = yes(); if (drawn) pulse(0, !y); later(bit(), () => done(y)) })
  twi.eventHandler = {
    start: () => {
      const t = bit(), more = held; held = true
      if (wires?.on) { if (more && drawn) draw([t / 8, true, false], [t / 2, true, true], [t, false, true], [1.5 * t, false, false]); else draw([0, false, true], [t / 2, false, false]); drawn = true } else drawn = false
      later(more ? 1.5 * t : t, () => twi.completeStart())
    },
    stop: () => { const t = bit(); open = held = false; if (drawn) draw([t / 8, false, false], [t / 2, false, true], [t, true, true]); drawn = false; later(t, () => twi.completeStop()) },
    connectToSlave: (address, write) => { send(address << 1 | +!write); answer(() => open = bus.open(address, write), yes => twi.completeConnect(yes)) },
    writeByte: byte => { send(byte); answer(() => { if (open) bus.write(byte); return open }, yes => twi.completeWrite(yes)) },
    readByte: more => { const byte = open ? bus.read() : 0xff; send(byte); answer(() => more, () => twi.completeRead(byte)) },
  } as AVRTWI['eventHandler']
}
