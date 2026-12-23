// A serial port: USART0, and on the ATmega2560 also USART1 to 3. avr8js has one, but it has no second buffer for sending or receiving, sends even
// when Serial.begin was never called, and can lose a received byte when another register is written.
import { usart0Config, type CPU } from 'avr8js'

const RXC = 0x80, TXC = 0x40, UDRE = 0x20, OVERRUN = 0x08, DOUBLE_SPEED = 0x02
const RXEN = 0x10, TXEN = 0x08

export interface Usart {
  /** Queue bytes from the computer. They arrive at the speed of the port, once it is switched on. */
  receive(bytes: Uint8Array): void
  /** The pin where the port listens has a new level. Only for a port whose pins are wired to parts, not to the computer. */
  hear(high: boolean): void
  readonly sending: boolean
  readonly receiving: boolean
}

/** `onEnabled` is called when the port takes over or gives back its two pins. `onBit` gets every level of the sending pin, at the speed of the port, unless `quiet` says that nobody needs them. */
export function createUsart(cpu: CPU, onSend: (byte: number) => void, onEnabled: () => void, reg = usart0Config, onBit?: (high: boolean) => void, quiet?: () => boolean): Usart {
  const { data, writeHooks, readHooks } = cpu
  const interrupt = (address: number, mask: number, constant: boolean) =>
    ({ address, flagRegister: reg.UCSRA, flagMask: mask, enableRegister: reg.UCSRB, enableMask: mask, constant })
  const received = interrupt(reg.rxCompleteInterrupt, RXC, true)
  const empty = interrupt(reg.dataRegisterEmptyInterrupt, UDRE, true)
  const sent = interrupt(reg.txCompleteInterrupt, TXC, false)

  let shifting = false
  /** The byte waiting behind the one being sent, or -1 */
  let waiting = -1
  /** Received bytes the program has not read. The chip holds two. */
  const inbox: number[] = []
  let queue: number[] = []
  let queueAt = 0
  let arriving = false

  data[reg.UCSRA] = UDRE
  data[reg.UCSRC] = 0x06

  const dataBits = () => { const size = ((data[reg.UCSRC] >> 1) & 3) | (data[reg.UCSRB] & 4); return size === 7 ? 9 : 5 + (size & 3) }
  const bitCycles = () => ((((data[reg.UBRRH] & 15) << 8) | data[reg.UBRRL]) + 1) * (data[reg.UCSRA] & DOUBLE_SPEED ? 8 : 16)
  function charCycles(): number {
    const c = data[reg.UCSRC]
    return bitCycles() * (1 + dataBits() + (c & 0x20 ? 1 : 0) + (c & 0x08 ? 2 : 1))
  }

  /** Puts a byte on the wire: a start bit, the byte from its lowest bit, a parity bit if the port has one, and the wire goes high again */
  function shape(byte: number): void {
    const n = Math.min(8, dataBits()), c = data[reg.UCSRC], bits = [false, ...Array.from({ length: n }, (_, i) => (byte >> i & 1) === 1)]
    if (c & 0x20) bits.push((bits.filter(Boolean).length % 2 === 1) !== !!(c & 0x10))
    bits.push(true)
    const each = bitCycles(), from = cpu.cycles
    const go = (i: number) => { onBit!(bits[i]); if (i + 1 < bits.length) cpu.addClockEvent(() => go(i + 1), from + (i + 1) * each - cpu.cycles) }
    go(0)
  }

  /** The level of the listening pin, and whether a byte is coming in */
  let level = true, listening = false
  function hear(high: boolean): void {
    const fell = level && !high; level = high
    if (!fell || listening || !(data[reg.UCSRB] & RXEN)) return
    listening = true
    const each = bitCycles(), n = Math.min(8, dataBits()), last = n + (data[reg.UCSRC] & 0x20 ? 1 : 0) + 1, from = cpu.cycles; let byte = 0
    // Every bit is looked at in its middle. A start bit that has gone by then was only noise.
    const look = (i: number) => {
      if (i === 0 ? level : i === last) { listening = false; if (i && level) take(byte); return }
      if (i > 0 && i <= n && level) byte |= 1 << (i - 1)
      cpu.addClockEvent(() => look(i + 1), Math.max(1, Math.round(from + (i + 1.5) * each - cpu.cycles)))
    }
    cpu.addClockEvent(() => look(0), Math.max(1, each >> 1))
  }
  function take(byte: number): void {
    if (!(data[reg.UCSRB] & RXEN)) return
    if (inbox.length < 2) inbox.push(byte)
    else data[reg.UCSRA] |= OVERRUN
    cpu.setInterruptFlag(received)
  }

  function send(byte: number): void {
    shifting = true
    onSend(byte)
    if (onBit && !quiet?.()) shape(byte)
    cpu.addClockEvent(finishSending, charCycles())
  }
  function finishSending(): void {
    shifting = false
    if (waiting < 0) { cpu.setInterruptFlag(sent); return }
    const byte = waiting
    waiting = -1
    send(byte)
    cpu.setInterruptFlag(empty)
  }

  function nextArrival(): void {
    if (arriving || queueAt >= queue.length || !(data[reg.UCSRB] & RXEN)) return
    arriving = true
    cpu.addClockEvent(arrive, charCycles())
  }
  function arrive(): void {
    arriving = false
    const byte = queue[queueAt++]
    if (queueAt === queue.length) { queue = []; queueAt = 0 }
    take(byte)
    nextArrival()
  }

  writeHooks[reg.UCSRA] = value => {
    cpu.clearInterruptByFlag(sent, value)
    data[reg.UCSRA] = (data[reg.UCSRA] & 0xfc) | (value & 0x03)
    return true
  }
  writeHooks[reg.UCSRB] = (value, old) => {
    data[reg.UCSRB] = value
    if (!(value & RXEN)) { inbox.length = 0; cpu.clearInterrupt(received) }
    for (const i of [received, empty, sent]) cpu.updateInterruptEnable(i, value)
    if ((value ^ old) & (RXEN | TXEN)) onEnabled()
    nextArrival()
    return true
  }
  writeHooks[reg.UDR] = value => {
    // Without Serial.begin the sender is off and the byte goes nowhere
    if (!(data[reg.UCSRB] & TXEN)) return true
    if (!shifting) send(value)
    else if (waiting < 0) { waiting = value; cpu.clearInterrupt(empty) }
    return true
  }
  readHooks[reg.UDR] = () => {
    const byte = inbox.shift() ?? 0
    data[reg.UCSRA] &= ~OVERRUN
    if (!inbox.length) cpu.clearInterrupt(received)
    return byte
  }

  return {
    receive(bytes) { for (const b of bytes) queue.push(b); nextArrival() },
    hear,
    get sending() { return (data[reg.UCSRB] & TXEN) !== 0 },
    get receiving() { return (data[reg.UCSRB] & RXEN) !== 0 },
  }
}
